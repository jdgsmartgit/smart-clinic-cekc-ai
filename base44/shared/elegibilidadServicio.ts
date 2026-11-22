export type EstadoComercialServicio = "ACTIVO" | "INACTIVO" | "DESCONTINUADO";
export type CanalElegibilidadServicio = "AGENDA" | "POS" | "COTIZACION" | "AGENTE" | "ONLINE";

export function obtenerEstadoComercial(servicio: any): EstadoComercialServicio {
  const estado = String(servicio?.estado_comercial || "").toUpperCase();
  if (estado === "INACTIVO" || estado === "DESCONTINUADO" || estado === "ACTIVO") return estado;
  return servicio?.activo === false ? "INACTIVO" : "ACTIVO";
}

export function evaluarElegibilidadServicio(servicio: any, configuracion: any = {}, canal: CanalElegibilidadServicio = "POS") {
  const motivos: string[] = [];
  if (!servicio?.id) motivos.push("SERVICIO_NO_IDENTIFICADO");
  const estado = obtenerEstadoComercial(servicio);
  if (estado !== "ACTIVO") motivos.push(`ESTADO_COMERCIAL_${estado}`);
  if (servicio?.is_invasive === true) motivos.push("SERVICIO_INVASIVO_RESTRINGIDO");
  if (servicio?.tipo_servicio_especial === "COMODIN_AGENDA") motivos.push("SERVICIO_ESPECIAL_NO_COMERCIAL");
  if (configuracion?.disponibilidad_comercial_activa === false) motivos.push("DISPONIBILIDAD_COMERCIAL_GLOBAL_DESACTIVADA");
  if (canal === "ONLINE") {
    if (configuracion?.venta_online_activa !== true) motivos.push("VENTA_ONLINE_GLOBAL_DESACTIVADA");
    if (servicio?.disponible_online !== true) motivos.push("SERVICIO_NO_HABILITADO_ONLINE");
  }
  return { elegible: motivos.length === 0, servicio_id: servicio?.id || null, estado_comercial: estado, canal, motivos };
}

export function filtrarServiciosElegibles(servicios: any[] = [], configuracion: any = {}, canal: CanalElegibilidadServicio = "POS") {
  return (servicios || []).filter((servicio) => evaluarElegibilidadServicio(servicio, configuracion, canal).elegible);
}
