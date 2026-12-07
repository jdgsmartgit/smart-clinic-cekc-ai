import { adaptarDecisionLegacy, normalizarDecisionOrquestador } from "./agenteOrquestador.ts";

function expect(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}

Deno.test("adapta salida legacy válida sin romper el contrato anterior", () => {
  const result = adaptarDecisionLegacy({ responder: true, respuesta: "Hola", motivo: "ok" });
  expect(result.responder === true && result.respuesta === "Hola", "Debe conservar responder/respuesta");
  expect(result.orquestacion.version === "1.0", "Debe versionar la decisión");
  expect(result.orquestacion.action === "RESPONDER", "Debe mapear responder=true");
  expect(result.orquestacion.source === "LEGACY_ADAPTER", "Debe marcar el adaptador legacy");
});

Deno.test("rechaza respuesta vacía aunque el modelo indique responder", () => {
  const result = normalizarDecisionOrquestador({ action: "RESPONDER", response: "   " });
  expect(result.action === "OMITIR" && result.response === "", "No debe emitir una respuesta vacía");
});

Deno.test("normaliza intención y acción desconocidas de forma fail-closed", () => {
  const result = normalizarDecisionOrquestador({ intent: "TRANSFERENCIA_BANCARIA", action: "EJECUTAR_SQL", response: "x" });
  expect(result.intent === "NO_CLASIFICADA", "Intención desconocida debe quedar no clasificada");
  expect(result.action === "OMITIR", "Acción desconocida debe omitirse");
  expect(result.tool_requests.length === 0, "No debe conservar herramientas en acción omitida");
});

Deno.test("solo acepta herramientas de la allowlist semántica", () => {
  const result = normalizarDecisionOrquestador({
    action: "PROPONER_OPERACION",
    tool_requests: [
      { tool: "agenda_disponibilidad", arguments: { fecha: "2026-12-08" } },
      { tool: "deleteAllPatients", arguments: {} },
    ],
  });
  expect(result.tool_requests.length === 1, "Debe descartar herramientas no autorizadas");
  expect(result.tool_requests[0].tool === "agenda_disponibilidad", "Debe conservar la herramienta permitida");
});

Deno.test("no ejecuta ni conserva propuestas de herramientas al escalar", () => {
  const result = normalizarDecisionOrquestador({
    action: "ESCALAR",
    tool_requests: [{ tool: "gestionar_cita", arguments: { cita_id: "x" } }],
  });
  expect(result.requires_human, "ESCALAR implica intervención humana");
  expect(result.tool_requests.length === 0, "ESCALAR no puede llevar operaciones");
});

Deno.test("valida confianza entre cero y uno", () => {
  const valido = normalizarDecisionOrquestador({ action: "CONSULTAR", confidence: 0.82 });
  const invalido = normalizarDecisionOrquestador({ action: "CONSULTAR", confidence: 1.2 });
  expect(valido.confidence === 0.82, "Debe aceptar confianza dentro de rango");
  expect(invalido.confidence === null, "Debe descartar confianza fuera de rango");
});

Deno.test("limita cantidad y tamaño de argumentos de herramientas", () => {
  const tool_requests = Array.from({ length: 10 }, (_, i) => ({
    tool: "catalogo_servicios", arguments: { index: i },
  }));
  const result = normalizarDecisionOrquestador({ action: "PROPONER_OPERACION", tool_requests });
  expect(result.tool_requests.length === 8, "Debe limitar a ocho propuestas");
});

Deno.test("acción consultar no expone texto como respuesta al usuario", () => {
  const result = normalizarDecisionOrquestador({ action: "CONSULTAR", response: "texto provisional" });
  expect(result.response === "", "CONSULTAR no debe producir texto final");
});
