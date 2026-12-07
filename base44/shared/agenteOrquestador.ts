// Contrato versionado de decisión del agente orquestador.
// El LLM interpreta y propone; este contrato no concede permisos ni ejecuta herramientas.
// La autorización y ejecución permanecen exclusivamente en backend Smart Clinik.

export const VERSION_CONTRATO_ORQUESTADOR = "1.0";

export const INTENCIONES_ORQUESTADOR = [
  "CONSULTA_SERVICIO",
  "CONSULTA_PRECIO",
  "CONSULTA_INCLUSIONES",
  "CONSULTA_PROMOCION",
  "CONSULTA_AGENDA",
  "SOLICITUD_VALORACION",
  "CAPTURA_LEAD",
  "GESTION_CITA",
  "OTRA",
  "NO_CLASIFICADA",
] as const;

export const ACCIONES_ORQUESTADOR = [
  "RESPONDER",
  "CONSULTAR",
  "PROPONER_OPERACION",
  "ESCALAR",
  "OMITIR",
] as const;

// Allowlist semántica: nombres de capacidades, no endpoints ni funciones ejecutables.
// La capa backend deberá validar scope, permisos, argumentos y estado antes de operar.
export const HERRAMIENTAS_ORQUESTADOR = [
  "catalogo_servicios",
  "detalle_servicio",
  "precios_promociones",
  "agenda_disponibilidad",
  "consultar_citas",
  "gestionar_cita",
  "registrar_lead",
  "conocimiento_documental",
] as const;

export type DecisionOrquestador = {
  version: typeof VERSION_CONTRATO_ORQUESTADOR;
  intent: typeof INTENCIONES_ORQUESTADOR[number];
  action: typeof ACCIONES_ORQUESTADOR[number];
  response: string;
  confidence: number | null;
  requires_human: boolean;
  tool_requests: Array<{ tool: typeof HERRAMIENTAS_ORQUESTADOR[number]; arguments: Record<string, unknown> }>;
  source: "LLM" | "LEGACY_ADAPTER";
};

const esObjetoPlano = (valor: unknown): valor is Record<string, unknown> =>
  Boolean(valor && typeof valor === "object" && !Array.isArray(valor));

const texto = (valor: unknown) => typeof valor === "string" ? valor.trim() : "";

export function normalizarDecisionOrquestador(
  entrada: unknown,
  source: DecisionOrquestador["source"] = "LLM",
): DecisionOrquestador {
  const raw = esObjetoPlano(entrada) ? entrada : {};
  const legacy = typeof raw.responder === "boolean" && typeof raw.respuesta === "string";
  const intentCandidate = texto(raw.intent).toUpperCase();
  const actionCandidate = texto(raw.action).toUpperCase();
  const intent = (INTENCIONES_ORQUESTADOR as readonly string[]).includes(intentCandidate)
    ? intentCandidate as DecisionOrquestador["intent"]
    : "NO_CLASIFICADA";
  let action = (ACCIONES_ORQUESTADOR as readonly string[]).includes(actionCandidate)
    ? actionCandidate as DecisionOrquestador["action"]
    : legacy && raw.responder === true ? "RESPONDER"
    : legacy ? "OMITIR" : "OMITIR";
  const response = texto(raw.response ?? raw.respuesta).slice(0, 4000);
  const confidenceValue = Number(raw.confidence);
  const confidence = raw.confidence !== null && raw.confidence !== undefined
    && Number.isFinite(confidenceValue) && confidenceValue >= 0 && confidenceValue <= 1
    ? confidenceValue : null;
  const requiresHuman = raw.requires_human === true || action === "ESCALAR";
  const requests = Array.isArray(raw.tool_requests) ? raw.tool_requests : [];
  const toolRequests: DecisionOrquestador["tool_requests"] = [];

  for (const item of requests.slice(0, 8)) {
    if (!esObjetoPlano(item)) continue;
    const toolName = texto(item.tool);
    if (!(HERRAMIENTAS_ORQUESTADOR as readonly string[]).includes(toolName)) continue;
    const args = esObjetoPlano(item.arguments) ? item.arguments : {};
    // Limita tamaño y profundidad de la propuesta; jamás se ejecuta aquí.
    let serializado = "";
    try { serializado = JSON.stringify(args); } catch { continue; }
    if (serializado.length > 4000) continue;
    toolRequests.push({
      tool: toolName as DecisionOrquestador["tool_requests"][number]["tool"],
      arguments: args,
    });
  }

  if (action === "RESPONDER" && !response) action = "OMITIR";
  if (action === "ESCALAR") toolRequests.length = 0;
  if (action === "OMITIR") toolRequests.length = 0;

  return {
    version: VERSION_CONTRATO_ORQUESTADOR,
    intent,
    action,
    response: action === "RESPONDER" ? response : "",
    confidence,
    requires_human: requiresHuman,
    tool_requests: toolRequests,
    source: legacy ? "LEGACY_ADAPTER" : source,
  };
}

// Adaptador de compatibilidad: el resto de automatizacionBandeja continúa consumiendo
// responder/respuesta/motivo mientras se migra por fases al contrato versionado.
export function adaptarDecisionLegacy(entrada: unknown) {
  const raw = esObjetoPlano(entrada) ? entrada : {};
  const decision = normalizarDecisionOrquestador(raw);
  return {
    responder: decision.action === "RESPONDER",
    respuesta: decision.response,
    motivo: texto(raw.motivo) || "Decisión normalizada por el contrato del agente orquestador.",
    orquestacion: decision,
  };
}
