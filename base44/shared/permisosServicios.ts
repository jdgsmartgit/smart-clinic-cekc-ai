// Comprobación fail-closed de permisos granulares del módulo Servicios.
export function permisosIncluyen(permisos: Set<string>, requeridos: string[]): boolean {
  return requeridos.length > 0 && requeridos.every((permiso) => permisos.has(permiso));
}
