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

Deno.test("normaliza contrato v1 válido", () => {
  const result = normalizarDecisionOrquestador({
    version: "1.0", intent: "CONSULTA_SERVICIO", action: "RESPONDER",
    response: "Información del servicio", confidence: 0.92,
    requires_human: false, tool_requests: [], source: "LLM",
  });
  expect(result.action === "RESPONDER", "Debe aceptar acción v1");
  expect(result.response === "Información del servicio", "Debe conservar respuesta v1");
  expect(result.confidence === 0.92, "Debe conservar confianza numérica");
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

Deno.test("solo CONSULTAR admite solicitudes de herramientas permitidas", () => {
  const result = normalizarDecisionOrquestador({
    action: "CONSULTAR",
    tool_requests: [
      { tool: "agenda_disponibilidad", arguments: { fecha: "2026-12-08" } },
      { tool: "deleteAllPatients", arguments: {} },
    ],
  });
  expect(result.tool_requests.length === 1, "Debe descartar herramientas no autorizadas");
  expect(result.tool_requests[0].tool === "agenda_disponibilidad", "Debe conservar la herramienta permitida");
});

Deno.test("no conserva solicitudes de herramientas en RESPONDER ni PROPONER_OPERACION", () => {
  for (const action of ["RESPONDER", "PROPONER_OPERACION"]) {
    const result = normalizarDecisionOrquestador({
      action, response: "Propuesta", tool_requests: [{ tool: "gestionar_cita", arguments: { cita_id: "x" } }],
    });
    expect(result.tool_requests.length === 0, action + " no debe transportar solicitudes de herramientas");
  }
});

Deno.test("ESCALAR fuerza intervención humana y elimina herramientas", () => {
  const result = normalizarDecisionOrquestador({
    action: "RESPONDER", response: "No enviar", requires_human: true,
    tool_requests: [{ tool: "gestionar_cita", arguments: { cita_id: "x" } }],
  });
  expect(result.action === "ESCALAR" && result.requires_human, "requires_human debe prevalecer");
  expect(result.response === "" && result.tool_requests.length === 0, "ESCALAR no responde ni solicita herramientas");
});

Deno.test("acción ESCALAR siempre requiere humano", () => {
  const result = normalizarDecisionOrquestador({ action: "ESCALAR", requires_human: false });
  expect(result.requires_human, "ESCALAR implica intervención humana");
});

Deno.test("valida confianza numérica finita entre cero y uno", () => {
  const valido = normalizarDecisionOrquestador({ action: "CONSULTAR", confidence: 0.82 });
  const cero = normalizarDecisionOrquestador({ action: "CONSULTAR", confidence: 0 });
  const invalido = normalizarDecisionOrquestador({ action: "CONSULTAR", confidence: 1.2 });
  const string = normalizarDecisionOrquestador({ action: "CONSULTAR", confidence: "0.8" });
  const nan = normalizarDecisionOrquestador({ action: "CONSULTAR", confidence: Number.NaN });
  expect(valido.confidence === 0.82 && cero.confidence === 0, "Debe aceptar números dentro del rango");
  expect(invalido.confidence === null && string.confidence === null && nan.confidence === null, "Debe rechazar confianza inválida");
});

Deno.test("version desconocida se omite de forma segura", () => {
  const result = normalizarDecisionOrquestador({ version: "2.0", action: "RESPONDER", response: "No válida" });
  expect(result.action === "OMITIR", "No debe aceptar versiones desconocidas");
});

Deno.test("maneja null, arrays y campos ausentes de forma segura", () => {
  for (const input of [null, undefined, [], {}, "texto"]) {
    const result = normalizarDecisionOrquestador(input);
    expect(result.action === "OMITIR" && result.tool_requests.length === 0, "Entrada inválida debe fallar cerrada");
  }
});

Deno.test("descarta argumentos ausentes o excesivamente grandes", () => {
  const result = normalizarDecisionOrquestador({
    action: "CONSULTAR",
    tool_requests: [
      { tool: "catalogo_servicios" },
      { tool: "detalle_servicio", arguments: { payload: "x".repeat(4100) } },
      { tool: "conocimiento_documental", arguments: { query: "servicios" } },
    ],
  });
  expect(result.tool_requests.length === 1, "Solo debe conservar argumentos válidos y acotados");
});

Deno.test("limita cantidad de solicitudes de herramientas", () => {
  const tool_requests = Array.from({ length: 10 }, (_, i) => ({
    tool: "catalogo_servicios", arguments: { index: i },
  }));
  const result = normalizarDecisionOrquestador({ action: "CONSULTAR", tool_requests });
  expect(result.tool_requests.length === 8, "Debe limitar a ocho propuestas de consulta");
});

Deno.test("acción CONSULTAR no expone texto como respuesta final", () => {
  const result = normalizarDecisionOrquestador({ action: "CONSULTAR", response: "texto provisional" });
  expect(result.response === "", "CONSULTAR no debe producir texto final");
});

Deno.test("OMITIR nunca conserva respuesta ni herramientas", () => {
  const result = normalizarDecisionOrquestador({
    action: "OMITIR", response: "ocultar",
    tool_requests: [{ tool: "catalogo_servicios", arguments: {} }],
  });
  expect(result.response === "" && result.tool_requests.length === 0, "OMITIR debe quedar vacío");
});
