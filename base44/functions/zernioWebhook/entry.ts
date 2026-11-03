import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { secrets } from "base44:runtime";

const MAX_BODY_BYTES = 1024 * 1024;
const HANDLED_EVENTS = new Set(["webhook.test", "message.received", "referral.received", "conversation.started"]);

function json(data: Record<string, unknown>, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}
function str(value: unknown, max = 500): string {
  return String(value ?? "").trim().slice(0, max);
}
function equalConstantTime(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function hex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function verifySignature(body: Uint8Array, secret: string, signature: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, body));
  return equalConstantTime(hex(digest), signature.trim().toLowerCase());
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

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const webhookSecret = secrets.get("ZERNIO_WEBHOOK_SECRET");
  if (!webhookSecret) return json({ error: "Webhook signing secret is not configured." }, 503);

  const signature = req.headers.get("X-Zernio-Signature") || req.headers.get("X-Late-Signature") || "";
  if (!signature) return json({ error: "Missing webhook signature." }, 401);

  try {
    const rawBody = await readBoundedBody(req, MAX_BODY_BYTES);
    if (!rawBody || !rawBody.length) return json({ error: "Invalid webhook body size." }, 413);
    if (!await verifySignature(rawBody, webhookSecret, signature)) return json({ error: "Invalid webhook signature." }, 401);

    let payload: any;
    try {
      payload = JSON.parse(new TextDecoder().decode(rawBody));
    } catch {
      return json({ error: "Invalid JSON payload." }, 400);
    }

    const eventType = str(payload?.event || req.headers.get("X-Zernio-Event"), 120);
    const eventId = str(payload?.id || req.headers.get("X-Zernio-Event-Id") || req.headers.get("X-Late-Event-Id"), 160);
    const headerEventId = str(req.headers.get("X-Zernio-Event-Id") || req.headers.get("X-Late-Event-Id"), 160);
    const headerEvent = str(req.headers.get("X-Zernio-Event"), 120);
    if (!eventType || !eventId) return json({ error: "Missing event type or event ID." }, 400);
    if (headerEvent && headerEvent !== eventType) return json({ error: "Event header mismatch." }, 400);
    if (headerEventId && headerEventId !== eventId) return json({ error: "Event ID header mismatch." }, 400);

    if (eventType === "webhook.test") {
      return json({ success: true, accepted: true, event: eventType, persisted: false });
    }
    if (!HANDLED_EVENTS.has(eventType)) {
      return json({ success: true, accepted: true, ignored: true, event: eventType });
    }

    const account = payload?.account || payload?.message?.account || {};
    const message = payload?.message || {};
    const conversation = payload?.conversation || message?.conversation || {};
    const messageMetadata = message?.metadata || payload?.metadata || {};
    const accountId = str(account?.accountId || account?.id || payload?.accountId, 200);
    const profileId = str(account?.profileId || account?.profile_id || payload?.profileId, 200);
    const platform = str(message?.platform || conversation?.platform || account?.platform, 40).toLowerCase();
    if (!accountId || !profileId) return json({ error: "Webhook event is missing account/profile context." }, 422);

    const base44 = createClientFromRequest(req);
    const workspaces = await base44.asServiceRole.entities.ZernioWorkspace.filter({ profile_id: profileId, estado: "activo" }, null, 2);
    const workspace = workspaces?.[0];
    if (!workspace || workspaces.length !== 1) return json({ error: "No unique active tenant workspace matches this profile." }, 403);

    // El cuerpo solo se considera confiable tras validar HMAC. La ruta del tenant
    // se resuelve exclusivamente por profileId firmado; no se acepta tenant_id del payload.
    if (platform !== "instagram") {
      return json({ success: true, accepted: true, ignored: true, reason: platform ? "PLATFORM_OUT_OF_SCOPE" : "PLATFORM_MISSING" });
    }

    const eventEntity = base44.asServiceRole.entities.ZernioWebhookEvent;
    const duplicates = await eventEntity.filter({ tenant_id: workspace.tenant_id, event_id: eventId }, null, 1);
    if (duplicates?.length) return json({ success: true, accepted: true, duplicate: true, event_id: eventId });

    // Zernio sends referral directly on referral.received and under
    // message.metadata.referral for the first inbound message after an ad click.
    const referral = payload?.referral || messageMetadata?.referral || message?.referral || {};
    const adAttribution = messageMetadata?.ad || payload?.adAttribution || conversation?.adAttribution || {};
    // Join using the platform conversation ID; conversation.id may be Zernio's
    // internal ID and is not necessarily the ID stored by Smart Clinik.
    const conversationId = str(
      conversation?.platformConversationId || conversation?.platform_conversation_id ||
      message?.conversation?.platformConversationId || conversation?.conversationId ||
      message?.conversationId || message?.conversation_id || payload?.conversationId ||
      conversation?.id, 200
    );
    const messageId = str(message?.platformMessageId || message?.messageId || message?.id || payload?.messageId, 200);
    const adId = str(
      referral?.ad_id || referral?.ads_context_data?.ad_id ||
      adAttribution?.adId || adAttribution?.id || messageMetadata?.meta_ad_id, 200
    );
    const ref = str(referral?.ref || messageMetadata?.meta_ad_ref, 1000);
    const source = str(referral?.source || messageMetadata?.meta_ad_source, 120);
    const referralType = str(referral?.type || messageMetadata?.meta_ad_type, 120);
    const adTitle = str(
      referral?.ads_context_data?.ad_title || referral?.ads_context_data?.adtitle ||
      adAttribution?.name || messageMetadata?.meta_ad_title, 500
    );
    const adPostId = str(
      referral?.ads_context_data?.post_id || referral?.ads_context_data?.postid ||
      adAttribution?.platformPostId || messageMetadata?.meta_ad_post_id, 200
    );
    const now = new Date().toISOString();
    const resolvedPlatform = platform;

    // Persist only event routing/attribution metadata. Message text and raw payload are not stored.
    await eventEntity.create({
      tenant_id: workspace.tenant_id,
      empresa_id: workspace.empresa_id || "",
      sede_id: workspace.sede_id || "",
      profile_id: profileId,
      account_id: accountId,
      canal: resolvedPlatform,
      event_id: eventId,
      event_type: eventType,
      conversation_id: conversationId,
      message_id: messageId,
      referral_ad_id: adId,
      referral_ref: ref,
      referral_source: source,
      referral_type: referralType,
      event_timestamp: str(payload?.timestamp, 80),
      received_at: now,
      processing_status: "RECEIVED",
      processing_note: adId || ref
        ? "Referral metadata captured; conversation matching is pending."
        : "Event received; no referral metadata in payload.",
      payload_fingerprint: hex(new Uint8Array(await crypto.subtle.digest("SHA-256", rawBody))),
    });

    // Apply only explicit ad evidence to an existing Instagram conversation. Never infer ORGANIC.
    if ((adId || ref) && conversationId && resolvedPlatform === "instagram") {
      const matches = await base44.asServiceRole.entities.ZernioConversacion.filter({
        tenant_id: workspace.tenant_id, profile_id: profileId, conversacion_id: conversationId,
      }, null, 2);
      if (matches?.length === 1) {
        const current = matches[0];
        const updates: Record<string, unknown> = {
          modificado_por: "zernio_webhook",
          fecha_modificacion: now.slice(0, 16).replace("T", " "),
        };
        if (adId) {
          updates.meta_ad_id = adId;
          updates.meta_ad_title = adTitle || current.meta_ad_title || "";
          updates.meta_ad_post_id = adPostId || current.meta_ad_post_id || "";
          updates.meta_ad_source = source || current.meta_ad_source || "";
          updates.meta_ad_type = referralType || current.meta_ad_type || "";
          updates.meta_ad_captured_at = str(payload?.timestamp, 80) || current.meta_ad_captured_at || "";
          if (typeof adAttribution?.synced === "boolean") {
            updates.meta_ad_synced = adAttribution.synced;
          }
          if (typeof adAttribution?.isExternal === "boolean") {
            updates.meta_ad_is_external = adAttribution.isExternal;
          }
          updates.origen_lead_tipo = "PAGADO";
          updates.origen_lead_subtipo = "ANUNCIO";
          updates.origen_lead_confirmado = true;
        } else if (ref && !current.meta_ad_id) {
          updates.origen_lead_tipo = "NO_IDENTIFICADO";
          updates.origen_lead_subtipo = "NO_IDENTIFICADO";
          updates.origen_lead_confirmado = false;
          updates.origen_lead_notas = "Referencia de enlace recibida; requiere clasificación.";
        }
        await base44.asServiceRole.entities.ZernioConversacion.update(current.id, updates);
      }
    }

    return json({ success: true, accepted: true, event_id: eventId, persisted: true });
  } catch (error) {
    console.error("zernioWebhook receiver error:", error?.message || error);
    return json({ error: "Webhook processing failed." }, 500);
  }
});
