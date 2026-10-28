// Categorías configuradas de activos elegibles como equipo. Las camillas se admiten
// por tipo_equipo, sin cambiar su categoría patrimonial (p. ej. Mobiliario).
export const CATEGORIAS_EQUIPO_SESION = ["Equipamiento estético", "Equipamiento médico"];

export const esActivoElegibleSesion = (activo) =>
  Boolean(activo && (CATEGORIAS_EQUIPO_SESION.includes(activo.categoria) || activo.tipo_equipo === "Camilla"));