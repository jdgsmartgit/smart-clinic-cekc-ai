import { adaptarDecisionLegacy, normalizarDecisionOrquestador } from "./agenteOrquestador.ts";
import { interpretarSalidaModelo } from "./agenteModeloIA.ts";

function expect(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}

const decisionV1 = (overrides: Record<string, unknown> = {}) => ({
  version: "1.0",
  intent: "CONSULTA_SERVICIO",
  action: "RESPONDER",
  response: "Información del servicio",
  confidence: 0.92,
  requires_human: false,
  tool_requests: [],
  source: "LLM",
  ...overrides,
});

Deno.test("adapta salida legacy válida sin romper el contrato anterior", () => {
  const result = adaptarDecisionLegacy({ responder: true, respuesta: "Hola", motivo: "ok" });
  expect(result.responder === true && result.respuesta === "Hola", "Debe conservar responder/respuesta");
  expect(result.orquestacion?.version === "1.0", "Debe versionar la decisión");
  expect(result.orquestacion.action === "RESPONDER", "Debe mapear responder=true");
  expect(result.orquestacion?.source === "LEGACY_ADAPTER", "Debe marcar el adaptador legacy");
});

Deno.test("normaliza una decisión v1 válida y conserva source LLM", () => {
  const result = normalizarDecisionOrquestador(decisionV1());
  expect(result.action === "RESPONDER", "Debe aceptar acción v1");
  expect(result.response === "Información del servicio", "Debe conservar respuesta v1");
  expect(result.confidence === 0.92, "Debe conservar confianza numérica");
  expect(result.source === "LLM", "No debe etiquetar una decisión v1 como legacy");
});

Deno.test("el parser interpreta directamente contrato v1", () => {
  const result = interpretarSalidaModelo({
    model: "test-model",
    choices: [{ finish_reason: "stop", message: { content: JSON.stringify(decisionV1()) } }],
  });
  expect(result.responder === true, "Debe producir salida legacy compatible");
  expect(result.respuesta === "Información del servicio", "Debe conservar la respuesta");
  expect(result.orquestacion?.version === "1.0", "Debe incluir contrato normalizado");
  expect(result.orquestacion?.source === "LLM", "Debe preservar el origen LLM");
});

Deno.test("el parser conserva compatibilidad legacy y lead_datos", () => {
  const result = interpretarSalidaModelo({
    choices: [{
      finish_reason: "stop",
      message: { content: JSON.stringify({ responder: true, respuesta: "Hola", lead_datos: { nombre: "Ana" } }) },
    }],
  });
  expect(result.responder && result.respuesta === "Hola", "Debe aceptar formato legacy");
  expect((result.lead_datos as Record<string, unknown> | null)?.nombre === "Ana", "Debe conservar lead_datos legacy");
});

Deno.test("el parser rechaza JSON malformado sin lanzar excepción", () => {
  const result = interpretarSalidaModelo({
    choices: [{ finish_reason: "stop", message: { content: "{no-json" } }],
  });
  expect(result.responder === false && result.respuesta === "", "Debe fallar cerrado");
});

Deno.test("el contrato v1 sin versión explícita se omite", () => {
  const { version: _version, ...sinVersion } = decisionV1();
  const result = normalizarDecisionOrquestador(sinVersion);
  expect(result.action === "OMITIR", "Debe exigir version 1.0");
});

Deno.test("una versión desconocida se omite", () => {
  const result = normalizarDecisionOrquestador(decisionV1({ version: "2.0" }));
  expect(result.action === "OMITIR", "No debe aceptar versiones desconocidas");
});

Deno.test("rechaza respuesta vacía aunque el modelo indique responder", () => {
  const result = normalizarDecisionOrquestador(decisionV1({ response: "   " }));
  expect(result.action === "OMITIR" && result.response === "", "No debe emitir una respuesta vacía");
});

Deno.test("normaliza intención desconocida de forma segura", () => {
  const result = normalizarDecisionOrquestador(decisionV1({ intent: "TRANSFERENCIA_BANCARIA" }));
  expect(result.intent === "NO_CLASIFICADA", "Intención desconocida debe quedar no clasificada");
});

Deno.test("solo CONSULTAR admite herramientas de consulta permitidas", () => {
  const result = normalizarDecisionOrquestador(decisionV1({
    action: "CONSULTAR",
    tool_requests: [
      { tool: "agenda_disponibilidad", arguments: { fecha: "2026-12-08" } },
      { tool: "gestionar_cita", arguments: { cita_id: "x" } },
      { tool: "registrar_lead", arguments: { nombre: "Ana" } },
      { tool: "deleteAllPatients", arguments: {} },
    ],
  }));
  expect(result.tool_requests.length === 1, "Debe conservar únicamente herramienta de consulta autorizada");
  expect(result.tool_requests[0].tool === "agenda_disponibilidad", "Debe descartar capacidades mutativas y no autorizadas");
});

Deno.test("RESPONDER, PROPONER_OPERACION, ESCALAR y OMITIR no transportan herramientas", () => {
  for (const action of ["RESPONDER", "PROPONER_OPERACION", "ESCALAR", "OMITIR"]) {
    const result = normalizarDecisionOrquestador(decisionV1({
      action,
      response: action === "RESPONDER" ? "Respuesta" : "",
      tool_requests: [{ tool: "agenda_disponibilidad", arguments: { fecha: "2026-12-08" } }],
    }));
    expect(result.tool_requests.length === 0, action + " no debe transportar solicitudes");
  }
});

Deno.test("requires_human true prevalece y fuerza escalamiento", () => {
  const result = normalizarDecisionOrquestador(decisionV1({
    action: "RESPONDER",
    requires_human: true,
    tool_requests: [{ tool: "agenda_disponibilidad", arguments: {} }],
  }));
  expect(result.action === "ESCALAR" && result.requires_human, "Debe escalar");
  expect(result.response === "" && result.tool_requests.length === 0, "Escalamiento no responde ni consulta");
});

Deno.test("ESCALAR siempre requiere intervención humana", () => {
  const result = normalizarDecisionOrquestador(decisionV1({ action: "ESCALAR", requires_human: false }));
  expect(result.requires_human, "ESCALAR implica intervención humana");
});

Deno.test("valida confianza como número finito entre cero y uno", () => {
  const valido = normalizarDecisionOrquestador(decisionV1({ action: "CONSULTAR", confidence: 0.82 }));
  const cero = normalizarDecisionOrquestador(decisionV1({ action: "CONSULTAR", confidence: 0 }));
  const fueraRango = normalizarDecisionOrquestador(decisionV1({ confidence: 1.2 }));
  const string = normalizarDecisionOrquestador(decisionV1({ confidence: "0.8" }));
  const nan = normalizarDecisionOrquestador(decisionV1({ confidence: Number.NaN }));
  expect(valido.confidence === 0.82 && cero.confidence === 0, "Debe aceptar rango válido");
  expect(fueraRango.confidence === null && string.confidence === null && nan.confidence === null, "Debe rechazar tipos y rangos inválidos");
});

Deno.test("maneja null, undefined, arrays, objetos vacíos y strings", () => {
  for (const input of [null, undefined, [], {}, "texto"]) {
    const result = normalizarDecisionOrquestador(input);
    expect(result.action === "OMITIR" && result.tool_requests.length === 0, "Entrada inválida debe fallar cerrada");
  }
});

Deno.test("descarta argumentos ausentes o excesivamente grandes", () => {
  const result = normalizarDecisionOrquestador(decisionV1({
    action: "CONSULTAR",
    tool_requests: [
      { tool: "catalogo_servicios" },
      { tool: "detalle_servicio", arguments: { payload: "x".repeat(4100) } },
      { tool: "conocimiento_documental", arguments: { query: "servicios" } },
    ],
  }));
  expect(result.tool_requests.length === 1, "Solo debe conservar argumentos válidos y acotados");
});

Deno.test("limita solicitudes de herramientas a ocho", () => {
  const tool_requests = Array.from({ length: 10 }, (_, i) => ({
    tool: "catalogo_servicios", arguments: { index: i },
  }));
  const result = normalizarDecisionOrquestador(decisionV1({ action: "CONSULTAR", tool_requests }));
  expect(result.tool_requests.length === 8, "Debe limitar solicitudes");
});
