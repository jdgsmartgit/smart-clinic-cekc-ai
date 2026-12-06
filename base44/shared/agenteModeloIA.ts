// Llamadas al proveedor de IA (OpenAI / OpenRouter) del agente del CRM Inbox.
const texto = (valor) => String(valor ?? "").trim();

async function llamarChatGPT({ apiKey, modelo, sistema, mensaje }) {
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

async function llamarOpenRouter({ apiKey, modelo, sistema, mensaje }) {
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

function interpretarSalidaModelo(data, proveedor = "OpenAI") {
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
      if (typeof salida?.responder === "boolean" && typeof salida?.respuesta === "string") {
        return {
          responder: salida.responder,
          respuesta: salida.responder ? salida.respuesta : "",
          motivo: texto(salida.motivo) || "Decisión generada por el modelo.",
          lead_datos: salida.lead_datos && typeof salida.lead_datos === "object" ? salida.lead_datos : null,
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
      : "El contenido no contiene un JSON válido con los campos responder y respuesta.";
  const motivo = `Respuesta no interpretable de ${proveedor}: ${detalle} finish_reason=${finishReason || "no informada"}; modelo=${modelo}; tipo_contenido=${tipo}.`;
  console.warn("automatizacionBandeja: salida IA no interpretable", {
    proveedor, modelo, finish_reason: finishReason || "no informada", tipo_contenido: tipo,
    content_length: crudo.length,
  });
  return { responder: false, respuesta: "", motivo };
}

export async function llamarProveedorIA({ proveedor, apiKeyOpenAI, apiKeyOpenRouter, modelo, sistema, mensaje }) {
  if (proveedor === "OPENROUTER") {
    if (!apiKeyOpenRouter) throw new Error("El proveedor configurado es OpenRouter, pero falta OPENROUTER_API_KEY.");
    return llamarOpenRouter({ apiKey: apiKeyOpenRouter, modelo, sistema, mensaje });
  }
  if (!apiKeyOpenAI) throw new Error("El proveedor configurado es OpenAI, pero falta OPENAI_API_KEY.");
  const modeloSolicitado = texto(modelo);
  if (!modeloSolicitado) throw new Error("Selecciona un modelo OpenAI válido.");
  return llamarChatGPT({ apiKey: apiKeyOpenAI, modelo: modeloSolicitado, sistema, mensaje });
}