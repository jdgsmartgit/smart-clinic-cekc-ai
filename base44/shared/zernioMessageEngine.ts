import { zernioRequest } from "./zernioApi.ts";
import { cerrarCicloSLA } from "./slaConversacion.ts";

/**
 * Contrato central de capacidades. Los límites aquí son límites de la app;
 * la plataforma/proveedor sigue siendo la autoridad final al aceptar cada envío.
 */
export const ZERNIO_CHANNEL_CAPABILITIES = Object.freeze({
  whatsapp: {
    text: true,
    media: ["image", "video", "audio", "document"],
    interactive: ["reply_buttons", "list", "cta_url", "flow", "catalog"],
    location: true,
    contact: true,
    reactions: true,
    businessWindowHours: 24,
    templatesOutsideWindow: true,
    limits: { image: 5 * 1024 * 1024, video: 16 * 1024 * 1024, audio: 16 * 1024 * 1024, document: 100 * 1024 * 1024 },
  },
  instagram: {
    text: true,
    media: ["image", "video", "audio", "pdf"],
    interactive: ["quick_replies", "buttons", "carousel"],
    quickRepliesMax: 13,
    buttonsMax: 3,
    carouselMax: 10,
    location: false,
    contact: false,
    reactions: true,
    businessWindowHours: 24,
    templatesOutsideWindow: false,
    limits: { image: 8 * 1024 * 1024, video: 25 * 1024 * 1024, audio: 25 * 1024 * 1024, pdf: 25 * 1024 * 1024 },
  },
  facebook: {
    text: true,
    media: ["image", "video", "audio", "file"],
    interactive: ["quick_replies", "buttons", "carousel"],
    quickRepliesMax: 13,
    buttonsMax: 3,
    carouselMax: 10,
    location: false,
    contact: false,
    reactions: true,
    businessWindowHours: 24,
    templatesOutsideWindow: false,
    limits: { image: 25 * 1024 * 1024, video: 25 * 1024 * 1024, audio: 25 * 1024 * 1024, file: 25 * 1024 * 1024 },
  },
});

export const TIPOS_MENSAJE_IMPLEMENTADOS = Object.freeze(["text", "image", "file", "location", "interactive"]);

export function obtenerCapacidadesCanal(canal) {
  return ZERNIO_CHANNEL_CAPABILITIES[String(canal || "").toLowerCase()] || null;
}

export function validarPayloadMensaje({ canal, payload }) {
  const channel = String(canal || "").toLowerCase();
  const capabilities = obtenerCapacidadesCanal(channel);
  if (!capabilities) {
    return { valid: false, code: "CHANNEL_NOT_SUPPORTED", error: "Canal no habilitado para mensajería." };
  }

  const type = String(payload?.type || "text").toLowerCase();
  if (!TIPOS_MENSAJE_IMPLEMENTADOS.includes(type)) {
    const supported = type === "location" ? capabilities.location
      : type === "contact" ? capabilities.contact
        : type === "reaction" ? capabilities.reactions
          : capabilities.media.includes(type) || capabilities.interactive.includes(type);
    return {
      valid: false,
      code: supported ? "MESSAGE_TYPE_NOT_IMPLEMENTED" : "MESSAGE_TYPE_NOT_SUPPORTED",
      error: supported
        ? "El tipo de mensaje está definido en las capacidades del canal, pero todavía no está habilitado en el motor de envío."
        : `El canal ${channel} no admite el tipo de mensaje ${type}.`,
    };
  }

  const text = String(payload?.text ?? "").trim();
  if (text.length > 6000) {
    return { valid: false, code: "MESSAGE_TOO_LONG", error: "El mensaje supera el límite de 6.000 caracteres." };
  }
  if (type === "interactive") {
    if (channel === "whatsapp") {
      const interactive = payload?.interactive;
      if (!interactive || interactive.type !== "list" || !interactive.body?.text ||
          !interactive.action?.button || !Array.isArray(interactive.action?.sections)) {
        return { valid: false, code: "INVALID_INTERACTIVE_PAYLOAD", error: "WhatsApp requiere una lista interactiva válida." };
      }
      const rows = interactive.action.sections.flatMap((section: any) => Array.isArray(section?.rows) ? section.rows : []);
      if (rows.length < 1 || rows.length > 10 ||
          rows.some((row: any) => !String(row?.id || "").trim() || !String(row?.title || "").trim() || String(row.title).length > 24)) {
        return { valid: false, code: "INVALID_INTERACTIVE_ROWS", error: "La lista de WhatsApp debe tener entre 1 y 10 opciones; cada título admite máximo 24 caracteres." };
      }
      if (String(interactive.action.button).length > 20) {
        return { valid: false, code: "INVALID_INTERACTIVE_BUTTON", error: "El botón de la lista supera 20 caracteres." };
      }
      return { valid: true, type, text: String(interactive.body.text).trim(), interactive, capabilities };
    }
    if (channel === "instagram" || channel === "facebook") {
      const quickReplies = payload?.quickReplies;
      if (!text || !Array.isArray(quickReplies) || quickReplies.length < 1 ||
          quickReplies.length > Number(capabilities.quickRepliesMax || 13) ||
          quickReplies.some((item: any) => !String(item?.title || "").trim() || String(item.title).length > 20 || !String(item?.payload || "").trim())) {
        return { valid: false, code: "INVALID_QUICK_REPLIES", error: "La oferta requiere entre 1 y 13 respuestas rápidas; cada título admite máximo 20 caracteres y debe tener un payload." };
      }
      return { valid: true, type, text, quickReplies, capabilities };
    }
    return { valid: false, code: "INTERACTIVE_CHANNEL_UNSUPPORTED", error: "El canal no admite ofertas interactivas." };
  }
  if (type === "text") {
    if (!text) return { valid: false, code: "EMPTY_MESSAGE", error: "El mensaje no puede estar vacío." };
    return { valid: true, type, text, capabilities };
  }
  if (type === "location") {
    if (channel !== "whatsapp" || !capabilities.location) {
      return { valid: false, code: "LOCATION_CHANNEL_NOT_SUPPORTED", error: "El envío de ubicaciones está habilitado solo para WhatsApp." };
    }
    const latitude = Number(payload?.location?.latitude);
    const longitude = Number(payload?.location?.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      return { valid: false, code: "INVALID_LOCATION_COORDINATES", error: "La ubicación requiere latitud y longitud válidas." };
    }
    return {
      valid: true,
      type,
      text: "",
      location: {
        latitude,
        longitude,
        ...(String(payload?.location?.name || "").trim() ? { name: String(payload.location.name).trim().slice(0, 256) } : {}),
        ...(String(payload?.location?.address || "").trim() ? { address: String(payload.location.address).trim().slice(0, 512) } : {}),
      },
      capabilities,
    };
  }

  if (channel !== "whatsapp") {
    return { valid: false, code: "MEDIA_CHANNEL_NOT_ENABLED", error: "El envío de archivos está habilitado inicialmente solo para WhatsApp." };
  }
  const attachmentUrl = String(payload?.attachmentUrl || payload?.url || "").trim();
  if (!/^https:\/\//i.test(attachmentUrl)) {
    return { valid: false, code: "INVALID_ATTACHMENT_URL", error: "El archivo no tiene una URL HTTPS válida." };
  }
  const attachmentType = type === "image" ? "image" : "file";
  const attachmentName = String(payload?.attachmentName || "").trim().slice(0, 180);
  if (attachmentType === "file" && !/\.pdf$/i.test(attachmentName)) {
    return { valid: false, code: "UNSUPPORTED_DOCUMENT", error: "En esta primera versión solo se admiten documentos PDF." };
  }
  const maxBytes = attachmentType === "image" ? capabilities.limits.image : capabilities.limits.document;
  const sizeBytes = Number(payload?.sizeBytes || 0);
  if (sizeBytes > maxBytes) {
    return { valid: false, code: "ATTACHMENT_TOO_LARGE", error: "El archivo supera el tamaño máximo permitido para WhatsApp." };
  }
  return { valid: true, type, text, attachmentUrl, attachmentType, attachmentName, sizeBytes, capabilities };
}

function extraerIdsMensaje(data) {
  const message = data?.data?.message || data?.message || {};
  const explicitZernioId = String(
    message?.zernioMessageId || message?.zernio_message_id ||
    data?.data?.zernioMessageId || data?.data?.zernio_message_id ||
    data?.zernioMessageId || data?.zernio_message_id || "",
  ).trim();
  // El contrato REST de Zernio documenta data.messageId como ID de plataforma
  // para WhatsApp, Instagram y Facebook. No debe tiparse como ID interno de Zernio.
  const explicitPlatformId = String(
    message?.platformMessageId || message?.platform_message_id ||
    data?.data?.platformMessageId || data?.data?.platform_message_id ||
    data?.data?.messageId || data?.messageId ||
    data?.platformMessageId || data?.platform_message_id || "",
  ).trim();
  // Compatibilidad con respuestas antiguas que exponen message.id / data.id.
  const genericId = String(
    message?.id || data?.data?.id || data?.id || "",
  ).trim();
  const genericIsWhatsAppPlatformId = /^wamid\./i.test(genericId);
  return {
    zernioMessageId: explicitZernioId || (!genericIsWhatsAppPlatformId ? genericId : ""),
    platformMessageId: explicitPlatformId || (genericIsWhatsAppPlatformId ? genericId : ""),
  };
}

function errorHttp(error) {
  const status = Number(error?.status) || 0;
  return status >= 400 && status < 500 ? "FAILED" : "UNKNOWN";
}

/** Comprueba la última entrada del cliente usando IDs de conversación tipados. */
export async function consultarVentanaAtencion(db, { tenantId, profileId, conversationId, accountId, channel }) {
  const entity = db?.ZernioWebhookEvent;
  if (!entity?.filter) return { state: "UNKNOWN", lastInboundAt: "" };

  const scope = {
    tenant_id: tenantId,
    profile_id: profileId,
    account_id: accountId,
    canal: channel,
    event_type: "message.received",
    mensaje_direccion: "incoming",
  };
  const [byInternalId, byPlatformId] = await Promise.all([
    entity.filter({ ...scope, conversation_id: conversationId }, "-mensaje_enviado_en", 1),
    entity.filter({ ...scope, platform_conversation_id: conversationId }, "-mensaje_enviado_en", 1),
  ]);
  const candidates = [...(byInternalId || []), ...(byPlatformId || [])];
  const latest = candidates.sort((a, b) =>
    (Date.parse(b?.mensaje_enviado_en || "") || 0) - (Date.parse(a?.mensaje_enviado_en || "") || 0)
  )[0];
  const lastInboundAt = String(latest?.mensaje_enviado_en || "");
  const timestamp = Date.parse(lastInboundAt);
  if (!Number.isFinite(timestamp)) return { state: "UNKNOWN", lastInboundAt: "" };

  const hours = Number(obtenerCapacidadesCanal(channel)?.businessWindowHours) || 24;
  const state = Date.now() - timestamp <= hours * 60 * 60 * 1000 ? "OPEN" : "CLOSED";
  return { state, lastInboundAt };
}

/**
 * Único punto de envío para agentes humanos e IA.
 * La función que llama debe haber autenticado al actor y resuelto la conversación
 * dentro del tenant, workspace y cuenta correspondientes.
 */
export async function sendZernioMessage({
  db,
  apiKey,
  tenant,
  conversation,
  actor = {},
  origin = "HUMAN",
  payload,
  idempotencyKey,
  requireOpenWindow = false,
  requireMessageId = false,
  blockUnknownRetry = false,
  blockPendingRetry = false,
}) {
  const tenantId = String(tenant?.tenant_id || tenant?.id || "");
  const profileId = String(tenant?.profile_id || tenant?.profileId || "");
  const conversationId = String(conversation?.id || conversation?.conversation_id || "");
  const accountId = String(conversation?.account_id || conversation?.cuenta_id || "");
  const channel = String(conversation?.canal || conversation?.platform || "").toLowerCase();

  if (!tenantId || !profileId || !conversationId || !accountId) {
    const error = new Error("Falta el contexto autorizado del tenant, conversación o cuenta.");
    error.code = "MESSAGE_CONTEXT_INCOMPLETE";
    error.status = 422;
    throw error;
  }
  if (!apiKey) {
    const error = new Error("La integración Zernio no tiene una clave API configurada.");
    error.code = "ZERNIO_API_KEY_MISSING";
    error.status = 503;
    throw error;
  }

  const validacion = validarPayloadMensaje({ canal: channel, payload });
  if (!validacion.valid) {
    const error = new Error(validacion.error);
    error.code = validacion.code;
    error.status = 400;
    throw error;
  }

  const key = String(idempotencyKey || crypto.randomUUID()).trim();
  if (!/^[A-Za-z0-9_.:-]{1,128}$/.test(key)) {
    const error = new Error("La clave de idempotencia no tiene un formato válido.");
    error.code = "INVALID_IDEMPOTENCY_KEY";
    error.status = 400;
    throw error;
  }

  const normalizedPayload = validacion.type === "text"
    ? { type: "text", text: validacion.text }
    : validacion.type === "interactive"
      ? {
          type: "interactive",
          text: validacion.text,
          ...(validacion.interactive ? { interactive: validacion.interactive } : {}),
          ...(validacion.quickReplies ? { quickReplies: validacion.quickReplies } : {}),
        }
      : validacion.type === "location"
        ? { type: "location", location: validacion.location }
        : {
            type: validacion.type,
            text: validacion.text,
            attachmentUrl: validacion.attachmentUrl,
            attachmentType: validacion.attachmentType,
            attachmentName: validacion.attachmentName,
            sizeBytes: validacion.sizeBytes,
          };
  const payloadJson = JSON.stringify(normalizedPayload);
  const entity = db.ZernioMensajeSalida;
  const existentes = await entity.filter({ tenant_id: tenantId, idempotency_key: key }, null, 5);
  let record = (existentes || []).find((item) =>
    item.conversation_id === conversationId &&
    item.account_id === accountId &&
    item.canal === channel
  ) || null;

  if ((existentes || []).length && !record) {
    const error = new Error("La clave de idempotencia ya fue utilizada en otro contexto.");
    error.code = "IDEMPOTENCY_SCOPE_MISMATCH";
    error.status = 409;
    throw error;
  }
  if (record && record.payload_json !== payloadJson) {
    const error = new Error("La clave de idempotencia ya está asociada a un contenido diferente.");
    error.code = "IDEMPOTENCY_PAYLOAD_MISMATCH";
    error.status = 409;
    throw error;
  }
  if (record && ["SENT", "DELIVERED", "READ"].includes(record.status)) {
    if (requireMessageId && !String(record.zernio_message_id || record.platform_message_id || "").trim()) {
      const error = new Error("El envío figura como aceptado, pero no tiene identificador verificable. Requiere reconciliación.");
      error.code = "MESSAGE_RECONCILIATION_REQUIRED";
      error.status = 409;
      throw error;
    }
    return { success: true, duplicate: true, record, data: null, idempotencyKey: key, windowState: record.business_window_state || "UNKNOWN" };
  }
  if (record?.status === "UNKNOWN" && blockUnknownRetry) {
    const error = new Error("El resultado del envío anterior es incierto. Consulta los mensajes de Zernio antes de reintentar.");
    error.code = "MESSAGE_RECONCILIATION_REQUIRED";
    error.status = 409;
    throw error;
  }
  if (record?.status === "PENDING" && blockPendingRetry) {
    const error = new Error("Ya existe un envío en curso o pendiente de reconciliación para esta oferta.");
    error.code = "MESSAGE_SEND_IN_PROGRESS";
    error.status = 409;
    throw error;
  }

  // Un reintento con la misma clave continúa la operación original; solo un envío
  // nuevo necesita validar la ventana de atención.
  const window = record
    ? { state: String(record.business_window_state || "UNKNOWN"), lastInboundAt: String(record.last_inbound_at || "") }
    : await consultarVentanaAtencion(db, { tenantId, profileId, conversationId, accountId, channel });
  if (requireOpenWindow && window.state !== "OPEN") {
    const error = new Error("No se puede enviar la oferta porque no se pudo verificar una ventana de mensajería abierta.");
    error.code = "BUSINESS_WINDOW_NOT_VERIFIED";
    error.status = 409;
    throw error;
  }
  if (window.state === "CLOSED" && payload?.type !== "template") {
    const error = new Error("La ventana de atención de 24 horas está cerrada. Se requiere una plantilla aprobada por Meta.");
    error.code = "BUSINESS_WINDOW_CLOSED";
    error.status = 409;
    throw error;
  }

  const now = new Date().toISOString();
  if (!record) {
    record = await entity.create({
      tenant_id: tenantId,
      empresa_id: String(tenant?.empresa_id || ""),
      sede_id: String(tenant?.sede_id || ""),
      profile_id: profileId,
      account_id: accountId,
      conversation_id: conversationId,
      canal: channel,
      idempotency_key: key,
      payload_type: validacion.type,
      payload_json: payloadJson,
      message_text: validacion.text,
      origin: origin === "AI" ? "AI" : origin === "SYSTEM" ? "SYSTEM" : "HUMAN",
      actor_id: String(actor?.id || ""),
      actor_label: String(actor?.label || ""),
      status: "PENDING",
      business_window_state: window.state,
      last_inbound_at: window.lastInboundAt,
      attempt_count: 0,
      last_error: "",
      creado_por: String(actor?.id || actor?.label || origin),
      fecha_creacion: now,
    });
  }

  try {
    await entity.update(record.id, {
      status: "PENDING",
      attempt_count: (Number(record.attempt_count) || 0) + 1,
      last_error: "",
      modificado_por: String(actor?.id || actor?.label || origin),
      fecha_modificacion: new Date().toISOString(),
    });

    const data = await zernioRequest(
      `/v1/inbox/conversations/${encodeURIComponent(conversationId)}/messages`,
      apiKey,
      {
        method: "POST",
        headers: { "Idempotency-Key": key },
        body: JSON.stringify({
          accountId,
          ...(validacion.text && !validacion.interactive ? { message: validacion.text } : {}),
          ...(validacion.interactive ? { interactive: validacion.interactive } : {}),
          ...(validacion.quickReplies ? { quickReplies: validacion.quickReplies } : {}),
          ...(validacion.location ? { location: validacion.location } : {}),
          ...(validacion.attachmentUrl ? {
            attachmentUrl: validacion.attachmentUrl,
            attachmentType: validacion.attachmentType,
            ...(validacion.attachmentName ? { attachmentName: validacion.attachmentName } : {}),
          } : {}),
        }),
      },
    );
    const ids = extraerIdsMensaje(data);
    if (requireMessageId && !String(ids.zernioMessageId || ids.platformMessageId || "").trim()) {
      const error = new Error("Zernio aceptó la solicitud, pero no devolvió un identificador de mensaje verificable.");
      error.code = "ZERNIO_MESSAGE_ID_MISSING";
      error.status = 502;
      throw error;
    }
    let updatedRecord = record;
    try {
      updatedRecord = await entity.update(record.id, {
        status: "SENT",
        zernio_message_id: ids.zernioMessageId,
        platform_message_id: ids.platformMessageId,
        sent_at: new Date().toISOString(),
        last_error: "",
        modificado_por: String(actor?.id || actor?.label || origin),
        fecha_modificacion: new Date().toISOString(),
      });
    } catch (persistError) {
      // Zernio ya aceptó el envío. Se conserva el registro PENDING para reconciliar
      // por webhook; nunca se devuelve un falso error que invite a enviar otro mensaje.
      console.error("zernioMessageEngine: envío aceptado, fallo al guardar confirmación", persistError?.message || persistError);
      if (requireMessageId) {
        const error = new Error("Zernio aceptó el envío, pero no fue posible persistir su confirmación. Requiere reconciliación.");
        error.code = "MESSAGE_CONFIRMATION_PERSIST_FAILED";
        error.status = 502;
        throw error;
      }
    }
    // El envío exitoso ya es confirmación suficiente para cerrar el ciclo SLA.
    // El webhook de lifecycle permanece como mecanismo de reconciliación/fallback.
    if (updatedRecord?.status === "SENT" && ["HUMAN", "AI"].includes(String(updatedRecord.origin || "").toUpperCase())) {
      try {
        await cerrarCicloSLA(db, { event: {}, salida: updatedRecord });
      } catch (slaError) {
        // Nunca convertir un envío aceptado por Zernio en un falso error de envío.
        console.error("zernioMessageEngine: no se pudo cerrar el ciclo SLA", slaError?.message || slaError);
      }
    }
    return { success: true, duplicate: false, record: updatedRecord, data, idempotencyKey: key, windowState: window.state };
  } catch (error) {
    const status = errorHttp(error);
    await entity.update(record.id, {
      status,
      last_error: String(error?.message || "Error de envío").slice(0, 500),
      error_code: String(error?.code || error?.status || "ZERNIO_SEND_ERROR").slice(0, 100),
      modificado_por: String(actor?.id || actor?.label || origin),
      fecha_modificacion: new Date().toISOString(),
    }).catch((persistError) => console.error("zernioMessageEngine: no se pudo guardar el error", persistError?.message || persistError));
    throw error;
  }
}

/** Aplica eventos de ciclo de vida a una salida local sin permitir regresiones de estado. */
export async function aplicarEstadoMensajeSaliente(db, event) {
  const type = String(event?.event_type || "").toLowerCase();
  const statusByEvent = {
    "message.sent": "SENT",
    "message.delivered": "DELIVERED",
    "message.read": "READ",
    "message.failed": "FAILED",
    "message.deleted": "DELETED",
  };
  const nextStatus = statusByEvent[type];
  if (!nextStatus) return { matched: false, ignored: true, reason: "EVENT_NOT_LIFECYCLE" };

  const zernioId = String(event?.zernio_message_id || "");
  const platformId = String(event?.platform_message_id || "");
  const scope = {
    tenant_id: String(event?.tenant_id || ""),
    profile_id: String(event?.profile_id || ""),
    account_id: String(event?.account_id || ""),
    conversation_id: String(event?.conversation_id || ""),
  };
  if (!scope.tenant_id || !scope.profile_id || !scope.account_id || !scope.conversation_id || (!zernioId && !platformId)) {
    return { matched: false, reason: "LIFECYCLE_IDENTITY_INCOMPLETE" };
  }

  const entity = db.ZernioMensajeSalida;
  // Orden de correlación, siempre dentro del mismo tenant/perfil/cuenta/conversación:
  // 1) ID interno de Zernio, 2) ID de plataforma, 3) registros antiguos donde el WAMID
  //    se guardó por error en zernio_message_id (solo valores wamid.* coincidentes exactos).
  let record = null;
  if (zernioId) {
    record = (await entity.filter({ ...scope, zernio_message_id: zernioId }, null, 5))?.[0] || null;
  }
  if (!record && platformId) {
    record = (await entity.filter({ ...scope, platform_message_id: platformId }, null, 5))?.[0] || null;
  }
  if (!record && /^wamid\./i.test(platformId)) {
    record = (await entity.filter({ ...scope, zernio_message_id: platformId }, null, 5))?.[0] || null;
  }
  if (!record) return { matched: false, reason: "LOCAL_OUTBOUND_NOT_FOUND" };

  // Con identidad ya verificada, completa/corrige los dos identificadores sin pisar valores válidos.
  const idPatch: Record<string, unknown> = {};
  const storedZ = String(record.zernio_message_id || "");
  const storedP = String(record.platform_message_id || "");
  if (/^wamid\./i.test(storedZ) && storedZ === platformId) {
    idPatch.zernio_message_id = zernioId && !/^wamid\./i.test(zernioId) ? zernioId : "";
    if (!storedP) idPatch.platform_message_id = platformId;
  } else {
    if (!storedZ && zernioId) idPatch.zernio_message_id = zernioId;
    if (!storedP && platformId) idPatch.platform_message_id = platformId;
  }

  const current = String(record.status || "PENDING");
  const sinCambio =
    (type === "message.failed" && ["DELIVERED", "READ", "DELETED"].includes(current)) ||
    (type === "message.sent" && !["PENDING", "UNKNOWN"].includes(current)) ||
    (type === "message.delivered" && ["READ", "DELETED"].includes(current));
  if (sinCambio) {
    if (Object.keys(idPatch).length) await entity.update(record.id, idPatch);
    return { matched: true, unchanged: true, status: current, recordId: record.id };
  }

  const at = String(event?.mensaje_enviado_en || event?.event_timestamp || event?.received_at || new Date().toISOString());
  const patch: Record<string, unknown> = {
    ...idPatch,
    status: nextStatus,
    last_event_type: type,
    last_event_at: at,
    modificado_por: "zernio_webhook",
    fecha_modificacion: new Date().toISOString(),
  };
  if (nextStatus === "SENT") patch.sent_at = record.sent_at || at;
  if (nextStatus === "DELIVERED") patch.delivered_at = at;
  if (nextStatus === "READ") patch.read_at = at;
  if (nextStatus === "FAILED") {
    patch.failed_at = at;
    patch.error_code = String(event?.last_error_code || "MESSAGE_FAILED").slice(0, 100);
    patch.last_error = String(event?.mensaje_error_proveedor || event?.processing_note || "Zernio reportó un fallo de entrega.").slice(0, 500);
  }
  const updated = await entity.update(record.id, patch);
  return { matched: true, status: nextStatus, recordId: updated?.id || record.id };
}