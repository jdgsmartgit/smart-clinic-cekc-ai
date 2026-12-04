export function resolverDuracionOferta({ servicio, sesion, sesionSolicitada = null, serviciosValoracion = null }) {
  const numeroSesion = sesionSolicitada == null || sesionSolicitada === "" ? null : Number(sesionSolicitada);

  if (numeroSesion != null) {
    if (!Number.isInteger(numeroSesion) || numeroSesion <= 0) {
      return { ok: false, code: "SESION_INVALIDA", duracion_minutos: null, fuente: null };
    }
    if (!sesion || Number(sesion.numero_sesion) !== numeroSesion) {
      return { ok: false, code: "SESION_NO_ENCONTRADA", duracion_minutos: null, fuente: null };
    }
    const duracion = Number(sesion.duracion_minutos);
    if (!Number.isFinite(duracion) || duracion <= 0 || duracion > 360) {
      return { ok: false, code: "DURACION_SESION_NO_CONFIGURADA", duracion_minutos: null, fuente: null };
    }
    return { ok: true, code: "OK", duracion_minutos: duracion, fuente: "SESION_SERVICIO", sesion_id: sesion.id || null };
  }

  if (servicio && String(servicio.tipo_servicio || "").toLowerCase() === "valoracion") {
    const elegibles = (serviciosValoracion || []).filter((item) =>
      item?.tipo_servicio_especial !== "COMODIN_AGENDA" &&
      Number.isFinite(Number(item?.duracion_minutos)) &&
      Number(item.duracion_minutos) > 0 &&
      Number(item.duracion_minutos) <= 360
    );
    const duraciones = [...new Set(elegibles.map((item) => Number(item.duracion_minutos)))];
    if (!elegibles.length || duraciones.length !== 1) {
      return { ok: false, code: "DURACION_VALORACION_AMBIGUA", duracion_minutos: null, fuente: null };
    }
    return { ok: true, code: "OK", duracion_minutos: duraciones[0], fuente: "VALORACION_COMUN" };
  }

  if (!servicio?.id) {
    return { ok: false, code: "SERVICIO_NO_IDENTIFICADO", duracion_minutos: null, fuente: null };
  }
  const duracion = Number(servicio.duracion_minutos);
  if (!Number.isFinite(duracion) || duracion <= 0 || duracion > 360) {
    return { ok: false, code: "DURACION_SERVICIO_NO_CONFIGURADA", duracion_minutos: null, fuente: null };
  }
  return { ok: true, code: "OK", duracion_minutos: duracion, fuente: "SERVICIO" };
}
