// Contrato de la bandeja compartida de Zernio.
// Resuelve el workspace único del tenant, valida la pertenencia de cada cuenta y
// conversación, y mantiene el índice local (ZernioConversacion) de forma explícita
// y separada de las lecturas. Ninguna función de este módulo envía mensajes ni
// marca conversaciones como leídas.

import { zernioRequest, getRows, normalizarConversacion, fechaHoraRegional } from "./zernioApi.ts";
import { normalizarInstante } from "./zernioIdentity.ts";
import { sincronizarAvatarPaciente } from "./patientAvatarSync.ts";

export const FRESCURA_INDICE_MS = 30 * 60_000;
const MAX_PAGINAS_VALIDACION = 3;

const filas = (registro: any): any[] => (Array.isArray(registro) ? registro : (registro?.items ?? []));

const CAMPOS_ATRIBUCION = [
  "meta_ad_id", "meta_ad_title", "meta_ad_source", "meta_ad_type", "meta_ad_post_id",
  "meta_ad_video_url", "meta_ad_captured_at", "meta_ad_campaign_id", "meta_ad_campaign_name",
  "meta_ad_adset_id", "meta_ad_adset_name", "meta_ad_account_id", "meta_ad_account_name",
  "meta_ad_attribution_json",
];

export function camposAtribucion(atribucion: any): Record<string, unknown> {
  const datos: Record<string, unknown> = {};
  for (const campo of CAMPOS_ATRIBUCION) {
    if (atribucion?.[campo] !== undefined && atribucion?.[campo] !== null) datos[campo] = atribucion[campo];
  }
  if (typeof atribucion?.meta_ad_synced === "boolean") datos.meta_ad_synced = atribucion.meta_ad_synced;
  if (typeof atribucion?.meta_ad_is_external === "boolean") datos.meta_ad_is_external = atribucion.meta_ad_is_external;
  return datos;
}

/**
 * Relación inequívoca tenant → workspace. Si el tenant tiene más de un perfil
 * activo la operación se rechaza; nunca se elige uno arbitrariamente.
 */
export async function resolverWorkspaceTenant(db: any, tenantId: string) {
  const todos = filas(await db.ZernioWorkspace.filter({ tenant_id: tenantId }, null, 20));
  if (!todos.length) return { error: "WORKSPACE_NOT_CONFIGURED" };
  const activos = todos.filter((workspace: any) => String(workspace?.estado || "") === "activo");
  if (activos.length === 1) return { workspace: activos[0] };
  if (activos.length === 0 && todos.length === 1) return { workspace: todos[0] };
  return { error: "WORKSPACE_AMBIGUOUS", perfiles_activos: activos.length };
}

export function extraerProfileIdCuenta(fila: any, profileIdSolicitado: string): string {
  const valor = fila?.profileId ?? fila?.profile_id ?? fila?.profile?.id ?? fila?.profile?._id;
  if (typeof valor === "string" || typeof valor === "number") {
    return String(valor).trim();
  }
  if (valor && typeof valor === "object") {
    const idAnidado = valor.id ?? valor._id ?? valor.profileId ?? valor.profile_id;
    if (typeof idAnidado === "string" || typeof idAnidado === "number") {
      return String(idAnidado).trim();
    }
    // No convertir objetos a texto: "[object Object]" no es una identidad válida.
    return "";
  }
  // La consulta a /v1/accounts ya está acotada al profileId solicitado.
  return profileIdSolicitado;
}

export async function cuentasDelPerfil(apiKey: string, profileId: string) {
  const data = await zernioRequest(`/v1/accounts?profileId=${encodeURIComponent(profileId)}`, apiKey);
  return getRows(data, "accounts")
    .map((fila: any) => ({
      id: String(fila?._id || fila?.id || fila?.accountId || ""),
      platform: String(fila?.platform || "").toLowerCase(),
      nombre: fila?.name || fila?.username || fila?.displayName || fila?.handle || "",
      avatar: fila?.avatarUrl || fila?.avatar || fila?.profilePictureUrl || "",
      estado: fila?.status || fila?.estado || "activo",
      profile_id: extraerProfileIdCuenta(fila, profileId),
    }))
    .filter((cuenta: any) => cuenta.id);
}

/** Estado del índice: COMPLETO, PARCIAL o DESACTUALIZADO (nunca sincronizado o vencido). */
export function estadoIndice(workspace: any): "COMPLETO" | "PARCIAL" | "DESACTUALIZADO" {
  // Un cursor pendiente siempre significa que el recorrido vigente está incompleto,
  // incluso si el último intento es antiguo o hubo un recorrido completo histórico.
  if (String(workspace?.sync_cursor || "")) return "PARCIAL";
  const ultima = Date.parse(String(workspace?.sync_ultima_corrida || ""));
  if (!Number.isFinite(ultima)) return "DESACTUALIZADO";
  if (Date.now() - ultima > FRESCURA_INDICE_MS) return "DESACTUALIZADO";
  return String(workspace?.sync_estado || "PARCIAL") === "COMPLETO" ? "COMPLETO" : "PARCIAL";
}

export function resumenIndice(workspace: any) {
  const estado = estadoIndice(workspace);
  return {
    estado,
    ultima_sincronizacion: workspace?.sync_ultima_corrida || "",
    completo: estado === "COMPLETO",
    recorrido_completo_historico: Boolean(workspace?.sync_indice_completo),
    pendiente: Boolean(workspace?.sync_cursor),
  };
}

/**
 * Resuelve una conversación sin depender exclusivamente del índice local.
 * Para Instagram admite consulta directa por platformConversationId + accountId,
 * siempre que la cuenta pertenezca al workspace del tenant y el detalle remoto
 * confirme id, cuenta y canal. WhatsApp nunca usa el identificador de plataforma.
 */
export async function resolverConversacion({
  db, apiKey, workspace, tenantId, conversationId, cuentas,
  platformConversationId = "", accountId = "",
}: any) {
  if (!workspace?.profile_id || !tenantId || !conversationId) return { error: "INVALID_RESOLUTION_SCOPE" };
  const listaCuentas = cuentas || (await cuentasDelPerfil(apiKey, workspace.profile_id));
  const idsCuentas = new Set(listaCuentas.map((cuenta: any) => cuenta.id));

  const indexadas = filas(
    await db.ZernioConversacion.filter(
      { tenant_id: tenantId, profile_id: workspace.profile_id, conversacion_id: conversationId },
      null,
      50,
    ),
  );

  // Los duplicados históricos no deben impedir leer el hilo si todos representan
  // exactamente la misma identidad Zernio. Si discrepan en cuenta/canal/perfil,
  // se conserva el rechazo para no cruzar conversaciones entre cuentas.
  const identidades = new Set(indexadas.map((registro: any) => [
    String(registro?.tenant_id || ""),
    String(registro?.profile_id || ""),
    String(registro?.conversacion_id || ""),
    String(registro?.cuenta_id || ""),
    String(registro?.canal || "").toLowerCase(),
  ].join("|")));
  if (identidades.size > 1) return { error: "AMBIGUOUS_CONVERSATION" };

  // Selecciona el registro con evidencia de último mensaje más completa; el ID
  // de plataforma y su timestamp tienen prioridad sobre updated_date aislado.
  const puntajeIndice = (registro: any) =>
    (String(registro?.ultimo_mensaje_id || "").trim() ? 4 : 0) +
    (Number.isFinite(Date.parse(String(registro?.ultimo_mensaje_enviado_en || ""))) ? 2 : 0) +
    (String(registro?.ultimo_mensaje_direccion || "").trim() ? 1 : 0);
  const indiceCanonico = [...indexadas].sort((a: any, b: any) =>
    puntajeIndice(b) - puntajeIndice(a) ||
    String(b?.updated_date || "").localeCompare(String(a?.updated_date || "")) ||
    String(a?.id || "").localeCompare(String(b?.id || ""))
  )[0] || null;
  const cuentaIndexada = String(indiceCanonico?.cuenta_id || "");

  if (cuentaIndexada) {
    if (!idsCuentas.has(cuentaIndexada)) return { error: "CONVERSATION_OUT_OF_SCOPE" };
    const detalle = await zernioRequest(
      `/v1/inbox/conversations/${encodeURIComponent(conversationId)}?accountId=${encodeURIComponent(cuentaIndexada)}`,
      apiKey,
    ).catch((error: any) => (error?.status === 404 ? null : Promise.reject(error)));
    const raw = detalle?.conversation || detalle?.data?.conversation || detalle?.data || detalle;
    const normalizada = raw ? normalizarConversacion(raw) : null;
    const cuentaRemota = String(raw?.accountId || raw?.account_id || raw?.account?.id || "");
    const canalRemoto = String(raw?.platform || "").toLowerCase();
    const canalIndexado = String(indexadas[0]?.canal || "").toLowerCase();
    if (normalizada?.id && cuentaRemota === cuentaIndexada && canalRemoto && canalRemoto === canalIndexado) {
      return { conversacion: normalizada, raw, cuentaId: cuentaIndexada, resolution: "LOCAL_INDEX" };
    }
  }

  const platformId = String(platformConversationId || "");
  const accountSolicitada = String(accountId || "");
  if (platformId && accountSolicitada) {
    const cuenta = listaCuentas.find((item: any) => item.id === accountSolicitada);
    if (!cuenta || cuenta.profile_id !== workspace.profile_id) return { error: "CONVERSATION_OUT_OF_SCOPE" };
    if (String(cuenta.platform || "").toLowerCase() !== "instagram") {
      return { error: "PLATFORM_FALLBACK_NOT_ALLOWED" };
    }
    const detalle = await zernioRequest(
      `/v1/inbox/conversations/${encodeURIComponent(platformId)}?accountId=${encodeURIComponent(accountSolicitada)}`,
      apiKey,
    ).catch((error: any) => (error?.status === 404 ? null : Promise.reject(error)));
    const raw = detalle?.conversation || detalle?.data?.conversation || detalle?.data || detalle;
    if (raw) {
      const remoteId = String(raw?._id || raw?.id || raw?.conversationId || "");
      const remoteAccount = String(raw?.accountId || raw?.account_id || raw?.account?.id || "");
      const remotePlatform = String(raw?.platform || "").toLowerCase();
      const remotePlatformId = String(raw?.platformConversationId || raw?.platform_conversation_id || "");
      if (remoteId !== platformId) return { error: "REMOTE_CONVERSATION_ID_MISMATCH" };
      if (remoteAccount !== accountSolicitada) return { error: "CONVERSATION_ACCOUNT_MISMATCH" };
      if (remotePlatform !== "instagram") return { error: "CONVERSATION_CHANNEL_MISMATCH" };
      if (remotePlatformId && remotePlatformId !== platformId) return { error: "PLATFORM_CONVERSATION_MISMATCH" };
      const normalizada = normalizarConversacion(raw);
      if (!normalizada?.id || normalizada.id !== platformId || normalizada.cuenta_id !== accountSolicitada) {
        return { error: "REMOTE_CONVERSATION_INVALID" };
      }
      return { conversacion: normalizada, raw, cuentaId: accountSolicitada, resolution: "PLATFORM_DETAIL" };
    }
  }

  let cursor = "";
  for (let pagina = 0; pagina < MAX_PAGINAS_VALIDACION; pagina++) {
    const params = new URLSearchParams({
      profileId: workspace.profile_id,
      limit: "100",
      sortOrder: "desc",
      status: "active",
    });
    if (cursor) params.set("cursor", cursor);
    const data = await zernioRequest(`/v1/inbox/conversations?${params.toString()}`, apiKey);
    const encontrada = getRows(data, "conversations").find((item: any) => {
      const remoteId = String(item?._id || item?.id || item?.conversationId || "");
      return remoteId === conversationId || (platformId && remoteId === platformId);
    });
    if (encontrada) {
      const cuenta = String(encontrada.accountId || encontrada.account_id || "");
      if (cuenta && !idsCuentas.has(cuenta)) return { error: "CONVERSATION_OUT_OF_SCOPE" };
      if (accountSolicitada && cuenta !== accountSolicitada) return { error: "CONVERSATION_ACCOUNT_MISMATCH" };
      const normalizada = normalizarConversacion(encontrada);
      const cuentaConectada = listaCuentas.find((item: any) => item.id === cuenta);
      if (accountSolicitada && (!cuentaConectada || normalizada.canal !== String(cuentaConectada.platform || "").toLowerCase())) {
        return { error: "CONVERSATION_CHANNEL_MISMATCH" };
      }
      return { conversacion: normalizada, raw: encontrada, cuentaId: cuenta, resolution: "PROFILE_SCAN" };
    }
    const siguiente = String(data?.pagination?.nextCursor || "");
    if (!data?.pagination?.hasMore || !siguiente) break;
    cursor = siguiente;
  }

  return { error: "CONVERSATION_NOT_FOUND" };
}

/**
 * Sincronización incremental del índice. Recorre páginas del perfil del tenant,
 * actualiza solo campos de resumen y conserva el seguimiento comercial.
 * Reconciliación no destructiva: nunca elimina filas del índice.
 */
export async function sincronizarIndice({
  db, apiKey, workspace, tenantId, membership, actor, zonaHoraria, maxPaginas = 3,
}: any) {
  const fecha = fechaHoraRegional(zonaHoraria);
  let nextCursor = String(workspace?.sync_cursor || "");
  let paginas = 0;
  let procesadas = 0;
  let creadas = 0;
  let actualizadas = 0;
  let errores = 0;
  let hasMore = false;
  const vistos = new Set<string>();
  const anunciosDetectados = new Map<string, { atribucion: any; canal: string }>();

  while (paginas < maxPaginas) {
    // El cursor de entrada identifica la página que debe repetirse si falla cualquier
    // lectura/escritura. Solo se confirma el cursor siguiente tras procesar la página.
    const cursorPagina = nextCursor;
    const erroresAntesPagina = errores;
    const params = new URLSearchParams({
      profileId: workspace.profile_id,
      limit: "100",
      sortOrder: "desc",
      status: "active",
    });
    if (cursorPagina) params.set("cursor", cursorPagina);

    let data: any;
    try {
      data = await zernioRequest(`/v1/inbox/conversations?${params.toString()}`, apiKey);
    } catch {
      errores++;
      hasMore = true;
      nextCursor = cursorPagina;
      break;
    }

    const respuestaTieneConversaciones = Array.isArray(data) ||
      Array.isArray(data?.conversations) ||
      Array.isArray(data?.data?.conversations) ||
      Array.isArray(data?.data);
    if (!respuestaTieneConversaciones || typeof data?.pagination?.hasMore !== "boolean") {
      errores++;
      hasMore = true;
      nextCursor = cursorPagina;
      break;
    }

    const nuevas = getRows(data, "conversations")
      .map(normalizarConversacion)
      .filter((conversacion: any) => conversacion.id && !vistos.has(conversacion.id));
    nuevas.forEach((conversacion: any) => vistos.add(conversacion.id));

    let lecturaExistentesCorrecta = true;
    if (nuevas.length) {
      const ids = nuevas.map((conversacion: any) => conversacion.id);
      let existentes: any[] = [];
      try {
        existentes = filas(
          await db.ZernioConversacion.filter(
            { tenant_id: tenantId, profile_id: workspace.profile_id, conversacion_id: { $in: ids } },
            null,
            ids.length,
          ),
        );
      } catch {
        errores++;
        lecturaExistentesCorrecta = false;
      }
      // Sin lectura fiable no se puede distinguir entre crear y actualizar.
      // Se detiene antes de escribir para evitar duplicados.
      if (!lecturaExistentesCorrecta) {
        paginas++;
        hasMore = true;
        nextCursor = cursorPagina;
        break;
      }
      const ordenarRegistros = (registros: any[]) => [...registros].sort((a, b) => {
        const score = (r: any) =>
          (String(r?.ultimo_mensaje_id || "").trim() ? 4 : 0) +
          (Number.isFinite(Date.parse(String(r?.ultimo_mensaje_enviado_en || ""))) ? 2 : 0) +
          (String(r?.ultimo_mensaje_direccion || "").trim() ? 1 : 0);
        return score(b) - score(a) ||
          String(b?.updated_date || "").localeCompare(String(a?.updated_date || "")) ||
          String(a?.id || "").localeCompare(String(b?.id || ""));
      });
      const mapa = new Map<string, any>();
      for (const registro of existentes) {
        const previo = mapa.get(registro.conversacion_id);
        if (!previo || ordenarRegistros([previo, registro])[0] === registro) {
          mapa.set(registro.conversacion_id, registro);
        }
      }

      for (const conversacion of nuevas) {
        procesadas++;
        let actual: any = mapa.get(conversacion.id);
        // Respaldo por clave exacta: algunas consultas masivas $in pueden no
        // devolver el índice existente en lotes grandes o ante consistencia eventual.
        // Antes de crear, confirmar siempre que no exista ya la conversación.
        if (!actual) {
          const exactas = filas(await db.ZernioConversacion.filter({
            tenant_id: tenantId,
            profile_id: workspace.profile_id,
            conversacion_id: conversacion.id,
          }, null, 50));
          if (exactas.length) {
            actual = ordenarRegistros(exactas)[0];
            mapa.set(conversacion.id, actual);
          }
        }
        const atribucion = conversacion.atribucion_meta;
        const tieneAtribucion = Boolean(
          atribucion?.meta_ad_id || atribucion?.meta_ad_title || atribucion?.meta_ad_post_id,
        );
        const anuncioId = String(atribucion?.meta_ad_id || "").trim();
        if (anuncioId && !anunciosDetectados.has(anuncioId)) {
          anunciosDetectados.set(anuncioId, { atribucion, canal: conversacion.canal || "" });
        }
        try {
          let patientIdVinculado = actual?.patient_id || "";
          const tel = String(conversacion.contacto_telefono || actual?.contacto_telefono || "").trim();
          const correo = String(conversacion.contacto_email || actual?.contacto_email || "").trim().toLowerCase();

          if (!patientIdVinculado && tel) {
            try {
              const telDigits = tel.replace(/\D/g, "");
              const pacientesCandidatos = filas(await db.Patient.filter({
                tenant_id: tenantId,
                $or: [{ phone: tel }, { whatsapp: tel }, { phone: telDigits }, { whatsapp: telDigits }],
              }, null, 2));
              if (pacientesCandidatos.length === 1) {
                patientIdVinculado = pacientesCandidatos[0].id;
              }
            } catch { /* continuar sin bloqueo */ }
          }
          if (!patientIdVinculado && correo) {
            try {
              const pacientesCandidatos = filas(await db.Patient.filter({
                tenant_id: tenantId,
                email: correo,
              }, null, 2));
              if (pacientesCandidatos.length === 1) {
                patientIdVinculado = pacientesCandidatos[0].id;
              }
            } catch { /* continuar sin bloqueo */ }
          }

          if (!actual) {
            await db.ZernioConversacion.create({
              conversacion_id: conversacion.id,
              profile_id: workspace.profile_id,
              canal: conversacion.canal || "",
              cuenta_id: conversacion.cuenta_id || "",
              contacto_nombre: conversacion.contacto_nombre || "Contacto",
              contacto_avatar: conversacion.contacto_avatar || "",
              contacto_telefono: tel,
              contacto_email: correo,
              ...(patientIdVinculado ? { patient_id: patientIdVinculado } : {}),
              ultimo_mensaje: conversacion.ultimo_mensaje || "",
              ultima_actividad: conversacion.ultima_actividad || "",
              estado_seguimiento: "Pendiente",
              asignado_user_id: "",
              asignado_nombre: "",
              origen_lead_tipo: tieneAtribucion ? "PAGADO" : "NO_IDENTIFICADO",
              origen_lead_subtipo: tieneAtribucion ? "ANUNCIO" : "NO_IDENTIFICADO",
              origen_lead_confirmado: tieneAtribucion,
              ...(tieneAtribucion ? camposAtribucion(atribucion) : {}),
              tenant_id: tenantId,
              empresa_id: membership?.empresa_id || "",
              sede_id: membership?.sede_id || "",
              creado_por: actor,
              fecha_creacion: fecha,
              modificado_por: actor,
              fecha_modificacion: fecha,
            });
            creadas++;
          } else {
            const cambios: Record<string, unknown> = {};
            if ((actual.contacto_nombre || "") !== (conversacion.contacto_nombre || "")) {
              cambios.contacto_nombre = conversacion.contacto_nombre || actual.contacto_nombre || "Contacto";
            }
            // Una respuesta del proveedor sin avatar no debe borrar una foto ya válida.
            if (conversacion.contacto_avatar && /^https:\/\//i.test(conversacion.contacto_avatar) &&
                actual.contacto_avatar !== conversacion.contacto_avatar) {
              cambios.contacto_avatar = conversacion.contacto_avatar;
            }
            if (tel && !actual.contacto_telefono) {
              cambios.contacto_telefono = tel;
            }
            if (correo && !actual.contacto_email) {
              cambios.contacto_email = correo;
            }
            if (patientIdVinculado && !actual.patient_id) {
              cambios.patient_id = patientIdVinculado;
            }
            // El resumen ya pudo ser escrito por un webhook con el instante real del mensaje:
            // el índice nunca lo reemplaza por una lectura más antigua.
            const actividadEntrante = normalizarInstante(conversacion.ultima_actividad);
            const actividadVigente = normalizarInstante(actual.ultimo_mensaje_enviado_en || actual.ultima_actividad);
            const puedeActualizarResumen = !actividadVigente || !actividadEntrante || actividadEntrante >= actividadVigente;
            if (puedeActualizarResumen && (actual.ultimo_mensaje || "") !== (conversacion.ultimo_mensaje || "")) {
              cambios.ultimo_mensaje = conversacion.ultimo_mensaje || "";
            }
            if (puedeActualizarResumen && (actual.ultima_actividad || "") !== (conversacion.ultima_actividad || "")) {
              cambios.ultima_actividad = conversacion.ultima_actividad || "";
            }
            if ((actual.cuenta_id || "") !== (conversacion.cuenta_id || "")) {
              cambios.cuenta_id = conversacion.cuenta_id || "";
            }
            if ((actual.canal || "") !== (conversacion.canal || "")) cambios.canal = conversacion.canal || "";
            if ((actual.profile_id || "") !== workspace.profile_id) cambios.profile_id = workspace.profile_id;
            if (tieneAtribucion && !actual.meta_ad_id && !actual.meta_ad_title && !actual.meta_ad_post_id) {
              Object.assign(cambios, camposAtribucion(atribucion));
            }
            if (Object.keys(cambios).length) {
              await db.ZernioConversacion.update(actual.id, {
                ...cambios,
                modificado_por: actor,
                fecha_modificacion: fecha,
              });
              actualizadas++;
            }
          }
          if (patientIdVinculado) {
            await sincronizarAvatarPaciente(db, {
              patientId: patientIdVinculado,
              avatarUrl: conversacion.contacto_avatar || actual?.contacto_avatar,
              tenantId,
              empresaId: actual?.empresa_id || membership?.empresa_id || "",
            });
          }
        } catch {
          errores++;
        }
      }
    }

    paginas++;
    // Una escritura fallida deja la página pendiente. Repetirla es seguro porque
    // las operaciones de conversación son idempotentes por conversacion_id.
    if (errores > erroresAntesPagina) {
      hasMore = true;
      nextCursor = cursorPagina;
      break;
    }

    hasMore = Boolean(data?.pagination?.hasMore);
    const cursorRespuesta = String(data?.pagination?.nextCursor || "");
    if (hasMore && (!cursorRespuesta || cursorRespuesta === cursorPagina)) {
      // Un cursor ausente o estancado no permite avanzar de forma segura.
      errores++;
      hasMore = true;
      nextCursor = cursorPagina;
      break;
    }
    nextCursor = hasMore ? cursorRespuesta : "";
    if (!hasMore) break;
  }

  // El catálogo de anuncios se mantiene aquí, nunca en una lectura del inbox.
  let anunciosCreados = 0;
  if (anunciosDetectados.size) {
    try {
      const existentesAnuncios = filas(await db.AnuncioMarketing.filter({ tenant_id: tenantId }, null, 500));
      const idsExistentes = new Set(existentesAnuncios.map((anuncio: any) => String(anuncio?.anuncio_id_externo || "")));
      for (const [anuncioId, datos] of anunciosDetectados) {
        if (idsExistentes.has(anuncioId)) continue;
        try {
          await db.AnuncioMarketing.create({
            plataforma: ["instagram", "facebook"].includes(datos.canal) ? datos.canal : "instagram",
            origen_registro: "INBOX",
            anuncio_id_externo: anuncioId,
            nombre: datos.atribucion?.meta_ad_title || "Anuncio sin nombre",
            publicacion_id: datos.atribucion?.meta_ad_post_id || "",
            contenido_url: datos.atribucion?.meta_ad_video_url || "",
            campana_id: datos.atribucion?.meta_ad_campaign_id || "",
            campana_nombre: datos.atribucion?.meta_ad_campaign_name || "",
            conjunto_id: datos.atribucion?.meta_ad_adset_id || "",
            conjunto_nombre: datos.atribucion?.meta_ad_adset_name || "",
            cuenta_publicitaria_id: datos.atribucion?.meta_ad_account_id || "",
            cuenta_publicitaria_nombre: datos.atribucion?.meta_ad_account_name || "",
            estado_asociacion: "PENDIENTE",
            tenant_id: tenantId,
            empresa_id: membership?.empresa_id || "",
            sede_id: membership?.sede_id || "",
            creado_por: actor,
            fecha_creacion: fecha,
            modificado_por: actor,
            fecha_modificacion: fecha,
          });
          idsExistentes.add(anuncioId);
          anunciosCreados++;
        } catch {
          errores++;
        }
      }
    } catch {
      errores++;
    }
  }

  const completo = !hasMore;
  const estado = errores > 0 ? "PARCIAL" : completo ? "COMPLETO" : "PARCIAL";
  const ahora = new Date().toISOString();
  const datosWorkspace = {
    sync_cursor: completo ? "" : nextCursor,
    sync_estado: estado,
    sync_indice_completo: Boolean(workspace?.sync_indice_completo) || completo,
    sync_ultima_corrida: ahora,
    ultima_sincronizacion: ahora,
    modificado_por: actor,
    fecha_modificacion: fecha,
  };

  try {
    await db.ZernioWorkspace.update(workspace.id, datosWorkspace);
  } catch {
    errores++;
  }

  // La sincronización del índice no modifica eventos. La liberación/reintento
  // pertenece a P1.4 y se mantiene separada para evitar efectos colaterales.
  const eventosLiberados = 0;

  return {
    procesadas,
    creadas,
    actualizadas,
    anuncios_creados: anunciosCreados,
    eventos_liberados: eventosLiberados,
    errores,
    paginas,
    has_more: hasMore,
    next_cursor: nextCursor,
    completo,
    estado: errores > 0 ? "PARCIAL" : estado,
    workspace: { ...workspace, ...datosWorkspace },
  };
}