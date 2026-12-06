import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { secrets } from "base44:runtime";
import {
  json,
  zernioRequest,
  getRows,
  normalizarConversacion,
  normalizarMensaje,
  permisosDeUsuario,
  fechaHoraRegional,
} from "../../shared/zernioApi.ts";
import {
  resolverWorkspaceTenant,
  cuentasDelPerfil,
  resolverConversacion,
  resumenIndice,
  sincronizarIndice,
} from "../../shared/zernioInbox.ts";
import { processZernioEvent } from "../../shared/zernioEventProcessor.ts";
import { sendZernioMessage } from "../../shared/zernioMessageEngine.ts";

const ALLOWED_ROLES = ["superadmin", "admin_tenant", "admin_empresa", "admin_sede"];
const PERMISO_MENSAJERIA = "marketing:mensajeria";
const ESTADOS_SEGUIMIENTO = ["Pendiente", "Resuelta"];
const PLATAFORMAS_CONEXION = [
  "instagram", "facebook", "tiktok", "youtube", "linkedin",
  "twitter", "threads", "pinterest", "googlebusiness", "telegram", "whatsapp",
];

function normalizarCuenta(fila) {
  return {
    id: String(fila?._id || fila?.id || fila?.accountId || ""),
    platform: String(fila?.platform || "").toLowerCase(),
    nombre: fila?.name || fila?.username || fila?.displayName || fila?.handle || "",
    avatar: fila?.avatarUrl || fila?.avatar || fila?.profilePictureUrl || "",
    estado: fila?.status || fila?.estado || "activo",
    profile_id: String(fila?.profileId || fila?.profile_id || ""),
  };
}

// Proyección de seguimiento desde el índice local. Nunca crea registros: si la
// conversación no está indexada se devuelven valores por defecto en memoria.
// Agrupa filas históricas repetidas de una misma conversación sin mezclar
// tenants, perfiles, cuentas ni canales. Conserva seguimiento y atribución del
// registro más completo y el resumen del mensaje cronológicamente más reciente.
function deduplicarIndiceConversaciones(registros = []) {
  const grupos = new Map();
  const clave = (r) => [
    String(r?.tenant_id || ""),
    String(r?.profile_id || ""),
    String(r?.cuenta_id || ""),
    String(r?.canal || "").toLowerCase(),
    String(r?.conversacion_id || ""),
  ].join("|");
  const puntaje = (r) =>
    (r?.ultimo_mensaje_id ? 8 : 0) +
    (Number.isFinite(Date.parse(String(r?.ultimo_mensaje_enviado_en || ""))) ? 4 : 0) +
    (r?.ultimo_mensaje_direccion ? 2 : 0) +
    (r?.meta_ad_id || r?.meta_ad_title || r?.meta_ad_post_id ? 2 : 0) +
    (r?.asignado_user_id ? 1 : 0) +
    (r?.servicio_interes_actual_id ? 1 : 0);
  const instante = (r) => {
    const t = Date.parse(String(r?.ultimo_mensaje_enviado_en || r?.ultima_actividad || ""));
    return Number.isFinite(t) ? t : 0;
  };

  for (const fila of registros || []) {
    const k = clave(fila);
    if (!fila?.conversacion_id) continue;
    const anterior = grupos.get(k);
    if (!anterior) {
      grupos.set(k, fila);
      continue;
    }
    const [completo, reciente] = puntaje(fila) > puntaje(anterior)
      ? [fila, anterior]
      : [anterior, fila];
    grupos.set(k, {
      ...reciente,
      ...completo,
      ultimo_mensaje: instante(fila) > instante(anterior)
        ? (fila.ultimo_mensaje || anterior.ultimo_mensaje || "")
        : (anterior.ultimo_mensaje || fila.ultimo_mensaje || ""),
      ultima_actividad: instante(fila) > instante(anterior)
        ? (fila.ultima_actividad || fila.ultimo_mensaje_enviado_en || anterior.ultima_actividad || "")
        : (anterior.ultima_actividad || anterior.ultimo_mensaje_enviado_en || fila.ultima_actividad || ""),
      ultimo_mensaje_id: instante(fila) > instante(anterior)
        ? (fila.ultimo_mensaje_id || anterior.ultimo_mensaje_id || "")
        : (anterior.ultimo_mensaje_id || fila.ultimo_mensaje_id || ""),
      ultimo_mensaje_enviado_en: instante(fila) > instante(anterior)
        ? (fila.ultimo_mensaje_enviado_en || anterior.ultimo_mensaje_enviado_en || "")
        : (anterior.ultimo_mensaje_enviado_en || fila.ultimo_mensaje_enviado_en || ""),
      ultimo_mensaje_direccion: instante(fila) > instante(anterior)
        ? (fila.ultimo_mensaje_direccion || anterior.ultimo_mensaje_direccion || "")
        : (anterior.ultimo_mensaje_direccion || fila.ultimo_mensaje_direccion || ""),
      updated_date: instante(fila) > instante(anterior)
        ? (fila.updated_date || anterior.updated_date)
        : (anterior.updated_date || fila.updated_date),
    });
  }
  return [...grupos.values()];
}

function seguimientoDesdeIndice(registro, base) {
  const atribucionIndexada = registro && (registro.meta_ad_id || registro.meta_ad_title || registro.meta_ad_post_id)
    ? {
        meta_ad_id: registro.meta_ad_id || "",
        meta_ad_title: registro.meta_ad_title || "",
        meta_ad_source: registro.meta_ad_source || "",
        meta_ad_type: registro.meta_ad_type || "",
        meta_ad_post_id: registro.meta_ad_post_id || "",
        meta_ad_video_url: registro.meta_ad_video_url || "",
        meta_ad_captured_at: registro.meta_ad_captured_at || "",
        meta_ad_campaign_id: registro.meta_ad_campaign_id || "",
        meta_ad_campaign_name: registro.meta_ad_campaign_name || "",
        meta_ad_adset_id: registro.meta_ad_adset_id || "",
        meta_ad_adset_name: registro.meta_ad_adset_name || "",
        meta_ad_synced: registro.meta_ad_synced,
        meta_ad_is_external: registro.meta_ad_is_external,
      }
    : (base?.atribucion_meta || null);

  return {
    atribucion_meta: atribucionIndexada,
    estado_seguimiento: registro?.estado_seguimiento || "Pendiente",
    asignado_user_id: registro?.asignado_user_id || "",
    asignado_nombre: registro?.asignado_nombre || "",
    origen_lead_tipo: registro?.origen_lead_tipo || (atribucionIndexada ? "PAGADO" : "NO_IDENTIFICADO"),
    origen_lead_subtipo: registro?.origen_lead_subtipo || (atribucionIndexada ? "ANUNCIO" : "NO_IDENTIFICADO"),
    origen_lead_confirmado: Boolean(registro?.origen_lead_confirmado || atribucionIndexada),
    origen_lead_notas: registro?.origen_lead_notas || "",
    anuncio_marketing_id: registro?.anuncio_marketing_id || "",
    servicio_interes_inicial_id: registro?.servicio_interes_inicial_id || "",
    servicio_interes_inicial_nombre: registro?.servicio_interes_inicial_nombre || "",
    servicio_interes_actual_id: registro?.servicio_interes_actual_id || "",
    servicio_interes_actual_nombre: registro?.servicio_interes_actual_nombre || "",
    notas_internas: Array.isArray(registro?.notas_internas) ? registro.notas_internas : [],
    etiquetas: Array.isArray(registro?.etiquetas) ? registro.etiquetas : [],
    lead_phone: registro?.lead_phone || "",
    lead_email: registro?.lead_email || "",
    lead_document_type: registro?.lead_document_type || "",
    lead_document_number: registro?.lead_document_number || "",
    // El vínculo con Patient debe viajar en todas las lecturas del inbox; sin él,
    // el panel no puede consultar estado_relacion de la ficha registrada.
    patient_id: registro?.patient_id || base?.patient_id || "",
    estado_conversion: registro?.estado_conversion || base?.estado_conversion || "SIN_CITA",
    indexado: Boolean(registro),
  };
}

// Filtros de seguimiento y lectura aplicados en backend, nunca solo en el navegador.
function filtrarConversaciones(lista, body) {
  const estado = String(body?.estado || "");
  const responsable = String(body?.responsable || "");
  const lectura = String(body?.lectura || "");
  const esperaMinutos = Math.max(0, Number(body?.esperaMinutos) || 0);
  return lista.filter((conversacion) => {
    if (estado && estado !== "Todas" && conversacion.estado_seguimiento !== estado) return false;
    if (responsable) {
      if (responsable === "sin_asignar") {
        if (conversacion.asignado_user_id) return false;
      } else if (conversacion.asignado_user_id !== responsable) {
        return false;
      }
    }
    if (lectura === "NoLeidos" && !(Number(conversacion.no_leidos) > 0)) return false;
    if (lectura === "Leidos" && !(conversacion.no_leidos === 0)) return false;
    if (esperaMinutos > 0) {
      const inicio = Date.parse(conversacion.sla_pendiente?.fecha_inicio_espera || "");
      if (!Number.isFinite(inicio) || Date.now() - inicio <= esperaMinutos * 60 * 1000) return false;
    }
    return true;
  });
}

async function cargarEquipo(base44, tenantId) {
  const miembros = await base44.asServiceRole.entities.UsuarioTenant.filter(
    { tenant_id: tenantId, activo: true },
    "nombre",
    500,
  );
  const mapa = new Map();
  for (const miembro of miembros || []) {
    const id = String(miembro.user_id || miembro.id);
    if (mapa.has(id)) continue;
    mapa.set(id, {
      user_id: id,
      nombre: miembro.nombre || miembro.email || "Miembro del equipo",
      email: miembro.email || "",
      rol: miembro.rol || "operador",
    });
  }
  return [...mapa.values()];
}

async function cargarContexto(base44) {
  const configs = await base44.asServiceRole.entities.ConfiguracionRegional.list("created_date", 1);
  return configs?.[0] || {};
}

async function sincronizarAnuncioDesdeInbox(base44, { tenantId, membership, conversacion, actor, zonaHoraria }) {
  const atribucion = conversacion?.atribucion_meta;
  const adId = String(atribucion?.meta_ad_id || "").trim();
  if (!adId) return null;

  const entidad = base44.asServiceRole.entities.AnuncioMarketing;
  const encontrados = await entidad.filter({ tenant_id: tenantId, anuncio_id_externo: adId }, null, 100);
  const prioridad = (registro) => {
    const estado = String(registro?.estado_asociacion || "PENDIENTE").toUpperCase();
    if (estado === "CONFIRMADA") return 0;
    if (estado === "DESCARTADA") return 2;
    return 1;
  };
  const ordenados = [...(encontrados || [])].sort((a, b) =>
    prioridad(a) - prioridad(b) ||
    String(a.created_date || a.fecha_creacion || "").localeCompare(String(b.created_date || b.fecha_creacion || "")) ||
    String(a.id || "").localeCompare(String(b.id || ""))
  );
  // Un registro confirmado es el canónico. Los descartados nunca se actualizan.
  // Si solo existen descartados, se omite la sincronización para no reactivarlos
  // ni crear duplicados que compitan con el historial descartado.
  const canonico = ordenados.find((registro) => prioridad(registro) < 2) || null;
  if (!canonico && ordenados.length) return null;

  const fecha = fechaHoraRegional(zonaHoraria);
  const datos = {
    plataforma: ["instagram", "facebook"].includes(conversacion.canal) ? conversacion.canal : "instagram",
    origen_registro: canonico?.origen_registro || "INBOX",
    anuncio_id_externo: adId,
    nombre: atribucion.meta_ad_title || canonico?.nombre || "Anuncio sin nombre",
    publicacion_id: atribucion.meta_ad_post_id || canonico?.publicacion_id || "",
    contenido_url: atribucion.meta_ad_video_url || canonico?.contenido_url || "",
    campana_id: atribucion.meta_ad_campaign_id || canonico?.campana_id || "",
    campana_nombre: atribucion.meta_ad_campaign_name || canonico?.campana_nombre || "",
    conjunto_id: atribucion.meta_ad_adset_id || canonico?.conjunto_id || "",
    conjunto_nombre: atribucion.meta_ad_adset_name || canonico?.conjunto_nombre || "",
    cuenta_publicitaria_id: atribucion.meta_ad_account_id || canonico?.cuenta_publicitaria_id || "",
    cuenta_publicitaria_nombre: atribucion.meta_ad_account_name || canonico?.cuenta_publicitaria_nombre || "",
    modificado_por: actor,
    fecha_modificacion: fecha,
  };
  if (canonico) return entidad.update(canonico.id, datos);
  return entidad.create({
    ...datos,
    estado_asociacion: "PENDIENTE",
    tenant_id: tenantId,
    empresa_id: membership.empresa_id || "",
    sede_id: membership.sede_id || "",
    creado_por: actor,
    fecha_creacion: fecha,
  });
}

async function asegurarRegistroLead(base44, { tenantId, membership, workspace, conversacionId, apiKey, actor, zonaHoraria }) {
  const resolucion = await resolverConversacion({
    db: base44.asServiceRole.entities,
    apiKey,
    workspace,
    tenantId,
    conversationId: conversacionId,
  });
  if (resolucion.error) return { error: "La conversación no pertenece al perfil de Zernio de este tenant." };
  const conversacion = resolucion.conversacion;
  await sincronizarResumenConversacion(base44, { tenantId, membership, workspace, conversacion, actor, zonaHoraria });
  await guardarAtribucionMeta(base44, { tenantId, membership, workspace, conversacion, actor, zonaHoraria });

  // La sincronización del catálogo debe ocurrir al asegurar el lead; antes esta
  // función existía, pero no tenía ningún punto de invocación.
  const anuncioLocal = await sincronizarAnuncioDesdeInbox(base44, {
    tenantId, membership, conversacion, actor, zonaHoraria,
  });
  let asociacionServicio = null;
  if (anuncioLocal?.estado_asociacion === "CONFIRMADA") {
    const asociaciones = await base44.asServiceRole.entities.AnuncioMarketingServicio.filter(
      { tenant_id: tenantId, anuncio_id: anuncioLocal.id, destino_tipo: "SERVICIO" },
      null,
      100,
    );
    asociacionServicio = asociaciones?.[0] || null;
  }

  const entidad = base44.asServiceRole.entities.ZernioConversacion;
  const existentes = await entidad.filter({ tenant_id: tenantId, conversacion_id: conversacionId }, null, 1);
  const seguimientoExistente = existentes?.[0] || null;
  const datosAtribucion = {};
  if (anuncioLocal?.id && seguimientoExistente?.anuncio_marketing_id !== anuncioLocal.id) {
    datosAtribucion.anuncio_marketing_id = anuncioLocal.id;
  }
  // El interés inicial se establece una sola vez desde una asociación confirmada.
  // Nunca se sobrescribe el interés actual que puede haber editado el asesor.
  if (asociacionServicio?.servicio_id && !seguimientoExistente?.servicio_interes_inicial_id) {
    datosAtribucion.servicio_interes_inicial_id = asociacionServicio.servicio_id;
    datosAtribucion.servicio_interes_inicial_nombre = asociacionServicio.servicio_nombre || "";
  }
  if (seguimientoExistente) {
    const seguimiento = Object.keys(datosAtribucion).length
      ? await entidad.update(seguimientoExistente.id, {
          ...datosAtribucion,
          modificado_por: actor,
          fecha_modificacion: fechaHoraRegional(zonaHoraria),
        })
      : seguimientoExistente;
    return { conversacion, seguimiento };
  }

  const fecha = fechaHoraRegional(zonaHoraria);
  const seguimiento = await entidad.create({
    conversacion_id: conversacionId,
    profile_id: workspace.profile_id,
    canal: conversacion.canal,
    cuenta_id: conversacion.cuenta_id,
    contacto_nombre: conversacion.contacto_nombre,
    contacto_avatar: conversacion.contacto_avatar,
    ultimo_mensaje: conversacion.ultimo_mensaje,
    ultima_actividad: conversacion.ultima_actividad,
    estado_seguimiento: "Pendiente",
    asignado_user_id: "",
    asignado_nombre: "",
    origen_lead_tipo: "NO_IDENTIFICADO",
    origen_lead_subtipo: "NO_IDENTIFICADO",
    origen_lead_confirmado: false,
    ...datosAtribucion,
    tenant_id: tenantId,
    empresa_id: membership.empresa_id || "",
    sede_id: membership.sede_id || "",
    creado_por: actor,
    fecha_creacion: fecha,
    modificado_por: actor,
    fecha_modificacion: fecha,
  });
  return { conversacion, seguimiento };
}

async function sincronizarResumenConversacion(base44, { tenantId, membership, workspace, conversacion, actor, zonaHoraria }) {
  if (!conversacion?.id) return null;

  const entidad = base44.asServiceRole.entities.ZernioConversacion;
  const existentes = await entidad.filter(
    { tenant_id: tenantId, conversacion_id: conversacion.id },
    null,
    1,
  );
  const existente = existentes?.[0] || null;
  const fecha = fechaHoraRegional(zonaHoraria);
  const datos = {
    profile_id: workspace.profile_id,
    canal: conversacion.canal,
    cuenta_id: conversacion.cuenta_id,
    modificado_por: actor,
    fecha_modificacion: fecha,
  };

  if (conversacion.contacto_nombre) datos.contacto_nombre = conversacion.contacto_nombre;
  if (conversacion.contacto_avatar) datos.contacto_avatar = conversacion.contacto_avatar;
  if (conversacion.ultimo_mensaje) datos.ultimo_mensaje = conversacion.ultimo_mensaje;
  if (conversacion.ultima_actividad) datos.ultima_actividad = conversacion.ultima_actividad;

  if (existente) {
    const cambios = Object.fromEntries(
      Object.entries(datos).filter(([campo, valor]) => existente[campo] !== valor),
    );
    if (!Object.keys(cambios).length) return existente;
    return entidad.update(existente.id, cambios);
  }

  return entidad.create({
    ...datos,
    conversacion_id: conversacion.id,
    contacto_nombre: conversacion.contacto_nombre || "Contacto",
    contacto_avatar: conversacion.contacto_avatar || "",
    ultimo_mensaje: conversacion.ultimo_mensaje || "",
    ultima_actividad: conversacion.ultima_actividad || "",
    estado_seguimiento: "Pendiente",
    asignado_user_id: "",
    asignado_nombre: "",
    origen_lead_tipo: "NO_IDENTIFICADO",
    origen_lead_subtipo: "NO_IDENTIFICADO",
    origen_lead_confirmado: false,
    tenant_id: tenantId,
    empresa_id: membership.empresa_id || "",
    sede_id: membership.sede_id || "",
    creado_por: actor,
    fecha_creacion: fecha,
  });
}

async function guardarAtribucionMeta(base44, { tenantId, membership, workspace, conversacion, actor, zonaHoraria }) {
  const atribucion = conversacion?.atribucion_meta;
  if (!atribucion || !(atribucion.meta_ad_id || atribucion.meta_ad_title || atribucion.meta_ad_post_id)) {
    return null;
  }

  const servicio = base44.asServiceRole.entities.ZernioConversacion;
  const existentes = await servicio.filter(
    { tenant_id: tenantId, conversacion_id: conversacion.id },
    null,
    1,
  );
  const existente = existentes?.[0] || null;
  const camposTexto = [
    "meta_ad_id", "meta_ad_title", "meta_ad_source", "meta_ad_type", "meta_ad_post_id",
    "meta_ad_video_url", "meta_ad_captured_at", "meta_ad_campaign_id", "meta_ad_campaign_name",
    "meta_ad_adset_id", "meta_ad_adset_name", "meta_ad_account_id", "meta_ad_account_name",
  ];
  const datosAtribucion = {};
  for (const campo of camposTexto) {
    datosAtribucion[campo] = atribucion[campo] || existente?.[campo] || "";
  }
  const synced = atribucion.meta_ad_synced ?? existente?.meta_ad_synced;
  const isExternal = atribucion.meta_ad_is_external ?? existente?.meta_ad_is_external;
  if (typeof synced === "boolean") datosAtribucion.meta_ad_synced = synced;
  if (typeof isExternal === "boolean") datosAtribucion.meta_ad_is_external = isExternal;
  datosAtribucion.meta_ad_attribution_json = atribucion.meta_ad_attribution_json || existente?.meta_ad_attribution_json || "";

  const fecha = fechaHoraRegional(zonaHoraria);
  const auditoria = {
    ...datosAtribucion,
    profile_id: workspace.profile_id,
    canal: conversacion.canal,
    cuenta_id: conversacion.cuenta_id,
    modificado_por: actor,
    fecha_modificacion: fecha,
  };

  if (existente) {
    return servicio.update(existente.id, auditoria);
  }

  return servicio.create({
    ...auditoria,
    conversacion_id: conversacion.id,
    contacto_nombre: conversacion.contacto_nombre,
    contacto_avatar: conversacion.contacto_avatar,
    ultimo_mensaje: conversacion.ultimo_mensaje,
    ultima_actividad: conversacion.ultima_actividad,
    estado_seguimiento: "Pendiente",
    asignado_user_id: "",
    asignado_nombre: "",
    tenant_id: tenantId,
    empresa_id: membership.empresa_id || "",
    sede_id: membership.sede_id || "",
    creado_por: actor,
    fecha_creacion: fecha,
  });
}

export default async function (req) {
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return json({ error: "Autenticación requerida" }, 401);

    let memberships = await base44.asServiceRole.entities.UsuarioTenant.filter({
      user_id: user.id,
    }, undefined, 100);
    if ((!memberships || memberships.length === 0) && user.email) {
      memberships = await base44.asServiceRole.entities.UsuarioTenant.filter({ email: user.email }, undefined, 100);
    }
    const activeMemberships = (memberships || []).filter((item) => item.activo !== false);
    if (activeMemberships.length !== 1) {
      return json({
        error: activeMemberships.length > 1
          ? "El usuario tiene más de una membresía activa. El acceso se bloqueó por seguridad."
          : "El usuario no tiene una membresía activa con tenant asignado.",
      }, activeMemberships.length > 1 ? 409 : 403);
    }
    const membership = activeMemberships[0];
    if (!membership.tenant_id) {
      return json({ error: "La membresía no tiene un tenant asignado." }, 403);
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");

    // Los privilegios proceden de UsuarioTenant + roles asignados. Ningún rol
    // administrativo concede por sí mismo el acceso a la mensajería: el permiso
    // específico se valida siempre en backend.
    const esAdmin = ALLOWED_ROLES.includes(membership.rol);
    const esSuperAdminTenant = membership.rol === "superadmin";
    const permisos = esSuperAdminTenant ? ["*"] : await permisosDeUsuario(base44, user);
    // Mensajería y leads exigen el permiso específico; el catálogo admite además
    // su propio permiso. Ningún rol administrativo sustituye estos permisos.
    const accionMensajeria = action.startsWith("inbox.") || action.startsWith("lead.");
    const accionCatalogo = action === "ads.catalog.list";
    if (accionMensajeria && !permisos.includes(PERMISO_MENSAJERIA) && !permisos.includes("*")) {
      return json({
        error: "Tu perfil no tiene el permiso de mensajería (marketing:mensajeria).",
        code: "MESSAGING_PERMISSION_REQUIRED",
      }, 403);
    }
    if (accionCatalogo && !permisos.includes(PERMISO_MENSAJERIA) && !permisos.includes("marketing:anuncios")) {
      return json({
        error: "Tu perfil no tiene permiso para consultar el catálogo de anuncios.",
        code: "CATALOG_PERMISSION_REQUIRED",
      }, 403);
    }
    if (!accionMensajeria && !accionCatalogo && !esAdmin) {
      return json({ error: "No tienes permisos de administración para gestionar Marketing." }, 403);
    }

    const apiKey = secrets.get("ZERNIO_API_KEY");
    if (!apiKey) {
      return json({
        configured: false,
        error: "Falta configurar el secreto ZERNIO_API_KEY.",
        setupRequired: true,
      }, 424);
    }

    const configRegional = await cargarContexto(base44);
    const zonaHoraria = configRegional?.zona_horaria || "America/Bogota";
    const tenantId = membership.tenant_id;
    const service = base44.asServiceRole.entities.ZernioWorkspace;
    // Relación inequívoca tenant → workspace. Nunca se elige un perfil arbitrario.
    const resolucionWorkspace = await resolverWorkspaceTenant(base44.asServiceRole.entities, tenantId);
    if (resolucionWorkspace.error === "WORKSPACE_AMBIGUOUS") {
      return json({
        error: "Este tenant tiene más de un perfil de Zernio activo. La operación se bloqueó para no mezclar conversaciones; deja un único perfil activo.",
        code: "WORKSPACE_AMBIGUOUS",
      }, 409);
    }
    let workspace = resolucionWorkspace.workspace || null;

    if (action === "inbox.contact_avatar_diag") {
      if (!esAdmin) return json({ error: "Diagnóstico reservado a administradores." }, 403);
      const TARGET_TENANT = "69cfb3cd04d115e0f255f6a2";
      const TARGET_PROFILE = "6ae5156621eb1b7583509b0d";
      const TARGET_CONTACT = "6afcc779766e6d5dcfd1ab21";
      if (tenantId !== TARGET_TENANT || workspace?.profile_id !== TARGET_PROFILE) {
        return json({ read_only: true, verified: false, code: "SCOPE_MISMATCH", mutations: 0 }, 403);
      }
      const data = await zernioRequest(
        `/v1/contacts/${encodeURIComponent(TARGET_CONTACT)}`,
        apiKey,
      );
      const root = data && typeof data === "object" ? data : {};
      const candidates = [];
      const seen = new Set();
      const visit = (value, path = "", depth = 0) => {
        if (!value || typeof value !== "object" || depth > 4 || seen.has(value)) return;
        seen.add(value);
        for (const [key, child] of Object.entries(value)) {
          const nextPath = path ? `${path}.${key}` : key;
          if (typeof child === "string" && /(avatar|picture|photo|image|profile)/i.test(key)) {
            candidates.push({
              path: nextPath,
              is_https: child.trim().toLowerCase().startsWith("https://"),
              length: child.length,
              url: child.trim().toLowerCase().startsWith("https://") ? child.trim().slice(0, 2000) : "",
            });
          } else if (child && typeof child === "object") visit(child, nextPath, depth + 1);
        }
      };
      visit(root);
      return json({
        read_only: true,
        verified: true,
        endpoint: "GET /v1/contacts/{contactId}",
        contact_id: TARGET_CONTACT,
        response_root_keys: Object.keys(root).sort(),
        candidate_count: candidates.length,
        candidates,
        mutations: 0,
      });
    }

    const datosCuentas = async () => cuentasDelPerfil(apiKey, workspace.profile_id);

    if (action === "initialize") {
      if (!workspace) {
        const profileName = String(body.profileName || `SmartClinik - ${tenantId}`).slice(0, 100);
        const created = await zernioRequest("/v1/profiles", apiKey, {
          method: "POST",
          body: JSON.stringify({ name: profileName }),
        });
        const profile = created.profile || created.data?.profile || created;
        const profileId = profile._id || profile.id || profile.profileId;
        if (!profileId) return json({ error: "Zernio no devolvió un identificador de perfil reconocible." }, 502);
        const fecha = fechaHoraRegional(zonaHoraria);
        workspace = await service.create({
          tenant_id: tenantId,
          empresa_id: membership.empresa_id || "",
          sede_id: membership.sede_id || "",
          profile_id: profileId,
          profile_name: profile.name || profileName,
          estado: "activo",
          fecha_conexion: new Date().toISOString(),
          plataformas_conectadas: [],
          creado_por: user.email || user.id,
          fecha_creacion: fecha,
          modificado_por: user.email || user.id,
          fecha_modificacion: fecha,
        });
      }
      const [cuentas, conversaciones] = await Promise.all([
        datosCuentas(),
        zernioRequest(`/v1/inbox/conversations?profileId=${encodeURIComponent(workspace.profile_id)}&limit=50`, apiKey)
          .catch(() => ({ conversations: [] })),
      ]);
      const conectadas = [...new Set(cuentas.map((a) => a.platform).filter(Boolean))];
      await service.update(workspace.id, {
        plataformas_conectadas: conectadas,
        ultima_sincronizacion: new Date().toISOString(),
        modificado_por: user.email || user.id,
        fecha_modificacion: fechaHoraRegional(zonaHoraria),
      });
      return json({
        configured: true,
        workspace: { ...workspace, plataformas_conectadas: conectadas },
        accounts: cuentas,
        conversations: conversaciones,
        zona_horaria: zonaHoraria,
      });
    }

    if (!workspace) {
      return json({ error: "El perfil de Zernio todavía no está inicializado. Ejecuta initialize." }, 409);
    }

    if (action === "inbox.auditIndex") {
      // Auditoría global estrictamente de solo lectura: inventario remoto activo/archivado
      // contra el índice local del tenant. Nunca crea, actualiza ni elimina registros.
      if (!esAdmin) return json({ error: "Auditoría reservada a administradores." }, 403);
      const TARGET_TENANT = "69cfb3cd04d115e0f255f6a2";
      const TARGET_PROFILE = "6ae5156621eb1b7583509b0d";
      if (tenantId !== TARGET_TENANT || workspace.profile_id !== TARGET_PROFILE) {
        return json({ read_only: true, complete: false, code: "SCOPE_MISMATCH", mutations: 0 }, 403);
      }

      let cuentas = [];
      try {
        cuentas = await cuentasDelPerfil(apiKey, workspace.profile_id);
      } catch (error) {
        return json({
          read_only: true, complete: false, code: "ZERNIO_ACCOUNT_QUERY_FAILED",
          profile_id: workspace.profile_id,
          provider_status: Number(error?.status) || null,
          provider_error: String(error?.message || "ACCOUNT_QUERY_FAILED").slice(0, 180),
          mutations: 0,
        });
      }
      const cuentasMap = new Map(cuentas.map((c) => [c.id, c]));
      const profileMismatches = cuentas.filter((c) => c.profile_id !== workspace.profile_id);
      const missingPlatforms = cuentas.filter((c) => !c.platform);
      const platformCounts = {};
      for (const account of cuentas) {
        const platform = String(account.platform || "(vacía)");
        platformCounts[platform] = (platformCounts[platform] || 0) + 1;
      }
      if (!cuentas.length || profileMismatches.length || missingPlatforms.length) {
        return json({
          read_only: true, complete: false, code: "ACCOUNT_SCOPE_INVALID",
          profile_id: workspace.profile_id,
          account_count: cuentas.length,
          profile_mismatch_count: profileMismatches.length,
          profile_mismatch_ids: profileMismatches.map((c) => c.id).slice(0, 20),
          reported_profile_ids: [...new Set(profileMismatches.map((c) => c.profile_id))].slice(0, 10),
          missing_platform_count: missingPlatforms.length,
          platform_counts: platformCounts,
          mutations: 0,
        });
      }

      const remote = [];
      const remoteErrors = [];
      const statusResults = [];
      const MAX_PAGES_PER_STATUS = 1000;
      const PAGE_SIZE = 100;

      for (const status of ["active", "archived"]) {
        let cursor = "";
        let pages = 0;
        let hasMore = false;        const cursors = new Set();
        let statusError = "";
        let rowsStatus = 0;

        while (pages < MAX_PAGES_PER_STATUS) {
          const params = new URLSearchParams({
            profileId: workspace.profile_id,
            limit: String(PAGE_SIZE),
            sortOrder: "desc",
            status,
          });
          if (cursor) params.set("cursor", cursor);

          let data;
          try {
            data = await zernioRequest(`/v1/inbox/conversations?${params.toString()}`, apiKey);
          } catch (error) {
            statusError = String(error?.message || "ZERNIO_LIST_QUERY_FAILED").slice(0, 180);
            break;
          }

          const pageRows = getRows(data, "conversations");
          if (!Array.isArray(pageRows) || typeof data?.pagination?.hasMore !== "boolean") {
            statusError = "UNEXPECTED_CONVERSATIONS_RESPONSE";
            break;
          }

          pages++;
          rowsStatus += pageRows.length;
          for (const item of pageRows) {
            const accountId = String(item?.accountId || item?.account_id || item?.account?.id || "");
            const account = cuentasMap.get(accountId);
            const platform = String(item?.platform || "").toLowerCase();
            if (!accountId || !account || account.platform !== platform) {
              remoteErrors.push({
                status,
                reason: !accountId ? "REMOTE_ACCOUNT_MISSING" : !account ? "REMOTE_ACCOUNT_OUT_OF_PROFILE" : "REMOTE_PLATFORM_ACCOUNT_MISMATCH",
                remote_id: String(item?._id || item?.id || item?.conversationId || ""),
                account_id: accountId,
                platform,
              });
              continue;
            }

            const remoteId = String(item?._id || item?.id || item?.conversationId || "");
            const platformId = String(item?.platformConversationId || item?.platform_conversation_id || "");
            const participantId = String(item?.participantId || item?.participant_id || item?.contactId || item?.contact_id || "");
            const phone = String(item?.phoneNumber || item?.phone_number || item?.whatsappNumber || item?.whatsapp_number || "");
            // Instagram y WhatsApp: Zernio puede omitir platformConversationId.
            // En ambos canales, remoteId puede corresponder a conversacion_id local.
            // WhatsApp conserva participantId/teléfono como candidatos secundarios.
            // La conciliación confirma coincidencia únicamente con la clave compuesta
            // cuenta + canal + ID; nunca se compara por ID aislado.
            const matchKeys = platform === "instagram"
              ? [platformId, remoteId]
              : platform === "whatsapp"
                ? [platformId, remoteId, participantId, phone]
                : [];

            remote.push({
              status,
              remote_id: remoteId,
              platform_conversation_id: platformId,
              participant_id: participantId,
              phone,
              account_id: accountId,
              platform,
              match_keys: [...new Set(matchKeys.filter(Boolean))],
            });
          }

          hasMore = data.pagination.hasMore;
          if (!hasMore) break;
          const next = String(data?.pagination?.nextCursor || "");
          if (!next || next === cursor || cursors.has(next)) {
            statusError = !next ? "NEXT_CURSOR_MISSING" : "CURSOR_STALLED_OR_REPEATED";
            break;
          }
          cursors.add(next);
          cursor = next;
        }

        if (pages >= MAX_PAGES_PER_STATUS && hasMore && !statusError) statusError = "SAFETY_PAGE_LIMIT_REACHED";
        statusResults.push({
          status,
          pages_scanned: pages,
          conversations_returned: rowsStatus,
          has_more: hasMore,
          complete: !statusError && !hasMore,
          error: statusError || null,
        });
      }

      // Carga local paginada, siempre limitada al tenant y al perfil resuelto.
      const local = [];
      const localErrors = [];
      const LOCAL_PAGE_SIZE = 500;
      let localCursor = "";
      let localPages = 0;
      let localHasMore = false;
      const localCursors = new Set();
      while (localPages < 100) {
        let result;
        try {
          result = await base44.asServiceRole.entities.ZernioConversacion.filter(
            { tenant_id: tenantId, profile_id: workspace.profile_id },
            { sort: "conversacion_id", limit: LOCAL_PAGE_SIZE, ...(localCursor ? { cursor: localCursor } : {}) },
          );
        } catch (error) {
          localErrors.push(String(error?.message || "LOCAL_INDEX_QUERY_FAILED").slice(0, 180));
          break;
        }
        const pageRows = Array.isArray(result) ? result : (Array.isArray(result?.items) ? result.items : []);
        local.push(...pageRows);
        localPages++;
        localHasMore = Array.isArray(result) ? pageRows.length === LOCAL_PAGE_SIZE : Boolean(result?.has_more ?? result?.hasMore);
        if (Array.isArray(result) && pageRows.length === LOCAL_PAGE_SIZE) {
          localErrors.push("LOCAL_PAGINATION_METADATA_UNAVAILABLE_AT_PAGE_LIMIT");
          break;
        }
        if (!localHasMore) break;
        const next = String(result?.next_cursor || result?.nextCursor || "");
        if (!next || next === localCursor || localCursors.has(next)) {
          localErrors.push(!next ? "LOCAL_NEXT_CURSOR_MISSING" : "LOCAL_CURSOR_STALLED_OR_REPEATED");
          break;
        }
        localCursors.add(next);
        localCursor = next;
      }
      if (localPages >= 100 && localHasMore) localErrors.push("LOCAL_SAFETY_PAGE_LIMIT_REACHED");

      const keyOf = (accountId, platform, id) => `${accountId}|${platform}|${id}`;
      const localMap = new Map();
      const localDuplicates = [];
      const localMissingIdentity = [];
      for (const item of local) {
        const accountId = String(item?.cuenta_id || "");
        const platform = String(item?.canal || "").toLowerCase();
        const id = String(item?.conversacion_id || "");
        if (!accountId || !platform || !id) {
          localMissingIdentity.push({ record_id: String(item?.id || ""), account_id: accountId, platform, conversation_id: id });
          continue;
        }
        const key = keyOf(accountId, platform, id);
        if (localMap.has(key)) localDuplicates.push({ key, record_ids: [String(localMap.get(key)?.id || ""), String(item?.id || "")] });
        else localMap.set(key, item);
      }

      const remoteMap = new Map();
      const remoteDuplicates = [];
      const remoteUnmatchable = [];
      const remoteMatchedLocalKeys = new Set();
      const remoteKeyCoverage = {};
      for (const item of remote) {
        const keys = item.match_keys || [];
        const canonical = keys.map((id) => keyOf(item.account_id, item.platform, id));
        const primaryKey = canonical[0] || "";
        if (!primaryKey) {
          remoteUnmatchable.push({
            status: item.status, remote_id: item.remote_id, account_id: item.account_id, platform: item.platform,
            reason: "NO_SUPPORTED_LOCAL_IDENTITY",
          });
          continue;
        }
        remoteKeyCoverage[item.platform] = remoteKeyCoverage[item.platform] || { conversations: 0, matched: 0, unmatched: 0 };
        remoteKeyCoverage[item.platform].conversations++;
        const previous = remoteMap.get(primaryKey);
        if (previous) remoteDuplicates.push({ key: primaryKey, remote_ids: [previous.remote_id, item.remote_id] });
        else remoteMap.set(primaryKey, item);

        const matchingLocal = canonical.find((key) => localMap.has(key));
        if (matchingLocal) {
          remoteMatchedLocalKeys.add(matchingLocal);
          remoteKeyCoverage[item.platform].matched++;
        } else {
          remoteKeyCoverage[item.platform].unmatched++;
        }
      }

      const remoteMissingLocal = [];
      for (const [key, item] of remoteMap.entries()) {
        const hasLocalMatch = (item.match_keys || []).some((id) =>
          localMap.has(keyOf(item.account_id, item.platform, id))
        );
        if (!hasLocalMatch) {
          remoteMissingLocal.push({
            status: item.status, remote_id: item.remote_id, platform_conversation_id: item.platform_conversation_id,
            participant_id: item.participant_id, account_id: item.account_id, platform: item.platform,
            candidate_local_keys: item.match_keys,
          });
        }
      }

      const localAbsentRemote = [];
      const remoteKeysByAccountPlatform = new Map();
      for (const account of cuentas) {
        const group = `${account.id}|${account.platform}`;
        remoteKeysByAccountPlatform.set(group, new Set());
      }
      for (const item of remote) {
        const group = `${item.account_id}|${item.platform}`;
        if (!remoteKeysByAccountPlatform.has(group)) remoteKeysByAccountPlatform.set(group, new Set());
        for (const id of item.match_keys || []) remoteKeysByAccountPlatform.get(group).add(id);
      }
      for (const [key, item] of localMap.entries()) {
        const group = `${item.cuenta_id}|${String(item.canal || "").toLowerCase()}`;
        const remoteKeys = remoteKeysByAccountPlatform.get(group);
        if (remoteKeys && !remoteKeys.has(String(item.conversacion_id))) {
          localAbsentRemote.push({
            record_id: String(item.id || ""), conversation_id: String(item.conversacion_id),
            account_id: String(item.cuenta_id), platform: String(item.canal || "").toLowerCase(),
          });
        }
      }

      const remoteUnique = remoteMap.size;
      const remotePagesComplete = statusResults.length === 2 && statusResults.every((s) => s.complete);
      const localPagesComplete = localErrors.length === 0 && !localHasMore;
      const complete = remotePagesComplete && localPagesComplete && remoteErrors.length === 0;
      return json({
        read_only: true,
        complete,
        mutations: 0,
        comparator_version: "IG_WA_REMOTE_ID_FALLBACK_2026-11-27_v3",
        remote_identity_samples: remote
          .filter((item) => item.platform === "instagram")
          .slice(0, 10)
          .map((item) => ({
            platform: item.platform,
            remote_id: item.remote_id,
            platform_conversation_id: item.platform_conversation_id,
            match_keys: item.match_keys,
          })),
        whatsapp_identity_samples: remote
          .filter((item) => item.platform === "whatsapp")
          .slice(0, 10)
          .map((item) => ({
            platform: item.platform,
            remote_id: item.remote_id,
            platform_conversation_id: item.platform_conversation_id,
            participant_id: item.participant_id,
            match_keys: item.match_keys,
          })),
        scope: { tenant_id: tenantId, profile_id: workspace.profile_id, account_count: cuentas.length },
        remote: {
          statuses: statusResults,
          returned_total: remote.length,
          unique_by_primary_key: remoteUnique,
          duplicates: remoteDuplicates.length,
          duplicate_samples: remoteDuplicates.slice(0, 50),
          unmatchable: remoteUnmatchable.length,
          unmatchable_samples: remoteUnmatchable.slice(0, 50),
          account_platform_errors: remoteErrors.length,
          account_platform_error_samples: remoteErrors.slice(0, 50),
          key_coverage_by_platform: remoteKeyCoverage,
        },
        local: {
          pages_scanned: localPages,
          returned_total: local.length,
          unique_by_account_platform_id: localMap.size,
          duplicate_keys: localDuplicates.length,
          duplicate_samples: localDuplicates.slice(0, 50),
          missing_identity: localMissingIdentity.length,
          missing_identity_samples: localMissingIdentity.slice(0, 50),
          errors: localErrors,
        },
        reconciliation: {
          matched: remoteMatchedLocalKeys.size,
          remote_missing_local: remoteMissingLocal.length,
          remote_missing_local_samples: remoteMissingLocal.slice(0, 100),
          local_absent_remote: localAbsentRemote.length,
          local_absent_remote_samples: localAbsentRemote.slice(0, 100),
        },
        remote_errors: remoteErrors,
        generated_at: new Date().toISOString(),
      });
    }

    if (action === "inbox.juliana.searchMessages") {
      // Diagnóstico excepcional, solo lectura: buscar los dos mensajes exactos de Juliana.
      if (!esAdmin) return json({ error: "Búsqueda reservada a administradores." }, 403);
      const TARGET_TENANT = "69cfb3cd04d115e0f255f6a2";
      const TARGET_PROFILE = "6ae5156621eb1b7583509b0d";
      const TARGET_ACCOUNT = "6ae5176567ed98e5d9937913";
      const TARGET_CONTACT = "6b08218d7460e99287963d64";
      const TARGET_PLATFORM_CONVERSATION = "3749178755248762";
      const TARGET_WEBHOOK_CONVERSATION = "6b08218d7460e99287963d62";
      const TARGET_CONTACT_NAME = "Juliana Heredia";
      const TARGET_MESSAGES = [
        { event_id: "6b086d4970b5c922edff243c", text: "Solo vendes el paquete completo?", event_sent_at: "2026-11-26T17:32:54.285Z" },
        { event_id: "6b086d43b30610439265ae7f", text: "Definir la cintura", event_sent_at: "2026-11-26T17:32:47.625Z" },
      ];
      if (tenantId !== TARGET_TENANT || workspace.profile_id !== TARGET_PROFILE) {
        return json({ read_only: true, code: "SCOPE_MISMATCH", mutations: 0 }, 403);
      }

      const cuentas = await cuentasDelPerfil(apiKey, workspace.profile_id);
      const cuenta = cuentas.find((item) => item.id === TARGET_ACCOUNT && item.platform === "instagram");
      if (!cuenta) {
        return json({ read_only: true, code: "TARGET_ACCOUNT_NOT_IN_PROFILE", mutations: 0 });
      }

      const searches = [];
      const allCandidates = [];
      for (const target of TARGET_MESSAGES) {
        let cursor = "";
        let pagesScanned = 0;
        let hasMore = false;
        let queryError = "";
        let providerMeta = null;
        const matches = [];
        while (pagesScanned < 5) {
          const params = new URLSearchParams({
            query: target.text,
            direction: "incoming",
            platform: "instagram",
            profileId: TARGET_PROFILE,
            accountId: TARGET_ACCOUNT,
            limit: "50",
          });
          if (cursor) params.set("cursor", cursor);
          let response;
          try {
            response = await zernioRequest(`/v1/inbox/conversations/search?${params.toString()}`, apiKey);
          } catch (error) {
            queryError = String(error?.message || "ZERNIO_MESSAGE_SEARCH_FAILED").slice(0, 180);
            break;
          }

          pagesScanned++;
          const rows = getRows(response, "data");
          if (!Array.isArray(rows) || !response?.pagination || typeof response.pagination.hasMore !== "boolean") {
            queryError = "UNEXPECTED_SEARCH_RESPONSE";
            break;
          }
          providerMeta = {
            accounts_queried: Number(response?.meta?.accountsQueried || 0),
            accounts_failed: Number(response?.meta?.accountsFailed || 0),
            failed_accounts: Array.isArray(response?.meta?.failedAccounts)
              ? response.meta.failedAccounts.map((item) => ({
                  account_id: String(item?.accountId || ""),
                  platform: String(item?.platform || ""),
                  code: String(item?.code || ""),
                  error: String(item?.error || "").slice(0, 160),
                }))
              : [],
          };
          if (providerMeta.accounts_failed > 0) queryError = "ZERNIO_ACCOUNT_QUERY_FAILED";

          for (const row of rows) {
            const conversation = row?.conversation || {};
            const conversationId = String(conversation?.id || conversation?._id || conversation?.conversationId || "");
            const accountId = String(conversation?.accountId || conversation?.account_id || conversation?.account?.id || "");
            const messageMatches = Array.isArray(row?.matches) ? row.matches : [];
            const normalizedMatches = messageMatches.map((message) => ({
              id: String(message?.id || message?._id || ""),
              text: String(message?.text || message?.message || ""),
              direction: String(message?.direction || "").toLowerCase(),
              created_at: String(message?.timestamp || message?.createdAt || message?.sentAt || ""),
              exact_text_match: String(message?.text || message?.message || "").trim() === target.text,
            }));
            const candidate = {
              conversation_id: conversationId,
              platform_conversation_id: String(conversation?.platformConversationId || conversation?.platform_conversation_id || ""),
              account_id: accountId,
              platform: String(conversation?.platform || "").toLowerCase(),
              participant_id: String(conversation?.participantId || conversation?.participant_id || ""),
              participant_name: String(conversation?.participantName || conversation?.participant_name || ""),
              status: String(conversation?.status || ""),
              match_count: Number(row?.matchCount || 0),
              messages: normalizedMatches,
              event_id: target.event_id,
              target_text: target.text,
              exact_text_match: normalizedMatches.some((message) => message.exact_text_match),
              exact_incoming_match: normalizedMatches.some((message) => message.exact_text_match && message.direction === "incoming"),
              account_match: accountId === TARGET_ACCOUNT,
              platform_match: String(conversation?.platform || "").toLowerCase() === "instagram",
              conversation_id_matches_platform_id: conversationId === TARGET_PLATFORM_CONVERSATION,
              conversation_id_matches_webhook_id: conversationId === TARGET_WEBHOOK_CONVERSATION,
              participant_name_matches: String(conversation?.participantName || conversation?.participant_name || "").trim().toLowerCase() === TARGET_CONTACT_NAME.toLowerCase(),
              participant_id_matches_local_contact: String(conversation?.participantId || conversation?.participant_id || "") === TARGET_CONTACT,
            };
            if (conversationId && accountId === TARGET_ACCOUNT) {
              matches.push(candidate);
              allCandidates.push(candidate);
            }
          }

          if (queryError) break;
          hasMore = response.pagination.hasMore;
          const next = String(response.pagination.nextCursor || "");
          if (!hasMore || !next) break;
          cursor = next;
        }
        searches.push({
          event_id: target.event_id,
          query: target.text,
          pages_scanned: pagesScanned,
          has_more: hasMore,
          query_error: queryError || null,
          provider_meta: providerMeta,
          candidates_returned: matches.length,
          matches,
        });
      }

      const groupedCandidates = new Map();
      for (const item of allCandidates) {
        const existing = groupedCandidates.get(item.conversation_id);
        if (!existing) {
          groupedCandidates.set(item.conversation_id, {
            ...item,
            matched_event_ids: item.exact_incoming_match ? [item.event_id] : [],
            matched_targets: item.exact_incoming_match ? [item.target_text] : [],
          });
          continue;
        }
        if (item.exact_incoming_match && !existing.matched_event_ids.includes(item.event_id)) {
          existing.matched_event_ids.push(item.event_id);
          existing.matched_targets.push(item.target_text);
        }
        existing.messages = [...existing.messages, ...item.messages];
        existing.exact_text_match = existing.exact_text_match || item.exact_text_match;
        existing.exact_incoming_match = existing.exact_incoming_match || item.exact_incoming_match;
      }
      const uniqueCandidates = [...groupedCandidates.values()];
      const expectedEventIds = TARGET_MESSAGES.map((item) => item.event_id);
      return json({
        read_only: true,
        verified: searches.every((item) => !item.query_error && !item.has_more) &&
          uniqueCandidates.length === 1 &&
          expectedEventIds.every((eventId) => uniqueCandidates[0].matched_event_ids.includes(eventId)) &&
          uniqueCandidates[0].account_match &&
          uniqueCandidates[0].platform_match &&
          uniqueCandidates[0].participant_name_matches &&
          (uniqueCandidates[0].conversation_id_matches_platform_id || uniqueCandidates[0].conversation_id_matches_webhook_id),
        target: {
          tenant_id: TARGET_TENANT,
          profile_id: TARGET_PROFILE,
          account_id: TARGET_ACCOUNT,
          platform_conversation_id: TARGET_PLATFORM_CONVERSATION,
          webhook_conversation_id: TARGET_WEBHOOK_CONVERSATION,
          expected_local_contact_id: TARGET_CONTACT,
          expected_contact_name: TARGET_CONTACT_NAME,
        },
        searches,
        candidates: uniqueCandidates,
        candidate_count: uniqueCandidates.length,
        mutations: 0,
      });
    }

    if (action === "inbox.juliana.verifySearchCandidate") {
      // Segunda etapa diagnóstica, solo lectura: valida detalle e historial del hilo localizado por búsqueda exacta.
      if (!esAdmin) return json({ error: "Verificación reservada a administradores." }, 403);
      const TARGET_TENANT = "69cfb3cd04d115e0f255f6a2";
      const TARGET_PROFILE = "6ae5156621eb1b7583509b0d";
      const TARGET_ACCOUNT = "6ae5176567ed98e5d9937913";
      const TARGET_CONVERSATION = "3749178755248762";
      const TARGET_CONTACT = "6b08218d7460e99287963d64";
      const TARGET_NAME = "Juliana Heredia";
      const TARGET_EVENTS = [
        { id: "6b086d4970b5c922edff243c", text: "Solo vendes el paquete completo?" },
        { id: "6b086d43b30610439265ae7f", text: "Definir la cintura" },
      ];
      if (tenantId !== TARGET_TENANT || workspace.profile_id !== TARGET_PROFILE) {
        return json({ read_only: true, verified: false, code: "SCOPE_MISMATCH", mutations: 0 }, 403);
      }
      const accounts = await cuentasDelPerfil(apiKey, workspace.profile_id);
      if (!accounts.some((item) => item.id === TARGET_ACCOUNT && item.platform === "instagram")) {
        return json({ read_only: true, verified: false, code: "TARGET_ACCOUNT_NOT_IN_PROFILE", mutations: 0 });
      }

      const eventEntity = base44.asServiceRole.entities.ZernioWebhookEvent;
      const events = [];
      for (const target of TARGET_EVENTS) {
        const rows = await eventEntity.filter({ tenant_id: TARGET_TENANT, id: target.id }, undefined, 2);
        if (!Array.isArray(rows) || rows.length !== 1) {
          return json({ read_only: true, verified: false, code: "EVENT_NOT_UNIQUE_IN_TENANT", event_id: target.id, mutations: 0 });
        }
        const event = rows[0];
        const valid = event.tenant_id === TARGET_TENANT &&
          event.profile_id === TARGET_PROFILE &&
          event.account_id === TARGET_ACCOUNT &&
          event.canal === "instagram" &&
          event.event_type === "message.received" &&
          event.conversation_id === "6b08218d7460e99287963d62" &&
          event.platform_conversation_id === TARGET_CONVERSATION &&
          event.contact_id === TARGET_CONTACT &&
          event.processing_status === "FAILED" &&
          event.last_error_code === "CONVERSATION_NOT_INDEXED" &&
          event.mensaje_remitente === TARGET_NAME &&
          event.mensaje_texto === target.text &&
          event.mensaje_direccion === "incoming" &&
          Boolean(event.platform_message_id) &&
          Boolean(event.zernio_message_id);
        if (!valid) {
          return json({ read_only: true, verified: false, code: "EVENT_IDENTITY_OR_STATUS_MISMATCH", event_id: target.id, mutations: 0 });
        }
        events.push(event);
      }

      const detailPath = `/v1/inbox/conversations/${encodeURIComponent(TARGET_CONVERSATION)}?accountId=${encodeURIComponent(TARGET_ACCOUNT)}`;
      const detailData = await zernioRequest(detailPath, apiKey);
      const conversation = detailData?.conversation || detailData?.data?.conversation || detailData?.data || detailData;
      const remoteId = String(conversation?._id || conversation?.id || conversation?.conversationId || "");
      const remoteAccount = String(conversation?.accountId || conversation?.account_id || conversation?.account?.id || "");
      const remotePlatform = String(conversation?.platform || "").toLowerCase();
      const remotePlatformConversation = String(conversation?.platformConversationId || conversation?.platform_conversation_id || "");
      const remoteContact = String(conversation?.contactId || conversation?.contact_id || conversation?.contact?.id || "");
      const remoteName = String(conversation?.participantName || conversation?.participant_name || conversation?.contact?.name || conversation?.participant?.name || "");
      const detailChecks = {        conversation_id_match: remoteId === TARGET_CONVERSATION,
        account_match: remoteAccount === TARGET_ACCOUNT,
        platform_match: remotePlatform === "instagram",
        platform_conversation_match: !remotePlatformConversation || remotePlatformConversation === TARGET_CONVERSATION,
        contact_id_match: remoteContact ? remoteContact === TARGET_CONTACT : null,
        participant_name_match: remoteName.trim().toLowerCase() === TARGET_NAME.toLowerCase(),
      };

      const params = new URLSearchParams({ accountId: TARGET_ACCOUNT, limit: "100", sortOrder: "asc" });
      const messagesData = await zernioRequest(
        `/v1/inbox/conversations/${encodeURIComponent(TARGET_CONVERSATION)}/messages?${params.toString()}`,
        apiKey,
      );
      const remoteMessages = getRows(messagesData, "messages");
      const messageChecks = events.map((event) => {
        const remote = remoteMessages.find((message) => {
          const remoteId = String(message?.id || message?._id || "");
          const remotePlatformId = String(message?.platformMessageId || message?.platform_message_id || "");
          return remoteId === String(event.zernio_message_id) ||
            remoteId === String(event.platform_message_id) ||
            remotePlatformId === String(event.platform_message_id);
        });
        const text = remote ? String(remote.text ?? remote.message ?? "") : "";
        const direction = String(remote?.direction || "").toLowerCase();
        return {
          event_id: event.id,
          found: Boolean(remote),
          zernio_message_id_match: Boolean(remote && String(remote?.id || remote?._id || "") === String(event.zernio_message_id)),
          platform_message_id_match: Boolean(remote && (
            String(remote?.platformMessageId || remote?.platform_message_id || "") === String(event.platform_message_id) ||
            String(remote?.id || remote?._id || "") === String(event.platform_message_id)
          )),
          text_match: text === String(event.mensaje_texto || ""),
          direction_match: direction === "incoming",
          remote_message_id: String(remote?.id || remote?._id || ""),
          remote_platform_message_id: String(remote?.platformMessageId || remote?.platform_message_id || ""),
          remote_created_at: String(remote?.sentAt || remote?.createdAt || remote?.timestamp || "").slice(0, 60),
        };
      });
      const hasMore = Boolean(messagesData?.pagination?.hasMore);
      const verified = detailChecks.conversation_id_match &&
        detailChecks.account_match &&
        detailChecks.platform_match &&
        detailChecks.platform_conversation_match &&
        detailChecks.participant_name_match &&
        messageChecks.length === 2 &&
        messageChecks.every((item) => item.found && item.platform_message_id_match && item.text_match && item.direction_match) &&
        !hasMore;
      return json({
        read_only: true,
        verified,
        scope: { tenant_id: TARGET_TENANT, profile_id: TARGET_PROFILE, account_id: TARGET_ACCOUNT, conversation_id: TARGET_CONVERSATION, local_contact_id: TARGET_CONTACT },
        conversation_detail: { found: Boolean(remoteId), remote_id: remoteId, account_id: remoteAccount, platform: remotePlatform, platform_conversation_id: remotePlatformConversation, contact_id: remoteContact, participant_name: remoteName, checks: detailChecks },
        messages: { returned: remoteMessages.length, has_more: hasMore, checks: messageChecks },
        mutations: 0,
      });
    }

    if (action === "inbox.juliana.recover") {
      // Recuperación manual y acotada: solo los dos eventos de Juliana ya verificados.
      if (!esAdmin) return json({ error: "Recuperación reservada a administradores." }, 403);
      const TARGET_TENANT = "69cfb3cd04d115e0f255f6a2";
      const TARGET_PROFILE = "6ae5156621eb1b7583509b0d";
      const TARGET_ACCOUNT = "6ae5176567ed98e5d9937913";
      const TARGET_PLATFORM_CONVERSATION = "3749178755248762";
      const TARGET_WEBHOOK_CONVERSATION = "6b08218d7460e99287963d62";
      const TARGET_CONTACT = "6b08218d7460e99287963d64";
      const TARGET_NAME = "Juliana Heredia";
      const TARGET_EVENTS = [
        { id: "6b086d4970b5c922edff243c", text: "Solo vendes el paquete completo?" },
        { id: "6b086d43b30610439265ae7f", text: "Definir la cintura" },
      ];
      if (tenantId !== TARGET_TENANT || workspace.profile_id !== TARGET_PROFILE) {
        return json({ success: false, code: "SCOPE_MISMATCH", mutations: 0 }, 403);
      }

      const accounts = await cuentasDelPerfil(apiKey, workspace.profile_id);
      if (!accounts.some((item) => item.id === TARGET_ACCOUNT && item.platform === "instagram")) {
        return json({ success: false, code: "TARGET_ACCOUNT_NOT_IN_PROFILE", mutations: 0 }, 409);
      }

      const eventEntity = base44.asServiceRole.entities.ZernioWebhookEvent;
      const events = [];
      for (const target of TARGET_EVENTS) {
        const rows = await eventEntity.filter({ tenant_id: TARGET_TENANT, id: target.id }, undefined, 2);
        if (!Array.isArray(rows) || rows.length !== 1) {
          return json({ success: false, code: "EVENT_NOT_UNIQUE_IN_TENANT", event_id: target.id, mutations: 0 }, 409);
        }
        const event = rows[0];
        const valid = event.tenant_id === TARGET_TENANT &&
          event.profile_id === TARGET_PROFILE &&
          event.account_id === TARGET_ACCOUNT &&
          event.canal === "instagram" &&
          event.event_type === "message.received" &&
          event.conversation_id === TARGET_WEBHOOK_CONVERSATION &&
          event.platform_conversation_id === TARGET_PLATFORM_CONVERSATION &&
          event.contact_id === TARGET_CONTACT &&
          event.processing_status === "FAILED" &&
          event.last_error_code === "CONVERSATION_NOT_INDEXED" &&
          event.mensaje_remitente === TARGET_NAME &&
          event.mensaje_texto === target.text &&
          event.mensaje_direccion === "incoming" &&
          Boolean(event.platform_message_id) &&
          Boolean(event.zernio_message_id) &&
          Boolean(event.mensaje_enviado_en);
        if (!valid) {
          return json({ success: false, code: "EVENT_IDENTITY_OR_STATUS_MISMATCH", event_id: target.id, mutations: 0 }, 409);
        }
        events.push(event);
      }

      // Revalidación remota completa antes de cualquier escritura.
      const detailData = await zernioRequest(
        `/v1/inbox/conversations/${encodeURIComponent(TARGET_PLATFORM_CONVERSATION)}?accountId=${encodeURIComponent(TARGET_ACCOUNT)}`,
        apiKey,
      );
      const conversation = detailData?.conversation || detailData?.data?.conversation || detailData?.data || detailData;
      const remoteId = String(conversation?._id || conversation?.id || conversation?.conversationId || "");
      const remoteAccount = String(conversation?.accountId || conversation?.account_id || conversation?.account?.id || "");
      const remotePlatform = String(conversation?.platform || "").toLowerCase();
      const remotePlatformId = String(conversation?.platformConversationId || conversation?.platform_conversation_id || "");
      const remoteName = String(conversation?.participantName || conversation?.participant_name || conversation?.contact?.name || conversation?.participant?.name || "");
      const detailValid = remoteId === TARGET_PLATFORM_CONVERSATION &&
        remoteAccount === TARGET_ACCOUNT &&
        remotePlatform === "instagram" &&
        (!remotePlatformId || remotePlatformId === TARGET_PLATFORM_CONVERSATION) &&
        remoteName.trim().toLowerCase() === TARGET_NAME.toLowerCase();
      if (!detailValid) {
        return json({ success: false, code: "REMOTE_CONVERSATION_VALIDATION_FAILED", mutations: 0 }, 409);
      }

      const params = new URLSearchParams({ accountId: TARGET_ACCOUNT, limit: "100", sortOrder: "asc" });
      const messagesData = await zernioRequest(
        `/v1/inbox/conversations/${encodeURIComponent(TARGET_PLATFORM_CONVERSATION)}/messages?${params.toString()}`,
        apiKey,
      );
      const remoteMessages = getRows(messagesData, "messages");
      const messageChecks = events.map((event) => {
        const remote = remoteMessages.find((message) => {
          const remoteId = String(message?.id || message?._id || "");
          const remotePlatformId = String(message?.platformMessageId || message?.platform_message_id || "");
          return remoteId === String(event.platform_message_id) ||
            remotePlatformId === String(event.platform_message_id);
        });
        const remoteTime = String(remote?.sentAt || remote?.createdAt || remote?.timestamp || "");
        return {
          event,
          found: Boolean(remote),
          text_match: Boolean(remote && String(remote.text ?? remote.message ?? "") === String(event.mensaje_texto || "")),
          direction_match: String(remote?.direction || "").toLowerCase() === "incoming",
          timestamp_match: Boolean(remoteTime && Date.parse(remoteTime) === Date.parse(event.mensaje_enviado_en)),
        };
      });
      const remoteVerified = messageChecks.length === 2 &&
        messageChecks.every((item) => item.found && item.text_match && item.direction_match && item.timestamp_match) &&
        messagesData?.pagination?.hasMore === false;
      const latestRemoteRaw = [...remoteMessages].sort((a, b) => {
        const ta = Date.parse(String(a?.createdAt || a?.sentAt || a?.timestamp || "")) || 0;
        const tb = Date.parse(String(b?.createdAt || b?.sentAt || b?.timestamp || "")) || 0;
        return ta - tb;
      }).at(-1);
      const latestRemote = latestRemoteRaw ? normalizarMensaje(latestRemoteRaw) : null;
      const latestRemoteTime = String(latestRemote?.fecha || "");
      if (!remoteVerified || !latestRemote || !Number.isFinite(Date.parse(latestRemoteTime))) {
        return json({
          success: false,
          code: "REMOTE_MESSAGE_VALIDATION_FAILED",
          message_checks: messageChecks.map(({ event, ...check }) => ({ event_id: event.id, ...check })),
          mutations: 0,
        }, 409);
      }

      // Crear la fila del índice con el ID de plataforma, que es la clave que usa el Inbox REST.
      const conversationEntity = base44.asServiceRole.entities.ZernioConversacion;
      const indexed = await conversationEntity.filter({
        tenant_id: TARGET_TENANT,
        profile_id: TARGET_PROFILE,
        conversacion_id: TARGET_PLATFORM_CONVERSATION,
      }, undefined, 2);
      if (indexed.length > 1) {
        return json({ success: false, code: "AMBIGUOUS_LOCAL_CONVERSATION", mutations: 0 }, 409);
      }
      let conversationRecord = indexed[0] || null;
      if (conversationRecord && (
        conversationRecord.cuenta_id !== TARGET_ACCOUNT ||
        conversationRecord.canal !== "instagram" ||
        conversationRecord.contacto_nombre !== TARGET_NAME
      )) {
        return json({ success: false, code: "LOCAL_CONVERSATION_SCOPE_MISMATCH", mutations: 0 }, 409);
      }
      let conversationCreated = false;
      if (!conversationRecord) {
        const fecha = fechaHoraRegional(zonaHoraria);
        conversationRecord = await conversationEntity.create({
          conversacion_id: TARGET_PLATFORM_CONVERSATION,
          profile_id: TARGET_PROFILE,
          canal: "instagram",
          cuenta_id: TARGET_ACCOUNT,
          contacto_nombre: TARGET_NAME,
          contacto_avatar: conversation?.participantPicture || "",
          ultimo_mensaje: latestRemote.texto,
          ultima_actividad: latestRemoteTime,
          ultimo_mensaje_id: latestRemote.platformMessageId ||
            events.find((item) => item.platform_message_id === latestRemote.id)?.platform_message_id || "",
          ultimo_mensaje_enviado_en: latestRemoteTime,
          ultimo_mensaje_direccion: latestRemote.propio ? "outgoing" : "incoming",
          estado_seguimiento: "Pendiente",
          asignado_user_id: "",
          asignado_nombre: "",
          origen_lead_tipo: "NO_IDENTIFICADO",
          origen_lead_subtipo: "NO_IDENTIFICADO",
          origen_lead_confirmado: false,
          tenant_id: TARGET_TENANT,
          empresa_id: membership.empresa_id || "",
          sede_id: membership.sede_id || "",
          creado_por: user.email || user.id,
          fecha_creacion: fecha,
          modificado_por: user.email || user.id,
          fecha_modificacion: fecha,
        });
        conversationCreated = true;
      }

      // Procesar cronológicamente: primero el mensaje anterior y luego el más reciente.
      const orderedEvents = [...events].sort((a, b) =>
        Date.parse(a.mensaje_enviado_en) - Date.parse(b.mensaje_enviado_en)
      );
      const results = [];
      for (const event of orderedEvents) {
        const reopened = await eventEntity.updateMany({
          id: event.id,
          tenant_id: TARGET_TENANT,
          profile_id: TARGET_PROFILE,
          account_id: TARGET_ACCOUNT,
          canal: "instagram",
          conversation_id: TARGET_WEBHOOK_CONVERSATION,
          platform_conversation_id: TARGET_PLATFORM_CONVERSATION,
          contact_id: TARGET_CONTACT,
          processing_status: "FAILED",
          last_error_code: "CONVERSATION_NOT_INDEXED",
          mensaje_texto: event.mensaje_texto,
          platform_message_id: event.platform_message_id,
        }, {
          $set: {
            processing_status: "RECEIVED",
            last_error_code: "",
            processing_note: "Recuperación manual autorizada: identidad remota y mensaje exacto revalidados.",
            processing_started_at: "",
            processed_at: "",
            processor_token: "",
            next_attempt_at: "",
            modificado_por: user.email || user.id,
            fecha_modificacion: fechaHoraRegional(zonaHoraria),
          },
        });
        if (Number(reopened?.updated || 0) !== 1) {
          return json({
            success: false,
            code: "EVENT_REOPEN_CONFLICT",
            event_id: event.id,
            events_processed_before_conflict: results.length,
            conversation_created: conversationCreated,
            results,
          }, 409);
        }
        const refreshed = await eventEntity.filter({ id: event.id, tenant_id: TARGET_TENANT }, undefined, 1);
        if (!refreshed?.[0]) {
          return json({ success: false, code: "EVENT_READ_AFTER_REOPEN_FAILED", event_id: event.id, results }, 500);
        }
        const processed = await processZernioEvent(base44.asServiceRole.entities, refreshed[0], { apiKey });
        results.push({
          event_id: event.id,
          status: processed.status,
          reason: processed.reason || "",
          resumen_sincronizado: processed.resumen_sincronizado ?? null,
        });
      }

      const finalEvents = await Promise.all(TARGET_EVENTS.map(async (target) => {
        const rows = await eventEntity.filter({ id: target.id, tenant_id: TARGET_TENANT }, undefined, 1);
        const row = rows?.[0];
        return row ? {
          event_id: row.id,
          processing_status: row.processing_status,
          last_error_code: row.last_error_code || "",
          resumen_sincronizado: Boolean(row.resumen_sincronizado),
          processing_note: row.processing_note || "",
        } : { event_id: target.id, missing: true };
      }));
      const finalConversation = await conversationEntity.filter({
        tenant_id: TARGET_TENANT,
        profile_id: TARGET_PROFILE,
        conversacion_id: TARGET_PLATFORM_CONVERSATION,
      }, undefined, 2);
      return json({
        success: finalEvents.length === 2 && finalEvents.every((item) => item.processing_status === "PROCESSED") &&
          finalConversation.length === 1,
        verified_remote: true,
        conversation_created: conversationCreated,
        conversation_record_id: conversationRecord.id,
        conversation_count: finalConversation.length,
        results,
        final_events: finalEvents,
        events_recovered: finalEvents.filter((item) => item.processing_status === "PROCESSED").length,
        messages_sent: 0,
      });
    }

    if (action === "inbox.juliana.locate") {
      // Diagnóstico excepcional, solo lectura: localizar el hilo por ID de plataforma.
      if (!esAdmin) return json({ error: "Búsqueda reservada a administradores." }, 403);
      const TARGET_TENANT = "69cfb3cd04d115e0f255f6a2";
      const TARGET_PROFILE = "6ae5156621eb1b7583509b0d";
      const TARGET_ACCOUNT = "6ae5176567ed98e5d9937913";
      const TARGET_PLATFORM_CONVERSATION = "3749178755248762";
      const TARGET_CONTACT = "6b08218d7460e99287963d64";
      if (tenantId !== TARGET_TENANT || workspace.profile_id !== TARGET_PROFILE) {
        return json({ read_only: true, found: false, code: "SCOPE_MISMATCH", mutations: 0 }, 403);
      }

      const cuentas = await cuentasDelPerfil(apiKey, workspace.profile_id);
      const cuenta = cuentas.find((item) => item.id === TARGET_ACCOUNT && item.platform === "instagram");
      if (!cuenta) {
        return json({ read_only: true, found: false, code: "TARGET_ACCOUNT_NOT_IN_PROFILE", mutations: 0 });
      }

      const resultadosEstado = [];
      const candidatos = [];
      for (const status of ["active", "archived"]) {
        let cursor = "";
        let pages = 0;
        let hasMore = false;
        let queryError = "";
        for (; pages < 10; pages++) {
          const params = new URLSearchParams({
            profileId: TARGET_PROFILE,
            limit: "100",
            sortOrder: "desc",
            status,
          });
          if (cursor) params.set("cursor", cursor);
          let data;
          try {
            data = await zernioRequest(`/v1/inbox/conversations?${params.toString()}`, apiKey);
          } catch (error) {
            queryError = String(error?.message || "ZERNIO_LIST_QUERY_FAILED").slice(0, 180);
            break;
          }
          const rows = getRows(data, "conversations");
          if (!Array.isArray(rows) || typeof data?.pagination?.hasMore !== "boolean") {
            queryError = "UNEXPECTED_CONVERSATIONS_RESPONSE";
            break;
          }
          for (const item of rows) {
            const itemAccount = String(item?.accountId || item?.account_id || item?.account?.id || "");
            if (itemAccount !== TARGET_ACCOUNT) continue;
            const platformConversationId = String(
              item?.platformConversationId ||
              item?.platform_conversation_id ||
              item?.platformConversation?.id ||
              item?.platform_conversation?.id ||
              "",
            );
            if (platformConversationId === TARGET_PLATFORM_CONVERSATION) {
              candidates.push({
                internal_id: String(item?._id || item?.id || item?.conversationId || ""),
                platform_conversation_id: platformConversationId,
                account_id: itemAccount,
                platform: String(item?.platform || "").toLowerCase(),
                participant_id: String(item?.participantId || item?.participant_id || item?.contactId || item?.contact_id || ""),
                participant_name: String(item?.participantName || item?.participant_name || ""),
                status,
                matched_fields: {
                  platform_conversation_id: true,
                  account_id: itemAccount === TARGET_ACCOUNT,
                  participant_id_matches_local_contact: String(item?.participantId || item?.participant_id || item?.contactId || item?.contact_id || "") === TARGET_CONTACT,
                },
              });
            }
          }
          hasMore = data.pagination.hasMore;
          const next = String(data?.pagination?.nextCursor || "");
          if (!hasMore || !next) break;
          cursor = next;
        }
        resultadosEstado.push({ status, pages_scanned: Math.min(pages + (pages < 10 ? 1 : 0), 10), has_more: hasMore, query_error: queryError || null });
      }

      const unique = [...new Map(candidatos.map((item) => [item.internal_id, item])).values()];
      return json({
        read_only: true,
        found: unique.length > 0,
        verified_unique: unique.length === 1,
        target: {
          tenant_id: TARGET_TENANT,
          profile_id: TARGET_PROFILE,
          account_id: TARGET_ACCOUNT,
          platform_conversation_id: TARGET_PLATFORM_CONVERSATION,
          expected_local_contact_id: TARGET_CONTACT,
        },
        search: resultadosEstado,
        candidates: unique,
        candidate_count: unique.length,
        mutations: 0,
      });
    }

    if (action === "inbox.juliana.verify") {
      // VERIFY excepcional, solo lectura y con alcance cerrado a los dos eventos autorizados.
      if (!esAdmin) return json({ error: "Verificación reservada a administradores." }, 403);
      const TARGET_TENANT = "69cfb3cd04d115e0f255f6a2";
      const TARGET_PROFILE = "6ae5156621eb1b7583509b0d";
      const TARGET_ACCOUNT = "6ae5176567ed98e5d9937913";
      const TARGET_CONVERSATION = "6b08218d7460e99287963d62";
      const TARGET_EVENTS = [
        "6b086d4970b5c922edff243c",
        "6b086d43b30610439265ae7f",
      ];

      if (tenantId !== TARGET_TENANT || workspace.profile_id !== TARGET_PROFILE) {
        return json({ error: "El alcance de esta verificación no corresponde al tenant/perfil CEKC.", code: "SCOPE_MISMATCH" }, 403);
      }

      const cuentas = await cuentasDelPerfil(apiKey, workspace.profile_id);
      const cuenta = cuentas.find((item) => item.id === TARGET_ACCOUNT && item.platform === "instagram");
      if (!cuenta) {
        return json({ read_only: true, verified: false, code: "TARGET_ACCOUNT_NOT_IN_PROFILE", profile_id: workspace.profile_id });
      }

      const entidadEventos = base44.asServiceRole.entities.ZernioWebhookEvent;
      const eventos: any[] = [];
      for (const eventId of TARGET_EVENTS) {
        const filasEvento = await entidadEventos.filter({ tenant_id: TARGET_TENANT, id: eventId }, undefined, 2);
        if (!Array.isArray(filasEvento) || filasEvento.length !== 1) {
          return json({ read_only: true, verified: false, code: "EVENT_NOT_UNIQUE_IN_TENANT", event_id: eventId });
        }
        eventos.push(filasEvento[0]);
      }

      const identidadValida = eventos.every((evento) =>
        evento.tenant_id === TARGET_TENANT &&
        evento.profile_id === TARGET_PROFILE &&
        evento.account_id === TARGET_ACCOUNT &&
        evento.canal === "instagram" &&
        evento.event_type === "message.received" &&
        evento.conversation_id === TARGET_CONVERSATION &&
        evento.contact_id === "6b08218d7460e99287963d64" &&
        evento.processing_status === "FAILED" &&
        evento.last_error_code === "CONVERSATION_NOT_INDEXED" &&
        String(evento.mensaje_remitente || "") === "Juliana Heredia"
      );
      if (!identidadValida) {
        return json({ read_only: true, verified: false, code: "EVENT_IDENTITY_OR_STATUS_MISMATCH" });
      }

      const detailPath = `/v1/inbox/conversations/${encodeURIComponent(TARGET_CONVERSATION)}?accountId=${encodeURIComponent(TARGET_ACCOUNT)}`;
      const detail = await zernioRequest(detailPath, apiKey);
      const conversation = detail?.conversation || detail?.data?.conversation || detail?.data || detail;
      const remoteConversationId = String(conversation?._id || conversation?.id || conversation?.conversationId || "");
      const remoteAccountId = String(conversation?.accountId || conversation?.account_id || conversation?.account?.id || "");
      const remoteContactId = String(conversation?.contactId || conversation?.contact_id || conversation?.contact?.id || "");
      const remotePlatformConversationId = String(conversation?.platformConversationId || conversation?.platform_conversation_id || "");
      const detailIdentityMatches =
        remoteConversationId === TARGET_CONVERSATION &&
        remoteAccountId === TARGET_ACCOUNT &&
        remoteContactId === "6b08218d7460e99287963d64" &&
        remotePlatformConversationId === "3749178755248762";

      const params = new URLSearchParams({ accountId: TARGET_ACCOUNT, limit: "100", sortOrder: "asc" });
      const messagesData = await zernioRequest(
        `/v1/inbox/conversations/${encodeURIComponent(TARGET_CONVERSATION)}/messages?${params.toString()}`,
        apiKey,
      );
      const mensajesRemotos = getRows(messagesData, "messages");
      const coincidencias = eventos.map((evento) => {
        const remoto = mensajesRemotos.find((mensaje) =>
          String(mensaje?.id || mensaje?._id || "") === String(evento.zernio_message_id || "") ||
          String(mensaje?.platformMessageId || mensaje?.platform_message_id || "") === String(evento.platform_message_id || "")
        );
        const textoRemoto = remoto ? String(remoto.text ?? remoto.message ?? "") : null;
        const fechaRemota = remoto ? String(remoto.sentAt || remoto.createdAt || remoto.timestamp || "") : "";
        return {
          event_id: evento.id,
          zernio_message_id_match: Boolean(remoto && String(remoto?.id || remoto?._id || "") === String(evento.zernio_message_id || "")),
          platform_message_id_match: Boolean(remoto && String(remoto?.platformMessageId || remoto?.platform_message_id || "") === String(evento.platform_message_id || "")),
          text_match: Boolean(remoto && textoRemoto === String(evento.mensaje_texto || "")),
          direction_match: Boolean(remoto && String(remoto.direction || "").toLowerCase() === "incoming"),
          sent_at_remote: fechaRemota.slice(0, 60),
          event_sent_at: String(evento.mensaje_enviado_en || "").slice(0, 60),
        };
      });
      const verified = detailIdentityMatches && coincidencias.length === 2 &&
        coincidencias.every((item) => item.zernio_message_id_match && item.platform_message_id_match && item.text_match && item.direction_match);

      return json({
        read_only: true,
        verified,
        scope: { tenant_id: TARGET_TENANT, profile_id: TARGET_PROFILE, account_id: TARGET_ACCOUNT, conversation_id: TARGET_CONVERSATION },
        conversation_detail: {
          found: Boolean(remoteConversationId),          internal_id_match: remoteConversationId === TARGET_CONVERSATION,
          account_match: remoteAccountId === TARGET_ACCOUNT,
          contact_match: remoteContactId === "6b08218d7460e99287963d64",
          platform_conversation_match: remotePlatformConversationId === "3749178755248762",
        },
        events: coincidencias,
        messages_page: { returned: mensajesRemotos.length, has_more: Boolean(messagesData?.pagination?.hasMore) },
        mutations: 0,
      });
    }

    if (action === "inbox.audit_attribution") {
      if (!esAdmin) return json({ error: "Auditoría reservada a administradores." }, 403);
      const pendientes = await base44.asServiceRole.entities.ZernioConversacion.filter({
        tenant_id: tenantId,
        profile_id: workspace.profile_id,
        canal: "instagram",
        origen_lead_tipo: "NO_IDENTIFICADO",
      }, null, 100);
      const idsSolicitados = Array.isArray(body.conversationIds)
        ? new Set(body.conversationIds.map((id) => String(id || "").trim()).filter(Boolean))
        : null;
      const elegiblesBase = (pendientes || []).filter((r) =>
        r.conversacion_id && r.profile_id === workspace.profile_id && r.canal === "instagram"
      );
      const elegibles = idsSolicitados
        ? elegiblesBase.filter((r) => idsSolicitados.has(String(r.conversacion_id)))
        : elegiblesBase;
      const results = [];
      const errors = [];
      for (let i = 0; i < elegibles.length; i++) {
        const r = elegibles[i];
        try {
          const accountId = String(r.cuenta_id || "").trim();
          if (!accountId) {
            errors.push({ conversation_id: r.conversacion_id, error_code: "MISSING_ACCOUNT_ID" });
            continue;
          }
          const detailPath = `/v1/inbox/conversations/${encodeURIComponent(r.conversacion_id)}?accountId=${encodeURIComponent(accountId)}`;
          let detail;
          for (let intento = 0; intento < 2; intento++) {
            try {
              detail = await zernioRequest(detailPath, apiKey);
              break;
            } catch (error) {
              if (Number(error?.status) !== 429 || intento === 1) throw error;
              const mensajeEspera = String(error?.message || "");
              const esperaIndicada = Number(
                error?.details?.details?.retryAfterSeconds ||
                mensajeEspera.match(/retry after\s+(\d+)/i)?.[1] ||
                5
              );
              const esperaSegundos = Math.min(Math.max(esperaIndicada, 1), 120);
              await new Promise((resolve) => setTimeout(resolve, esperaSegundos * 1000));
            }
          }
          const conversation = detail?.conversation || detail?.data?.conversation || detail?.data || detail;
          const metadata = conversation?.metadata && typeof conversation.metadata === "object" ? conversation.metadata : {};
          const attribution = conversation?.adAttribution && typeof conversation.adAttribution === "object" ? conversation.adAttribution : {};
          const referral = conversation?.referral || metadata.referral || detail?.referral || {};
          const adId = String(metadata.meta_ad_id || attribution.adId || referral.ad_id || referral.ads_context_data?.ad_id || "").trim();
          const ref = String(metadata.meta_ad_ref || referral.ref || metadata.ref || "").trim();
          const source = String(metadata.meta_ad_source || referral.source || "").trim().slice(0, 100);
          results.push({
            conversation_id: r.conversacion_id,
            has_ad_id: Boolean(adId),
            has_meta_ad_ref: Boolean(ref),
            has_referral: Boolean(referral && Object.keys(referral).length),
            source,
            classification: adId ? "PAGADO_CANDIDATO" : ref ? "REFERENCIA_ENLACE_CANDIDATA" : "SIN_ATRIBUCION_EN_DETALLE",
          });
        } catch (error) {
          const mensaje = String(error?.message || "Error de consulta")
            .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
            .slice(0, 180);
          errors.push({
            conversation_id: r.conversacion_id,
            http_status: Number(error?.status || 0) || null,
            error_message: mensaje,
          });
        }
        if (i < elegibles.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, 1100));
        }
      }

      return json({
        read_only: true,
        summary: {
          tenant_id: tenantId,
          profile_id: workspace.profile_id,
          eligible: elegibles.length,
          consulted: results.length,
          errors: errors.length,
          paid_candidates: results.filter((r) => r.classification === "PAGADO_CANDIDATO").length,
          link_candidates: results.filter((r) => r.classification === "REFERENCIA_ENLACE_CANDIDATA").length,
          no_attribution_in_detail: results.filter((r) => r.classification === "SIN_ATRIBUCION_EN_DETALLE").length,
        },
        results,
        errors,
      });
    }

    if (action === "inbox.audit_message_attribution_next_page") {
      if (!esAdmin) return json({ error: "Auditoría reservada a administradores." }, 403);
      const pages = Array.isArray(body.pages) ? body.pages.slice(0, 5) : [];
      if (!pages.length) return json({ error: "Envía páginas con conversationId y cursor." }, 400);
      const elegibles = await base44.asServiceRole.entities.ZernioConversacion.filter({
        tenant_id: tenantId, profile_id: workspace.profile_id, canal: "instagram", origen_lead_tipo: "NO_IDENTIFICADO",
      }, null, 100);
      const porId = new Map((elegibles || []).map((r) => [String(r.conversacion_id), r]));
      const results = [];
      const errors = [];
      for (let i = 0; i < pages.length; i++) {
        const conversationId = String(pages[i]?.conversationId || "").trim();
        const cursor = String(pages[i]?.cursor || "").trim();
        const row = porId.get(conversationId);
        if (!row || !cursor) {
          errors.push({ conversation_id: conversationId, error_code: !row ? "NOT_ELIGIBLE_FOR_TENANT" : "MISSING_CURSOR" });
          continue;
        }
        try {
          const accountId = String(row.cuenta_id || "").trim();
          if (!accountId) throw Object.assign(new Error("La conversación no tiene cuenta vinculada."), { code: "MISSING_ACCOUNT_ID" });
          const params = new URLSearchParams({ accountId, limit: "100", sortOrder: "asc", cursor });
          const data = await zernioRequest(
            `/v1/inbox/conversations/${encodeURIComponent(conversationId)}/messages?${params.toString()}`, apiKey,
          );
          const messages = getRows(data, "messages");
          const referrals = [];
          const attachments = [];
          let inbound = 0;
          let outbound = 0;
          for (const msg of messages) {
            const direction = String(msg?.direction || "").toLowerCase();
            if (direction === "incoming") inbound++;
            if (direction === "outgoing") outbound++;
            const metadata = msg?.metadata && typeof msg.metadata === "object" ? msg.metadata : {};
            const referral = msg?.referral || metadata.referral || {};
            const adId = String(referral.ad_id || referral.ads_context_data?.ad_id || metadata.meta_ad_id || "").trim();
            const ref = String(referral.ref || metadata.meta_ad_ref || "").trim();
            const source = String(referral.source || metadata.meta_ad_source || "").trim().slice(0, 100);
            const type = String(referral.type || metadata.meta_ad_type || "").trim().slice(0, 100);
            const attachmentTypes = (Array.isArray(msg?.attachments) ? msg.attachments : [])
              .map((a) => String(a?.type || a?.mimeType || a?.mediaType || "unknown").toLowerCase().slice(0, 40));
            if (adId || ref || source || type || Object.keys(referral || {}).length) {
              referrals.push({ message_id: String(msg?.id || msg?._id || "").slice(0, 120), direction,
                created_at: String(msg?.createdAt || msg?.sentAt || "").slice(0, 50),
                ad_id: adId.slice(0, 100), ref: ref.slice(0, 200), source, type,
                referral_keys: Object.keys(referral || {}).slice(0, 30), attachment_types: attachmentTypes.slice(0, 10) });
            }
            if (direction === "incoming" && attachmentTypes.some((t) => /share|ig_post|post/.test(t))) {
              attachments.push({ message_id: String(msg?.id || msg?._id || "").slice(0, 120),
                created_at: String(msg?.createdAt || msg?.sentAt || "").slice(0, 50),
                has_text: Boolean(String(msg?.message || msg?.text || "").trim()),
                attachment_types: attachmentTypes.slice(0, 10),
                metadata_keys: Object.keys(metadata).slice(0, 30),
                has_referral: Boolean(Object.keys(referral || {}).length || adId || ref || source || type) });
            }
          }
          results.push({ conversation_id: conversationId, message_count: messages.length, inbound_count: inbound,
            outbound_count: outbound, referrals, attachment_samples: attachments.slice(0, 10),
            has_more: Boolean(data?.pagination?.hasMore), next_cursor: String(data?.pagination?.nextCursor || "").slice(0, 200) });
        } catch (error) {
          errors.push({ conversation_id: conversationId, http_status: Number(error?.status || 0) || null,
            error_code: String(error?.code || ""), error_message: String(error?.message || "Error de consulta")
              .replace(/Bearer\\s+\\S+/gi, "Bearer [redacted]").slice(0, 160) });
        }
        if (i < pages.length - 1) await new Promise((resolve) => setTimeout(resolve, 1100));
      }
      return json({ read_only: true, summary: { requested: pages.length, consulted: results.length, errors: errors.length,
        messages: results.reduce((n, r) => n + r.message_count, 0),
        inbound: results.reduce((n, r) => n + r.inbound_count, 0),
        outbound: results.reduce((n, r) => n + r.outbound_count, 0),
        referral_messages: results.reduce((n, r) => n + r.referrals.length, 0),
        attachment_samples: results.reduce((n, r) => n + r.attachment_samples.length, 0),
        conversations_with_more_messages: results.filter((r) => r.has_more).length }, results, errors });
    }

    if (action === "inbox.audit_webhooks") {
      if (!esAdmin) return json({ error: "Auditoría reservada a administradores." }, 403);
      const accountId = String(body.accountId || "").trim();
      const platform = String(body.platform || "whatsapp").trim().toLowerCase();
      if (!accountId) return json({ error: "Falta accountId de la cuenta que se va a auditar." }, 400);
      if (!["whatsapp", "instagram", "facebook"].includes(platform)) {
        return json({ error: "Canal no admitido para esta auditoría." }, 400);
      }
      const eventTypes = ["message.received", "message.sent", "message.delivered", "message.read", "message.failed"];
      const [settingsData, ...logsResponses] = await Promise.all([
        zernioRequest("/v1/webhooks/settings", apiKey),
        ...eventTypes.map((event) =>
          zernioRequest(`/v1/webhooks/logs?limit=100&skip=0&event=${encodeURIComponent(event)}`, apiKey)
        ),
      ]);
      const settings = getRows(settingsData, "webhooks");
      const logsByEvent = logsResponses.flatMap((data, index) =>
        getRows(data, "logs").map((item) => ({ ...item, __queried_event: eventTypes[index] }))
      );
      const logs = [...new Map(logsByEvent.map((item) => [
        String(item?.eventId || item?.event_id || item?._id || item?.id ||
          [item?.__queried_event, item?.createdAt || item?.timestamp, item?.webhookId].join("|")),
        item,
      ])).values()];
      const relevantSettings = settings.map((item) => ({
        webhook_id: String(item?._id || item?.id || "").slice(0, 120),
        name: String(item?.name || "").slice(0, 100),
        is_active: Boolean(item?.isActive),
        subscribed_events: (Array.isArray(item?.events) ? item.events : []).filter((event) =>
          ["message.received", "message.sent", "message.delivered", "message.read", "message.failed"].includes(event)
        ),
        subscribes_referral_received: Array.isArray(item?.events) && item.events.includes("referral.received"),
        subscribes_message_received: Array.isArray(item?.events) && item.events.includes("message.received"),
        subscribes_message_sent: Array.isArray(item?.events) && item.events.includes("message.sent"),
        subscribes_message_delivered: Array.isArray(item?.events) && item.events.includes("message.delivered"),
        subscribes_message_read: Array.isArray(item?.events) && item.events.includes("message.read"),
        subscribes_message_failed: Array.isArray(item?.events) && item.events.includes("message.failed"),
        failure_count: Number(item?.failureCount || 0),
        last_fired_at: String(item?.lastFiredAt || "").slice(0, 50),
        has_profile_scope: Array.isArray(item?.profileIds) && item.profileIds.length > 0,
        profile_scope_count: Array.isArray(item?.profileIds) ? item.profileIds.length : 0,
        has_account_scope: Array.isArray(item?.accountIds) && item.accountIds.length > 0,
        account_scope_count: Array.isArray(item?.accountIds) ? item.accountIds.length : 0,
        includes_cekc_account: Array.isArray(item?.accountIds) && item.accountIds.includes(accountId),
        account_scope_unrestricted: !Array.isArray(item?.accountIds) || item.accountIds.length === 0,
      }));
      const leerPayloadWebhook = (item) => {
        const raw = item?.requestPayload || item?.payload || item?.body || item?.data || {};
        if (typeof raw === "string") {
          try { return JSON.parse(raw); } catch { return {}; }
        }
        return raw && typeof raw === "object" ? raw : {};
      };
      const relevantLogs = logs.filter((item) => {
        const requestPayload = leerPayloadWebhook(item);
        const logAccountId = String(
          item?.accountId || item?.account?.id || item?.data?.account?.id ||
          requestPayload?.account?.id || requestPayload?.account?.accountId || ""
        );
        const logPlatform = String(
          item?.platform || item?.account?.platform || item?.data?.account?.platform ||
          requestPayload?.message?.platform || requestPayload?.account?.platform || ""
        ).toLowerCase();
        return logAccountId === accountId && (!logPlatform || logPlatform === platform);
      }).map((item) => {
        const requestPayload = leerPayloadWebhook(item);
        const account = requestPayload?.account || {};
        const message = requestPayload?.message || {};
        const referral = requestPayload?.referral || requestPayload?.data?.referral || {};
        return {
          event: String(item?.event || item?.eventType || requestPayload?.event || item?.__queried_event || "").slice(0, 80),
          queried_event: String(item?.__queried_event || "").slice(0, 80),
          status: String(item?.status || "").slice(0, 40),
          status_code: Number(item?.statusCode || item?.status_code || 0) || null,
          timestamp: String(item?.createdAt || item?.timestamp || item?.created_at || requestPayload?.timestamp || "").slice(0, 50),
          webhook_id: String(item?.webhookId || item?.webhook_id || "").slice(0, 120),
          event_id: String(item?.eventId || item?.event_id || "").slice(0, 120),
          account_id: String(item?.accountId || item?.account?.id || item?.data?.account?.id ||
            account?.id || account?.accountId || "").slice(0, 120),
          platform: String(item?.platform || item?.account?.platform || item?.data?.account?.platform ||
            message?.platform || account?.platform || "").slice(0, 40),
          message_id: String(message?.id || "").slice(0, 160),
          platform_message_id: String(message?.platformMessageId || "").slice(0, 160),
          conversation_id: String(message?.conversationId || "").slice(0, 160),
          message_sent_at: String(message?.sentAt || "").slice(0, 50),
          referral: {
            has_ad_id: Boolean(referral.ad_id || referral.ads_context_data?.ad_id),
            has_ref: Boolean(referral.ref),
            source: String(referral.source || "").slice(0, 80),
            type: String(referral.type || "").slice(0, 80),
            keys: Object.keys(referral).slice(0, 20),
          },
        };
      });
      const relevantSubscriptions = relevantSettings.filter((item) =>
        item.is_active && (item.includes_cekc_account || item.account_scope_unrestricted)
      );
      const eventSubscription = (event) => relevantSubscriptions.some((item) =>
        item.subscribed_events.includes(event)
      );
      const logCounts = Object.fromEntries(
        ["message.received", "message.sent", "message.delivered", "message.read", "message.failed"].map((event) => [
          event, relevantLogs.filter((item) => item.event === event || item.queried_event === event).length,
        ])
      );
      return json({ read_only: true, platform, account_id: accountId, retention_days: 30,
        summary: { settings_consulted: settings.length,
          active_relevant_webhooks: relevantSubscriptions.length,
          account_scope_matches: relevantSubscriptions.filter((x) => x.includes_cekc_account).length,
          lifecycle_subscriptions: {
            message_sent: eventSubscription("message.sent"),
            message_delivered: eventSubscription("message.delivered"),
            message_read: eventSubscription("message.read"),
            message_failed: eventSubscription("message.failed"),
          },
          logs_returned_by_event: Object.fromEntries(
            ["message.received", "message.sent", "message.delivered", "message.read", "message.failed"].map((event, index) => [
              event, getRows(logsResponses[index], "logs").length,
            ])
          ),
          account_platform_logs: relevantLogs.length,
          account_platform_logs_by_event: logCounts,
          logs_filtered_or_unmatched: logs.length - relevantLogs.length },
        settings: relevantSettings, logs: relevantLogs });
    }

    if (action === "inbox.audit_message_attribution") {
      if (!esAdmin) return json({ error: "Auditoría reservada a administradores." }, 403);
      const idsSolicitados = Array.isArray(body.conversationIds)
        ? [...new Set(body.conversationIds.map((id) => String(id || "").trim()).filter(Boolean))].slice(0, 10)
        : [];
      if (!idsSolicitados.length) return json({ error: "Envía hasta 10 conversationIds por lote." }, 400);
      const elegibles = await base44.asServiceRole.entities.ZernioConversacion.filter({
        tenant_id: tenantId,
        profile_id: workspace.profile_id,
        canal: "instagram",
        origen_lead_tipo: "NO_IDENTIFICADO",
      }, null, 100);
      const porId = new Map((elegibles || []).map((r) => [String(r.conversacion_id), r]));
      const resultados = [];
      const errores = [];
      for (let i = 0; i < idsSolicitados.length; i++) {
        const conversationId = idsSolicitados[i];
        const row = porId.get(conversationId);
        if (!row) {
          errores.push({ conversation_id: conversationId, error_code: "NOT_ELIGIBLE_FOR_TENANT" });
          continue;
        }
        try {
          const accountId = String(row.cuenta_id || "").trim();
          if (!accountId) throw Object.assign(new Error("La conversación no tiene cuenta vinculada."), { code: "MISSING_ACCOUNT_ID" });
          const params = new URLSearchParams({ accountId, limit: "100", sortOrder: "asc" });
          const data = await zernioRequest(
            `/v1/inbox/conversations/${encodeURIComponent(conversationId)}/messages?${params.toString()}`,
            apiKey,
          );
          const mensajes = getRows(data, "messages");
          const referralMessages = [];
          const attachmentSamples = [];
          let inbound = 0;
          let outbound = 0;
          let attachmentOnlyShare = 0;
          for (const msg of mensajes) {
            const direction = String(msg?.direction || "").toLowerCase();
            if (direction === "incoming") inbound++;
            if (direction === "outgoing") outbound++;
            const metadata = msg?.metadata && typeof msg.metadata === "object" ? msg.metadata : {};
            const referral = msg?.referral || metadata.referral || {};
            const adId = String(referral.ad_id || referral.ads_context_data?.ad_id || metadata.meta_ad_id || "").trim();
            const ref = String(referral.ref || metadata.meta_ad_ref || "").trim();
            const source = String(referral.source || metadata.meta_ad_source || "").trim().slice(0, 100);
            const type = String(referral.type || metadata.meta_ad_type || "").trim().slice(0, 100);
            const attachments = Array.isArray(msg?.attachments) ? msg.attachments : [];
            const attachmentTypes = attachments.map((a) => String(a?.type || a?.mimeType || a?.mediaType || "unknown").toLowerCase().slice(0, 40));
            const shareAttachment = attachmentTypes.some((t) => /share|ig_post|post/.test(t));
            if (direction === "incoming" && !String(msg?.message || msg?.text || "").trim() && shareAttachment) attachmentOnlyShare++;
            if (direction === "incoming" && shareAttachment) {
              attachmentSamples.push({
                message_id: String(msg?.id || msg?._id || "").slice(0, 120),
                created_at: String(msg?.createdAt || msg?.sentAt || "").slice(0, 50),
                has_text: Boolean(String(msg?.message || msg?.text || "").trim()),
                attachment_types: attachmentTypes.slice(0, 10),
                metadata_keys: Object.keys(metadata).slice(0, 30),
                has_referral: Boolean(Object.keys(referral || {}).length || adId || ref || source || type),
              });
            }
            if (adId || ref || source || type || Object.keys(referral || {}).length) {
              referralMessages.push({
                message_id: String(msg?.id || msg?._id || "").slice(0, 120),
                direction,
                created_at: String(msg?.createdAt || msg?.sentAt || "").slice(0, 50),
                has_ad_id: Boolean(adId),
                ad_id: adId.slice(0, 100),
                has_ref: Boolean(ref),
                ref: ref.slice(0, 200),
                source,
                type,
                referral_keys: Object.keys(referral || {}).slice(0, 30),
                attachment_types: attachmentTypes.slice(0, 10),
              });
            }
          }
          resultados.push({
            conversation_id: conversationId,
            message_count: mensajes.length,
            inbound_count: inbound,
            outbound_count: outbound,
            attachment_only_share_count: attachmentOnlyShare,
            referral_message_count: referralMessages.length,
            referrals: referralMessages.slice(0, 10),
            attachment_samples: attachmentSamples.slice(0, 10),
            has_more: Boolean(data?.pagination?.hasMore),
            next_cursor: String(data?.pagination?.nextCursor || "").slice(0, 200),
          });
        } catch (error) {
          errores.push({
            conversation_id: conversationId,
            http_status: Number(error?.status || 0) || null,
            error_code: String(error?.code || ""),
            error_message: String(error?.message || "Error de consulta").replace(/Bearer\\s+\\S+/gi, "Bearer [redacted]").slice(0, 160),
          });
        }
        if (i < idsSolicitados.length - 1) await new Promise((resolve) => setTimeout(resolve, 1100));
      }
      return json({
        read_only: true,
        summary: {
          requested: idsSolicitados.length,
          consulted: resultados.length,
          errors: errores.length,
          messages: resultados.reduce((n, r) => n + r.message_count, 0),
          inbound: resultados.reduce((n, r) => n + r.inbound_count, 0),
          outbound: resultados.reduce((n, r) => n + r.outbound_count, 0),
          conversations_with_referral: resultados.filter((r) => r.referral_message_count > 0).length,
          referral_messages: resultados.reduce((n, r) => n + r.referral_message_count, 0),
          attachment_only_share: resultados.reduce((n, r) => n + r.attachment_only_share_count, 0),
          conversations_with_more_messages: resultados.filter((r) => r.has_more).length,
        },
        results: resultados,
        errors: errores,
      });
    }

    if (action === "ads.catalog.list") {
      const [anuncios, relaciones, servicios] = await Promise.all([
        base44.asServiceRole.entities.AnuncioMarketing.filter({ tenant_id: tenantId }, "-fecha_modificacion", 500),
        base44.asServiceRole.entities.AnuncioMarketingServicio.filter({ tenant_id: tenantId }, null, 1000),
        base44.asServiceRole.entities.Servicio.filter({ tenant_id: tenantId }, "nombre", 500),
      ]);
      return json({
        anuncios: anuncios || [],
        relaciones: relaciones || [],
        servicios: (servicios || []).filter((s) => s.estado_comercial === "ACTIVO"),
      });
    }

    if (action === "ads.catalog.save") {
      const id = String(body.id || "");
      const nombre = String(body.nombre || "").trim().slice(0, 250);
      const adId = String(body.anuncio_id_externo || "").trim().slice(0, 200);
      const plataforma = String(body.plataforma || "instagram").toLowerCase();
      if (!nombre) return json({ error: "El nombre del anuncio es obligatorio." }, 400);
      if (!["instagram", "facebook"].includes(plataforma)) return json({ error: "Plataforma no válida." }, 400);
      const entidad = base44.asServiceRole.entities.AnuncioMarketing;
      let existente = null;
      if (id) {
        const rows = await entidad.filter({ id, tenant_id: tenantId }, null, 1);
        existente = rows?.[0] || null;
        if (!existente) return json({ error: "El anuncio no existe en este tenant." }, 404);
        if (String(existente.estado_asociacion || "").toUpperCase() === "DESCARTADA") {
          return json({ error: "Este anuncio está descartado y protegido como registro histórico. Edite el registro canónico del mismo ID externo." }, 409);
        }
      }
      if (adId && adId !== String(existente?.anuncio_id_externo || "")) {
        const duplicados = await entidad.filter({ tenant_id: tenantId, anuncio_id_externo: adId }, null, 100);
        if ((duplicados || []).some((x) => x.id !== id)) return json({ error: "Ya existe un anuncio con ese ID externo." }, 409);
      }
      if (existente && adId) {
        const grupo = await entidad.filter({ tenant_id: tenantId, anuncio_id_externo: adId }, null, 100);
        if ((grupo || []).length > 1) {
          const prioridad = (x) => {
            const estado = String(x?.estado_asociacion || "PENDIENTE").toUpperCase();
            return estado === "CONFIRMADA" ? 0 : estado === "DESCARTADA" ? 2 : 1;
          };
          const canonico = [...grupo].sort((a, b) =>
            prioridad(a) - prioridad(b) ||
            String(a.fecha_creacion || a.created_date || "").localeCompare(String(b.fecha_creacion || b.created_date || "")) ||
            String(a.id || "").localeCompare(String(b.id || ""))
          ).find((x) => prioridad(x) < 2);
          if (canonico && canonico.id !== existente.id) {
            return json({ error: "Este registro es un duplicado no canónico. Edite el anuncio principal del grupo." }, 409);
          }
        }
      }
      const serviciosIds = [...new Set((Array.isArray(body.servicios_ids) ? body.servicios_ids : []).map(String).filter(Boolean))];
      const serviciosValidos = serviciosIds.length
        ? await base44.asServiceRole.entities.Servicio.filter({ tenant_id: tenantId, id: { $in: serviciosIds } }, null, 100)
        : [];
      if (serviciosValidos.length !== serviciosIds.length) {
        return json({ error: "Uno o más servicios seleccionados no pertenecen al tenant o no están disponibles." }, 400);
      }
      const fecha = fechaHoraRegional(zonaHoraria);
      const actor = user.email || user.id;
      const datos = {
        plataforma,
        origen_registro: existente?.origen_registro || "MANUAL",
        anuncio_id_externo: adId,
        nombre,
        campana_nombre: String(body.campana_nombre || "").slice(0, 250),
        conjunto_nombre: String(body.conjunto_nombre || "").slice(0, 250),
        publicacion_id: String(body.publicacion_id || "").slice(0, 200),
        contenido_url: /^https:\/\//i.test(String(body.contenido_url || "")) ? String(body.contenido_url).slice(0, 2000) : "",
        notas: String(body.notas || "").slice(0, 2000),
        modificado_por: actor,
        fecha_modificacion: fecha,
      };
      const anuncio = existente
        ? await entidad.update(existente.id, datos)
        : await entidad.create({
            ...datos,
            estado_asociacion: "PENDIENTE",
            tenant_id: tenantId,
            empresa_id: membership.empresa_id || "",
            sede_id: membership.sede_id || "",
            creado_por: actor,
            fecha_creacion: fecha,
          });

      const promociones = Array.isArray(body.promociones) ? body.promociones : [];
      const asociacionEntidad = base44.asServiceRole.entities.AnuncioMarketingServicio;
      const actuales = await asociacionEntidad.filter({ tenant_id: tenantId, anuncio_id: anuncio.id }, null, 100);
      const relacionesNuevas = [
        ...serviciosValidos.map((s) => ({
          anuncio_id: anuncio.id, destino_tipo: "SERVICIO", servicio_id: s.id, servicio_nombre: s.nombre,
          tenant_id: tenantId, empresa_id: membership.empresa_id || "", sede_id: membership.sede_id || "",
          confirmado_por: actor, fecha_confirmacion: fecha,
        })),
        ...promociones.map((p) => String(p || "").trim()).filter(Boolean).slice(0, 10).map((nombrePromo) => ({
          anuncio_id: anuncio.id, destino_tipo: "PROMOCION", promocion_nombre: nombrePromo.slice(0, 200),
          tenant_id: tenantId, empresa_id: membership.empresa_id || "", sede_id: membership.sede_id || "",
          confirmado_por: actor, fecha_confirmacion: fecha,
        })),
      ];

      // Se crean primero las relaciones nuevas. Si falla una escritura, se
      // eliminan las nuevas ya creadas y se conservan intactas las anteriores.
      const creadas = [];
      try {
        for (const relacion of relacionesNuevas) {
          creadas.push(await asociacionEntidad.create(relacion));
        }
      } catch (error) {
        for (const relacion of creadas) {
          try { await asociacionEntidad.delete(relacion.id); } catch { /* conserva el error original */ }
        }
        throw error;
      }

      const estadoAsociacion = relacionesNuevas.length ? "CONFIRMADA" : "PENDIENTE";
      const actualizado = await entidad.update(anuncio.id, {
        estado_asociacion: estadoAsociacion,
        modificado_por: actor,
        fecha_modificacion: fecha,
      });

      // Las relaciones previas se retiran únicamente después de crear y
      // confirmar las nuevas. Si falla el borrado, se informa el error sin
      // eliminar las asociaciones recién guardadas.
      for (const relacion of actuales || []) await asociacionEntidad.delete(relacion.id);
      return json({ anuncio: actualizado, relaciones: creadas }, existente ? 200 : 201);
    }

    if (action === "lead.interes.update") {
      const conversacionId = String(body.conversationId || "");
      const servicioId = String(body.servicioId || "");
      if (!conversacionId) return json({ error: "Conversación no válida." }, 400);
      const entidad = base44.asServiceRole.entities.ZernioConversacion;
      const validacionLead = await asegurarRegistroLead(base44, {
        tenantId, membership, workspace, conversacionId, apiKey,
        actor: user.email || user.id, zonaHoraria,
      });
      if (validacionLead.error) return json({ error: validacionLead.error }, 403);
      const lead = validacionLead.seguimiento;
      let servicio = null;
      if (servicioId) {
        const servicios = await base44.asServiceRole.entities.Servicio.filter({ tenant_id: tenantId, id: servicioId }, null, 1);
        servicio = servicios?.[0] || null;
        if (!servicio) return json({ error: "El servicio seleccionado no pertenece al tenant." }, 400);
      }
      const anteriorId = lead.servicio_interes_actual_id || "";
      const anteriorNombre = lead.servicio_interes_actual_nombre || "";
      const nuevoId = servicio?.id || "";
      const nuevoNombre = servicio?.nombre || "";
      if (anteriorId === nuevoId) return json({ seguimiento: lead, sin_cambios: true });
      const fecha = fechaHoraRegional(zonaHoraria);
      const actor = user.email || user.id;
      const cambios = {
        servicio_interes_actual_id: nuevoId,
        servicio_interes_actual_nombre: nuevoNombre,
        servicio_interes_actualizado_por: actor,
        servicio_interes_actualizado_at: fecha,
        modificado_por: actor,
        fecha_modificacion: fecha,
      };
      const actualizado = await entidad.update(lead.id, cambios);
      await base44.asServiceRole.entities.HistorialInteresLead.create({
        conversacion_id: conversacionId,
        servicio_anterior_id: anteriorId,
        servicio_anterior_nombre: anteriorNombre,
        servicio_nuevo_id: nuevoId,
        servicio_nuevo_nombre: nuevoNombre,
        motivo_cambio: String(body.motivo || "").slice(0, 500),
        tenant_id: tenantId,
        empresa_id: membership.empresa_id || "",
        sede_id: membership.sede_id || "",
        cambiado_por: actor,
        fecha_cambio: fecha,
      });
      return json({ seguimiento: actualizado });
    }

    if (action === "lead.interes.history") {
      const conversacionId = String(body.conversationId || "");
      if (!conversacionId) return json({ error: "Conversación no válida." }, 400);
      const historial = await base44.asServiceRole.entities.HistorialInteresLead.filter(
        { tenant_id: tenantId, conversacion_id: conversacionId }, "-fecha_cambio", 100,
      );
      return json({ historial: historial || [] });
    }

    if (action === "lead.origen.update") {
      const conversacionId = String(body.conversationId || "");
      const tipo = String(body.tipo || "");
      const subtipo = String(body.subtipo || "NO_IDENTIFICADO");
      const tipos = ["PAGADO", "ORGANICO", "REFERIDO", "DIRECTO", "OTRO", "NO_IDENTIFICADO"];      const subtipos = ["ANUNCIO", "HISTORIA", "PUBLICACION", "PERFIL", "MENSAJE_DIRECTO", "WHATSAPP", "LLAMADA", "REFERIDO", "VISITA", "OTRO", "NO_IDENTIFICADO"];
      if (!tipos.includes(tipo) || !subtipos.includes(subtipo)) return json({ error: "Clasificación de origen no válida." }, 400);
      const entidad = base44.asServiceRole.entities.ZernioConversacion;
      const validacionLead = await asegurarRegistroLead(base44, {
        tenantId, membership, workspace, conversacionId, apiKey,
        actor: user.email || user.id, zonaHoraria,
      });
      if (validacionLead.error) return json({ error: validacionLead.error }, 403);
      const lead = validacionLead.seguimiento;
      if (lead.meta_ad_id && tipo !== "PAGADO") return json({ error: "El origen publicitario recibido desde Zernio no puede sobrescribirse como orgánico. Conserva la atribución original." }, 409);
      const fecha = fechaHoraRegional(zonaHoraria);
      const actualizado = await entidad.update(lead.id, {
        origen_lead_tipo: tipo, origen_lead_subtipo: subtipo,
        origen_lead_confirmado: true,
        origen_lead_notas: String(body.notas || "").slice(0, 1000),
        modificado_por: user.email || user.id, fecha_modificacion: fecha,
      });
      return json({ seguimiento: actualizado });
    }

    if (action === "accounts.list") {
      // Lectura: las plataformas se calculan en la respuesta; no se escribe el workspace.
      const cuentas = await datosCuentas();
      const conectadas = [...new Set(cuentas.map((a) => a.platform).filter(Boolean))];
      return json({
        workspace: { ...workspace, plataformas_conectadas: conectadas },
        accounts: cuentas,
        indice: resumenIndice(workspace),
        zona_horaria: zonaHoraria,
      });
    }

    if (action === "connect.url") {
      const platform = String(body.platform || "").toLowerCase();
      if (!PLATAFORMAS_CONEXION.includes(platform)) return json({ error: "Plataforma no admitida." }, 400);
      const callback = String(body.redirectUrl || "");
      if (!callback.startsWith("https://")) return json({ error: "Se requiere una URL de retorno HTTPS válida." }, 400);
      const params = new URLSearchParams({ profileId: workspace.profile_id, redirect_url: callback });
      const data = await zernioRequest(`/v1/connect/${platform}?${params.toString()}`, apiKey);
      if (!data.authUrl) return json({ error: "Zernio no devolvió una URL de autorización.", details: data }, 502);
      return json(data);
    }

    if (action === "posts.list") {
      const limit = Math.min(Math.max(Number(body.limit) || 20, 1), 50);
      const params = new URLSearchParams({
        profileId: workspace.profile_id,
        limit: String(limit),
        sortBy: "createdAt:desc",
      });
      if (body.page) params.set("page", String(Math.max(Number(body.page) || 1, 1)));
      if (body.status) params.set("status", String(body.status));
      const data = await zernioRequest(`/v1/posts?${params.toString()}`, apiKey).catch(async (error) => {
        if (error.status !== 400) throw error;
        params.delete("sortBy");
        return zernioRequest(`/v1/posts?${params.toString()}`, apiKey);
      });
      return json({
        posts: getRows(data, "posts"),
        pagination: data.pagination || null,
        zona_horaria: zonaHoraria,
      });
    }

    if (action === "posts.create") {
      const cuentas = await datosCuentas();
      const porId = new Map(cuentas.map((a) => [a.id, a.platform]));
      const solicitadas = Array.isArray(body.platforms) ? body.platforms : [];
      const plataformas = [];
      const usadas = new Set();
      for (const entrada of solicitadas) {
        const accountId = String(entrada?.accountId || "");
        const platform = porId.get(accountId);
        if (!platform || usadas.has(accountId)) continue;
        usadas.add(accountId);
        plataformas.push({ platform, accountId });
      }
      if (!plataformas.length) {
        return json({ error: "Selecciona al menos una cuenta conectada de este tenant." }, 400);
      }

      const content = String(body.content || "").trim();
      if (content.length > 20000) return json({ error: "El contenido supera el límite de 20.000 caracteres." }, 400);

      const mediaItems = (Array.isArray(body.mediaItems) ? body.mediaItems : [])
        .filter((item) => /^https:\/\//i.test(String(item?.url || "")))
        .slice(0, 10)
        .map((item) => ({ url: String(item.url), type: item.type === "video" ? "video" : "image" }));

      if (!content && !mediaItems.length) {
        return json({ error: "Escribe el contenido o adjunta una imagen." }, 400);
      }

      const payload = { content, platforms: plataformas, timezone: zonaHoraria };
      if (mediaItems.length) payload.mediaItems = mediaItems;

      if (body.isDraft) {
        payload.isDraft = true;
      } else if (body.publishNow) {
        payload.publishNow = true;
      } else {
        const cuando = String(body.scheduledFor || "").trim();
        if (!cuando) return json({ error: "Indica la fecha y hora de publicación." }, 400);
        if (Number.isNaN(new Date(cuando).getTime())) return json({ error: "La fecha de publicación no es válida." }, 400);
        payload.scheduledFor = cuando;
      }

      const headers = {};
      if (body.idempotencyKey) headers["Idempotency-Key"] = String(body.idempotencyKey).slice(0, 255);

      const data = await zernioRequest("/v1/posts", apiKey, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });
      return json({ post: data.post || data, zona_horaria: zonaHoraria }, 201);
    }

    if (action === "posts.delete") {
      const postId = String(body.postId || "");
      if (!/^[a-f0-9]{24}$/i.test(postId)) return json({ error: "Identificador de publicación inválido." }, 400);

      const publicacion = await zernioRequest(`/v1/posts/${postId}`, apiKey)
        .catch((error) => (error.status === 404 ? null : Promise.reject(error)));
      if (!publicacion) return json({ error: "La publicación no existe en Zernio." }, 404);

      const post = publicacion.post || publicacion;
      const cuentas = await datosCuentas();
      const propias = new Set(cuentas.map((a) => a.id));
      const destinos = Array.isArray(post.platforms) ? post.platforms : [];
      if (destinos.length && !destinos.every((d) => propias.has(String(d.accountId || d.account?._id)))) {
        return json({ error: "La publicación no pertenece al perfil de este tenant." }, 403);
      }

      await zernioRequest(`/v1/posts/${postId}`, apiKey, { method: "DELETE" });
      return json({ success: true });
    }

    if (action === "inbox.get") {
      const conversationId = String(body.conversationId || "").trim();
      if (!conversationId) return json({ error: "Selecciona una conversación." }, 400);
      const resolucion = await resolverConversacion({
        db: base44.asServiceRole.entities,
        apiKey,
        workspace,
        tenantId,
        conversationId,
      });
      if (resolucion.error) return json({ error: "La conversación no pertenece al perfil de este tenant.", code: resolucion.error }, 403);

      // Diagnóstico temporal y acotado: solo inspecciona la estructura del payload
      // de la conversación de prueba. Nunca registra valores personales, mensajes,
      // URLs completas ni credenciales.
      if (conversationId === "6afcc77c766e6d5dcfd1ab63") {
        const raw = resolucion.raw && typeof resolucion.raw === "object" ? resolucion.raw : {};
        const candidatePaths = [
          "participantPicture", "participantPictureUrl", "participant_picture",
          "participant_picture_url", "avatarUrl", "avatar", "profilePictureUrl",
          "profile_picture_url", "contact.participantPicture", "contact.avatarUrl",
          "contact.profilePictureUrl", "participant.picture", "participant.avatar",
          "contact.picture", "contact.profilePicture",
        ];
        const inspect = (path) => {
          const value = path.split(".").reduce((obj, key) => obj?.[key], raw);
          return {
            path,
            present: value !== undefined && value !== null && value !== "",
            type: Array.isArray(value) ? "array" : typeof value,
            isHttps: typeof value === "string" && /^https:\/\//i.test(value.trim()),
            length: typeof value === "string" ? value.length : undefined,
          };
        };
        console.info("[ZERNIO_AVATAR_DIAG]", JSON.stringify({
          conversationId,
          platform: String(raw.platform || ""),
          rootKeys: Object.keys(raw).sort(),
          contactKeys: raw.contact && typeof raw.contact === "object" ? Object.keys(raw.contact).sort() : [],
          participantKeys: raw.participant && typeof raw.participant === "object" ? Object.keys(raw.participant).sort() : [],
          candidates: candidatePaths.map(inspect),
        }));
      }

      const filasIndice = await base44.asServiceRole.entities.ZernioConversacion.filter({
        tenant_id: tenantId,
        profile_id: workspace.profile_id,
        conversacion_id: conversationId,
      }, "-updated_date", 10);
      const registro = deduplicarIndiceConversaciones(filasIndice || [])[0] || null;
      const conversacion = {
        ...resolucion.conversacion,
        contacto_avatar: resolucion.conversacion.contacto_avatar || registro?.contacto_avatar || "",
        ...seguimientoDesdeIndice(registro, resolucion.conversacion),
      };
      return json({ conversation: conversacion, zona_horaria: zonaHoraria });
    }

    if (action === "inbox.list") {
      // Lectura estricta del perfil del tenant: no crea ni actualiza seguimientos,
      // anuncios ni atribuciones. La sincronización es una acción separada.
      const params = new URLSearchParams({
        profileId: workspace.profile_id,
        limit: "100",
        sortOrder: String(body.ordenFecha === "Antiguos" ? "asc" : "desc"),
        status: "active",
      });
      const canal = String(body.canal || "").toLowerCase();
      if (canal) params.set("platform", canal);
      const cursor = String(body.cursor || "");
      if (cursor) params.set("cursor", cursor);

      const data = await zernioRequest(`/v1/inbox/conversations?${params.toString()}`, apiKey).catch((error) => {
        if (error.status !== 400 || !canal) throw error;
        params.delete("platform");
        return zernioRequest(`/v1/inbox/conversations?${params.toString()}`, apiKey);
      });

      const filasRemotas = getRows(data, "conversations");

      // Diagnóstico temporal y acotado: inbox.list es la ruta real usada al abrir
      // conversaciones desde la lista. Inspecciona solo la estructura del contacto
      // de prueba; nunca registra valores personales, mensajes ni URLs completas.
      const filaPrueba = filasRemotas.find((fila) =>
        String(fila?._id || fila?.id || fila?.conversationId || "") === "6afcc77c766e6d5dcfd1ab63"
      );
      if (filaPrueba) {
        const candidatePaths = [
          "participantPicture", "participantPictureUrl", "participant_picture",
          "participant_picture_url", "avatarUrl", "avatar", "profilePictureUrl",
          "profile_picture_url", "contact.participantPicture", "contact.avatarUrl",
          "contact.profilePictureUrl", "participant.picture", "participant.avatar",
          "contact.picture", "contact.profilePicture",
        ];
        const inspect = (path) => {
          const value = path.split(".").reduce((obj, key) => obj?.[key], filaPrueba);
          return {
            path,
            present: value !== undefined && value !== null && value !== "",
            type: Array.isArray(value) ? "array" : typeof value,
            isHttps: typeof value === "string" && /^https:\/\//i.test(value.trim()),
            length: typeof value === "string" ? value.length : undefined,
          };
        };
        console.info("[ZERNIO_AVATAR_DIAG_LIST]", JSON.stringify({
          rootKeys: Object.keys(filaPrueba).sort(),
          contactKeys: filaPrueba.contact && typeof filaPrueba.contact === "object" ? Object.keys(filaPrueba.contact).sort() : [],
          participantKeys: filaPrueba.participant && typeof filaPrueba.participant === "object" ? Object.keys(filaPrueba.participant).sort() : [],
          candidates: candidatePaths.map(inspect),
        }));
      }

      const pagina = filasRemotas.map(normalizarConversacion).filter((c) => c.id);
      const ids = pagina.map((c) => c.id);
      const [indice, equipo, servicios, ciclosSLA] = await Promise.all([
        ids.length
          ? base44.asServiceRole.entities.ZernioConversacion.filter(
            { tenant_id: tenantId, profile_id: workspace.profile_id, conversacion_id: { $in: ids } },
            "-updated_date",
            500,
          )
          : [],
        cargarEquipo(base44, tenantId),
        base44.asServiceRole.entities.Servicio.filter({ tenant_id: tenantId }, "nombre", 500),
        ids.length
          ? base44.asServiceRole.entities.CicloAtencionSLA.filter(
            { tenant_id: tenantId, profile_id: workspace.profile_id, estado_ciclo: "PENDIENTE", conversacion_id: { $in: ids } },
            "-fecha_inicio_espera",
            500,
          )
          : [],
      ]);
      const mapa = new Map(deduplicarIndiceConversaciones(indice || []).map((registro) => [registro.conversacion_id, registro]));
      const clavesConversacion = new Set(pagina.map((conversacion) => [String(conversacion.id), String(conversacion.account_id || conversacion.cuenta_id || ""), String(conversacion.canal || "").toLowerCase()].join("|")));
      const ciclosPorConversacion = new Map();
      const ahoraSla = Date.now();
      for (const ciclo of ciclosSLA || []) {
        const clave = [String(ciclo.conversacion_id), String(ciclo.account_id || ""), String(ciclo.canal || "").toLowerCase()].join("|");
        if (!clavesConversacion.has(clave) || ciclosPorConversacion.has(clave)) continue;
        const inicio = Date.parse(ciclo.fecha_inicio_espera || "");
        const segundos = Number.isFinite(inicio) ? Math.max(0, Math.floor((ahoraSla - inicio) / 1000)) : 0;
        const factor = ciclo.unidad_tiempo_snapshot === "SEGUNDOS" ? 1 : ciclo.unidad_tiempo_snapshot === "HORAS" ? 3600 : 60;
        const unidades = segundos / factor;
        const verde = Number(ciclo.umbral_verde_snapshot ?? 1);
        const naranja = Number(ciclo.umbral_naranja_snapshot ?? 2);
        const estadoSla = unidades <= verde ? "VERDE" : unidades <= naranja ? "NARANJA" : "ROJO";
        ciclosPorConversacion.set(clave, { id: ciclo.id, fecha_inicio_espera: ciclo.fecha_inicio_espera, tiempo_espera_segundos: segundos, estado_sla: estadoSla, unidad_tiempo_snapshot: ciclo.unidad_tiempo_snapshot, umbral_verde_snapshot: verde, umbral_naranja_snapshot: naranja });
      }
      const conversaciones = filtrarConversaciones(
        pagina.map((conversacion) => ({
          ...conversacion,
          contacto_avatar: conversacion.contacto_avatar || mapa.get(conversacion.id)?.contacto_avatar || "",
          ...seguimientoDesdeIndice(mapa.get(conversacion.id), conversacion),
          sla_pendiente: ciclosPorConversacion.get([String(conversacion.id), String(conversacion.account_id || conversacion.cuenta_id || ""), String(conversacion.canal || "").toLowerCase()].join("|")) || null,
        })),
        body,
      );

      return json({
        conversations: conversaciones,
        equipo,
        servicios: (servicios || []).filter((s) => (s.estado_comercial === "ACTIVO")),
        canales: [...new Set([...(workspace.plataformas_conectadas || []), ...pagina.map((c) => c.canal).filter(Boolean)])],
        has_more: Boolean(data?.pagination?.hasMore),
        next_cursor: data?.pagination?.nextCursor || "",
        indice: resumenIndice(workspace),
        zona_horaria: zonaHoraria,
      });
    }

    if (action === "inbox.buscar") {
      // Búsqueda global sobre el índice local del tenant, paginada en servidor.
      const termino = String(body.q || "").trim().slice(0, 120);
      if (termino.length < 2) return json({ error: "Escribe al menos dos caracteres para buscar." }, 400);

      const filtro: Record<string, unknown> = { tenant_id: tenantId, profile_id: workspace.profile_id };
      const canalBusqueda = String(body.canal || "").toLowerCase();
      if (canalBusqueda) filtro.canal = canalBusqueda;
      const estadoBusqueda = String(body.estado || "");
      if (estadoBusqueda && estadoBusqueda !== "Todas") filtro.estado_seguimiento = estadoBusqueda;
      const responsableBusqueda = String(body.responsable || "");
      if (responsableBusqueda === "sin_asignar") filtro.asignado_user_id = "";
      else if (responsableBusqueda) filtro.asignado_user_id = responsableBusqueda;

      const seguro = termino.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filtro.$or = [
        { contacto_nombre: { $regex: seguro, $options: "i" } },
        { ultimo_mensaje: { $regex: seguro, $options: "i" } },
      ];

      const [paginaIndice, equipo, servicios] = await Promise.all([
        base44.asServiceRole.entities.ZernioConversacion.filter(filtro, {
          sort: String(body.ordenFecha === "Antiguos" ? "ultima_actividad" : "-ultima_actividad"),
          limit: 50,
          cursor: body.cursor || undefined,
        }),
        cargarEquipo(base44, tenantId),
        base44.asServiceRole.entities.Servicio.filter({ tenant_id: tenantId }, "nombre", 500),
      ]);
      const filasIndiceRaw = Array.isArray(paginaIndice) ? paginaIndice : (paginaIndice?.items || []);
      const filasIndice = deduplicarIndiceConversaciones(filasIndiceRaw);
      const idsBusqueda = filasIndice.map((registro) => String(registro.conversacion_id || "")).filter(Boolean);
      const ciclosBusqueda = idsBusqueda.length
        ? await base44.asServiceRole.entities.CicloAtencionSLA.filter(
          { tenant_id: tenantId, profile_id: workspace.profile_id, estado_ciclo: "PENDIENTE", conversacion_id: { $in: idsBusqueda } },
          "-fecha_inicio_espera",
          500,
        )
        : [];
      const ciclosBusquedaMap = new Map();
      const ahoraBusqueda = Date.now();
      for (const ciclo of ciclosBusqueda || []) {
        const clave = [String(ciclo.conversacion_id), String(ciclo.account_id || ""), String(ciclo.canal || "").toLowerCase()].join("|");
        if (ciclosBusquedaMap.has(clave)) continue;
        const inicio = Date.parse(ciclo.fecha_inicio_espera || "");
        const segundos = Number.isFinite(inicio) ? Math.max(0, Math.floor((ahoraBusqueda - inicio) / 1000)) : 0;
        const factor = ciclo.unidad_tiempo_snapshot === "SEGUNDOS" ? 1 : ciclo.unidad_tiempo_snapshot === "HORAS" ? 3600 : 60;
        const unidades = segundos / factor;
        const verde = Number(ciclo.umbral_verde_snapshot ?? 1);
        const naranja = Number(ciclo.umbral_naranja_snapshot ?? 2);
        ciclosBusquedaMap.set(clave, { id: ciclo.id, fecha_inicio_espera: ciclo.fecha_inicio_espera, tiempo_espera_segundos: segundos, estado_sla: unidades <= verde ? "VERDE" : unidades <= naranja ? "NARANJA" : "ROJO" });
      }

      const conversaciones = filtrarConversaciones(filasIndice.map((registro) => ({
        id: registro.conversacion_id,
        canal: registro.canal || "",
        cuenta_id: registro.cuenta_id || "",
        cuenta_nombre: "",
        contacto_nombre: registro.contacto_nombre || "Contacto",
        contacto_avatar: registro.contacto_avatar || "",
        ultimo_mensaje: registro.ultimo_mensaje || "",
        ultima_actividad: registro.ultima_actividad || "",
        es_grupo: false,
        no_leidos: null,
        sla_pendiente: ciclosBusquedaMap.get([String(registro.conversacion_id || ""), String(registro.cuenta_id || ""), String(registro.canal || "").toLowerCase()].join("|")) || null,
        ...seguimientoDesdeIndice(registro),
      })), body);

      return json({
        conversations: conversaciones,
        equipo,
        servicios: (servicios || []).filter((s) => (s.estado_comercial === "ACTIVO")),
        canales: workspace.plataformas_conectadas || [],
        has_more: Array.isArray(paginaIndice) ? false : Boolean(paginaIndice?.has_more),
        next_cursor: Array.isArray(paginaIndice) ? "" : (paginaIndice?.next_cursor || ""),
        indice: resumenIndice(workspace),
        origen_busqueda: "INDICE_LOCAL",
        zona_horaria: zonaHoraria,
      });
    }

    if (action === "inbox.sincronizar") {
      // Sincronización explícita del índice: incremental, acotada y sin envíos.
      const resultado = await sincronizarIndice({
        db: base44.asServiceRole.entities,
        apiKey,
        workspace,
        tenantId,
        membership,
        actor: user.email || user.id,
        zonaHoraria,
        maxPaginas: Math.min(Math.max(Number(body.paginas) || 3, 1), 5),
      });
      return json({
        procesadas: resultado.procesadas,
        creadas: resultado.creadas,
        actualizadas: resultado.actualizadas,
        anuncios_creados: resultado.anuncios_creados,
        eventos_liberados: resultado.eventos_liberados,
        errores: resultado.errores,
        paginas: resultado.paginas,
        completo: resultado.completo,
        has_more: resultado.has_more,
        next_cursor: resultado.next_cursor,
        indice: resumenIndice(resultado.workspace),
        zona_horaria: zonaHoraria,
      });
    }

    if (["inbox.notes.add", "inbox.notes.delete", "inbox.tags.add", "inbox.tags.remove"].includes(action)) {
      const conversationId = String(body.conversationId || "").trim();
      if (!conversationId) return json({ error: "Selecciona una conversación." }, 400);

      const resolucion = await resolverConversacion({
        db: base44.asServiceRole.entities,
        apiKey,
        workspace,
        tenantId,
        conversationId,
      });
      if (resolucion.error) {
        return json({ error: "La conversación no pertenece al perfil de marketing de este tenant.", code: resolucion.error }, 403);
      }

      const entidad = base44.asServiceRole.entities.ZernioConversacion;
      const registros = await entidad.filter({ tenant_id: tenantId, conversacion_id: conversationId }, null, 1);
      let seguimiento = registros?.[0] || null;
      const actor = user.email || user.id;
      if (!seguimiento) {
        const asegurado = await asegurarRegistroLead(base44, {
          tenantId, membership, workspace, conversacionId: conversationId, apiKey, actor, zonaHoraria,
        });
        if (asegurado?.error || !asegurado?.seguimiento) {
          return json({ error: asegurado?.error || "No fue posible inicializar el seguimiento interno." }, 409);
        }
        seguimiento = asegurado.seguimiento;
      }

      const fecha = fechaHoraRegional(zonaHoraria);
      const notas = Array.isArray(seguimiento.notas_internas) ? [...seguimiento.notas_internas] : [];
      const etiquetas = Array.isArray(seguimiento.etiquetas) ? [...seguimiento.etiquetas] : [];

      if (action === "inbox.notes.add") {
        const texto = String(body.texto || "").trim();
        if (!texto) return json({ error: "Escribe el contenido de la nota." }, 400);
        if (texto.length > 3000) return json({ error: "La nota supera el máximo de 3.000 caracteres." }, 400);
        const nota = {
          id: crypto.randomUUID(),
          texto,
          autor_id: user.id,
          autor_nombre: user.full_name || user.email || "Usuario",
          creado_en: new Date().toISOString(),
        };
        const actualizado = await entidad.update(seguimiento.id, {
          notas_internas: [...notas, nota],
          modificado_por: actor,
          fecha_modificacion: fecha,
        });
        return json({ seguimiento: actualizado, nota });
      }

      if (action === "inbox.notes.delete") {
        const noteId = String(body.noteId || "").trim();
        const siguiente = notas.filter((nota) => String(nota?.id || "") !== noteId);
        if (siguiente.length === notas.length) return json({ error: "La nota ya no existe." }, 404);
        const actualizado = await entidad.update(seguimiento.id, {
          notas_internas: siguiente,
          modificado_por: actor,
          fecha_modificacion: fecha,
        });
        return json({ seguimiento: actualizado });
      }

      const etiqueta = String(body.etiqueta || "").trim().replace(/\s+/g, " ").slice(0, 32);
      if (!etiqueta) return json({ error: "Escribe una etiqueta." }, 400);
      if (action === "inbox.tags.add") {
        if (etiquetas.some((item) => String(item).toLocaleLowerCase() === etiqueta.toLocaleLowerCase())) {
          return json({ seguimiento, duplicate: true });
        }
        if (etiquetas.length >= 12) return json({ error: "Cada conversación admite hasta 12 etiquetas." }, 400);
        const actualizado = await entidad.update(seguimiento.id, {
          etiquetas: [...etiquetas, etiqueta],
          modificado_por: actor,
          fecha_modificacion: fecha,
        });
        return json({ seguimiento: actualizado });
      }

      const siguiente = etiquetas.filter((item) => String(item) !== etiqueta);
      const actualizado = await entidad.update(seguimiento.id, {
        etiquetas: siguiente,
        modificado_por: actor,
        fecha_modificacion: fecha,
      });
      return json({ seguimiento: actualizado });
    }

    if (action === "inbox.seguimiento") {
      const conversacionId = String(body.conversationId || "");
      if (!conversacionId) return json({ error: "Selecciona una conversación." }, 400);

      const estado = body.estado === undefined ? null : String(body.estado);
      if (estado !== null && !ESTADOS_SEGUIMIENTO.includes(estado)) {
        return json({ error: "Estado de seguimiento no válido." }, 400);
      }

      const resolucion = await resolverConversacion({
        db: base44.asServiceRole.entities,
        apiKey,
        workspace,
        tenantId,
        conversationId: conversacionId,
      });
      if (resolucion.error) {
        return json({
          error: "La conversación no pertenece al perfil de marketing de este tenant.",
          code: resolucion.error,
        }, 403);
      }
      const conversacion = resolucion.conversacion;

      let asignado = null;
      if (body.asignadoUserId !== undefined) {
        const asignadoId = String(body.asignadoUserId || "");
        if (!asignadoId) {
          asignado = { user_id: "", nombre: "" };
        } else {
          const equipo = await cargarEquipo(base44, tenantId);
          const miembro = equipo.find((item) => item.user_id === asignadoId);
          if (!miembro) {
            return json({ error: "El responsable debe ser un miembro activo de este tenant." }, 400);
          }
          asignado = { user_id: miembro.user_id, nombre: miembro.nombre };
        }
      }

      const fecha = fechaHoraRegional(zonaHoraria);
      const actor = user.email || user.id;
      await guardarAtribucionMeta(base44, {
        tenantId,
        membership,
        workspace,
        conversacion,
        actor,
        zonaHoraria,
      });
      const servicio = base44.asServiceRole.entities.ZernioConversacion;
      const existentes = await servicio.filter({ tenant_id: tenantId, conversacion_id: conversacionId }, null, 1);

      const cambios: Record<string, unknown> = {
        conversacion_id: conversacionId,
        profile_id: workspace.profile_id,
        canal: conversacion.canal,
        cuenta_id: conversacion.cuenta_id,
        contacto_nombre: conversacion.contacto_nombre,
        contacto_avatar: conversacion.contacto_avatar,
        ultimo_mensaje: conversacion.ultimo_mensaje,
        ultima_actividad: conversacion.ultima_actividad,
        modificado_por: actor,
        fecha_modificacion: fecha,
      };
      if (estado !== null) cambios.estado_seguimiento = estado;
      if (asignado) {
        cambios.asignado_user_id = asignado.user_id;
        cambios.asignado_nombre = asignado.nombre;
      }

      const seguimiento = existentes?.length
        ? await servicio.update(existentes[0].id, cambios)
        : await servicio.create({
            ...cambios,
            estado_seguimiento: cambios.estado_seguimiento || "Pendiente",
            tenant_id: tenantId,
            empresa_id: membership.empresa_id || "",
            sede_id: membership.sede_id || "",
            creado_por: actor,
            fecha_creacion: fecha,
          });

      return json({ seguimiento });
    }

    if (action === "inbox.messages" || action === "inbox.send") {
      const conversationId = String(body.conversationId || "");
      if (!conversationId) return json({ error: "Selecciona una conversación." }, 400);
      // Pertenencia validada contra el perfil del tenant y sus cuentas conectadas.
      const resolucion = await resolverConversacion({
        db: base44.asServiceRole.entities,
        apiKey,
        workspace,
        tenantId,
        conversationId,
      });
      if (resolucion.error) {
        return json({ error: "La conversación no pertenece al perfil de este tenant.", code: resolucion.error }, 403);
      }

      // Diagnóstico temporal del endpoint de detalle invocado por inbox.messages.
      // Solo inspecciona estructura y metadatos de URL; nunca registra datos personales.
      if (action === "inbox.messages" && conversationId === "6afcc77c766e6d5dcfd1ab63") {
        const raw = resolucion.raw && typeof resolucion.raw === "object" ? resolucion.raw : {};
        const candidatePaths = [
          "participantPicture", "participantPictureUrl", "participant_picture",
          "participant_picture_url", "avatarUrl", "avatar", "profilePictureUrl",
          "profile_picture_url", "contact.participantPicture", "contact.avatarUrl",
          "contact.profilePictureUrl", "participant.picture", "participant.avatar",
          "contact.picture", "contact.profilePicture",
        ];
        const inspect = (path) => {
          const value = path.split(".").reduce((obj, key) => obj?.[key], raw);
          return {
            path,
            present: value !== undefined && value !== null && value !== "",
            type: Array.isArray(value) ? "array" : typeof value,
            isHttps: typeof value === "string" && /^https:\/\//i.test(value.trim()),
            length: typeof value === "string" ? value.length : undefined,
          };
        };
        console.info("[ZERNIO_AVATAR_DIAG_DETAIL]", JSON.stringify({
          rootKeys: Object.keys(raw).sort(),
          contactKeys: raw.contact && typeof raw.contact === "object" ? Object.keys(raw.contact).sort() : [],
          participantKeys: raw.participant && typeof raw.participant === "object" ? Object.keys(raw.participant).sort() : [],
          candidates: candidatePaths.map(inspect),
        }));
      }

      const accountId = String(resolucion.cuentaId || "");
      if (!accountId) {
        return json({ error: "No se pudo identificar la cuenta vinculada a esta conversación." }, 422);
      }

      if (action === "inbox.messages") {
        // Lectura pura: no sincroniza, no escribe seguimiento y no marca como leído.
        const params = new URLSearchParams({
          accountId,
          limit: String(Math.min(Math.max(Number(body.limit) || 100, 1), 100)),
          // Primero trae la página más reciente; el frontend la invierte para mostrarla cronológicamente.
          sortOrder: "desc",
        });
        const cursor = String(body.cursor || "");
        if (cursor) params.set("cursor", cursor);
        const data = await zernioRequest(
          `/v1/inbox/conversations/${encodeURIComponent(conversationId)}/messages?${params.toString()}`,
          apiKey,
        );
        const mensajesNormalizados = getRows(data, "messages").map(normalizarMensaje);

        // El webhook puede persistir un mensaje antes de que el endpoint REST de
        // conversaciones lo refleje. Se reconcilia la primera página con el registro
        // local del webhook, siempre bajo el mismo tenant, perfil, cuenta y conversación.
        const eventosLocales = cursor ? [] : await base44.asServiceRole.entities.ZernioWebhookEvent.filter({
          tenant_id: tenantId,
          profile_id: workspace.profile_id,
          account_id: accountId,
          conversation_id: conversationId,
          event_type: { $in: ["message.received", "message.sent"] },
          mensaje_direccion: { $in: ["incoming", "outgoing"] },
        }, "-mensaje_enviado_en", 100);

        const clavesMensaje = new Set();
        const registrarClaves = (mensaje) => {
          [mensaje.id, mensaje.zernioMessageId, mensaje.platformMessageId]
            .filter(Boolean)
            .forEach((valor) => clavesMensaje.add(String(valor)));
        };
        mensajesNormalizados.forEach(registrarClaves);

        const mensajesDesdeWebhook = (eventosLocales || [])
          .filter((evento) => evento.processing_status !== "IGNORED")
          .map((evento) => {
            const zernioMessageId = String(evento.zernio_message_id || "");
            const platformMessageId = String(evento.platform_message_id || "");
            const id = zernioMessageId || platformMessageId || String(evento.event_id || evento.id);
            const interaccion = (() => {
              try { return JSON.parse(evento.mensaje_interaccion_json || "{}"); }
              catch { return {}; }
            })();
            const mensaje = {
              id,
              zernioMessageId,
              platformMessageId,
              texto: String(evento.mensaje_texto || ""),
              propio: evento.mensaje_direccion === "outgoing",
              autor: String(evento.mensaje_remitente || ""),
              fecha: String(evento.mensaje_enviado_en || evento.event_timestamp || evento.received_at || ""),
              interaccion,
              adjuntos: (Array.isArray(evento.mensaje_adjuntos) ? evento.mensaje_adjuntos : []).map((adjunto) => ({
                url: adjunto?.url_temporal || adjunto?.url || "",
                refreshUrl: adjunto?.refresh_url || "",
                tipo: adjunto?.tipo || "file",
                mimeType: adjunto?.mime_type || "",
                nombre: adjunto?.nombre || "",
                mediaId: adjunto?.media_id || "",
                caption: adjunto?.caption || "",
                size: Number(adjunto?.size_bytes || 0) || 0,
              })),
            };
            const claves = [id, zernioMessageId, platformMessageId].filter(Boolean).map(String);
            if (claves.some((clave) => clavesMensaje.has(clave))) return null;
            claves.forEach((clave) => clavesMensaje.add(clave));
            return mensaje;
          })
          .filter(Boolean);

        const mensajesReconciliados = [...mensajesNormalizados, ...mensajesDesdeWebhook]
          .sort((a, b) => (Date.parse(b.fecha || "") || 0) - (Date.parse(a.fecha || "") || 0));

        // Enriquece únicamente con estados locales P0, dentro del tenant, perfil,
        // cuenta y conversación ya autorizados. No se infiere lectura desde el proveedor.
        const salidasLocales = await base44.asServiceRole.entities.ZernioMensajeSalida.filter({
          tenant_id: tenantId,
          profile_id: workspace.profile_id,
          account_id: accountId,
          conversation_id: conversationId,
        }, "-fecha_creacion", 100);
        const mensajesConEstado = mensajesReconciliados.map((mensaje) => {
          if (!mensaje.propio) return mensaje;
          const salida = (salidasLocales || []).find((registro) =>
            (mensaje.zernioMessageId && registro.zernio_message_id === mensaje.zernioMessageId) ||
            (mensaje.platformMessageId && [registro.platform_message_id, registro.zernio_message_id].includes(mensaje.platformMessageId)) ||
            // En el endpoint REST de mensajes, "id" puede ser el ID de plataforma (WAMID)
            // aunque el ID interno de Zernio venga en un campo separado o no venga expuesto.
            // Comparar contra ambos IDs locales evita perder el estado ya correlacionado.
            (mensaje.id && [registro.zernio_message_id, registro.platform_message_id].includes(mensaje.id))
          );
          return salida ? {
            ...mensaje,
            estado_envio: String(salida.status || ""),
            enviado_en: salida.sent_at || "",
            entregado_en: salida.delivered_at || "",
            leido_en: salida.read_at || "",
            error_envio: salida.last_error || "",
          } : mensaje;
        });
        return json({
          messages: mensajesConEstado,
          has_more: Boolean(data?.pagination?.hasMore),
          next_cursor: data?.pagination?.nextCursor || "",
          conversation: resolucion.raw,
          zona_horaria: zonaHoraria,
        });
      }

      const message = String(body.message || "").trim();
      const attachmentUrl = String(body.attachmentUrl || "").trim();
      const attachmentType = String(body.attachmentType || "").toLowerCase();
      const attachmentName = String(body.attachmentName || "").trim().slice(0, 180);
      const sizeBytes = Number(body.sizeBytes || 0);
      if (!message && !attachmentUrl) return json({ error: "Escribe un mensaje o adjunta un archivo." }, 400);
      if (message.length > 6000) return json({ error: "El mensaje supera el límite de 6.000 caracteres." }, 400);
      if (attachmentUrl && !/^https:\/\//i.test(attachmentUrl)) {
        return json({ error: "La URL del adjunto debe usar HTTPS." }, 400);
      }
      if (attachmentUrl && !["image", "file"].includes(attachmentType)) {
        return json({ error: "Tipo de adjunto no admitido." }, 400);
      }
      const tipoPayload = attachmentUrl ? (attachmentType === "image" ? "image" : "file") : "text";
      const resultadoEnvio = await sendZernioMessage({
        db: base44.asServiceRole.entities,
        apiKey,
        tenant: {
          tenant_id: tenantId,
          empresa_id: membership.empresa_id || "",
          sede_id: membership.sede_id || "",
          profile_id: workspace.profile_id,
        },
        conversation: {
          id: conversationId,
          account_id: accountId,
          canal: resolucion.conversacion.canal,
        },
        actor: { id: user.id, label: user.email || user.full_name || user.id },
        origin: "HUMAN",
        payload: {
          type: tipoPayload,
          text: message,
          ...(attachmentUrl ? {
            attachmentUrl,
            attachmentName,
            sizeBytes,
          } : {}),
        },
        idempotencyKey: String(body.idempotencyKey || ""),
      });
      return json({
        data: resultadoEnvio.data,
        messageRecordId: resultadoEnvio.record?.id || "",
        duplicate: Boolean(resultadoEnvio.duplicate),
        idempotencyKey: resultadoEnvio.idempotencyKey,
      });
    }

    return json({ error: "Acción no reconocida." }, 400);
  } catch (error) {
    console.error("zernioMarketing:", error);
    const status = error.status && error.status >= 400 && error.status < 600 ? error.status : 500;
    return json({
      error: error.message || "Error de integración con Zernio.",
      details: error.details || undefined,
    }, status);
  }
}