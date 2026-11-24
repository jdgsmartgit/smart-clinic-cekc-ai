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
  const contactId = str(conversation?.contactId || message?.contactId);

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