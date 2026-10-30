/**
 * Formateo de fechas para la configuración regional activa (Configuración > Config. Regional).
 */

const zonaPorDefecto = "America/Bogota";

function formatear(valor, config, opciones) {
  if (!valor) return "—";
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return "—";
  return new Intl.DateTimeFormat(config?.idioma || "es-CO", {
    timeZone: config?.zona_horaria || zonaPorDefecto,
    hour12: config?.formato_hora !== "24h",
    ...opciones,
  }).format(fecha);
}

export function formatearFechaHora(valor, config) {
  return formatear(valor, config, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatearFechaCorta(valor, config) {
  return formatear(valor, config, {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatearHora(valor, config) {
  return formatear(valor, config, { hour: "2-digit", minute: "2-digit" });
}