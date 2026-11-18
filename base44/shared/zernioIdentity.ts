/**
 * Contrato de identidad de conversaciones entre Zernio y Smart Clinik.
 *
 * Un mismo contacto tiene varios identificadores y NO son intercambiables:
 * - `conversation.id` / `message.conversationId` → id INTERNO de Zernio. Es la clave con la que
 *   el CRM guarda `ZernioConversacion.conversacion_id` y la que aceptan todos los endpoints
 *   `/v1/inbox/conversations/{conversationId}`.
 * - `conversation.platformConversationId` → id de la plataforma (en WhatsApp coincide con el
 *   `participantId`, es decir el número del contacto). Sirve para rastrear el mensaje, nunca
 *   para buscar la conversación en el CRM.
 * - `conversation.participantId` → identificador crudo del sobre de la plataforma.
 * - `conversation.contactId` → id de contacto de Zernio.
 * - `account.accountId` / `account.id` → cuenta conectada (WhatsApp/Instagram) del negocio.
 * - `profiles[].id` → perfil de marketing (workspace) del tenant.
 * - `event.id` → id del evento del webhook; `message.id` / `message.platformMessageId` → mensaje.
 *
 * Regla: `conversation_id` solo contiene el id interno. Si el evento no lo trae, el evento se
 * marca como no atribuible en lugar de usar un id de plataforma como si fuera de conversación.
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
  const contactId = str(conversation?.contactId || message?.contactId);

  const source: ConversationIdSource = internalId
    ? "INTERNAL"
    : (platformConversationId ? "PLATFORM_ONLY" : "MISSING");

  return { internalId, platformConversationId, participantId, contactId, source };
}

/**
 * Determina qué se puede buscar en el CRM para un evento ya persistido.
 * Los eventos anteriores al contrato no declaraban la naturaleza del valor guardado:
 * se intenta la coincidencia exacta y, si no existe, el evento se considera no atribuible.
 */
export function resolveEventConversation(event: any): { internalId: string; strategy: ConversationLookupStrategy } {
  const stored = str(event?.conversation_id);
  const platform = str(event?.platform_conversation_id);
  const declared = str(event?.conversation_id_source).toUpperCase();

  if (declared === "PLATFORM_ONLY") return { internalId: "", strategy: "PLATFORM_ONLY" };
  if (!stored) return { internalId: "", strategy: platform ? "PLATFORM_ONLY" : "MISSING" };
  if (declared === "INTERNAL") return { internalId: stored, strategy: "INTERNAL" };
  if (platform && stored === platform) return { internalId: stored, strategy: "PLATFORM_EQUALS_INTERNAL" };
  return { internalId: stored, strategy: "LEGACY_UNVERIFIED" };
}