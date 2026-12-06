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
