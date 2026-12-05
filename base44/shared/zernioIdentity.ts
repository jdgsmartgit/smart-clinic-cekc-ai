/**
 * Contrato de identidad de conversaciones entre Zernio y Smart Clinik.
 *
 * Un mismo contacto tiene varios identificadores y NO son intercambiables:
 * - `conversation.id` / `message.conversationId` → id INTERNO de Zernio. Es la clave con la que
 *   el CRM guarda `ZernioConversacion.conversacion_id` y la que aceptan todos los endpoints
 *   `/v1/inbox/conversations/{conversationId}`.
 * - `conversation.platformConversationId` → id de la plataforma (en WhatsApp coincide con el
 *   `participantId`, es decir el número del contacto). En Instagram es el id del hilo.
 * - `conversation.participantId` → identificador crudo del sobre de la plataforma.
 * - `conversation.contactId` → id de contacto de Zernio.
 * - `account.accountId` / `account.id` → cuenta conectada (WhatsApp/Instagram) del negocio.
 * - `profiles[].id` → perfil de marketing (workspace) del tenant.
 * - `event.id` → id del evento del webhook; `message.id` / `message.platformMessageId` → mensaje.
 *
 * Regla de resolución: primero el id interno. Si el CRM no tiene una fila con ese id, se admite
 * el id de plataforma SOLO en los canales donde ese valor identifica el hilo de la conversación
 * (Instagram) y siempre validando tenant, workspace, cuenta y canal. En WhatsApp el id de
 * plataforma es el teléfono del paciente: nunca se usa para localizar una conversación.
 */

export type ConversationIdSource = "INTERNAL" | "PLATFORM_ONLY" | "MISSING";

export type ConversationLookupStrategy =
  | "INTERNAL"
  | "PLATFORM_EQUALS_INTERNAL"
  | "LEGACY_UNVERIFIED"
  | "PLATFORM_ONLY"
  | "MISSING";

const str = (value: unknown, max = 200): string => String(value ?? "").trim().slice(0, max);

export interface ConversationIdentity {
  internalId: string;
  platformConversationId: string;
  participantId: string;
  contactId: string;
  source: ConversationIdSource;
}

/** Extrae la identidad de conversación de un payload de webhook de Zernio. */
export function extractConversationIdentity(payload: any): ConversationIdentity {
  const message = payload?.message || {};
  const conversation = payload?.conversation || message?.conversation || {};

  const internalId = str(
    conversation?.id || conversation?.conversationId ||
    message?.conversationId || message?.conversation_id,
  );

  const platformConversationId = str(
    conversation?.platformConversationId || conversation?.platform_conversation_id ||
    message?.conversation?.platformConversationId,
  );

  const participantId = str(conversation?.participantId || message?.participantId);
  // El contacto del sobre puede llegar en la conversación o en el remitente (message.sender.contactId).
  const contactId = str(conversation?.contactId || message?.contactId || message?.sender?.contactId);

  const source: ConversationIdSource = internalId
    ? "INTERNAL"
    : (platformConversationId ? "PLATFORM_ONLY" : "MISSING");

  return { internalId, platformConversationId, participantId, contactId, source };
}

/**
 * Determina qué se puede buscar en el CRM para un evento ya persistido.
 * Devuelve el id interno y, por separado, el id de plataforma como alternativa.
 * Los eventos anteriores al contrato no declaraban la naturaleza del valor guardado.
 */
export function resolveEventConversation(event: any): {
  internalId: string;
  platformId: string;
  strategy: ConversationLookupStrategy;
} {
  const stored = str(event?.conversation_id);
  const platform = str(event?.platform_conversation_id);
  const declared = str(event?.conversation_id_source).toUpperCase();

  if (declared === "PLATFORM_ONLY") return { internalId: "", platformId: platform, strategy: "PLATFORM_ONLY" };
  if (!stored) return { internalId: "", platformId: platform, strategy: platform ? "PLATFORM_ONLY" : "MISSING" };
  if (declared === "INTERNAL") return { internalId: stored, platformId: platform, strategy: "INTERNAL" };
  if (platform && stored === platform) return { internalId: stored, platformId: platform, strategy: "PLATFORM_EQUALS_INTERNAL" };
  return { internalId: stored, platformId: platform, strategy: "LEGACY_UNVERIFIED" };
}

/**
 * El id de plataforma solo identifica el hilo de la conversación en Instagram.
 * En WhatsApp ese valor es el teléfono del paciente y no puede usarse como clave.
 */
export function platformFallbackAllowed(canal: unknown): boolean {
  return str(canal).toLowerCase() === "instagram";
}

/* ------------------------------ Mensaje entrante ------------------------------ */

export type OrdenMensaje = "POSTERIOR" | "IGUAL" | "ANTERIOR";

export interface AdjuntoEntrante {
  tipo: string;
  nombre: string;
  mime_type: string;
  media_id: string;
  /** Enlace entregado por el proveedor: caduca y nunca se trata como archivo permanente. */
  url_temporal: string;
  refresh_url: string;
  caption: string;
  size_bytes: number;
  width: number;
  height: number;
  duration_seconds: number;
  es_temporal: boolean;
}

export interface MensajeEntrante {
  zernioMessageId: string;
  platformMessageId: string;
  /** Texto tal como llegó. Puede ser vacío: no es lo mismo que ausente. */
  text: string;
  /** true cuando el proveedor incluyó el campo de texto, aunque su valor sea "". */
  textProvided: boolean;
  direction: string;
  /** Instante normalizado a ISO 8601 UTC; "" cuando el proveedor no lo informó. */
  sentAt: string;
  sender: string;
  attachments: AdjuntoEntrante[];
  /** Metadatos interactivos acotados; nunca conserva el payload webhook completo. */
  interaction: Record<string, unknown>;
  reactionEmoji: string;
  reactionAction: string;
  providerError: string;
  /** null cuando el proveedor no informó metadata.standby. */
  standby: boolean | null;
}

/**
 * Normaliza un instante del proveedor a ISO 8601 UTC.
 * Acepta ISO con zona, epoch en segundos o en milisegundos. Nunca inventa la fecha actual.
 */
export function normalizarInstante(value: unknown): string {
  if (value === null || value === undefined || value === "") return "";

  let ms: number;
  if (typeof value === "number") {
    ms = value;
  } else {
    const raw = String(value).trim();
    if (!raw) return "";
    ms = /^\d+$/.test(raw) ? Number(raw) : Date.parse(raw);
  }
  if (!Number.isFinite(ms)) return "";

  // Zernio entrega epoch en segundos en algunos canales y en milisegundos en otros.
  const enMs = ms < 1e12 ? ms * 1000 : ms;
  const fecha = new Date(enMs);
  return Number.isNaN(fecha.getTime()) ? "" : fecha.toISOString();
}

/** Extrae el mensaje entrante del payload del webhook, sin inventar contenido. */
export function extraerMensajeEntrante(payload: any): MensajeEntrante {
  const message = payload?.message || {};
  const metadata = message?.metadata || payload?.metadata || {};

  const textPlano = message?.text;
  const textAlterno = message?.message;
  const textProvided = (textPlano !== undefined && textPlano !== null) || (textAlterno !== undefined && textAlterno !== null);

  const sender = message?.sender && typeof message.sender === "object"
    ? str(message.sender?.name || message.sender?.username || message.sender?.id, 200)
    : str(message?.senderName || message?.sender, 200);

  const attachments: AdjuntoEntrante[] = (Array.isArray(message?.attachments) ? message.attachments : [])
    .map((adjunto: any) => {
      const url = String(adjunto?.url || adjunto?.previewUrl || adjunto?.mediaUrl || "");
      const refreshUrl = String(adjunto?.refreshUrl || adjunto?.refresh_url || "");
      return {
        tipo: str(adjunto?.type || "file", 60),
        nombre: str(adjunto?.name || adjunto?.filename || "", 200),
        mime_type: str(adjunto?.mimeType || adjunto?.mime_type || "", 120),
        media_id: str(adjunto?.mediaId || adjunto?.media_id || "", 200),
        url_temporal: /^https:\/\//i.test(url) ? url.slice(0, 2000) : "",
        refresh_url: /^https:\/\//i.test(refreshUrl) ? refreshUrl.slice(0, 2000) : "",
        caption: str(adjunto?.caption || "", 1000),
        size_bytes: Number(adjunto?.size || adjunto?.fileSize || 0) || 0,
        width: Number(adjunto?.width || 0) || 0,
        height: Number(adjunto?.height || 0) || 0,
        duration_seconds: Number(adjunto?.duration || adjunto?.durationSeconds || 0) || 0,
        es_temporal: true,
      };
    })
    .filter((adjunto: AdjuntoEntrante) => adjunto.url_temporal || adjunto.refresh_url || adjunto.media_id);

  const interactive = metadata?.interactive && typeof metadata.interactive === "object" ? metadata.interactive : {};
  const rawFlowResponse = metadata?.flowResponseData ?? metadata?.flowResponseJson ?? metadata?.flow_response
    ?? interactive?.flowResponseData ?? interactive?.flowResponseJson ?? null;
  let flowResponse: Record<string, unknown> | null = null;
  if (rawFlowResponse && typeof rawFlowResponse === "object" && !Array.isArray(rawFlowResponse)) {
    flowResponse = rawFlowResponse;
  } else if (typeof rawFlowResponse === "string") {
    try {
      const parsed = JSON.parse(rawFlowResponse);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) flowResponse = parsed;
    } catch { /* Se conserva como respuesta ausente; nunca se interpreta texto arbitrario como campos. */ }
  }
  const contacts = metadata?.contacts || message?.contacts || null;
  const location = metadata?.location || message?.location || null;
  const order = metadata?.order || message?.order || null;
  const reaction = payload?.reaction || message?.reaction || metadata?.reaction || {};
  const interaction = {
    interactiveType: str(metadata?.interactiveType || metadata?.interactive_type || interactive?.type, 80).toLowerCase(),
    interactiveId: str(
      metadata?.interactiveId || metadata?.interactive_id || interactive?.id ||
      interactive?.button_reply?.id || interactive?.list_reply?.id,
      200,
    ),
    quickReplyPayload: str(
      metadata?.quickReplyPayload || metadata?.quick_reply_payload ||
      interactive?.quickReplyPayload || interactive?.payload ||
      interactive?.button_reply?.id || interactive?.list_reply?.id ||
      message?.quickReplyPayload || message?.quick_reply_payload,
      1000,
    ),
    postbackPayload: str(
      metadata?.postbackPayload || metadata?.postback_payload ||
      interactive?.postbackPayload || message?.postback?.payload ||
      message?.postbackPayload || message?.postback_payload,
      1000,
    ),
    nfmReplyName: str(metadata?.nfmReplyName || metadata?.nfm_reply_name, 120),
    flowResponse: flowResponse && typeof flowResponse === "object" ? flowResponse : null,
    contacts: Array.isArray(contacts) ? contacts.slice(0, 10) : null,
    location: location && typeof location === "object" ? location : null,
    order: order && typeof order === "object" ? order : null,
    contactsOrigin: str(metadata?.contactsOrigin || metadata?.contacts_origin, 80),
  };
  const interactionJson = JSON.stringify(interaction);
  const boundedInteraction = interactionJson.length <= 12000
    ? interaction
    : { ...interaction, flowResponse: null, contacts: null, order: null };

  return {
    zernioMessageId: str(message?.id, 200),
    platformMessageId: str(message?.platformMessageId || message?.messageId, 200),
    text: textProvided ? str(textPlano ?? textAlterno ?? "", 2000) : "",
    textProvided,
    direction: str(message?.direction, 20).toLowerCase(),
    sentAt: normalizarInstante(message?.sentAt || message?.createdAt || message?.timestamp || payload?.timestamp),
    sender,
    attachments,
    interaction: boundedInteraction,
    reactionEmoji: str(reaction?.emoji || reaction?.reaction || "", 40),
    reactionAction: str(reaction?.action || reaction?.type || "", 40),
    providerError: str(message?.error?.message || message?.error || payload?.error?.message || "", 500),
    standby: typeof metadata?.standby === "boolean" ? metadata.standby : null,
  };
}

/**
 * Correlaciona señal CRM con evento usando el ID que el CRM almacena por canal.
 * Instagram usa el ID de conversación de plataforma; WhatsApp usa el ID interno de Zernio.
 */
export function coincideIdentidadSenalEvento(senal: any, evento: any): boolean {
  if (!senal || !evento) return false;
  const canal = str(senal.canal).toLowerCase();
  const canalEvento = str(evento.canal).toLowerCase();
  if (!canal || canal !== canalEvento) return false;
  if (str(evento.mensaje_direccion).toLowerCase() !== "incoming") return false;
  const conversacion = canal === "instagram"
    ? str(evento.platform_conversation_id)
    : str(evento.conversation_id);
  return Boolean(conversacion && conversacion === str(senal.conversacion_id));
}

/**
 * Extrae el control vigente desde GET /v1/inbox/conversations.
 * Solo acepta una coincidencia exacta por id, accountId y plataforma.
 * Nunca infiere control "app" cuando falta el registro o el campo.
 */
export function resolverThreadControlDesdeListado(respuesta: any, identidad: any): {
  threadControl: string;
  reason: string;
} {
  const filas = Array.isArray(respuesta?.data)
    ? respuesta.data
    : Array.isArray(respuesta)
      ? respuesta
      : [];
  const conversationId = str(identidad?.conversationId);
  const accountId = str(identidad?.accountId);
  const platform = str(identidad?.platform).toLowerCase();

  if (!conversationId || !accountId || !platform) {
    return { threadControl: "", reason: "THREAD_IDENTITY_INCOMPLETE" };
  }

  const coincidencias = filas.filter((fila: any) =>
    str(fila?.id) === conversationId &&
    str(fila?.accountId) === accountId &&
    str(fila?.platform).toLowerCase() === platform
  );

  if (coincidencias.length !== 1) {
    return {
      threadControl: "",
      reason: coincidencias.length > 1 ? "THREAD_CONTROL_AMBIGUOUS" : "THREAD_CONTROL_NOT_FOUND",
    };
  }

  const valorControl = coincidencias[0]?.threadControl;
  // Zernio solo expone threadControl cuando la cuenta usa Meta Business Agent.
  // En cuentas sin esa función el campo se omite: la ausencia no significa handoff.
  // metadata.standby=true sigue siendo veto explícito en el gate del evento.
  if (valorControl === undefined || valorControl === null || valorControl === "") {
    return { threadControl: "app", reason: "THREAD_CONTROL_NOT_APPLICABLE_NO_META_AGENT" };
  }

  const control = str(valorControl).toLowerCase();
  if (!["app", "ai_agent", "other"].includes(control)) {
    return { threadControl: "", reason: "THREAD_CONTROL_INVALID_VALUE" };
  }

  return { threadControl: control, reason: "THREAD_CONTROL_CONFIRMED" };
}

/**
 * Gate de autorización para respuesta automática: requiere control actual app,
 * evento exacto y único, identidad completa y ausencia de veto standby explícito.
 */
export function evaluarGateRespuestaAutomatica({
  eventos, tenantId, conversationId, accountId, canal,
  zernioMessageId, platformMessageId, threadControl,
}: any): { allowed: boolean; reason: string } {
  if (threadControl !== "app") return { allowed: false, reason: "THREAD_CONTROL_NOT_CONFIRMED" };
  if (!str(zernioMessageId) && !str(platformMessageId)) {
    return { allowed: false, reason: "TYPED_MESSAGE_ID_MISSING" };
  }
  const candidatos = (Array.isArray(eventos) ? eventos : []).filter((evento: any) => {
    const idZernioMatch = Boolean(str(zernioMessageId) && evento?.zernio_message_id === zernioMessageId);
    const idPlatformMatch = Boolean(str(platformMessageId) && evento?.platform_message_id === platformMessageId);
    return (idZernioMatch || idPlatformMatch) &&
      evento?.tenant_id === tenantId &&
      (evento?.conversation_id === conversationId || evento?.platform_conversation_id === conversationId) &&
      evento?.account_id === accountId &&
      String(evento?.canal || "").toLowerCase() === String(canal || "").toLowerCase() &&
      evento?.event_type === "message.received" &&
      String(evento?.mensaje_direccion || "").toLowerCase() === "incoming";
  });
  const unicos = [...new Map(candidatos.map((evento: any) => [evento.id, evento])).values()];
  if (unicos.length !== 1) return { allowed: false, reason: unicos.length ? "MESSAGE_EVENT_AMBIGUOUS" : "MESSAGE_EVENT_NOT_FOUND" };
  const evento = unicos[0];
  // standby=true es un veto explícito. Si Zernio omite el metadato,
  // threadControl=app sigue siendo la fuente vigente de quién controla el hilo.
  if (evento.metadata_standby === true) {
    return { allowed: false, reason: "STANDBY_TRUE" };
  }
  return {
    allowed: true,
    reason: evento.metadata_standby === false
      ? "EXPLICIT_STANDBY_FALSE_AND_CURRENT_APP_CONTROL"
      : "STANDBY_UNREPORTED_AND_CURRENT_APP_CONTROL",
  };
}

/**
 * Orden determinista entre el mensaje entrante y el resumen vigente de la conversación.
 * - Compara instantes normalizados (ISO UTC).
 * - Con instantes iguales desempata por identificador de mensaje, de forma estable.
 * - Sin instantes comparables, nunca sobrescribe un resumen ya existente.
 */
export function compararMensajeEntrante(
  entrante: { id: string; sentAt: string },
  actual: { ultimo_mensaje_id?: unknown; ultimo_mensaje_enviado_en?: unknown; ultima_actividad?: unknown },
): OrdenMensaje {
  const actualId = str(actual?.ultimo_mensaje_id);
  const entranteId = str(entrante?.id);

  if (entranteId && actualId && entranteId === actualId) return "IGUAL";

  const entranteTs = normalizarInstante(entrante?.sentAt);
  const actualTs = normalizarInstante(actual?.ultimo_mensaje_enviado_en || actual?.ultima_actividad);

  if (entranteTs && actualTs) {
    if (entranteTs < actualTs) return "ANTERIOR";
    if (entranteTs > actualTs) return "POSTERIOR";
    if (entranteId && actualId) {
      if (entranteId === actualId) return "IGUAL";
      return entranteId > actualId ? "POSTERIOR" : "ANTERIOR";
    }
    return "IGUAL";
  }
  if (entranteTs && !actualTs) return "POSTERIOR";
  if (!entranteTs && actualTs) return "ANTERIOR";
  if (!actualId && !actualTs) return "POSTERIOR";
  return "ANTERIOR";
}