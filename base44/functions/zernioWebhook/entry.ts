import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { secrets } from "base44:runtime";
import { tokenMatches, regionalNow } from "../../shared/zernioEventProcessor.ts";
import { extractConversationIdentity, extraerMensajeEntrante } from "../../shared/zernioIdentity.ts";
import { resolverWorkspacePorCuenta, zonaHorariaTenant } from "../../shared/zernioWorkspace.ts";

const MAX_BODY_BYTES = 1024 * 1024;
const HANDLED_EVENTS = new Set([
  "message.received",
  "message.sent",
  "message.delivered",
  "message.read",
  "message.failed",
  "message.deleted",
  "reaction.received",
  "referral.received",
  "conversation.started",
]);
const SUPPORTED_CHANNELS = new Set(["instagram", "facebook", "whatsapp"]);

function json(data: Record<string, unknown>, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

function str(value: unknown, max = 500): string {
  return String(value ?? "").trim().slice(0, max);
}

function hex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function verifySignature(body: Uint8Array, secret: string, signature: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, body));
  return tokenMatches(hex(digest), signature.trim().toLowerCase());
}

async function readBoundedBody(req: Request, maxBytes: number): Promise<Uint8Array | null> {
  if (!req.body) return null;
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

/**
 * Receptor de webhooks de Zernio.
 * Responsabilidad única: autenticar, validar, deduplicar y persistir el evento.
 * Nunca ejecuta IA, envíos ni lógica de negocio; eso ocurre en procesarZernioWebhookEvent.
 */
export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const webhookSecret = secrets.get("ZERNIO_WEBHOOK_SECRET");
  if (!webhookSecret) return json({ error: "Webhook signing secret is not configured." }, 503);

  const signature = str(req.headers.get("X-Zernio-Signature") || req.headers.get("X-Late-Signature"), 200);
  if (!signature) return json({ error: "Missing webhook signature." }, 401);

  try {
    const rawBody = await readBoundedBody(req, MAX_BODY_BYTES);
    if (!rawBody || !rawBody.length) return json({ error: "Invalid webhook body size." }, 413);
    if (!await verifySignature(rawBody, webhookSecret, signature)) {
      return json({ error: "Invalid webhook signature." }, 401);
    }

    let payload: any;
    try {
      payload = JSON.parse(new TextDecoder().decode(rawBody));
    } catch {
      return json({ error: "Invalid JSON payload." }, 400);
    }

    const headerEvent = str(req.headers.get("X-Zernio-Event"), 120);
    const headerEventId = str(req.headers.get("X-Zernio-Event-Id") || req.headers.get("X-Late-Event-Id"), 160);
    const eventType = str(payload?.event || headerEvent, 120);
    const eventId = str(payload?.id || headerEventId, 160);

    if (!eventType || !eventId) return json({ error: "Missing event type or event ID." }, 400);
    if (headerEvent && headerEvent !== eventType) return json({ error: "Event header mismatch." }, 400);
    if (headerEventId && headerEventId !== eventId) return json({ error: "Event ID header mismatch." }, 400);

    // Evento de prueba oficial de Zernio: se acepta sin persistir nada.
    if (eventType === "webhook.test") {
      return json({ success: true, accepted: true, event: eventType, persisted: false });
    }
    if (!HANDLED_EVENTS.has(eventType)) {
      return json({ success: true, accepted: true, ignored: true, event: eventType });
    }

    const account = payload?.account || {};
    const message = payload?.message || {};
    const conversation = payload?.conversation || message?.conversation || {};

    const accountId = str(account?.accountId || account?.id || payload?.accountId, 200);
    // El perfil solo se toma de un campo declarado del contrato. Nunca de profiles[0].
    const profileFromPayload = str(account?.profileId || payload?.profileId, 200);
    const platformRaw = str(message?.platform || conversation?.platform || account?.platform, 40).toLowerCase();
    const platform = ["messenger", "facebook_messenger", "fb_messenger"].includes(platformRaw)
      ? "facebook"
      : platformRaw;

    if (!accountId) return json({ error: "Webhook event is missing account context." }, 422);

    const db = createClientFromRequest(req).asServiceRole.entities;

    // Sin tenant resuelto no se persiste nada: se registra el motivo y se rechaza el evento.
    const resuelto = await resolverWorkspacePorCuenta(db, { profileId: profileFromPayload, accountId });
    if (resuelto.error) {
      console.error(
        `zernioWebhook: workspace no resuelto (${resuelto.error}) cuenta=${accountId} perfil=${profileFromPayload || "sin_perfil"}`,
      );
      return json({ success: true, accepted: true, ignored: true, reason: resuelto.error });
    }
    const workspace = resuelto.workspace;

    // Config. Regional dentro del tenant resuelto; Bogotá solo como respaldo documentado.
    const zonaHoraria = await zonaHorariaTenant(db, workspace.tenant_id);

    if (!SUPPORTED_CHANNELS.has(platform)) {
      return json({ success: true, accepted: true, ignored: true, reason: platform ? "PLATFORM_OUT_OF_SCOPE" : "PLATFORM_MISSING" });
    }
    if (eventType === "message.received" && str(message?.direction, 20) === "outgoing") {
      return json({ success: true, accepted: true, ignored: true, reason: "OUTBOUND_MESSAGE" });
    }

    // Contrato de identidad: el id interno de Zernio identifica la conversación del CRM;
    // el id de plataforma (teléfono en WhatsApp) solo se conserva para trazabilidad.
    const identity = extractConversationIdentity(payload);
    const entrante = extraerMensajeEntrante(payload);
    // messageId de nivel raíz se conserva solo como correlación sin tipo.
    // Solo los campos contractuales message.id y message.platformMessageId
    // pueden poblar los identificadores tipados.
    const messageId = str(entrante.platformMessageId || entrante.zernioMessageId || payload?.messageId, 200);
    const messageIdSource = entrante.platformMessageId
      ? "PLATFORM"
      : entrante.zernioMessageId
        ? "ZERNIO"
        : str(payload?.messageId) ? "UNCLASSIFIED" : "MISSING";

    // Zernio envía la referencia directamente en referral.received y bajo
    // metadata.referral en el primer mensaje entrante tras un clic en anuncio.
    const referral = payload?.referral || message?.metadata?.referral || message?.referral || {};
    const adAttribution = message?.metadata?.ad || payload?.adAttribution || conversation?.adAttribution || {};
    const adId = str(
      referral?.ad_id || referral?.ads_context_data?.ad_id ||
      adAttribution?.adId || adAttribution?.id || message?.metadata?.meta_ad_id, 200,
    );
    const ref = str(referral?.ref || message?.metadata?.meta_ad_ref, 1000);
    const source = str(referral?.source || message?.metadata?.meta_ad_source, 120);
    const referralType = str(referral?.type || message?.metadata?.meta_ad_type, 120);

    const dedupeKey = `${workspace.tenant_id}:${eventId}`;
    const existing = await db.ZernioWebhookEvent.filter({ dedupe_key: dedupeKey }, null, 2);
    if (existing?.length) {
      return json({ success: true, accepted: true, duplicate: true, event_id: eventId });
    }

    const now = nowIsoLocal();

    // Se persiste enrutamiento, contenido del mensaje y atribución. Nunca el payload completo.
    // Los enlaces de adjuntos se guardan marcados como temporales: no son archivos permanentes.
    const created = await db.ZernioWebhookEvent.create({
      tenant_id: workspace.tenant_id,
      empresa_id: workspace.empresa_id || "",
      sede_id: workspace.sede_id || "",
      profile_id: workspace.profile_id,
      account_id: accountId,
      canal: platform,
      event_id: eventId,
      dedupe_key: dedupeKey,
      event_type: eventType,
      conversation_id: identity.internalId,
      platform_conversation_id: identity.platformConversationId,
      conversation_id_source: identity.source,
      message_id: messageId,
      message_id_source: messageIdSource,
      zernio_message_id: entrante.zernioMessageId,
      platform_message_id: entrante.platformMessageId,
      contact_id: identity.contactId,
      mensaje_direccion: entrante.direction,
      mensaje_texto: entrante.text,
      mensaje_texto_presente: entrante.textProvided,
      mensaje_enviado_en: entrante.sentAt,
      mensaje_remitente: entrante.sender,
      mensaje_adjuntos: entrante.attachments,
      mensaje_interaccion_json: JSON.stringify(entrante.interaction || {}),
      reaction_emoji: entrante.reactionEmoji || "",
      reaction_action: entrante.reactionAction || "",
      mensaje_error_proveedor: entrante.providerError || "",
      ...(entrante.standby === null ? {} : { metadata_standby: entrante.standby }),
      metadata_standby_present: entrante.standby !== null,
      resumen_sincronizado: false,
      referral_ad_id: adId,
      referral_ref: ref,
      referral_source: source,
      referral_type: referralType,
      event_timestamp: str(payload?.timestamp || message?.sentAt || message?.createdAt, 80),
      received_at: now,
      processing_status: "RECEIVED",
      processing_note: adId || ref
        ? "Evento recibido con metadatos de referencia; la atribución está pendiente."
        : "Evento recibido sin metadatos de referencia.",
      payload_fingerprint: hex(new Uint8Array(await crypto.subtle.digest("SHA-256", rawBody))),
      creado_por: "zernio_webhook",
      fecha_creacion: regionalNow(zonaHoraria),
    });

    // Base44 no ofrece índice único: la entrega ganadora es la más antigua para la
    // misma clave. Las entregas simultáneas perdedoras se marcan como duplicadas.
    const sameKey = await db.ZernioWebhookEvent.filter({ dedupe_key: dedupeKey }, "-created_date", 5);
    const earliest = Array.isArray(sameKey) && sameKey.length ? sameKey[sameKey.length - 1] : null;
    if (earliest && earliest.id !== created.id) {
      await db.ZernioWebhookEvent.update(created.id, {
        processing_status: "IGNORED",
        processing_note: "Duplicado descartado: el mismo event_id ya fue registrado por otra entrega.",
        last_error_code: "DUPLICATE_EVENT",
        next_attempt_at: "",
        modificado_por: "zernio_webhook",
        fecha_modificacion: regionalNow(zonaHoraria),
      });
      return json({ success: true, accepted: true, duplicate: true, event_id: eventId });
    }

    return json({ success: true, accepted: true, event_id: eventId, persisted: true });
  } catch (error) {
    console.error("zernioWebhook receiver error:", error?.message || error);
    return json({ error: "Webhook processing failed." }, 500);
  }
}

function nowIsoLocal() {
  return new Date().toISOString();
}