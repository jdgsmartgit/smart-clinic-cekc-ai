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

// Resuelve un tenant explícito para operaciones administrativas sin convertir el tenant
// recibido en autorización. La identidad y sus membresías se validan siempre en backend.
export async function resolverTenantObjetivo(
  db: any,
  user: any,
  requestedTenantId = "",
  trustedWorkflowTenantId = "",
): Promise<{
  tenantId: string;
  membership: any | null;
  platformAdmin: boolean;
  diagnostics: Record<string, number>;
  error?: { status: number; body: Record<string, unknown> };
}> {
  const solicitado = String(requestedTenantId || "").trim();
  const workflowTenant = String(trustedWorkflowTenantId || "").trim();

  if (workflowTenant) {
    if (!solicitado || solicitado !== workflowTenant) {
      return {
        tenantId: "",
        membership: null,
        platformAdmin: false,
        diagnostics: { membershipsByUserId: 0, membershipsByEmail: 0, activeMemberships: 0 },
        error: { status: 403, body: { error: "El workflow no puede seleccionar un tenant distinto del configurado.", code: "WORKFLOW_TENANT_SCOPE_INVALID" } },
      };
    }
    const tenants = filas(await db.Tenant.filter({ id: workflowTenant }, undefined, 1));
    const tenant = tenants[0] || null;
    if (!tenant || tenant.estado !== "Activo") {
      return {
        tenantId: "",
        membership: null,
        platformAdmin: false,
        diagnostics: { membershipsByUserId: 0, membershipsByEmail: 0, activeMemberships: 0 },
        error: { status: 403, body: { error: "El tenant configurado para el workflow no existe o no está activo.", code: "WORKFLOW_TENANT_INVALID" } },
      };
    }
    return {
      tenantId: workflowTenant,
      membership: null,
      platformAdmin: true,
      diagnostics: { membershipsByUserId: 0, membershipsByEmail: 0, activeMemberships: 0 },
    };
  }

  if (!user) {
    return {
      tenantId: "",
      membership: null,
      platformAdmin: false,
      diagnostics: { membershipsByUserId: 0, membershipsByEmail: 0, activeMemberships: 0 },
      error: { status: 401, body: { error: "Autenticación requerida.", code: "AUTHENTICATION_REQUIRED" } },
    };
  }

  const byUserId = filas(await db.UsuarioTenant.filter({ user_id: user.id }, undefined, 100));
  const byEmail = user.email
    ? filas(await db.UsuarioTenant.filter({ email: String(user.email).trim().toLowerCase() }, undefined, 100))
    : [];
  const all = [...byUserId];
  for (const item of byEmail) {
    if (!all.some((existing: any) => existing.id === item.id)) all.push(item);
  }
  const active = all.filter((item: any) => item.activo !== false);
  const platformAdmin =
    user.role === "admin" &&
    (all.length === 0 || active.some((item: any) => item.rol === "superadmin"));

  let tenantId = "";
  let membership: any | null = null;

  if (platformAdmin) {
    if (solicitado) {
      tenantId = solicitado;
      const matching = active.filter((item: any) => item.tenant_id === tenantId);
      membership = matching.length === 1 ? matching[0] : null;
    } else if (active.length === 1) {
      membership = active[0];
      tenantId = String(membership.tenant_id || "");
    } else {
      return {
        tenantId: "",
        membership: null,
        platformAdmin,
        diagnostics: { membershipsByUserId: byUserId.length, membershipsByEmail: byEmail.length, activeMemberships: active.length },
        error: { status: 409, body: { error: "El administrador global debe seleccionar explícitamente el tenant objetivo.", code: "TENANT_SELECTION_REQUIRED" } },
      };
    }
  } else {
    if (!solicitado && active.length === 1) {
      membership = active[0];
      tenantId = String(membership.tenant_id || "");
    } else if (solicitado) {
      const matching = active.filter((item: any) => item.tenant_id === solicitado);
      if (matching.length !== 1) {
        return {
          tenantId: "",
          membership: null,
          platformAdmin,
          diagnostics: { membershipsByUserId: byUserId.length, membershipsByEmail: byEmail.length, activeMemberships: active.length },
          error: {
            status: matching.length > 1 ? 409 : 403,
            body: {
              error: matching.length > 1
                ? "Hay varias membresías activas para el tenant seleccionado; el ámbito es ambiguo."
                : "No tienes una membresía activa para el tenant solicitado.",
              code: matching.length > 1 ? "AMBIGUOUS_TENANT_MEMBERSHIP" : "TENANT_ACCESS_DENIED",
            },
          },
        };
      }
      membership = matching[0];
      tenantId = solicitado;
    } else {
      return {
        tenantId: "",
        membership: null,
        platformAdmin,
        diagnostics: { membershipsByUserId: byUserId.length, membershipsByEmail: byEmail.length, activeMemberships: active.length },
        error: {
          status: active.length > 1 ? 409 : 403,
          body: {
            error: active.length > 1
              ? "Hay varias membresías activas. Selecciona explícitamente un tenant autorizado."
              : "Se requiere una membresía activa para acceder al tenant.",
            code: active.length > 1 ? "TENANT_SELECTION_REQUIRED" : "MEMBERSHIP_REQUIRED",
          },
        },
      };
    }
  }

  if (!tenantId) {
    return {
      tenantId: "",
      membership: null,
      platformAdmin,
      diagnostics: { membershipsByUserId: byUserId.length, membershipsByEmail: byEmail.length, activeMemberships: active.length },
      error: { status: 403, body: { error: "No se pudo resolver un tenant autorizado.", code: "TENANT_SCOPE_REQUIRED" } },
    };
  }

  const tenants = filas(await db.Tenant.filter({ id: tenantId }, undefined, 1));
  const tenant = tenants[0] || null;
  if (!tenant || tenant.estado !== "Activo") {
    return {
      tenantId: "",
      membership: null,
      platformAdmin,
      diagnostics: { membershipsByUserId: byUserId.length, membershipsByEmail: byEmail.length, activeMemberships: active.length },
      error: { status: 403, body: { error: "El tenant solicitado no existe o no está activo.", code: "TENANT_INVALID_OR_INACTIVE" } },
    };
  }

  return {
    tenantId,
    membership,
    platformAdmin,
    diagnostics: { membershipsByUserId: byUserId.length, membershipsByEmail: byEmail.length, activeMemberships: active.length },
  };
}