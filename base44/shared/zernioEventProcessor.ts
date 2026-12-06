/**
 * Motor de procesamiento de eventos webhook de Zernio.
 * Compartido por el procesador invocado desde el workflow y por la recuperación programada.
 * Todas las mutaciones se hacen con asServiceRole (el evento ya fue autenticado por firma HMAC
 * en el receptor y persistido).
 *
 * Identidad: primero el id interno de Zernio; si el CRM aún no lo tiene, se admite el id de
 * plataforma solo en Instagram y siempre validando tenant, workspace, cuenta y canal.
 *
 * Recuperación: un evento cuya conversación todavía no está indexada NO consume intentos:
 * queda PENDING con una espera acotada y se reprocesa tras una sincronización del índice.
 * Los errores determinísticos no se reintentan.
 *
 * Fencing: cada reclamación escribe un `processor_token` único. Toda transición final y toda
 * escritura de atribución exigen ese token, de modo que un procesador antiguo nunca puede
 * cerrar ni sobrescribir el resultado de una reclamación posterior.
 */

import { resolveEventConversation, platformFallbackAllowed, compararMensajeEntrante, normalizarInstante } from "./zernioIdentity.ts";
import { zonaHorariaTenant } from "./zernioWorkspace.ts";
import { resolverConversacion } from "./zernioInbox.ts";
import { aplicarEstadoMensajeSaliente } from "./zernioMessageEngine.ts";
import { registrarEntradaSLA, cerrarCicloSLA } from "./slaConversacion.ts";
import { reservarValoracionDesdeSeleccion } from "./reservaValoracion.ts";
import { estadoInicialSenalInbox } from "./zernioInboxSignal.ts";
import { sincronizarAvatarPaciente } from "./patientAvatarSync.ts";

export const MAX_ATTEMPTS = 5;
export const MAX_INDEX_WAITS = 12;
export const INDEX_WAIT_MS = 5 * 60_000;
export const STALE_PROCESSING_MS = 10 * 60_000;
export const MAX_SYNC_RETRIES = 3;
export const SUPPORTED_CHANNELS = ["instagram", "facebook", "whatsapp"];

const nowIso = () => new Date().toISOString();
const str = (value: unknown, max = 200) => String(value ?? "").trim().slice(0, max);

/** Fecha y hora regional con el formato de Config. Regional (zona explícita). */
export function regionalNow(zona = "America/Bogota") {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: zona || "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date()).replace("T", " ").slice(0, 16);
}

/**
 * Zona horaria de Config. Regional dentro del tenant autorizado del evento.
 * No existe consulta global ambigua: sin configuración del tenant se usa el respaldo documentado.
 */
export async function zonaHorariaConfig(db, tenantId = "") {
  return await zonaHorariaTenant(db, tenantId);
}

export function tokenMatches(expected, supplied) {
  const a = String(expected || "");
  const b = String(supplied || "");
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function retryAt(attempt) {
  const delayMs = Math.min(16 * 60_000, 60_000 * (2 ** Math.max(0, attempt - 1)));
  return new Date(Date.now() + delayMs).toISOString();
}

function isDue(value) {
  if (!value) return true;
  const ts = Date.parse(value);
  return !Number.isFinite(ts) || ts <= Date.now();
}

function resolverSeleccionHorarioTexto(mensaje, opciones) {
  const normal = str(mensaje, 300).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9: ]/g, " ").replace(/\s+/g, " ").trim();
  const meses = { ene: 1, enero: 1, feb: 2, febrero: 2, mar: 3, marzo: 3, abr: 4, abril: 4, may: 5, mayo: 5, jun: 6, junio: 6, jul: 7, julio: 7, ago: 8, agosto: 8, sep: 9, sept: 9, septiembre: 9, oct: 10, octubre: 10, nov: 11, noviembre: 11, dic: 12, diciembre: 12 };
  const match = normal.match(/\b(\d{1,2})\s+(ene|enero|feb|febrero|mar|marzo|abr|abril|may|mayo|jun|junio|jul|julio|ago|agosto|sep|sept|septiembre|oct|octubre|nov|noviembre|dic|diciembre)\s+(?:de\s+\d{4}\s+)?(\d{1,2})(?::(\d{2}))?\s*(a|p|am|pm)?\b/);
  if (!match) return null;
  const dia = Number(match[1]), mes = meses[match[2]], hh = Number(match[3]), mm = Number(match[4] || 0);
  const sufijo = match[5] || "";
  const hora24 = sufijo.startsWith("p") ? (hh % 12) + 12 : sufijo.startsWith("a") ? hh % 12 : hh;
  return (Array.isArray(opciones) ? opciones : []).find((op) => {
    const [, mesOp, diaOp] = str(op?.fecha).split("-").map(Number);
    const [horaOp, minutoOp] = str(op?.hora).split(":").map(Number);
    return diaOp === dia && mesOp === mes && horaOp === hora24 && minutoOp === mm;
  }) || null;
}

/** Solo RECEIVED/PENDING pueden entrar al ciclo automático. FAILED requiere revisión manual. */
export function isRecoveryEligibleStatus(status: unknown): boolean {
  return status === "RECEIVED" || status === "PENDING";
}

/**
 * Cierra el evento solo si sigue en uno de los estados esperados y, cuando se indica,
 * si la reclamación vigente sigue siendo la de este procesador (fencing por token).
 * Devuelve false cuando otra invocación ya lo cerró o tomó el control (no se confirma nada).
 */
async function finalize(db, eventId, patch, expected = ["PROCESSING"], zona = "America/Bogota", token = "", match = {}) {
  const query = { id: eventId, processing_status: { $in: expected }, ...(token ? { processor_token: token } : {}), ...match };
  const resultado = await db.ZernioWebhookEvent.updateMany(query, {
    $set: {
      ...patch,
      modificado_por: "zernio_processor",
      fecha_modificacion: regionalNow(zona),
    },
  });
  return Number(resultado?.updated || 0) === 1;
}

async function retryOrFail(db, event, attempt, code, note, zona, token) {
  if (attempt >= MAX_ATTEMPTS) {
    await finalize(db, event.id, {
      processing_status: "FAILED",
      last_error_code: code,
      processing_note: `${note} Se agotaron los ${MAX_ATTEMPTS} intentos; requiere revisión manual.`,
      next_attempt_at: "",
      processor_token: "",
      processed_at: nowIso(),
    }, ["PROCESSING"], zona, token);
    return { success: false, status: "FAILED", reason: code, httpStatus: 202 };
  }
  const reintento = retryAt(attempt);
  await finalize(db, event.id, {
    processing_status: "PENDING",
    last_error_code: code,
    processing_note: `${note} Reintento programado (intento ${attempt}/${MAX_ATTEMPTS}).`,
    next_attempt_at: reintento,
    processor_token: "",
  }, ["PROCESSING"], zona, token);
  return { success: false, status: "PENDING", reason: code, retry_at: reintento, httpStatus: 202 };
}

/**
 * Fallo determinístico: no se aplica atribución y no se reintenta,
 * porque reintentar no puede cambiar el resultado.
 */
async function terminalFailure(db, event, code, note, zona, token, attempts) {
  const cerrado = await finalize(db, event.id, {
    processing_status: "FAILED",
    ...(typeof attempts === "number" ? { processing_attempts: attempts } : {}),
    last_error_code: code,
    processing_note: `${note} No se aplicó atribución y no se reintentará.`,
    next_attempt_at: "",
    processor_token: "",
    processed_at: nowIso(),
  }, ["PROCESSING"], zona, token);
  if (!cerrado) return { success: false, status: "PROCESSING", reason: "FINALIZE_CONFLICT", httpStatus: 202 };
  return { success: false, status: "FAILED", reason: code, httpStatus: 202 };
}

/**
 * La conversación todavía no está indexada: error transitorio de datos, no de identidad.
 * No consume intentos de procesamiento (se devuelve el contador previo) y espera de forma
 * acotada a que una sincronización del índice cree la fila.
 */
async function waitForIndex(db, event, attempts, zona, token) {
  const esperas = (Number(event.index_wait_count) || 0) + 1;

  if (esperas > MAX_INDEX_WAITS) {
    return await terminalFailure(
      db, event,
      "CONVERSATION_NOT_INDEXED",
      `La conversación no se indexó tras ${MAX_INDEX_WAITS} esperas; sincroniza el índice del inbox.`,
      zona, token, attempts,
    );
  }

  const reintento = new Date(Date.now() + INDEX_WAIT_MS).toISOString();
  const cerrado = await finalize(db, event.id, {
    processing_status: "PENDING",
    processing_attempts: attempts,
    index_wait_count: esperas,
    last_error_code: "CONVERSATION_NOT_FOUND",
    processing_note: `La conversación aún no está indexada; espera ${esperas}/${MAX_INDEX_WAITS} sin consumir intentos.`,
    next_attempt_at: reintento,
    processor_token: "",
  }, ["PROCESSING"], zona, token);
  if (!cerrado) return { success: false, status: "PROCESSING", reason: "FINALIZE_CONFLICT", httpStatus: 202 };
  return { success: false, status: "PENDING", reason: "CONVERSATION_NOT_FOUND", retry_at: reintento, httpStatus: 202 };
}

/**
 * La conversación debe pertenecer a la misma cuenta y canal del evento.
 * En `strict` (resolución por id de plataforma) ambos valores deben existir y coincidir:
 * una coincidencia de identificador por sí sola nunca basta para asociar.
 */
function conversationScopeMismatch(current, event, strict = false) {
  const cuenta = str(current?.cuenta_id);
  const cuentaEvento = str(event?.account_id);
  if (cuenta && cuentaEvento) {
    if (cuenta !== cuentaEvento) {
      return {
        code: "CONVERSATION_ACCOUNT_MISMATCH",
        note: "La conversación pertenece a otra cuenta de la misma clínica.",
      };
    }
  } else if (strict) {
    return {
      code: "CONVERSATION_ACCOUNT_UNVERIFIED",
      note: "No se pudo verificar la cuenta de la conversación candidata.",
    };
  }

  const canal = str(current?.canal).toLowerCase();
  const canalEvento = str(event?.canal).toLowerCase();
  if (canal && canalEvento) {
    if (canal !== canalEvento) {
      return {
        code: "CONVERSATION_CHANNEL_MISMATCH",
        note: "La conversación pertenece a otro canal.",
      };
    }
  } else if (strict) {
    return {
      code: "CONVERSATION_CHANNEL_UNVERIFIED",
      note: "No se pudo verificar el canal de la conversación candidata.",
    };
  }
  return null;
}

/**
 * Resuelve duplicados técnicos solo cuando todas las filas representan exactamente
 * la misma conversación dentro del mismo tenant, perfil, cuenta y canal.
 * No combina ni elimina filas. Prefiere la fila que ya contiene el mensaje del evento;
 * si no existe, elige la fila con mayor integridad y actualización más reciente.
 * Asignaciones humanas contradictorias mantienen el caso en estado ambiguo.
 */
export function seleccionarConversacionCanonica(candidatos: any[], event: any) {
  const filas = Array.isArray(candidatos) ? candidatos.filter(Boolean) : [];
  if (!filas.length) return { record: null, error: "" };
  if (filas.length === 1) return { record: filas[0], error: "" };

  const mismaIdentidad = filas.every((fila) =>
    str(fila.tenant_id) === str(event.tenant_id) &&
    str(fila.profile_id) === str(event.profile_id) &&
    str(fila.conversacion_id) === str(filas[0].conversacion_id) &&
    str(fila.cuenta_id) === str(event.account_id) &&
    str(fila.canal).toLowerCase() === str(event.canal).toLowerCase()
  );
  if (!mismaIdentidad) return { record: null, error: "AMBIGUOUS_CONVERSATION" };

  const asignaciones = [...new Set(filas.map((fila) => str(fila.asignado_user_id)).filter(Boolean))];
  if (asignaciones.length > 1) return { record: null, error: "AMBIGUOUS_CONVERSATION_ASSIGNMENT" };

  const idsMensaje = new Set([
    str(event.platform_message_id),
    str(event.zernio_message_id),
    str(event.message_id),
  ].filter(Boolean));
  const timestampEvento = normalizarInstante(event.mensaje_enviado_en || event.event_timestamp);
  const puntaje = (fila: any) => {
    let score = 0;
    const idMensaje = str(fila.ultimo_mensaje_id);
    if (idMensaje && idsMensaje.has(idMensaje)) score += 10000;
    const fechaMensaje = normalizarInstante(fila.ultimo_mensaje_enviado_en);
    if (fechaMensaje && timestampEvento && fechaMensaje === timestampEvento) score += 5000;
    if (idMensaje) score += 100;
    if (fechaMensaje) score += 50;
    if (str(fila.asignado_user_id)) score += 25;
    if (str(fila.ultimo_mensaje)) score += 10;
    if (str(fila.meta_ad_id)) score += 5;
    const updated = Date.parse(fila.updated_date || fila.created_date || "") || 0;
    return { score, updated };
  };
  const ordenadas = [...filas].sort((a, b) => {
    const pa = puntaje(a), pb = puntaje(b);
    return pb.score - pa.score || pb.updated - pa.updated || str(a.id).localeCompare(str(b.id));
  });
  return { record: ordenadas[0], error: "", duplicateCount: filas.length };
}

/**
 * Resuelve y materializa una conversación Instagram cuando el evento contiene
 * el ID interno y el ID de plataforma, pero el índice local aún no existe.
 * La consulta remota exige accountId del evento y valida perfil, cuenta, canal e ID.
 * La clave local continúa siendo el ID de plataforma, que es el que devuelve el Inbox REST.
 */
async function materializarConversacionInstagram(db, event, identity, apiKey, zona) {
  if (!apiKey || !identity?.platformId || !platformFallbackAllowed(event?.canal)) return null;

  try {
    const workspaces = await db.ZernioWorkspace.filter({
      tenant_id: event.tenant_id,
      profile_id: event.profile_id,
    }, null, 2);
    if (!Array.isArray(workspaces) || workspaces.length !== 1) return null;
    const workspace = workspaces[0];

    const resolucion = await resolverConversacion({
      db,
      apiKey,
      workspace,
      tenantId: event.tenant_id,
      conversationId: identity.internalId || identity.platformId,
      platformConversationId: identity.platformId,
      accountId: event.account_id,
    });
    if (resolucion.error) {
      if (resolucion.error === "CONVERSATION_OUT_OF_SCOPE" ||
          resolucion.error === "AMBIGUOUS_CONVERSATION" ||
          resolucion.error === "CONVERSATION_ACCOUNT_MISMATCH" ||
          resolucion.error === "CONVERSATION_CHANNEL_MISMATCH" ||
          resolucion.error === "REMOTE_CONVERSATION_ID_MISMATCH" ||
          resolucion.error === "REMOTE_CONVERSATION_INVALID" ||
          resolucion.error === "PLATFORM_CONVERSATION_MISMATCH") {
        return { error: resolucion.error };
      }
      return null;
    }

    const remote = resolucion.conversacion;
    if (!remote || remote.id !== identity.platformId ||
        remote.cuenta_id !== event.account_id ||
        String(remote.canal || "").toLowerCase() !== "instagram") {
      return { error: "REMOTE_CONVERSATION_SCOPE_MISMATCH" };
    }
    const existentes = await db.ZernioConversacion.filter({
      tenant_id: event.tenant_id,
      profile_id: event.profile_id,
      conversacion_id: identity.platformId,
      cuenta_id: event.account_id,
      canal: "instagram",
    }, "-updated_date", 50);
    if (existentes.length) {
      const seleccion = seleccionarConversacionCanonica(existentes, event);
      if (seleccion.error) return { error: seleccion.error };
      if (seleccion.record) return { record: seleccion.record };
    }

    const fecha = regionalNow(zona);
    const datos = {
      conversacion_id: identity.platformId,
      profile_id: event.profile_id,
      canal: "instagram",
      cuenta_id: event.account_id,
      contacto_nombre: remote.contacto_nombre || event.mensaje_remitente || "Contacto",
      contacto_avatar: remote.contacto_avatar || "",
      ultimo_mensaje: remote.ultimo_mensaje || "",
      ultima_actividad: remote.ultima_actividad || "",
      estado_seguimiento: "Pendiente",
      asignado_user_id: "",
      asignado_nombre: "",
      origen_lead_tipo: "NO_IDENTIFICADO",
      origen_lead_subtipo: "NO_IDENTIFICADO",
      origen_lead_confirmado: false,
      tenant_id: event.tenant_id,
      empresa_id: event.empresa_id || "",
      sede_id: event.sede_id || "",
      creado_por: "zernio_event_resolver",
      fecha_creacion: fecha,
      modificado_por: "zernio_event_resolver",
      fecha_modificacion: fecha,
    };

    try {
      await db.ZernioConversacion.create(datos);
    } catch {
      // Puede ganar otra entrega concurrente; se relee antes de declarar fallo.
    }
    const creadas = await db.ZernioConversacion.filter({
      tenant_id: event.tenant_id,
      profile_id: event.profile_id,
      conversacion_id: identity.platformId,
    }, null, 2);
    if (creadas.length !== 1) return { error: creadas.length > 1 ? "AMBIGUOUS_CONVERSATION" : "CONVERSATION_INDEX_CREATE_FAILED" };
    return { record: creadas[0], created: true };
  } catch {
    // Un fallo temporal de Zernio no cambia el contrato de reintento existente.
    return null;
  }
}

/**
 * Sincroniza el resumen de la conversación con el mensaje entrante.
 * Es independiente de la atribución publicitaria: el texto y la actividad se guardan
 * aunque el evento no traiga ninguna referencia de anuncio.
 *
 * Idempotencia y concurrencia:
 * - Un mensaje ya registrado (mismo id) no se vuelve a escribir.
 * - Un mensaje más antiguo que el vigente nunca sobrescribe el resumen.
 * - Con instantes iguales se desempata por id de mensaje (orden estable).
 * - La escritura es condicional sobre un único registro identificado por id; si `updated`
 *   no es 1 se perdió una carrera, se relee la fila y se reevalúa el orden (máximo acotado).
 */
async function sincronizarResumen(db, event, current, zona) {
  // Clave de idempotencia del resumen: el id de plataforma es la referencia documentada;
  // el id interno del mensaje y la clave de correlación REST son alternativas compatibles.
  const entrante = {
    id: str(event.platform_message_id || event.zernio_message_id || event.message_id),
    sentAt: normalizarInstante(event.mensaje_enviado_en || event.event_timestamp),
  };
  if (!entrante.id && !entrante.sentAt) return { aplicado: false, motivo: "SIN_IDENTIDAD_DE_MENSAJE" };

  const textoPresente = event.mensaje_texto_presente === true;
  const texto = str(event.mensaje_texto ?? "", 2000);
  const direccion = str(event.mensaje_direccion, 20) || "incoming";

  let fila = current;
  for (let intento = 0; intento < MAX_SYNC_RETRIES; intento++) {
    const orden = compararMensajeEntrante(entrante, fila);
    if (orden === "IGUAL") return { aplicado: false, motivo: "MENSAJE_YA_SINCRONIZADO" };
    if (orden === "ANTERIOR") return { aplicado: false, motivo: "MENSAJE_ANTERIOR" };

    const cambios: Record<string, unknown> = {
      ultimo_mensaje_id: entrante.id,
      ultimo_mensaje_enviado_en: entrante.sentAt,
      ultima_actividad: entrante.sentAt || str(fila?.ultima_actividad),
      ultimo_mensaje_direccion: direccion,
      modificado_por: "zernio_webhook",
      fecha_modificacion: regionalNow(zona),
    };
    // El texto solo se escribe cuando el proveedor lo envió: ausente y vacío no son lo mismo.
    if (textoPresente) cambios.ultimo_mensaje = texto;

    const guarda: Record<string, unknown> = { id: fila.id };
    if (fila.updated_date) {
      guarda.updated_date = fila.updated_date;
    } else {
      guarda.ultimo_mensaje_id = fila.ultimo_mensaje_id ?? "";
      guarda.ultima_actividad = fila.ultima_actividad ?? "";
    }

    const resultado = await db.ZernioConversacion.updateMany(guarda, { $set: cambios });
    if (Number(resultado?.updated || 0) === 1) return { aplicado: true, motivo: "SINCRONIZADO" };

    // Carrera perdida: se relee el estado vigente antes de volver a decidir.
    const releidas = await db.ZernioConversacion.filter({ id: fila.id }, null, 1);
    const vigente = (releidas || [])[0];
    if (!vigente) return { aplicado: false, motivo: "CONVERSACION_NO_ENCONTRADA" };
    fila = vigente;
  }

  return { aplicado: false, motivo: "CONFLICTO_CONCURRENCIA" };
}

/**
 * Procesa una respuesta del Flow CEKC. Solo se invoca después de validar tenant,
 * cuenta, canal y conversación, y bajo la reclamación con fencing del evento.
 * El registro Consent conserva la evidencia de aceptación sin duplicar el evento.
 */
async function procesarRespuestaWhatsAppFlow(db, event, conversation, flowData, zona) {
  const value = (key: string, max = 200) => str(flowData?.[key], max);
  const documentType = value("document_type", 8).toUpperCase();
  const documentNumber = value("document_number", 30).replace(/[.\s-]/g, "");
  const firstName = value("first_name", 100);
  const lastName = value("last_name", 100);
  const phone = value("phone", 30).replace(/[\s()-]/g, "");
  const email = value("email", 180).toLowerCase();
  const consent = flowData?.consent === true || String(flowData?.consent ?? "").toLowerCase() === "true";

  if (!["CC", "CE", "TI", "PA", "RC"].includes(documentType)) return { ok: false, code: "FLOW_DOCUMENT_TYPE_INVALID", note: "El Flow devolvió un tipo de documento no admitido." };
  if (!/^[A-Za-z0-9]{5,20}$/.test(documentNumber)) return { ok: false, code: "FLOW_DOCUMENT_NUMBER_INVALID", note: "El Flow devolvió un número de documento inválido." };
  if (firstName.length < 2 || lastName.length < 2) return { ok: false, code: "FLOW_NAME_INVALID", note: "El Flow no devolvió nombres y apellidos válidos." };
  if (!/^\+?[0-9]{7,15}$/.test(phone)) return { ok: false, code: "FLOW_PHONE_INVALID", note: "El Flow devolvió un celular inválido." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, code: "FLOW_EMAIL_INVALID", note: "El Flow devolvió un correo inválido." };
  if (!consent) return { ok: false, code: "FLOW_CONSENT_MISSING", note: "La respuesta del Flow no acredita la aceptación del tratamiento de datos." };

  const tenantId = str(event.tenant_id, 128);
  const empresaId = str(conversation.empresa_id || event.empresa_id, 128);
  const sedeId = str(conversation.sede_id || event.sede_id, 128);
  if (!tenantId || !empresaId || !sedeId || conversation.tenant_id !== tenantId) {
    return { ok: false, code: "FLOW_SCOPE_INCOMPLETE", note: "No se pudo verificar el alcance tenant, empresa y sede de la conversación." };
  }

  const matches = await db.Patient.filter({
    tenant_id: tenantId,
    empresa_id: empresaId,
    document_type: documentType,
    document_number: documentNumber,
  }, null, 5);
  if ((matches || []).length > 1) {
    return { ok: false, code: "FLOW_PATIENT_AMBIGUOUS", note: "Hay más de un paciente con el mismo documento dentro de la empresa; requiere conciliación manual." };
  }

  const fullName = [firstName, lastName].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  const existing = (matches || [])[0] || null;
  const patientData = {
    first_name: firstName,
    last_name: lastName,
    full_name: fullName,
    document_type: documentType,
    document_number: documentNumber,
    phone,
    whatsapp: phone,
    email,
    status: "Activo",
    tenant_id: tenantId,
    empresa_id: empresaId,
    sede_id: sedeId,
    estado_relacion: existing?.estado_relacion === "PACIENTE" ? "PACIENTE" : "LEAD",
  };
  const patient = existing
    ? await db.Patient.update(existing.id, patientData)
    : await db.Patient.create(patientData);

  const consentMarker = `WHATSAPP_FLOW_EVENT:${str(event.event_id, 160)}`;
  const consentRows = await db.Consent.filter({
    tenant_id: tenantId,
    empresa_id: empresaId,
    patient_id: patient.id,
  }, "-created_date", 100);
  const existingConsent = (consentRows || []).some((row: any) => String(row.notes || "").includes(consentMarker));
  if (!existingConsent) {
    await db.Consent.create({
      patient_id: patient.id,
      consent_type: "General",
      consent_date: regionalNow(zona).slice(0, 10),
      digital_acceptance: true,
      signature_name: fullName,
      notes: `${consentMarker} | Versión CEKC-LEAD-2026-12-05 | Política: https://www.karocruz.com/politica-de-privacidad | Autorizo de manera previa, expresa e informada a Centro Estético Karo Cruz para recolectar, almacenar y utilizar mis datos personales con la finalidad de gestionar esta solicitud y contactarme en relación con los servicios de mi interés. He sido informado sobre mis derechos como titular y sobre los canales para ejercerlos.`,
      tenant_id: tenantId,
      empresa_id: empresaId,
      sede_id: sedeId,
    });
  }

  await db.ZernioConversacion.update(conversation.id, { patient_id: patient.id });
  await sincronizarAvatarPaciente(db, {
    patientId: patient.id,
    avatarUrl: conversation.contacto_avatar,
    tenantId,
    empresaId,
  });
  return { ok: true, patientId: patient.id, created: !existing };
}

/**
 * Procesa un evento ya persistido. Devuelve un resultado técnico sin datos sensibles.
 * `event` es el registro leído de ZernioWebhookEvent.
 */
export async function processZernioEvent(db, event, options: any = {}) {
  const apiKey = String(options?.apiKey || "");
  if (!event?.id) return { success: false, status: "NOT_FOUND", httpStatus: 404 };

  const zona = await zonaHorariaConfig(db, event.tenant_id);
  const status = String(event.processing_status || "RECEIVED");

  if (status === "PROCESSED" || status === "IGNORED") {
    return { success: true, duplicate: true, status };
  }
  if (status === "FAILED") {
    // Estado final: los eventos ya cerrados (incluidos los históricos fuera de alcance)
    // no se reprocesan automáticamente.
    return { success: false, status: "FAILED", reason: event.last_error_code || "FAILED", httpStatus: 202 };
  }
  if (status === "PROCESSING") {
    const started = Date.parse(event.processing_started_at || "") || 0;
    if (Date.now() - started < STALE_PROCESSING_MS) {
      return { success: false, status: "PROCESSING", reason: "BUSY", httpStatus: 202 };
    }
  }

  const attempts = Number(event.processing_attempts) || 0;
  if (attempts >= MAX_ATTEMPTS) {
    await finalize(db, event.id, {
      processing_status: "FAILED",
      last_error_code: "MAX_ATTEMPTS_REACHED",
      processing_note: `Se agotaron los ${MAX_ATTEMPTS} intentos; requiere revisión manual.`,
      next_attempt_at: "",
      processor_token: "",
    }, [status], zona);
    return { success: false, status: "FAILED", reason: "MAX_ATTEMPTS_REACHED", httpStatus: 202 };
  }
  if (!isDue(event.next_attempt_at)) {
    return { success: false, status, reason: "RETRY_NOT_DUE", httpStatus: 202 };
  }

  const attempt = attempts + 1;
  const token = crypto.randomUUID();

  // Reclamación atómica con token de fencing: solo una invocación pasa de
  // RECEIVED/PENDING a PROCESSING e instala su token.
  const claim = await db.ZernioWebhookEvent.updateMany(
    { id: event.id, processing_status: status },
    {
      $set: {
        processing_status: "PROCESSING",
        processing_started_at: nowIso(),
        processing_attempts: attempt,
        next_attempt_at: "",
        last_error_code: "",
        processing_note: `Procesamiento iniciado (intento ${attempt}/${MAX_ATTEMPTS}).`,
        processor_token: token,
        modificado_por: "zernio_processor",
        fecha_modificacion: regionalNow(zona),
      },
    },
  );
  if (Number(claim?.updated || 0) !== 1) {
    return { success: false, status: "PROCESSING", reason: "CONCURRENT_CLAIM", httpStatus: 202 };
  }

  const canal = String(event.canal || "").toLowerCase();
  if (!SUPPORTED_CHANNELS.includes(canal)) {
    await finalize(db, event.id, {
      processing_status: "IGNORED",
      processing_note: "Ignorado: canal fuera del alcance Instagram/WhatsApp.",
      processed_at: nowIso(),
      next_attempt_at: "",
      processor_token: "",
      last_error_code: "",
    }, ["PROCESSING"], zona, token);
    return { success: true, status: "IGNORED", reason: "CHANNEL_OUT_OF_SCOPE" };
  }

  try {
    const eventType = String(event.event_type || "").toLowerCase();
    const lifecycleEvents = new Set([
      "message.sent",
      "message.delivered",
      "message.read",
      "message.failed",
      "message.deleted",
    ]);

    if (lifecycleEvents.has(eventType)) {
      const lifecycle = await aplicarEstadoMensajeSaliente(db, event);
      let slaClose = { closed: false, reason: "NO_MATCH" };
      if (lifecycle.matched && lifecycle.recordId && ["SENT", "DELIVERED", "READ"].includes(String(lifecycle.status || "").toUpperCase())) {
        const salidas = await db.ZernioMensajeSalida.filter({
          id: lifecycle.recordId,
          tenant_id: event.tenant_id,
          profile_id: event.profile_id,
          account_id: event.account_id,
        }, null, 1);
        if (salidas?.[0]) slaClose = await cerrarCicloSLA(db, { event, salida: salidas[0] });
      }
      const cerrado = await finalize(db, event.id, {
        processing_status: "PROCESSED",
        processing_note: lifecycle.matched
          ? `Evento ${eventType} aplicado al mensaje saliente local (${lifecycle.status || "sin cambio"}). SLA: ${slaClose.closed ? "ciclo cerrado" : slaClose.reason}.`
          : `Evento ${eventType} persistido; no se encontró una salida local correlacionable (${lifecycle.reason || "sin coincidencia"}).`,
        processed_at: nowIso(),
        next_attempt_at: "",
        processor_token: "",
        last_error_code: "",
      }, ["PROCESSING"], zona, token);
      if (!cerrado) return { success: false, status: "PROCESSING", reason: "FINALIZE_CONFLICT", httpStatus: 202 };

      // Notifica al CRM Inbox después de persistir el nuevo estado. La señal no contiene
      // contenido del mensaje y se deduplica por event_id.
      if (lifecycle.matched && event.empresa_id && event.conversation_id) {
        try {
          const identity = resolveEventConversation(event);
          let conversaciones = identity.internalId
            ? await db.ZernioConversacion.filter({
              tenant_id: event.tenant_id,
              profile_id: event.profile_id,
              conversacion_id: identity.internalId,
              cuenta_id: event.account_id,
              canal,
            }, "-updated_date", 5)
            : [];
          if (!conversaciones?.length && identity.platformId && platformFallbackAllowed(canal)) {
            conversaciones = await db.ZernioConversacion.filter({
              tenant_id: event.tenant_id,
              profile_id: event.profile_id,
              conversacion_id: identity.platformId,
              cuenta_id: event.account_id,
              canal,
            }, "-updated_date", 5);
          }
          const conversacionLocal = conversaciones?.[0];
          if (conversacionLocal?.id) {
            const existentes = await db.ZernioInboxSignal.filter({ evento_id: event.id }, null, 1);
            if (!existentes?.length) {
              await db.ZernioInboxSignal.create({
                tenant_id: str(event.tenant_id, 128),
                empresa_id: str(event.empresa_id, 128),
                sede_id: str(conversacionLocal.sede_id || event.sede_id, 128),
                evento_id: str(event.id, 128),
                conversation_record_id: str(conversacionLocal.id, 128),
                conversacion_id: str(conversacionLocal.conversacion_id, 200),
                canal,
                tipo_evento: "ESTADO_MENSAJE_ACTUALIZADO",
                occurred_at: str(event.event_timestamp || event.received_at || nowIso(), 64),
                ...estadoInicialSenalInbox("ESTADO_MENSAJE_ACTUALIZADO", nowIso()),
                processor_token: "",
                processing_started_at: "",
                processing_attempts: 0,
              });
            }
          }
        } catch (signalError) {
          console.error("zernio lifecycle inbox signal:", signalError?.message || signalError);
        }
      }
      return { success: true, status: "PROCESSED", lifecycle: lifecycle.status || "NO_MATCH" };
    }

    if (eventType === "reaction.received") {
      const cerrado = await finalize(db, event.id, {
        processing_status: "PROCESSED",
        processing_note: "Reacción recibida y metadatos conservados para representación en la bandeja.",
        processed_at: nowIso(),
        next_attempt_at: "",
        processor_token: "",
        last_error_code: "",
      }, ["PROCESSING"], zona, token);
      if (!cerrado) return { success: false, status: "PROCESSING", reason: "FINALIZE_CONFLICT", httpStatus: 202 };
      return { success: true, status: "PROCESSED", interaction: "REACTION" };
    }

    const esMensajeRecibido = eventType === "message.received";
    const tieneMensajeCompleto = Boolean(
      (str(event.zernio_message_id) || str(event.platform_message_id)) &&
      String(event.mensaje_direccion || "").toLowerCase() === "incoming" &&
      str(event.mensaje_enviado_en)
    );
    const tieneContenido = esMensajeRecibido && tieneMensajeCompleto;
    const tieneReferencia = Boolean(str(event.referral_ad_id) || str(event.referral_ref));

    // Un message.received sin los campos obligatorios del contrato no puede declararse PROCESSED.
    // No se intenta inferir IDs desde messageId/event.id ni se inventa sentAt.
    if (esMensajeRecibido && !tieneMensajeCompleto) {
      return await terminalFailure(
        db, event,
        "INCOMPLETE_MESSAGE_PAYLOAD",
        "message.received no contiene IDs tipados interno/plataforma, dirección incoming y sentAt verificables.",
        zona, token, attempts,
      );
    }

    // Eventos sin mensaje ni referencia (p. ej. conversation.started) pueden cerrarse como no-op.
    if (!esMensajeRecibido && !tieneReferencia) {
      const cerrado = await finalize(db, event.id, {
        processing_status: "PROCESSED",
        processing_note: "Procesado: evento sin contenido de mensaje ni referencia publicitaria; nada que sincronizar.",
        processed_at: nowIso(),
        next_attempt_at: "",
        processor_token: "",
        last_error_code: "",
      }, ["PROCESSING"], zona, token);
      if (!cerrado) return { success: false, status: "PROCESSING", reason: "FINALIZE_CONFLICT", httpStatus: 202 };
      return { success: true, status: "PROCESSED", attribution: "NONE" };
    }

    const identity = resolveEventConversation(event);
    const permitePlataforma = platformFallbackAllowed(event.canal);

    if (identity.strategy === "MISSING") {
      return await terminalFailure(
        db, event,
        "MISSING_CONVERSATION_ID",
        "El evento no aporta ningún identificador de conversación utilizable.",
        zona, token, attempts,
      );
    }

    // 1) Coincidencia por id interno de Zernio (clave primaria del CRM).
    let matches = identity.internalId
      ? await db.ZernioConversacion.filter({
        tenant_id: event.tenant_id,
        profile_id: event.profile_id,
        conversacion_id: identity.internalId,
        cuenta_id: event.account_id,
        canal,
      }, "-updated_date", 50)
      : [];
    let resolution = "INTERNAL";

    // 2) Alternativa por id de plataforma, solo donde identifica el hilo (Instagram).
    if (!matches?.length && identity.platformId && permitePlataforma) {
      const porPlataforma = await db.ZernioConversacion.filter({
        tenant_id: event.tenant_id,
        profile_id: event.profile_id,
        conversacion_id: identity.platformId,
        cuenta_id: event.account_id,
        canal,
      }, "-updated_date", 50);
      if (porPlataforma?.length) {
        matches = porPlataforma;
        resolution = "PLATFORM";
      }
    }

    // Duplicados idénticos dentro del mismo ámbito se resuelven sin cruzar cuentas
    // ni tenants. Si hay asignaciones humanas contradictorias, el evento se rechaza.
    if (matches?.length > 1) {
      const seleccion = seleccionarConversacionCanonica(matches, event);
      if (seleccion.error) {
        return await terminalFailure(
          db, event,
          seleccion.error,
          "Hay registros duplicados con identidad o asignación incompatible; requiere conciliación manual.",
          zona, token, attempts,
        );
      }
      matches = seleccion.record ? [seleccion.record] : [];
    }

    // Si falta el índice, resolver directamente por ID de plataforma + cuenta del evento.
    // Solo Instagram admite este fallback; WhatsApp nunca trata el teléfono como ID de hilo.
    if (!matches?.length && identity.platformId && permitePlataforma && apiKey) {
      const materializada = await materializarConversacionInstagram(db, event, identity, apiKey, zona);
      if (materializada?.error) {
        return await terminalFailure(
          db, event,
          materializada.error,
          "La consulta directa de conversación no superó las validaciones de identidad y alcance.",
          zona, token, attempts,
        );
      }
      if (materializada?.record) {
        matches = [materializada.record];
        resolution = "PLATFORM";
      }
    }

    if (!matches?.length) {
      // WhatsApp: un id de plataforma es el teléfono del paciente y un registro previo sin
      // contrato no permite asociar. Son fallos determinísticos, no esperas de índice.
      if (!permitePlataforma && identity.strategy !== "INTERNAL") {
        return await terminalFailure(
          db, event,
          "CONVERSATION_IDENTITY_UNRESOLVED",
          "El evento no aporta un identificador interno utilizable para esta conversación.",
          zona, token, attempts,
        );
      }
      return await waitForIndex(db, event, attempts, zona, token);
    }

    if (matches.length !== 1) {
      return await terminalFailure(
        db, event,
        "AMBIGUOUS_CONVERSATION",
        "Coincidencia ambigua de conversación; no se aplicó atribución.",
        zona, token, attempts,
      );
    }

    const current = matches[0];
    const scope = conversationScopeMismatch(current, event, resolution === "PLATFORM");
    if (scope) {
      return await terminalFailure(db, event, scope.code, scope.note, zona, token, attempts);
    }

    let interaction: any = {};
    try { interaction = JSON.parse(event.mensaje_interaccion_json || "{}"); } catch { interaction = {}; }
    const interactiveType = str(interaction?.interactiveType).toLowerCase();

    // Selección de una oferta del agente: se valida el payload, se reclama la opción
    // y se ejecuta la reserva automática. Si falta el lead o hay error transitorio,
    // el evento queda PENDING y puede reintentar sobre la misma oferta SELECCIONADA.
    const horarioPayload = str(
      interaction?.quickReplyPayload || interaction?.postbackPayload ||
      interaction?.interactiveId || event.mensaje_texto,
      1000,
    );
    let horarioMatch = horarioPayload.match(/^HORARIO:([A-Za-z0-9_-]{8,128}):([A-Za-z0-9_-]{8,128})$/);
    if (!horarioMatch && canal === "whatsapp" && str(event.mensaje_texto)) {
      // El contacto puede responder escribiendo "10 dic 11:00a" en vez de pulsar
      // el botón/lista. Resolver solo contra opciones reales de la oferta vigente.
      const ofertasTexto = await db.ZernioOfertaHorarios.filter({
        tenant_id: event.tenant_id,
        conversation_id: event.conversation_id,
        account_id: event.account_id,
        canal,
        estado: "ENVIADA",
      }, "-created_date", 5);
      for (const ofertaTexto of ofertasTexto || []) {
        let opcionesTexto = [];
        try { opcionesTexto = JSON.parse(String(ofertaTexto.opciones_json || "[]")); } catch { opcionesTexto = []; }
        const opcionTexto = resolverSeleccionHorarioTexto(event.mensaje_texto, opcionesTexto);
        if (opcionTexto?.opcion_id) {
          horarioMatch = [String(event.mensaje_texto), str(ofertaTexto.id), str(opcionTexto.opcion_id)];
          break;
        }
      }
    }
    if (horarioMatch) {
      const ownerHorario = await db.ZernioWebhookEvent.filter({
        id: event.id, processing_status: "PROCESSING", processor_token: token,
      }, null, 1);
      if (!(ownerHorario || []).length) {
        return { success: false, status: "PROCESSING", reason: "CLAIM_LOST", httpStatus: 202 };
      }
      const ofertaId = horarioMatch[1];
      const opcionId = horarioMatch[2];
      const ofertas = await db.ZernioOfertaHorarios.filter({
        id: ofertaId,
        tenant_id: event.tenant_id,
      }, null, 1);
      const oferta = ofertas?.[0] || null;
      if (!oferta) {
        return await terminalFailure(db, event, "SCHEDULE_OFFER_NOT_FOUND",
          "La selección hace referencia a una oferta inexistente o de otro tenant.", zona, token, attempts);
      }
      if (str(oferta.conversation_id) !== str(event.conversation_id)
        || str(oferta.account_id) !== str(event.account_id)
        || str(oferta.canal).toLowerCase() !== canal
        || str(oferta.profile_id) !== str(event.profile_id)
        || str(oferta.empresa_id) !== str(current.empresa_id)
        || str(oferta.sede_id) !== str(current.sede_id)) {
        return await terminalFailure(db, event, "SCHEDULE_OFFER_SCOPE_MISMATCH",
          "La oferta no pertenece a la misma conversación, cuenta, canal, empresa y sede del evento.", zona, token, attempts);
      }
      const seleccionReintentable = oferta.estado === "SELECCIONADA"
        && str(oferta.seleccion_opcion_id) === opcionId;
      if ((!seleccionReintentable && oferta.estado !== "ENVIADA")
        || (!seleccionReintentable && oferta.vence_at && Date.parse(oferta.vence_at) <= Date.now())) {
        return await terminalFailure(db, event, "SCHEDULE_OFFER_NOT_SELECTABLE",
          "La oferta ya no está vigente o no se encuentra en estado ENVIADA.", zona, token, attempts);
      }
      let opcionesOferta: any[] = [];
      try { opcionesOferta = JSON.parse(String(oferta.opciones_json || "[]")); } catch { opcionesOferta = []; }
      const opcion = Array.isArray(opcionesOferta)
        ? opcionesOferta.find((item) => str(item?.opcion_id) === opcionId)
        : null;
      if (!opcion || !/^\d{4}-\d{2}-\d{2}$/.test(str(opcion.fecha))
        || !/^\d{2}:\d{2}$/.test(str(opcion.hora))) {
        return await terminalFailure(db, event, "SCHEDULE_OPTION_INVALID",
          "La opción seleccionada no pertenece a la oferta o contiene datos inválidos.", zona, token, attempts);
      }
      const seleccionAt = nowIso();
      const seleccionActualizada = seleccionReintentable
        ? { updated: 0, already_selected: true }
        : await db.ZernioOfertaHorarios.updateMany({
          id: oferta.id,
          tenant_id: event.tenant_id,
          estado: "ENVIADA",
        }, {
          $set: {
            estado: "SELECCIONADA",
            seleccion_opcion_id: opcionId,
            seleccion_fecha: opcion.fecha,
            seleccion_hora: opcion.hora,
            seleccion_recibida_at: seleccionAt,
            disponibilidad_vigente: false,
            modificado_por: "zernio_webhook",
            fecha_modificacion: regionalNow(zona),
          },
        });
      if (!seleccionReintentable && Number(seleccionActualizada?.updated || 0) !== 1) {
        const refrescada = (await db.ZernioOfertaHorarios.filter({ id: oferta.id, tenant_id: event.tenant_id }, null, 1))?.[0];
        if (refrescada?.estado !== "SELECCIONADA" || str(refrescada.seleccion_opcion_id) !== opcionId) {
          return await terminalFailure(db, event, "SCHEDULE_SELECTION_CONFLICT",
            "La oferta fue seleccionada o modificada por otra operación; requiere revisión.", zona, token, attempts);
        }
      }
      // Las ofertas creadas por el agente reservan la valoración al elegir el contacto;
      // las enviadas manualmente por el equipo siguen pendientes de confirmación humana.
      let reserva: any = null;
      // Base44 puede guardar el usuario de servicio en creada_por_user_id incluso
      // cuando la oferta fue generada por el agente. La relación autoritativa es
      // agente_oferta_id en ESTA conversación, además del fallback histórico workflow:.
      const ofertaDelAgente = str(current.agente_oferta_id) === str(oferta.id)
        || str(oferta.creada_por_user_id).startsWith("workflow:");
      if (ofertaDelAgente && (Number(seleccionActualizada?.updated || 0) === 1 || seleccionReintentable)) {
        try {
          reserva = await reservarValoracionDesdeSeleccion({
            db, apiKey, oferta, opcion, crm: current, ahoraRegional: regionalNow(zona),
          });
        } catch (error: any) {
          reserva = { estado: "ERROR", motivo: str(error?.message, 160) };
          console.error("No se pudo reservar la valoración elegida:", reserva.motivo);
        }
      }
      // Un lead todavía no registrado o un fallo técnico NO cierran el evento.
      // Queda PENDING para reintentar la misma selección, incluso con oferta SELECCIONADA.
      if (ofertaDelAgente && reserva?.estado === "ERROR") {
        const resultadoReintento = await retryOrFail(
          db, event, attempts, "BOOKING_FAILED",
          reserva.motivo || "No fue posible completar la reserva automática.", zona, token,
        );
        return { ...resultadoReintento, interaction: "SCHEDULE_OPTION_SELECTED", offer_id: oferta.id, option_id: opcionId, booking_status: reserva.estado };
      }
      const cerradoHorario = await finalize(db, event.id, {
        processing_status: "PROCESSED",
        processing_note: reserva
          ? reserva.estado === "PENDIENTE_DATOS"
            ? "Horario elegido en oferta del agente. Solicitud de datos enviada por mensaje; reserva pendiente de captación del lead."
            : reserva.estado === "RESERVADA"
              ? `Horario elegido y cita confirmada. Cita: ${reserva.cita_id || "existente"}.`
              : `Horario elegido en oferta del agente. Reserva: ${reserva.estado}${reserva.motivo ? ` (${reserva.motivo})` : ""}.`
          : "Preferencia de horario recibida y registrada. Pendiente de revalidación y confirmación humana; no se creó una cita.",
        processed_at: nowIso(),
        next_attempt_at: "",
        processor_token: "",
        last_error_code: "",
      }, ["PROCESSING"], zona, token);
      if (!cerradoHorario) return { success: false, status: "PROCESSING", reason: "FINALIZE_CONFLICT", httpStatus: 202 };
      return {
        success: true,
        status: "PROCESSED",
        interaction: "SCHEDULE_OPTION_SELECTED",
        offer_id: oferta.id,
        option_id: opcionId,
        selected_date: opcion.fecha,
        selected_time: opcion.hora,
        appointment_created: reserva?.estado === "RESERVADA",
        booking_status: reserva?.estado || "NOT_ATTEMPTED",
      };
    }

    if (interactiveType === "nfm_reply") {
      if (canal !== "whatsapp") {
        return await terminalFailure(db, event, "FLOW_CHANNEL_INVALID", "Se recibió una respuesta nfm_reply fuera del canal WhatsApp.", zona, token, attempts);
      }
      const flowData = interaction?.flowResponse;
      if (!flowData || typeof flowData !== "object" || Array.isArray(flowData)) {
        return await terminalFailure(db, event, "FLOW_RESPONSE_MISSING", "Zernio notificó nfm_reply, pero no entregó flowResponseData utilizable.", zona, token, attempts);
      }
      const ownerFlow = await db.ZernioWebhookEvent.filter({
        id: event.id, processing_status: "PROCESSING", processor_token: token,
      }, null, 1);
      if (!(ownerFlow || []).length) {
        return { success: false, status: "PROCESSING", reason: "CLAIM_LOST", httpStatus: 202 };
      }
      const resultFlow = await procesarRespuestaWhatsAppFlow(db, event, current, flowData, zona);
      if (!resultFlow.ok) {
        return await terminalFailure(db, event, resultFlow.code, resultFlow.note, zona, token, attempts);
      }
      // Si el Flow completa la captación después de elegir horario, continuar la reserva.
      let reservaFlow: any = null;
      const ofertasFlow = await db.ZernioOfertaHorarios.filter({
        tenant_id: event.tenant_id,
        conversation_id: event.conversation_id,
        account_id: event.account_id,
        canal,
        estado: "SELECCIONADA",
      }, "-created_date", 5);
      const ofertaFlow = (ofertasFlow || []).find((o: any) =>
        String(o.profile_id || "") === str(event.profile_id)
        && String(o.empresa_id || "") === str(current.empresa_id)
        && String(o.sede_id || "") === str(current.sede_id)
        && String(o.creada_por_user_id || "").startsWith("workflow:")
      );
      if (ofertaFlow?.seleccion_opcion_id) {
        let opcionesFlow: any[] = [];
        try { opcionesFlow = JSON.parse(String(ofertaFlow.opciones_json || "[]")); } catch { opcionesFlow = []; }
        const opcionFlow = opcionesFlow.find((o: any) => str(o?.opcion_id) === str(ofertaFlow.seleccion_opcion_id));
        if (!opcionFlow) {
          return await retryOrFail(db, event, attempts, "BOOKING_SELECTED_SLOT_MISSING",
            "El horario seleccionado no se encontró en la oferta; requiere recuperación.", zona, token);
        }
        reservaFlow = await reservarValoracionDesdeSeleccion({
          db, apiKey, oferta: ofertaFlow, opcion: opcionFlow,
          crm: { ...current, patient_id: resultFlow.patientId },
          ahoraRegional: regionalNow(zona),
        });
        if (reservaFlow?.estado === "ERROR") {
          return await retryOrFail(db, event, attempts, "BOOKING_FAILED",
            reservaFlow.motivo || "No fue posible completar la reserva tras el Flow.", zona, token);
        }
      }
      const cerradoFlow = await finalize(db, event.id, {
        processing_status: "PROCESSED",
        processing_note: resultFlow.created
          ? "WhatsApp Flow completado: se creó el registro Lead y se vinculó con la conversación. Consentimiento digital registrado."
          : "WhatsApp Flow completado: se actualizó el registro existente y se vinculó con la conversación. Consentimiento digital registrado.",
        processed_at: nowIso(),
        next_attempt_at: "",
        processor_token: "",
        last_error_code: "",
      }, ["PROCESSING"], zona, token);
      if (!cerradoFlow) return { success: false, status: "PROCESSING", reason: "FINALIZE_CONFLICT", httpStatus: 202 };
      try {
        const signalRows = await db.ZernioInboxSignal.filter({ evento_id: event.id }, null, 1);
        if (!(signalRows || []).length && current.empresa_id) {
          await db.ZernioInboxSignal.create({
            tenant_id: str(event.tenant_id, 128),
            empresa_id: str(current.empresa_id, 128),
            sede_id: str(current.sede_id || event.sede_id, 128),
            evento_id: str(event.id, 128),
            conversation_record_id: str(current.id, 128),
            conversacion_id: str(current.conversacion_id, 200),
            canal,
            tipo_evento: "MENSAJE_RECIBIDO",
            occurred_at: str(event.mensaje_enviado_en || event.event_timestamp || event.received_at, 64),
            processing_status: "PENDING",
            processor_token: "",
            processing_started_at: "",
            processing_attempts: 0,
            processed_at: "",
            last_error: "",
          });
        }
      } catch (signalError) {
        console.error("zernio flow inbox signal:", signalError?.message || signalError);
      }
      return { success: true, status: "PROCESSED", interaction: "NFM_REPLY", lead: resultFlow.created ? "CREATED" : "UPDATED" };
    }

    // Fencing: si otra reclamación tomó el evento, este procesador no escribe nada.
    const owner = await db.ZernioWebhookEvent.filter({
      id: event.id,
      processing_status: "PROCESSING",
      processor_token: token,
    }, null, 1);
    if (!(owner || []).length) {
      return { success: false, status: "PROCESSING", reason: "CLAIM_LOST", httpStatus: 202 };
    }

    // Sincronización del contenido: se ejecuta siempre, con o sin referencia publicitaria.
    const resumen = tieneContenido
      ? await sincronizarResumen(db, event, current, zona)
      : { aplicado: false, motivo: "SIN_CONTENIDO" };

    // El SLA se registra desde el timestamp real del primer mensaje entrante no respondido.
    // La clave del ciclo usa identidad completa y el helper evita reinicios por mensajes consecutivos.
    const slaEntrada = tieneContenido
      ? await registrarEntradaSLA(db, { event, conversation: current })
      : { created: false, reason: "SIN_CONTENIDO" };

    // Atribución publicitaria: rama independiente; nunca borra la atribución ya registrada.
    const updates: Record<string, unknown> = {};
    if (event.referral_ad_id) {
      updates.meta_ad_id = event.referral_ad_id;
      updates.meta_ad_source = event.referral_source || current.meta_ad_source || "";
      updates.meta_ad_type = event.referral_type || current.meta_ad_type || "";
      updates.origen_lead_tipo = "PAGADO";
      updates.origen_lead_subtipo = "ANUNCIO";
      updates.origen_lead_confirmado = true;
    } else if (event.referral_ref && !current.meta_ad_id) {
      updates.origen_lead_tipo = "NO_IDENTIFICADO";
      updates.origen_lead_subtipo = "NO_IDENTIFICADO";
      updates.origen_lead_confirmado = false;
      updates.origen_lead_notas = "Referencia de enlace recibida; requiere clasificación.";
    }
    if (Object.keys(updates).length) {
      updates.modificado_por = "zernio_webhook";
      updates.fecha_modificacion = regionalNow(zona);
      await db.ZernioConversacion.update(current.id, updates);
    }

    // Handoff y standby se registran; este procesador nunca responde a un cliente.
    const asignada = Boolean(str(current.asignado_user_id));
    const standby = event.metadata_standby === true;
    const notas = [
      resumen.aplicado
        ? "Resumen de conversación sincronizado con el mensaje entrante."
        : `Resumen sin cambios (${resumen.motivo}).`,
      slaEntrada.created ? "Ciclo SLA de espera registrado." : `SLA: ${slaEntrada.reason || "sin cambios"}.`,
      event.referral_ad_id ? "Atribución publicitaria aplicada." : "",
      asignada ? "Conversación asignada a un usuario humano; sin respuesta automática." : "",
      standby ? "Condición de standby de plataforma registrada; respuesta automática bloqueada." : "",
    ].filter(Boolean);

    const cerrado = await finalize(db, event.id, {
      processing_status: "PROCESSED",
      resumen_sincronizado: resumen.aplicado,
      processing_note: notas.join(" "),
      processed_at: nowIso(),
      next_attempt_at: "",
      processor_token: "",
      last_error_code: "",
    }, ["PROCESSING"], zona, token);

    // Si el cierre no aplica, otra reclamación tomó el evento y no se declara procesado.
    if (!cerrado) return { success: false, status: "PROCESSING", reason: "FINALIZE_CONFLICT", httpStatus: 202 };

    // Señal liviana para la bandeja realtime. Se emite solo después del cierre confirmado
    // y nunca incluye texto, teléfono, nombre ni adjuntos del contacto.
    const tipoSenal = tieneContenido
      ? "MENSAJE_RECIBIDO"
      : ((event.referral_ad_id || event.referral_ref) ? "ATRIBUCION_ACTUALIZADA" : "");
    const empresaSignal = str(current.empresa_id || event.empresa_id, 128);
    if (tipoSenal && empresaSignal) {
      try {
        const existentes = await db.ZernioInboxSignal.filter({ evento_id: event.id }, null, 1);
        if (!existentes?.length) {
          await db.ZernioInboxSignal.create({
            tenant_id: str(event.tenant_id, 128),
            empresa_id: empresaSignal,
            sede_id: str(current.sede_id || event.sede_id, 128),
            evento_id: str(event.id, 128),
            conversation_record_id: str(current.id, 128),
            conversacion_id: str(current.conversacion_id, 200),
            canal,
            tipo_evento: tipoSenal,
            occurred_at: str(event.mensaje_enviado_en || event.event_timestamp || event.received_at, 64),
            ...estadoInicialSenalInbox(tipoSenal, nowIso()),
            processor_token: "",
            processing_started_at: "",
            processing_attempts: 0,
          });
        }
      } catch (signalError) {
        // La señal no revierte un procesamiento ya confirmado; la bandeja puede reconciliar al recuperar foco.
        console.error("zernio inbox signal:", signalError?.message || signalError);
      }
    }

    return {
      success: true,
      status: "PROCESSED",
      attribution: event.referral_ad_id ? "PAID_AD" : (event.referral_ref ? "UNIDENTIFIED_REF" : "NONE"),
      resumen: resumen.aplicado ? "SINCRONIZADO" : resumen.motivo,
      handoff: asignada,
      standby,
      resolution,
    };
  } catch (error) {
    console.error("zernio processor:", error?.message || error);
    return await retryOrFail(
      db, event, attempt,
      "PROCESSING_EXCEPTION",
      "Error controlado durante el procesamiento del evento.",
      zona, token,
    );
  }
}

/** Devuelve los eventos que deben reintentarse o recuperarse de un estado estancado. */
export async function collectRecoverableEvents(db, limit = 20) {
  const graceMs = 90_000;
  const stale = await db.ZernioWebhookEvent.filter({ processing_status: "PROCESSING" }, "-processing_started_at", 20);
  for (const item of stale || []) {
    const started = Date.parse(item.processing_started_at || "") || 0;
    if (started && Date.now() - started > STALE_PROCESSING_MS) {
      // Solo se libera la reclamación exacta que estaba estancada: si otra invocación
      // ya la reemplazó, el match por processing_started_at no aplica.
      const zona = await zonaHorariaConfig(db, item.tenant_id);
      await finalize(db, item.id, {
        processing_status: "PENDING",
        next_attempt_at: nowIso(),
        last_error_code: "RECOVERED_FROM_STALE_PROCESSING",
        processing_note: "Estado PROCESSING estancado recuperado para reintento.",
        processor_token: "",
      }, ["PROCESSING"], zona, "", item.processing_started_at ? { processing_started_at: item.processing_started_at } : {});
    }
  }

  const candidates = await db.ZernioWebhookEvent.filter(
    { processing_status: { $in: ["RECEIVED", "PENDING"] } },
    "created_date",
    100,
  );

  const due = (candidates || []).filter((item) => {
    if (!isRecoveryEligibleStatus(item.processing_status)) return false;
    const received = Date.parse(item.received_at || item.created_date || "") || 0;
    if (!received || Date.now() - received < graceMs) return false;
    return isDue(item.next_attempt_at);
  });

  return due.slice(0, limit);
}