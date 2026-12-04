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

/** Obtiene configuración estrictamente dentro del tenant. Si aún no existe, aplica los valores iniciales aprobados. */
export async function obtenerConfiguracionSLA(db, tenantId, canal) {
  if (!tenantId) throw new Error("SLA_TENANT_REQUIRED");
  const filas = await db.ConfiguracionSLA.filter({ tenant_id: String(tenantId) }, "-fecha_modificacion", 50);
  const config = (filas || []).find((item) => item.activo !== false &&
    (!Array.isArray(item.canales) || item.canales.length === 0 || item.canales.includes(String(canal).toLowerCase())));
  return config || { tenant_id: String(tenantId), activo: true, unidad_tiempo: "MINUTOS", umbral_verde: 1, umbral_naranja: 2, version_configuracion: 1, canales: [] };
}

export async function registrarEntradaSLA(db, { event, conversation }) {
  const tenantId = String(event?.tenant_id || conversation?.tenant_id || ""), profileId = String(event?.profile_id || conversation?.profile_id || "");
  const accountId = String(event?.account_id || conversation?.cuenta_id || ""), canal = String(event?.canal || conversation?.canal || "").toLowerCase();
  const conversationId = String(conversation?.conversacion_id || event?.conversation_id || event?.conversacion_id || "");
  const inboundId = String(event?.platform_message_id || event?.zernio_message_id || "");
  const startedAt = String(event?.mensaje_enviado_en || "");
  if (!tenantId || !profileId || !accountId || !conversationId || !inboundId || !startedAt || !Number.isFinite(Date.parse(startedAt))) return { created: false, reason: "SLA_IDENTITY_INCOMPLETE" };
  const config = await obtenerConfiguracionSLA(db, tenantId, canal);
  if (config.activo === false) return { created: false, reason: "SLA_DISABLED" };
  const validacion = validarConfiguracionSLA(config);
  if (!validacion.valida) throw new Error("SLA_CONFIGURATION_INVALID");
  const clave = [tenantId, profileId, accountId, canal, conversationId, inboundId].join(":");
  const entity = db.CicloAtencionSLA;
  const exactos = await entity.filter({ tenant_id: tenantId, clave_ciclo: clave }, null, 2);
  if ((exactos || []).length) return { created: false, duplicate: true, record: exactos[0] };
  const pendientes = await entity.filter({ tenant_id: tenantId, profile_id: profileId, account_id: accountId, canal, conversacion_id: conversationId, estado_ciclo: "PENDIENTE" }, "fecha_inicio_espera", 5);
  if ((pendientes || []).length) return { created: false, reason: "WAITING_CYCLE_ALREADY_OPEN", record: pendientes[0] };
  const historicos = await entity.filter({ tenant_id: tenantId, profile_id: profileId, account_id: accountId, canal, conversacion_id: conversationId }, null, 1);
  const record = await entity.create({
    tenant_id: tenantId, empresa_id: String(conversation?.empresa_id || event?.empresa_id || ""),
    sede_id: String(conversation?.sede_id || event?.sede_id || ""), profile_id: profileId,
    account_id: accountId, canal, conversacion_record_id: String(conversation?.id || ""),
    conversacion_id: conversationId, clave_ciclo: clave, mensaje_entrante_id: inboundId,
    fecha_inicio_espera: new Date(Date.parse(startedAt)).toISOString(), estado_ciclo: "PENDIENTE",
    estado_sla: "PENDIENTE", es_primera_respuesta: !(historicos || []).length,
    unidad_tiempo_snapshot: validacion.unidad, umbral_verde_snapshot: validacion.umbralVerde,
    umbral_naranja_snapshot: validacion.umbralNaranja, version_configuracion_sla: validacion.version,
    creado_por: "zernio_sla", fecha_creacion: new Date().toISOString(),
  });
  return { created: true, record };
}

/** Solo HUMAN/AI confirmados cierran el ciclo. SYSTEM y FAILED nunca lo cierran. */
export async function cerrarCicloSLA(db, { event, salida }) {
  if (!db?.CicloAtencionSLA?.filter || !db?.CicloAtencionSLA?.updateMany) {
    return { closed: false, reason: "SLA_ENTITY_UNAVAILABLE" };
  }
  const origin = String(salida?.origin || "").toUpperCase(), status = String(salida?.status || "").toUpperCase();
  if (!["HUMAN", "AI"].includes(origin)) return { closed: false, reason: "ORIGIN_NOT_ELIGIBLE" };
  if (!["SENT", "DELIVERED", "READ"].includes(status)) return { closed: false, reason: "OUTBOUND_NOT_CONFIRMED" };
  const tenantId = String(salida?.tenant_id || event?.tenant_id || "");
  const profileId = String(salida?.profile_id || event?.profile_id || "");
  const accountId = String(salida?.account_id || event?.account_id || "");
  const canal = String(salida?.canal || event?.canal || "").toLowerCase();
  const conversationId = String(salida?.conversation_id || event?.conversation_id || "");
  if (!tenantId || !profileId || !accountId || !canal || !conversationId) return { closed: false, reason: "SLA_IDENTITY_INCOMPLETE" };
  const pendientes = await db.CicloAtencionSLA.filter({ tenant_id: tenantId, profile_id: profileId, account_id: accountId, canal, conversacion_id: conversationId, estado_ciclo: "PENDIENTE" }, "fecha_inicio_espera", 5);
  const ciclo = (pendientes || []).sort((a, b) => Date.parse(a.fecha_inicio_espera || "") - Date.parse(b.fecha_inicio_espera || ""))[0];
  if (!ciclo) return { closed: false, reason: "NO_OPEN_CYCLE" };
  const responseAt = String(salida.sent_at || event?.mensaje_enviado_en || event?.event_timestamp || event?.received_at || "");
  const start = Date.parse(ciclo.fecha_inicio_espera || ""), end = Date.parse(responseAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return { closed: false, reason: "INVALID_RESPONSE_TIMESTAMP" };
  const seconds = Math.floor((end - start) / 1000);
  const estadoSla = clasificarSLA(seconds, { unidad_tiempo: ciclo.unidad_tiempo_snapshot, umbral_verde: ciclo.umbral_verde_snapshot, umbral_naranja: ciclo.umbral_naranja_snapshot });
  const updated = await db.CicloAtencionSLA.updateMany({ id: ciclo.id, tenant_id: tenantId, estado_ciclo: "PENDIENTE" }, { $set: {
    mensaje_respuesta_id: String(salida.platform_message_id || salida.zernio_message_id || salida.id || ""),
    fecha_respuesta: new Date(end).toISOString(), tiempo_respuesta_segundos: seconds,
    estado_ciclo: "RESPONDIDO", estado_sla: estadoSla, origen_respuesta: origin,
    usuario_agente_id: String(salida.actor_id || ""), usuario_agente_nombre: String(salida.actor_label || ""),
    fecha_cierre: new Date().toISOString(), modificado_por: "zernio_sla", fecha_modificacion: new Date().toISOString(),
  }});
  return Number(updated?.updated || 0) === 1 ? { closed: true, recordId: ciclo.id, seconds, estadoSla } : { closed: false, reason: "CYCLE_ALREADY_CLOSED" };
}
