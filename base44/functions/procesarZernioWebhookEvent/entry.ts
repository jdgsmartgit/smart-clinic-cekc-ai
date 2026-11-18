import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { processZernioEvent, tokenMatches } from "../../shared/zernioEventProcessor.ts";

/**
 * Procesador interno de eventos persistidos por zernioWebhook.
 * Solo acepta credenciales internas: id del registro + token de un solo uso generado por el receptor.
 * No ejecuta envíos, IA ni operaciones comerciales.
 */
export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405 });

  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const eventRecordId = String(body?.eventRecordId || "").trim();
    const processorToken = String(body?.processorToken || "").trim();

    if (!eventRecordId || eventRecordId.length > 128 || !processorToken || processorToken.length !== 64) {
      return Response.json({ error: "Valid internal event credentials are required." }, { status: 401 });
    }

    const db = base44.asServiceRole.entities;
    const events = await db.ZernioWebhookEvent.filter({ id: eventRecordId }, null, 1);
    const event = events?.[0];
    if (!event || !tokenMatches(String(event.processor_token || ""), processorToken)) {
      return Response.json({ error: "Invalid internal event credentials." }, { status: 401 });
    }

    const result = await processZernioEvent(db, event);
    return Response.json(result, { status: Number(result?.httpStatus) || 200 });
  } catch (error) {
    console.error("procesarZernioWebhookEvent error:", error?.message || error);
    return Response.json({ error: "Webhook event processing failed." }, { status: 500 });
  }
}