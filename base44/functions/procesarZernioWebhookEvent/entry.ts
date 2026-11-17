import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";

function safeTokenMatch(expected: string, supplied: string): boolean {
  if (!expected || !supplied || expected.length !== supplied.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ supplied.charCodeAt(i);
  return diff === 0;
}

function retryAt(attempt: number): string {
  const delayMs = Math.min(16 * 60_000, 60_000 * (2 ** Math.max(0, attempt - 1)));
  return new Date(Date.now() + delayMs).toISOString();
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405 });
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const eventRecordId = String(body?.eventRecordId || "").trim();
    const processorToken = String(body?.processorToken || "").trim();
    if (!eventRecordId || eventRecordId.length > 128 || !processorToken || processorToken.length !== 64) {
      return Response.json({ error: "Valid internal event credentials are required." }, { status: 401 });
    }

    const events = await base44.asServiceRole.entities.ZernioWebhookEvent.filter({ id: eventRecordId }, null, 1);
    const event = events?.[0];
    if (!event || !safeTokenMatch(String(event.processor_token || ""), processorToken)) {
      return Response.json({ error: "Invalid internal event credentials." }, { status: 401 });
    }
    if (event.processing_status === "PROCESSED" || event.processing_status === "IGNORED") {
      return Response.json({ success: true, duplicate: true, status: event.processing_status });
    }

    const attempts = Number(event.processing_attempts) || 0;
    if (attempts >= 5) {
      await base44.asServiceRole.entities.ZernioWebhookEvent.update(event.id, {
        processing_status: "ERROR",
        next_attempt_at: "",
        last_error_code: "MAX_ATTEMPTS_REACHED",
        processing_note: "Maximum retry count reached; manual review required.",
      });
      return Response.json({ success: false, status: "ERROR", reason: "MAX_ATTEMPTS_REACHED" }, { status: 202 });
    }
    if (event.next_attempt_at && new Date(event.next_attempt_at).getTime() > Date.now()) {
      return Response.json({ success: false, status: event.processing_status, reason: "RETRY_NOT_DUE" }, { status: 202 });
    }
    if (!["instagram", "whatsapp"].includes(String(event.canal || "").toLowerCase())) {
      await base44.asServiceRole.entities.ZernioWebhookEvent.update(event.id, {
        processing_status: "IGNORED",
        processing_note: "Ignored: channel is outside the supported Instagram/WhatsApp scope.",
        processed_at: new Date().toISOString(),
        next_attempt_at: "",
        processor_token: "",
      });
      return Response.json({ success: true, status: "IGNORED" });
    }

    const attempt = attempts + 1;
    await base44.asServiceRole.entities.ZernioWebhookEvent.update(event.id, {
      processing_status: "PROCESSING",
      processing_started_at: new Date().toISOString(),
      processing_attempts: attempt,
      next_attempt_at: "",
      last_error_code: "",
      processing_note: `Attribution processing started (attempt ${attempt}/5).`,
    });

    try {
      if (!event.referral_ad_id && !event.referral_ref) {
        await base44.asServiceRole.entities.ZernioWebhookEvent.update(event.id, {
          processing_status: "PROCESSED",
          processing_note: "Processed: no explicit referral attribution; no origin classification applied.",
          processed_at: new Date().toISOString(),
          next_attempt_at: "",
          last_error_code: "",
          processor_token: "",
        });
        return Response.json({ success: true, status: "PROCESSED", attribution: "NONE" });
      }

      if (!event.conversation_id) {
        await base44.asServiceRole.entities.ZernioWebhookEvent.update(event.id, {
          processing_status: "ERROR",
          last_error_code: "MISSING_CONVERSATION_ID",
          next_attempt_at: retryAt(attempt),
          processing_note: "Referral exists but conversation_id is missing; bounded retry scheduled.",
        });
        return Response.json({ success: false, status: "ERROR", reason: "MISSING_CONVERSATION_ID" }, { status: 202 });
      }

      const matches = await base44.asServiceRole.entities.ZernioConversacion.filter({
        tenant_id: event.tenant_id,
        profile_id: event.profile_id,
        conversacion_id: event.conversation_id,
      }, null, 2);

      if (!matches?.length) {
        await base44.asServiceRole.entities.ZernioWebhookEvent.update(event.id, {
          processing_status: "ERROR",
          last_error_code: "CONVERSATION_NOT_FOUND",
          next_attempt_at: retryAt(attempt),
          processing_note: "CRM conversation not found yet; bounded retry scheduled.",
        });
        return Response.json({ success: false, status: "ERROR", reason: "CONVERSATION_NOT_FOUND" }, { status: 202 });
      }
      if (matches.length !== 1) {
        await base44.asServiceRole.entities.ZernioWebhookEvent.update(event.id, {
          processing_status: "ERROR",
          last_error_code: "AMBIGUOUS_CONVERSATION",
          next_attempt_at: "",
          processing_note: "Ambiguous CRM conversation match; no attribution changes applied. Manual review required.",
        });
        return Response.json({ success: false, status: "ERROR", reason: "AMBIGUOUS_CONVERSATION" }, { status: 202 });
      }

      const current = matches[0];
      const updates: Record<string, unknown> = {
        modificado_por: "zernio_webhook",
        fecha_modificacion: new Date().toISOString().slice(0, 16).replace("T", " "),
      };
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

      await base44.asServiceRole.entities.ZernioConversacion.update(current.id, updates);
      await base44.asServiceRole.entities.ZernioWebhookEvent.update(event.id, {
        processing_status: "PROCESSED",
        processing_note: event.referral_ad_id
          ? `Explicit ad attribution applied to the matching ${event.canal} conversation.`
          : "Referral reference retained as unidentified; organic origin was not inferred.",
        processed_at: new Date().toISOString(),
        next_attempt_at: "",
        last_error_code: "",
        processor_token: "",
      });
      return Response.json({ success: true, status: "PROCESSED", attribution: event.referral_ad_id ? "PAID_AD" : "UNIDENTIFIED_REF" });
    } catch (processingError) {
      await base44.asServiceRole.entities.ZernioWebhookEvent.update(event.id, {
        processing_status: "ERROR",
        last_error_code: "PROCESSING_EXCEPTION",
        next_attempt_at: retryAt(attempt),
        processing_note: "Processing failed; bounded retry scheduled.",
      }).catch(() => undefined);
      throw processingError;
    }
  } catch (error) {
    console.error("procesarZernioWebhookEvent error:", error?.message || error);
    return Response.json({ error: "Webhook event processing failed." }, { status: 500 });
  }
});
