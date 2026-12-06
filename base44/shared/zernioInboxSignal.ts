export const TIPOS_SENAL_INFORMATIVA = [
  "ATRIBUCION_ACTUALIZADA",
  "ESTADO_MENSAJE_ACTUALIZADO",
] as const;

export const NOTA_SENAL_INFORMATIVA =
  "Señal informativa: no requiere procesamiento comercial; conservada para actualización realtime de la bandeja.";

export function esSenalInformativa(tipoEvento: string) {
  return (TIPOS_SENAL_INFORMATIVA as readonly string[]).includes(String(tipoEvento || ""));
}

export function estadoInicialSenalInbox(tipoEvento: string, fecha = new Date().toISOString()) {
  if (esSenalInformativa(tipoEvento)) {
    return {
      processing_status: "SKIPPED",
      processed_at: fecha,
      last_error: NOTA_SENAL_INFORMATIVA,
    };
  }
  return {
    processing_status: "PENDING",
    processed_at: "",
    last_error: "",
  };
}

export async function normalizarSenalesInformativasPendientes(
  db: any,
  tenantId: string,
  empresaId: string,
  limit = 100,
  fecha = new Date().toISOString(),
) {
  if (!tenantId || !empresaId) return 0;

  const pendientes = await db.ZernioInboxSignal.filter({
    tenant_id: tenantId,
    empresa_id: empresaId,
    tipo_evento: { $in: [...TIPOS_SENAL_INFORMATIVA] },
    processing_status: "PENDING",
  }, "created_date", Math.max(1, Math.min(100, limit)));

  let normalizadas = 0;
  for (const senal of pendientes || []) {
    if (!esSenalInformativa(senal?.tipo_evento)) continue;
    const cierre = await db.ZernioInboxSignal.updateMany(
      {
        id: senal.id,
        tenant_id: tenantId,
        empresa_id: empresaId,
        tipo_evento: senal.tipo_evento,
        processing_status: "PENDING",
      },
      {
        $set: {
          processing_status: "SKIPPED",
          processor_token: "",
          processing_started_at: "",
          processed_at: fecha,
          last_error: NOTA_SENAL_INFORMATIVA,
        },
      },
    );
    normalizadas += Number(cierre?.updated || 0);
  }
  return normalizadas;
}
