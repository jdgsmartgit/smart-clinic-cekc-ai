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
// Solo CONSULTAR puede transportar solicitudes; la capa backend valida scope,
// permisos, argumentos y estado antes de cualquier operación.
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

function normalizarConfianza(valor: unknown): number | null {
  if (valor === null || valor === undefined) return null;
  return typeof valor === "number" && Number.isFinite(valor) && valor >= 0 && valor <= 1
    ? valor
    : null;
}

function normalizarSolicitudesHerramienta(
  valor: unknown,
): DecisionOrquestador["tool_requests"] {
  if (!Array.isArray(valor)) return [];
  const resultado: DecisionOrquestador["tool_requests"] = [];

  for (const item of valor.slice(0, 8)) {
    if (!esObjetoPlano(item)) continue;
    const tool = texto(item.tool);
    if (!(HERRAMIENTAS_ORQUESTADOR as readonly string[]).includes(tool)) continue;
    if (!esObjetoPlano(item.arguments)) continue;

    let serializado = "";
    try {
      serializado = JSON.stringify(item.arguments);
    } catch {
      continue;
    }
    if (typeof serializado !== "string" || serializado.length > 4000) continue;

    resultado.push({
      tool: tool as DecisionOrquestador["tool_requests"][number]["tool"],
      arguments: item.arguments,
    });
  }

  return resultado;
}

export function normalizarDecisionOrquestador(
  entrada: unknown,
  source: DecisionOrquestador["source"] = "LLM",
): DecisionOrquestador {
  const raw = esObjetoPlano(entrada) ? entrada : {};
  const legacy = typeof raw.responder === "boolean" && typeof raw.respuesta === "string";
  const tieneContratoVersionado = raw.version !== undefined;

  const versionValida = !tieneContratoVersionado || raw.version === VERSION_CONTRATO_ORQUESTADOR;
  const intentCandidate = texto(raw.intent).toUpperCase();
  const actionCandidate = texto(raw.action).toUpperCase();

  const intent = (INTENCIONES_ORQUESTADOR as readonly string[]).includes(intentCandidate)
    ? intentCandidate as DecisionOrquestador["intent"]
    : "NO_CLASIFICADA";

  const accionValida = (ACCIONES_ORQUESTADOR as readonly string[]).includes(actionCandidate);
  let action: DecisionOrquestador["action"] = accionValida
    ? actionCandidate as DecisionOrquestador["action"]
    : legacy && raw.responder
      ? "RESPONDER"
      : "OMITIR";

  const responseCandidate = texto(raw.response ?? raw.respuesta).slice(0, 4000);
  const confidence = normalizarConfianza(raw.confidence);

  // Una solicitud explícita de intervención humana prevalece sobre cualquier acción del LLM.
  if (raw.requires_human === true) action = "ESCALAR";
  if (!versionValida) action = "OMITIR";
  if (action === "RESPONDER" && !responseCandidate) action = "OMITIR";

  // Las solicitudes de herramientas son consultas semánticas, nunca comandos de ejecución.
  const toolRequests = action === "CONSULTAR"
    ? normalizarSolicitudesHerramienta(raw.tool_requests)
    : [];

  return {
    version: VERSION_CONTRATO_ORQUESTADOR,
    intent,
    action,
    response: action === "RESPONDER" ? responseCandidate : "",
    confidence,
    requires_human: action === "ESCALAR",
    tool_requests: toolRequests,
    source: legacy ? "LEGACY_ADAPTER" : source,
  };
}

// Adaptador de compatibilidad: consumidores actuales siguen recibiendo
// responder/respuesta/motivo, además de la decisión versionada.
export function adaptarDecisionLegacy(entrada: unknown) {
  const raw = esObjetoPlano(entrada) ? entrada : {};
  const decision = normalizarDecisionOrquestador(raw, "LEGACY_ADAPTER");
  return {
    responder: decision.action === "RESPONDER",
    respuesta: decision.response,
    motivo: texto(raw.motivo) || (
      decision.action === "ESCALAR"
        ? "La decisión requiere intervención humana."
        : "Decisión normalizada por el contrato del agente orquestador."
    ),
    orquestacion: decision,
  };
}
