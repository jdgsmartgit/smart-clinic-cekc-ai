export type EstadoComercialServicio = "ACTIVO" | "INACTIVO" | "DESCONTINUADO" | "NO_CONFIGURADO";
export type CanalElegibilidadServicio = "AGENDA" | "POS" | "COTIZACION" | "AGENTE" | "ONLINE";

export function obtenerEstadoComercial(servicio: any): EstadoComercialServicio {
  const estado = String(servicio?.estado_comercial || "").toUpperCase();
  if (estado === "INACTIVO" || estado === "DESCONTINUADO" || estado === "ACTIVO") return estado;
  return "NO_CONFIGURADO";
}

export function evaluarElegibilidadServicio(servicio: any, configuracion: any = {}, canal: CanalElegibilidadServicio = "POS") {
  const motivos: string[] = [];
  if (!servicio?.id) motivos.push("SERVICIO_NO_IDENTIFICADO");
  if (servicio?.archivado === true) motivos.push("SERVICIO_ARCHIVADO");
  const estado = obtenerEstadoComercial(servicio);
  const estadoExplicito = String(servicio?.estado_comercial || "").toUpperCase();
  if (canal === "AGENTE" && estadoExplicito !== "ACTIVO") {
    motivos.push(["INACTIVO", "DESCONTINUADO"].includes(estadoExplicito)
      ? `ESTADO_COMERCIAL_${estadoExplicito}`
      : "ESTADO_COMERCIAL_NO_CONFIGURADO");
  } else if (estado !== "ACTIVO") {
    motivos.push(`ESTADO_COMERCIAL_${estado}`);
  }
  if (servicio?.is_invasive === true) {
    const canalRestringido = canal === "AGENTE" || canal === "ONLINE";
    if (canalRestringido || configuracion?.mostrar_invasivos !== true) {
      motivos.push(canalRestringido ? "SERVICIO_INVASIVO_NO_DISPONIBLE_EN_CANAL" : "SERVICIO_INVASIVO_RESTRINGIDO");
    }
  }
  if (servicio?.tipo_servicio_especial === "COMODIN_AGENDA") motivos.push("SERVICIO_ESPECIAL_NO_COMERCIAL");
  if (canal === "AGENTE" && configuracion?.disponibilidad_comercial_activa !== true) {
    motivos.push(configuracion?.disponibilidad_comercial_activa === false
      ? "DISPONIBILIDAD_COMERCIAL_GLOBAL_DESACTIVADA"
      : "DISPONIBILIDAD_COMERCIAL_GLOBAL_NO_CONFIRMADA");
  } else if (configuracion?.disponibilidad_comercial_activa === false) {
    motivos.push("DISPONIBILIDAD_COMERCIAL_GLOBAL_DESACTIVADA");
  }
  if (canal === "AGENTE") {
    const precio = Number(servicio?.precio);
    const tarifaCotizable = (servicio?.tipo_precio === "FIJO" && Number.isFinite(precio) && precio > 0)
      || (servicio?.tipo_precio === "GRATUITO" && precio === 0);
    if (!tarifaCotizable) motivos.push("TARIFA_NO_COTIZABLE");
  }
  if (canal === "ONLINE") {
    if (configuracion?.venta_online_activa !== true) motivos.push("VENTA_ONLINE_GLOBAL_DESACTIVADA");
    if (servicio?.disponible_online !== true) motivos.push("SERVICIO_NO_HABILITADO_ONLINE");
  }
  return { elegible: motivos.length === 0, servicio_id: servicio?.id || null, estado_comercial: estado, canal, motivos };
}

export function filtrarServiciosElegibles(servicios: any[] = [], configuracion: any = {}, canal: CanalElegibilidadServicio = "POS") {
  return (servicios || []).filter((servicio) => evaluarElegibilidadServicio(servicio, configuracion, canal).elegible);
}

/* ------------------------- Alcance organizacional ------------------------- */

export type ScopeServicio = { tenant_id?: string; empresa_id?: string; sede_id?: string };

// Alcance exacto del servicio. Un campo vacío en el servicio o en el ámbito no
// representa alcance global: el servicio queda fuera hasta que su ámbito sea
// verificable. No se admiten sedes compartidas implícitas.
export function evaluarScopeServicio(servicio: any, scope: ScopeServicio = {}) {
  const limpio = (valor: unknown) => String(valor ?? "").trim();
  const motivos: string[] = [];
  if (!limpio(servicio?.id)) motivos.push("SERVICIO_NO_IDENTIFICADO");
  if (!limpio(scope?.tenant_id) || limpio(servicio?.tenant_id) !== limpio(scope?.tenant_id)) motivos.push("SERVICIO_FUERA_DE_TENANT");
  if (!limpio(scope?.empresa_id) || limpio(servicio?.empresa_id) !== limpio(scope?.empresa_id)) motivos.push("SERVICIO_FUERA_DE_EMPRESA");
  if (!limpio(scope?.sede_id) || limpio(servicio?.sede_id) !== limpio(scope?.sede_id)) motivos.push("SERVICIO_FUERA_DE_SEDE");
  return { en_scope: motivos.length === 0, motivos };
}

/* ---------------------- Elegibilidad del asistente ----------------------- */

// El asistente conversacional opera sobre la agenda de la sede, por lo que no se
// le exige tarifa cotizable para consultar disponibilidad. La restricción de
// invasivos se aplica siempre, aunque la configuración del tenant los muestre
// en el back office: `mostrar_invasivos` nunca habilita su exposición al agente.
export function evaluarElegibilidadAgente(servicio: any, configuracion: any = {}) {
  const base = evaluarElegibilidadServicio(servicio, configuracion, "AGENDA");
  if (servicio?.is_invasive === true && !base.motivos.includes("SERVICIO_INVASIVO_NO_DISPONIBLE_EN_CANAL")) {
    return { ...base, elegible: false, motivos: [...base.motivos, "SERVICIO_INVASIVO_NO_DISPONIBLE_EN_CANAL"] };
  }
  return base;
}

export function filtrarServiciosElegiblesAgente(servicios: any[] = [], configuracion: any = {}) {
  return (servicios || []).filter((servicio) => evaluarElegibilidadAgente(servicio, configuracion).elegible);
}