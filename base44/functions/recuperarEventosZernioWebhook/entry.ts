import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { secrets } from "base44:runtime";
import { processZernioEvent, collectRecoverableEvents, isRecoveryEligibleStatus } from "../../shared/zernioEventProcessor.ts";

/**
 * Recuperación programada de eventos webhook de Zernio.
 * Reprocesa eventos RECEIVED/PENDING vencidos y rescata estados PROCESSING estancados.
 * Función interna: solo un administrador autenticado (o el workflow que la invoca) puede ejecutarla.
 */
export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405 });

  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: "Autenticación requerida." }, { status: 401 });
    if (user.role !== "admin") return Response.json({ error: "Acceso reservado a administradores." }, { status: 403 });

    const db = base44.asServiceRole.entities;
    const events = await collectRecoverableEvents(db, 20);

    const summary = { recuperables: events.length, procesados: 0, reintento: 0, fallidos: 0, ignorados: 0 };

    for (const event of events) {
      // Segunda barrera: incluso si el selector cambia, FAILED/PROCESSED/IGNORED
      // nunca entran al procesamiento automático ni se reabren por este workflow.
      if (!isRecoveryEligibleStatus(event?.processing_status)) continue;
      const result = await processZernioEvent(db, event, { apiKey: secrets.get("ZERNIO_API_KEY") || "" });
      if (result?.status === "PROCESSED") summary.procesados += 1;
      else if (result?.status === "PENDING") summary.reintento += 1;
      else if (result?.status === "FAILED") summary.fallidos += 1;
      else if (result?.status === "IGNORED") summary.ignorados += 1;
    }

    return Response.json({ success: true, ...summary });
  } catch (error) {
    console.error("recuperarEventosZernioWebhook error:", error?.message || error);
    return Response.json({ error: "No fue posible recuperar los eventos pendientes." }, { status: 500 });
  }
}
