import {
  estadoInicialSenalInbox,
  esSenalInformativa,
  NOTA_SENAL_INFORMATIVA,
} from "./zernioInboxSignal.ts";

const assert = (condition: unknown, message: string) => {
  if (!condition) throw new Error(message);
};

Deno.test("las señales de ciclo de vida nacen SKIPPED para procesamiento comercial", () => {
  const estado = estadoInicialSenalInbox("ESTADO_MENSAJE_ACTUALIZADO", "2026-12-06T12:00:00.000Z");
  assert(estado.processing_status === "SKIPPED", "El ciclo de vida no debe quedar PENDING");
  assert(estado.processed_at === "2026-12-06T12:00:00.000Z", "Debe registrar el cierre");
  assert(estado.last_error === NOTA_SENAL_INFORMATIVA, "Debe explicar por qué no requiere procesamiento comercial");
});

Deno.test("la atribución nace SKIPPED y no entra al agente comercial", () => {
  const estado = estadoInicialSenalInbox("ATRIBUCION_ACTUALIZADA", "2026-12-06T12:00:00.000Z");
  assert(esSenalInformativa("ATRIBUCION_ACTUALIZADA"), "Atribución debe clasificarse como informativa");
  assert(estado.processing_status === "SKIPPED", "Atribución no debe quedar PENDING");
});

Deno.test("los mensajes entrantes conservan el flujo comercial PENDING", () => {
  const estado = estadoInicialSenalInbox("MENSAJE_RECIBIDO", "2026-12-06T12:00:00.000Z");
  assert(!esSenalInformativa("MENSAJE_RECIBIDO"), "Mensaje recibido no es señal informativa");
  assert(estado.processing_status === "PENDING", "El mensaje entrante debe activar el workflow comercial");
  assert(estado.processed_at === "", "No debe cerrar antes de procesarse");
});
