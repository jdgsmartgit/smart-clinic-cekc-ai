// Helpers compartidos para autorizar operaciones backend que usan asServiceRole.
// El service role ignora el RLS, así que cada función debe comprobar explícitamente
// que el usuario autenticado tiene acceso al tenant/empresa/sede del registro que toca.

const filas = (r: any): any[] => (Array.isArray(r) ? r : (r?.items ?? []));

export type Acceso = {
  platformAdmin: boolean;
  membership: any | null;
  error?: { status: number; body: Record<string, unknown> };
};

// Resuelve la membresía activa única del usuario (mismo criterio que resolverContextoTenant).
export async function resolverAcceso(db: any, user: any): Promise<Acceso> {
  let memberships = filas(await db.UsuarioTenant.filter({ user_id: user.id }, undefined, 100));
  if (memberships.length === 0 && user.email) {
    memberships = filas(
      await db.UsuarioTenant.filter({ email: String(user.email).trim().toLowerCase() }, undefined, 100),
    );
  }
  const active = memberships.filter((m: any) => m.activo !== false);
  if (active.length > 1) {
    return {
      platformAdmin: false,
      membership: null,
      error: { status: 409, body: { error: "Múltiples membresías activas; operación bloqueada.", code: "AMBIGUOUS_MEMBERSHIP" } },
    };
  }
  const membership = active[0] || null;
  const platformAdmin =
    user.role === "admin" &&
    (memberships.length === 0 || active.some((m: any) => m.rol === "superadmin"));
  if (!membership && !platformAdmin) {
    return {
      platformAdmin: false,
      membership: null,
      error: { status: 403, body: { error: "Membresía activa requerida.", code: "MEMBERSHIP_REQUIRED" } },
    };
  }
  return { platformAdmin, membership };
}

// El tenant del registro debe existir y coincidir siempre. Empresa y sede se exigen
// según el rol de la membresía cuando el registro las tiene.
export function puedeAcceder(acceso: Acceso, scope: any): boolean {
  if (acceso.platformAdmin) return true;
  const m = acceso.membership;
  if (!m || !scope?.tenant_id || m.tenant_id !== scope.tenant_id) return false;
  if (m.rol === "superadmin" || m.rol === "admin_tenant") return true;
  if (scope.empresa_id && m.empresa_id !== scope.empresa_id) return false;
  if (m.rol === "admin_empresa") return true;
  if (scope.sede_id) return m.sede_id === scope.sede_id;
  return true;
}

// Dos registros relacionados deben pertenecer al mismo tenant.
export function mismoTenant(a: any, b: any): boolean {
  return Boolean(a?.tenant_id) && a.tenant_id === b?.tenant_id;
}
