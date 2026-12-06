export const TIPOS_SENAL_INFORMATIVA = [
  "ATRIBUCION_ACTUALIZADA",
  "ESTADO_MENSAJE_ACTUALIZADO",
  "LEAD_REGISTRADO",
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

  const ids = (pendientes || [])
    .filter((senal: any) => esSenalInformativa(senal?.tipo_evento) && Boolean(senal?.id))
    .map((senal: any) => senal.id);
  if (!ids.length) return 0;

  // Una sola escritura condicional por lote evita consumir el límite de 50
  // entity_update_bulk/minuto que afectó al workflow de recuperación.
  const cierre = await db.ZernioInboxSignal.updateMany(
    {
      id: { $in: ids },
      tenant_id: tenantId,
      empresa_id: empresaId,
      tipo_evento: { $in: [...TIPOS_SENAL_INFORMATIVA] },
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
  return Number(cierre?.updated || 0);
}
