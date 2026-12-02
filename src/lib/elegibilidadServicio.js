/**
 * Motor central de elegibilidad de servicios.
 * La única condición comercial individual es Servicio.estado_comercial.
 * No muta registros ni altera citas/cotizaciones históricas.
 */
export const CANALES_ELEGIBILIDAD = Object.freeze({
  AGENDA: "AGENDA",
  POS: "POS",
  COTIZACION: "COTIZACION",
  AGENTE: "AGENTE",
  ONLINE: "ONLINE",
});

export function obtenerEstadoComercial(servicio) {
  const estado = String(servicio?.estado_comercial || "").toUpperCase();
  if (["ACTIVO", "INACTIVO", "DESCONTINUADO"].includes(estado)) return estado;
  return "NO_CONFIGURADO";
}

export function evaluarElegibilidadServicio(servicio, configuracion = {}, canal = "POS") {
  const motivos = [];
  const estado = obtenerEstadoComercial(servicio);
  const canalNormalizado = String(canal || "POS").toUpperCase();
  if (!servicio?.id) motivos.push("SERVICIO_NO_IDENTIFICADO");
  if (servicio?.archivado === true) motivos.push("SERVICIO_ARCHIVADO");
  const estadoExplicito = String(servicio?.estado_comercial || "").toUpperCase();
  if (canalNormalizado === CANALES_ELEGIBILIDAD.AGENTE && estadoExplicito !== "ACTIVO") {
    motivos.push(["INACTIVO", "DESCONTINUADO"].includes(estadoExplicito)
      ? `ESTADO_COMERCIAL_${estadoExplicito}`
      : "ESTADO_COMERCIAL_NO_CONFIGURADO");
  } else if (estado !== "ACTIVO") {
    motivos.push(`ESTADO_COMERCIAL_${estado}`);
  }
  if (servicio?.is_invasive === true) {
    const canalRestringido = [CANALES_ELEGIBILIDAD.AGENTE, CANALES_ELEGIBILIDAD.ONLINE].includes(canalNormalizado);
    if (canalRestringido || configuracion?.mostrar_invasivos !== true) {
      motivos.push(canalRestringido ? "SERVICIO_INVASIVO_NO_DISPONIBLE_EN_CANAL" : "SERVICIO_INVASIVO_RESTRINGIDO");
    }
  }
  if (servicio?.tipo_servicio_especial === "COMODIN_AGENDA") motivos.push("SERVICIO_ESPECIAL_NO_COMERCIAL");
  if (canalNormalizado === CANALES_ELEGIBILIDAD.AGENTE && configuracion?.disponibilidad_comercial_activa !== true) {
    motivos.push(configuracion?.disponibilidad_comercial_activa === false
      ? "DISPONIBILIDAD_COMERCIAL_GLOBAL_DESACTIVADA"
      : "DISPONIBILIDAD_COMERCIAL_GLOBAL_NO_CONFIRMADA");
  } else if (configuracion?.disponibilidad_comercial_activa === false) {
    motivos.push("DISPONIBILIDAD_COMERCIAL_GLOBAL_DESACTIVADA");
  }
  if (canalNormalizado === CANALES_ELEGIBILIDAD.AGENTE) {
    const precio = Number(servicio?.precio);
    const tarifaCotizable = (servicio?.tipo_precio === "FIJO" && Number.isFinite(precio) && precio > 0)
      || (servicio?.tipo_precio === "GRATUITO" && precio === 0);
    if (!tarifaCotizable) motivos.push("TARIFA_NO_COTIZABLE");
  }
  if (canalNormalizado === CANALES_ELEGIBILIDAD.ONLINE) {
    if (configuracion?.venta_online_activa !== true) motivos.push("VENTA_ONLINE_GLOBAL_DESACTIVADA");
    if (servicio?.disponible_online !== true) motivos.push("SERVICIO_NO_HABILITADO_ONLINE");
  }
  return {
    elegible: motivos.length === 0,
    servicio_id: servicio?.id || null,
    estado_comercial: estado,
    canal: canalNormalizado,
    motivos,
  };
}

export function filtrarServiciosElegibles(servicios = [], configuracion = {}, canal = "POS") {
  return (servicios || []).filter((servicio) => evaluarElegibilidadServicio(servicio, configuracion, canal).elegible);
}

/** Visibilidad del catálogo administrativo; no equivale a elegibilidad comercial. */
export function puedeMostrarServicioEnCatalogo(servicio, configuracion = {}, puedeGestionarInvasivos = false) {
  if (servicio?.is_invasive !== true) return true;
  return puedeGestionarInvasivos || configuracion?.mostrar_invasivos === true;
}
