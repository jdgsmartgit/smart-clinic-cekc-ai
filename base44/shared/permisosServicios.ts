// Resolución de permisos granulares del módulo Servicios.
// Los roles se obtienen exclusivamente de User.assigned_roles y se filtran por
// estado y compatibilidad con el contexto organizacional ya autorizado.

export async function resolverPermisosServicios(db: any, user: any, contexto: any): Promise<Set<string>> {
  const ids = [...new Set(
    (Array.isArray(user?.assigned_roles) ? user.assigned_roles : [])
      .filter((id: unknown) => typeof id === "string" && id.trim())
      .map((id: string) => id.trim()),
  )];
  if (ids.length === 0) return new Set<string>();

  const response = await db.Role.filter({ id: { $in: ids } }, undefined, 100);
  const roles = Array.isArray(response) ? response : (response?.items ?? []);
  const aplicables = roles.filter((role: any) => {
    if (role?.activo === false) return false;
    if (role?.tenant_id && role.tenant_id !== contexto.tenantId) return false;
    if (role?.empresa_id && role.empresa_id !== contexto.empresaId) return false;
    if (role?.sede_id && !contexto.empresaCompleta && !(contexto.sedeIds || []).includes(role.sede_id)) return false;
    return true;
  });
  return new Set(aplicables.flatMap((role: any) =>
    Array.isArray(role?.permissions) ? role.permissions.filter((p: unknown) => typeof p === "string") : [],
  ));
}

export function puedeEjecutarAccionServicios(
  permisos: Set<string>,
  accion: string,
  contexto: any,
  data: Record<string, unknown> = {},
): boolean {
  if (contexto?.platformAdmin) return true;
  const tiene = (permiso: string) => permisos.has(permiso);
  const requiere = (permiso: string) => tiene(permiso);
  switch (accion) {
    case "listar": return requiere("servicios:ver");
    case "crear":
      return requiere("servicios:crear")
        && (!("precio" in data) || requiere("servicios:precios:crear"))
        && (!("total_costo_servicio_m" in data) || requiere("servicios:costos:crear"))
        && (!["duracion_minutos", "numero_sesiones", "sesiones_regalo"].some((k) => k in data) || requiere("servicios:cantidades:crear"));
    case "actualizar":
      return requiere("servicios:editar")
        && (!("precio" in data) || requiere("servicios:precios:editar"))
        && (!("total_costo_servicio_m" in data) || requiere("servicios:costos:editar"))
        && (!["duracion_minutos", "numero_sesiones", "sesiones_regalo"].some((k) => k in data) || requiere("servicios:cantidades:editar"));
    case "cambiar_estado":
    case "archivar":
    case "restaurar": return requiere("servicios:editar");
    case "eliminar": return requiere("servicios:eliminar");
    case "actualizar_costo_manual":
    case "recalcular_costo_estandar": return requiere("servicios:costos:editar");
    case "importar":
      return requiere("servicios:crear")
        && (!Array.isArray((data as any).filas) || !(data as any).filas.some((f: any) => f && "precio" in f) || requiere("servicios:precios:crear"))
        && (!Array.isArray((data as any).filas) || !(data as any).filas.some((f: any) => f && ["duracion_minutos", "numero_sesiones"].some((k) => k in f)) || requiere("servicios:cantidades:crear"));
    default: return false;
  }
}
