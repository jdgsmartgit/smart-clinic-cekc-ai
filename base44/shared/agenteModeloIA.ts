// Llamadas al proveedor de IA (OpenAI / OpenRouter) del agente del CRM Inbox.
import { ACCIONES_ORQUESTADOR, adaptarDecisionLegacy, INTENCIONES_ORQUESTADOR, VERSION_CONTRATO_ORQUESTADOR, type DecisionOrquestador } from "./agenteOrquestador.ts";

const texto = (valor: unknown) => String(valor ?? "").trim();

type SolicitudProveedorIA = { apiKey: string; modelo: string; sistema: string; mensaje: string };
type ArgumentosLlamarProveedorIA = {
  proveedor: string;
  apiKeyOpenAI?: string;
  apiKeyOpenRouter?: string;
  modelo: string;
  sistema: string;
  mensaje: string;
};
type SalidaModeloIA = {
  responder: boolean;
  respuesta: string;
  motivo: string;
  orquestacion?: DecisionOrquestador;
  lead_datos?: Record<string, unknown> | null;
};

async function llamarChatGPT({ apiKey, modelo, sistema, mensaje }: SolicitudProveedorIA) {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    signal: AbortSignal.timeout(45000),
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: modelo,
      temperature: 0.4,
      max_tokens: 600,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: sistema },
        { role: "user", content: mensaje },
      ],
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message || `OpenAI respondió HTTP ${response.status}`);
  return interpretarSalidaModelo(data);
}

async function llamarOpenRouter({ apiKey, modelo, sistema, mensaje }: SolicitudProveedorIA) {
  const modeloSolicitado = texto(modelo);
  if (!modeloSolicitado || !modeloSolicitado.includes("/")) throw new Error("Selecciona un identificador válido de modelo OpenRouter.");
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    signal: AbortSignal.timeout(45000),
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://smartclinik.com",
      "X-Title": "Smart Clinik - Pruebas de respuestas",
    },
    body: JSON.stringify({
      model: modeloSolicitado,
      temperature: 0.2,
      max_tokens: 1200,
      provider: { require_parameters: true },
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: sistema },
        { role: "user", content: mensaje },
      ],
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detalle = data?.error?.message || `OpenRouter respondió HTTP ${response.status}`;
    throw new Error(`OpenRouter HTTP ${response.status}: ${String(detalle).slice(0, 240)}`);
  }
  if (data?.error) {
    const codigo = texto(data.error.code);
    const detalle = texto(data.error.message) || "OpenRouter devolvió un error sin descripción.";
    throw new Error(`OpenRouter error${codigo ? ` (${codigo})` : ""}: ${detalle.slice(0, 220)}`);
  }
  return interpretarSalidaModelo(data, "OpenRouter");
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return Boolean(valor && typeof valor === "object" && !Array.isArray(valor));
}

function esDecisionLegacy(valor: unknown): boolean {
  return esObjeto(valor)
    && typeof valor.responder === "boolean"
    && typeof valor.respuesta === "string";
}

function esDecisionContratoV1(valor: unknown): boolean {
  if (!esObjeto(valor)) return false;
  return valor.version === VERSION_CONTRATO_ORQUESTADOR
    && typeof valor.intent === "string"
    && (INTENCIONES_ORQUESTADOR as readonly string[]).includes(valor.intent)
    && typeof valor.action === "string"
    && (ACCIONES_ORQUESTADOR as readonly string[]).includes(valor.action)
    && typeof valor.response === "string"
    && (valor.confidence === null || (typeof valor.confidence === "number"
      && Number.isFinite(valor.confidence) && valor.confidence >= 0 && valor.confidence <= 1))
    && typeof valor.requires_human === "boolean"
    && Array.isArray(valor.tool_requests)
    && (valor.source === "LLM" || valor.source === "LEGACY_ADAPTER");
}

export function interpretarSalidaModelo(data: any, proveedor = "OpenAI"): SalidaModeloIA {
  const eleccion = data?.choices?.[0] || {};
  const mensaje = eleccion?.message || {};
  const contenido = mensaje?.content;
  const finishReason = texto(eleccion?.finish_reason).toLowerCase();
  const extraerTexto = (valor: any): string => {
    if (typeof valor === "string") return valor;
    if (Array.isArray(valor)) return valor.map(extraerTexto).filter(Boolean).join("\n");
    if (valor && typeof valor === "object") {
      if (typeof valor.text === "string") return valor.text;
      if (typeof valor.content === "string") return valor.content;
      if (typeof valor.value === "string") return valor.value;
    }
    return "";
  };
  let crudo = extraerTexto(contenido).trim();
  if (!crudo && mensaje?.parsed && typeof mensaje.parsed === "object") {
    crudo = JSON.stringify(mensaje.parsed);
  }

  if (!crudo && typeof mensaje?.refusal === "string") {
    return { responder: false, respuesta: "", motivo: "El proveedor rechazó la solicitud: " + mensaje.refusal.slice(0, 220) };
  }

  const candidatos = [crudo];
  const sinMarkdown = crudo
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  if (sinMarkdown && sinMarkdown !== crudo) candidatos.push(sinMarkdown);

  const inicio = sinMarkdown.indexOf("{");
  const fin = sinMarkdown.lastIndexOf("}");
  if (inicio >= 0 && fin > inicio) {
    candidatos.push(sinMarkdown.slice(inicio, fin + 1));
  }

  for (const candidato of candidatos) {
    try {
      const salida = JSON.parse(candidato);
      if (esDecisionContratoV1(salida)) {
        return {
          ...adaptarDecisionLegacy(salida),
          lead_datos: null,
        };
      }
      if (esDecisionLegacy(salida)) {
        return {
          ...adaptarDecisionLegacy(salida),
          lead_datos: salida.lead_datos && typeof salida.lead_datos === "object" && !Array.isArray(salida.lead_datos)
            ? salida.lead_datos
            : null,
        };
      }
    } catch {
      // Intenta el siguiente formato posible sin exponer el contenido del mensaje.
    }
  }

  const tipo = Array.isArray(contenido) ? "array" : contenido === null ? "null" : typeof contenido;
  const modelo = texto(data?.model) || "no informado";
  const detalle = finishReason === "length"
    ? "La generación alcanzó el límite de tokens antes de producir un JSON completo."
    : !crudo
      ? "El proveedor no devolvió contenido textual interpretable."
      : "El contenido no cumple el contrato v1 ni el formato legacy responder/respuesta.";
  const motivo = `Respuesta no interpretable de ${proveedor}: ${detalle} finish_reason=${finishReason || "no informada"}; modelo=${modelo}; tipo_contenido=${tipo}.`;
  console.warn("automatizacionBandeja: salida IA no interpretable", {
    proveedor, modelo, finish_reason: finishReason || "no informada", tipo_contenido: tipo,
    content_length: crudo.length,
  });
  return { responder: false, respuesta: "", motivo };
}

export async function llamarProveedorIA({ proveedor, apiKeyOpenAI, apiKeyOpenRouter, modelo, sistema, mensaje }: ArgumentosLlamarProveedorIA) {
  if (proveedor === "OPENROUTER") {
    if (!apiKeyOpenRouter) throw new Error("El proveedor configurado es OpenRouter, pero falta OPENROUTER_API_KEY.");
    return llamarOpenRouter({ apiKey: apiKeyOpenRouter, modelo, sistema, mensaje });
  }
  if (!apiKeyOpenAI) throw new Error("El proveedor configurado es OpenAI, pero falta OPENAI_API_KEY.");
  const modeloSolicitado = texto(modelo);
  if (!modeloSolicitado) throw new Error("Selecciona un modelo OpenAI válido.");
  return llamarChatGPT({ apiKey: apiKeyOpenAI, modelo: modeloSolicitado, sistema, mensaje });
}