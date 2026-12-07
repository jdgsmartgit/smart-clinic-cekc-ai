// Matriz de autorización granular para operaciones del módulo Servicios.
export function puedeEjecutarAccionServicios(
  permisos: Set<string>,
  accion: string,
  contexto: any,
  data: Record<string, unknown> = {},
): boolean {
  if (contexto?.platformAdmin) return true;
  const tiene = (permiso: string) => permisos.has(permiso);
  switch (accion) {
    case "listar": return tiene("servicios:ver");
    case "crear":
      return tiene("servicios:crear")
        && (!("precio" in data) || tiene("servicios:precios:crear"))
        && (!("total_costo_servicio_m" in data) || tiene("servicios:costos:crear"))
        && (!["duracion_minutos", "numero_sesiones", "sesiones_regalo"].some((k) => k in data) || tiene("servicios:cantidades:crear"));
    case "actualizar":
      return tiene("servicios:editar")
        && (!("precio" in data) || tiene("servicios:precios:editar"))
        && (!("total_costo_servicio_m" in data) || tiene("servicios:costos:editar"))
        && (!["duracion_minutos", "numero_sesiones", "sesiones_regalo"].some((k) => k in data) || tiene("servicios:cantidades:editar"));
    case "cambiar_estado":
    case "archivar":
    case "restaurar": return tiene("servicios:editar");
    case "eliminar": return tiene("servicios:eliminar");
    case "actualizar_costo_manual":
    case "recalcular_costo_estandar": return tiene("servicios:costos:editar");
    case "importar":
      return tiene("servicios:crear")
        && (!Array.isArray((data as any).filas) || !(data as any).filas.some((f: any) => f && "precio" in f) || tiene("servicios:precios:crear"))
        && (!Array.isArray((data as any).filas) || !(data as any).filas.some((f: any) => f && ["duracion_minutos", "numero_sesiones"].some((k) => k in f)) || tiene("servicios:cantidades:crear"));
    default: return false;
  }
}
