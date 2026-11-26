import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { secrets } from "base44:runtime";
import { processZernioEvent } from "../../shared/zernioEventProcessor.ts";

/**
 * Procesador interno de eventos persistidos por zernioWebhook.
 * Solo la invoca el workflow interno con el id del registro (sin tokens en argumentos).
 * Exige un usuario administrador autenticado; la idempotencia la garantizan el estado del
 * evento y la reclamación atómica a PROCESSING. No ejecuta envíos, IA ni operaciones comerciales.
 */
export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405 });

  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: "Autenticación requerida." }, { status: 401 });
    if (user.role !== "admin") return Response.json({ error: "Acceso reservado a administradores." }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const eventRecordId = String(body?.eventRecordId || "").trim();
    if (!eventRecordId || eventRecordId.length > 128) {
      return Response.json({ error: "eventRecordId es obligatorio." }, { status: 400 });
    }

    const db = base44.asServiceRole.entities;
    const events = await db.ZernioWebhookEvent.filter({ id: eventRecordId }, null, 1);
    const event = events?.[0];
    if (!event) {
      // Registro inexistente (p. ej. limpiado): no es un error de credenciales ni debe reintentarse.
      return Response.json({ success: true, status: "NOT_FOUND", reason: "EVENT_NOT_FOUND" }, { status: 200 });
    }
    // Estados finales (PROCESSED/IGNORED/FAILED) se resuelven de forma idempotente en processZernioEvent.

    const result = await processZernioEvent(db, event, { apiKey: secrets.get("ZERNIO_API_KEY") || "" });
    return Response.json(result, { status: Number(result?.httpStatus) || 200 });
  } catch (error) {
    console.error("procesarZernioWebhookEvent error:", error?.message || error);
    return Response.json({ error: "Webhook event processing failed." }, { status: 500 });
  }
}
