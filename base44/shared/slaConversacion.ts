/**
 * Motor puro de SLA para conversaciones Zernio.
 * No consulta Base44 ni muta datos: recibe mensajes ya aislados por tenant/perfil/cuenta/conversación.
 */
const UNIDADES_MS = { SEGUNDOS: 1000, MINUTOS: 60000, HORAS: 3600000 };

export function validarConfiguracionSLA(config = {}) {
  const unidad = String(config.unidad_tiempo || "MINUTOS").toUpperCase();
  const verde = Number(config.umbral_verde ?? 1);
  const naranja = Number(config.umbral_naranja ?? 2);
  if (!Object.prototype.hasOwnProperty.call(UNIDADES_MS, unidad)) {
    return { valida: false, error: "UNIDAD_TIEMPO_INVALIDA" };
  }
  if (!Number.isFinite(verde) || !Number.isFinite(naranja) || verde < 0 || naranja <= verde) {
    return { valida: false, error: "UMBRALES_INVALIDOS" };
  }
  return { valida: true, unidad, umbralVerde: verde, umbralNaranja: naranja, version: Number(config.version_configuracion) || 1 };
}

export function clasificarSLA(segundos, config = {}) {
  const validacion = validarConfiguracionSLA(config);
  if (!validacion.valida || !Number.isFinite(Number(segundos)) || Number(segundos) < 0) return "NO_APLICA";
  const valor = Number(segundos) * 1000 / UNIDADES_MS[validacion.unidad];
  if (valor <= validacion.umbralVerde) return "VERDE";
  if (valor <= validacion.umbralNaranja) return "NARANJA";
  return "ROJO";
}

function timestamp(mensaje) {
  const value = mensaje?.timestamp || mensaje?.sent_at || mensaje?.mensaje_enviado_en || mensaje?.fecha;
  const parsed = Date.parse(value || "");
  return Number.isFinite(parsed) ? parsed : null;
}

function esRespuestaValida(mensaje) {
  const direccion = String(mensaje?.direccion || mensaje?.mensaje_direccion || "").toLowerCase();
  const origen = String(mensaje?.origen || mensaje?.origin || "").toUpperCase();
  const estado = String(mensaje?.estado || mensaje?.status || "").toUpperCase();
  return direccion === "outgoing" &&
    (origen === "HUMAN" || origen === "AI") &&
    ["SENT", "DELIVERED", "READ"].includes(estado);
}

/**
 * Calcula el ciclo abierto actual. Los mensajes entrantes consecutivos no reinician el reloj;
 * SYSTEM y salidas fallidas no cierran el ciclo. Los mensajes deben pertenecer al mismo scope.
 */
export function calcularCicloSLA({
  mensajes = [],
  configuracion = {},
  ahora = new Date().toISOString(),
  conversacionActiva = true,
  tenantId,
  profileId,
  accountId,
  conversationId,
} = {}) {
  const config = validarConfiguracionSLA(configuracion);
  if (!config.valida || configuracion.activo === false) return { estado: "DESACTIVADO", ciclo: null };
  if (!conversacionActiva) return { estado: "CONVERSACION_CERRADA", ciclo: null };

  const scope = { tenant_id: tenantId, profile_id: profileId, account_id: accountId, conversation_id: conversationId };
  const scopeKeys = Object.keys(scope);
  const filtrados = (Array.isArray(mensajes) ? mensajes : []).filter((m) => {
    return scopeKeys.every((key) => !scope[key] || String(m[key] ?? m[key.replace("_", "")] ?? "") === String(scope[key]));
  }).map((m) => ({ ...m, _ts: timestamp(m) }))
    .filter((m) => m._ts !== null)
    .sort((a, b) => a._ts - b._ts);

  let pendiente = null;
  for (const mensaje of filtrados) {
    const direccion = String(mensaje.direccion || mensaje.mensaje_direccion || "").toLowerCase();
    if (direccion === "incoming") {
      if (!pendiente) pendiente = mensaje;
      continue;
    }
    if (esRespuestaValida(mensaje) && pendiente) {
      pendiente = null;
    }
  }

  if (!pendiente) return { estado: "AL_DIA", ciclo: null };
  const now = Date.parse(ahora);
  if (!Number.isFinite(now) || now < pendiente._ts) return { estado: "FECHA_INVALIDA", ciclo: null };
  const segundos = Math.floor((now - pendiente._ts) / 1000);
  const estadoSla = clasificarSLA(segundos, configuracion);
  return {
    estado: "PENDIENTE",
    ciclo: {
      mensaje_entrante_id: String(pendiente.id || pendiente.message_id || pendiente.platform_message_id || ""),
      fecha_inicio_espera: new Date(pendiente._ts).toISOString(),
      tiempo_espera_segundos: segundos,
      estado_sla: estadoSla,
      clave_ciclo: [tenantId, profileId, accountId, conversationId, pendiente.id || pendiente.message_id || pendiente.platform_message_id || pendiente._ts].map((v) => String(v || "")).join(":"),
      unidad_tiempo_snapshot: config.unidad,
      umbral_verde_snapshot: config.umbralVerde,
      umbral_naranja_snapshot: config.umbralNaranja,
      version_configuracion_sla: config.version,
    },
  };
}
