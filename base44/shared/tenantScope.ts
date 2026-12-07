// Helpers compartidos para autorizar operaciones backend que usan asServiceRole.
// El service role ignora el RLS, así que cada función debe comprobar explícitamente
// que el usuario autenticado tiene acceso al tenant/empresa/sede del registro que toca.

export const filas = (r: any): any[] => (Array.isArray(r) ? r : (r?.items ?? []));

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

// ---------------------------------------------------------------------------
// Lote 1B: alcance organizacional explícito de empresa y sede.
// Aditivo: no modifica resolverAcceso, resolverTenantObjetivo ni puedeAcceder,
// y ningún consumidor existente usa todavía estas funciones. Fail-closed: la
// ausencia de asignaciones explícitas nunca equivale a acceso global.
// ---------------------------------------------------------------------------

export const TIPOS_ALCANCE_SERVICIO = [
  "SIN_DEFINIR",
  "SEDE_LOCAL",
  "SEDES_SELECCIONADAS",
  "EMPRESA_COMPLETA",
] as const;

export type TipoAlcanceServicio = (typeof TIPOS_ALCANCE_SERVICIO)[number];

export type AlcanceServicioDeclarado = {
  tipo: TipoAlcanceServicio;
  requiereAsignacionesExplicitas: boolean;
  empresaCompletaHabilitada: boolean;
};

// Solo describe lo declarado en el servicio. No habilita acceso por sí misma:
// un campo vacío o desconocido se interpreta como SIN_DEFINIR (nunca global) y
// EMPRESA_COMPLETA queda deshabilitada mientras no existan asignaciones y pruebas.
export function declararAlcanceServicio(servicio: any): AlcanceServicioDeclarado {
  const declarado = String(servicio?.alcance_sedes || "");
  const tipo: TipoAlcanceServicio = (TIPOS_ALCANCE_SERVICIO as readonly string[]).includes(declarado)
    ? (declarado as TipoAlcanceServicio)
    : "SIN_DEFINIR";
  return {
    tipo,
    requiereAsignacionesExplicitas: tipo === "SIN_DEFINIR" || tipo === "SEDE_LOCAL" || tipo === "SEDES_SELECCIONADAS",
    empresaCompletaHabilitada: false,
  };
}

export type AlcanceSedes = {
  tenantId: string;
  empresaId: string;
  sedeIds: string[];
  empresaCompleta: boolean;
  origen: "PLATAFORMA" | "ROL" | "ASIGNACION" | "NINGUNO";
};

export type ResultadoScope =
  | { ok: true }
  | { ok: false; status: number; code: string; error: string };

// Roles cuya política vigente ya cubre todas las sedes de su empresa. Se conserva
// la política actual: aquí no se amplía ni se reduce ningún acceso.
const ROLES_EMPRESA_COMPLETA = new Set(["superadmin", "admin_tenant", "admin_empresa"]);

// Resuelve las sedes autorizadas de una membresía a partir de UsuarioTenantSede.
// Las membresías con rol de empresa completa conservan su alcance por rol; para
// admin_sede y operador solo cuentan las asignaciones explícitas y activas.
export async function resolverAlcanceSedes(db: any, acceso: Acceso): Promise<AlcanceSedes> {
  const vacio: AlcanceSedes = { tenantId: "", empresaId: "", sedeIds: [], empresaCompleta: false, origen: "NINGUNO" };
  if (!acceso || acceso.error) return vacio;

  const membership = acceso.membership;
  if (acceso.platformAdmin) {
    return {
      tenantId: String(membership?.tenant_id || ""),
      empresaId: String(membership?.empresa_id || ""),
      sedeIds: [],
      empresaCompleta: true,
      origen: "PLATAFORMA",
    };
  }
  if (!membership) return vacio;

  const tenantId = String(membership.tenant_id || "");
  const empresaId = String(membership.empresa_id || "");
  if (!tenantId) return vacio;
  if (ROLES_EMPRESA_COMPLETA.has(String(membership.rol || ""))) {
    return { tenantId, empresaId, sedeIds: [], empresaCompleta: true, origen: "ROL" };
  }

  const membershipId = String(membership.id || "");
  if (!membershipId || !empresaId) {
    return { tenantId, empresaId, sedeIds: [], empresaCompleta: false, origen: "NINGUNO" };
  }

  const filasAsignadas = filas(await db.UsuarioTenantSede.filter(
    { usuario_tenant_id: membershipId, tenant_id: tenantId, empresa_id: empresaId, activo: true },
    undefined,
    500,
  ));
  const sedeIds = [...new Set(
    filasAsignadas
      .filter((row: any) => row.activo !== false
        && String(row.tenant_id || "") === tenantId
        && String(row.empresa_id || "") === empresaId)
      .map((row: any) => String(row.sede_id || ""))
      .filter(Boolean),
  )];
  return {
    tenantId,
    empresaId,
    sedeIds,
    empresaCompleta: false,
    origen: sedeIds.length ? "ASIGNACION" : "NINGUNO",
  };
}

// Valida un ámbito completo (tenant, empresa y sede) contra el alcance resuelto.
// Exige los tres identificadores: un campo vacío no se interpreta como global.
export function puedeAccederSede(acceso: Acceso, alcance: AlcanceSedes, scope: any): ResultadoScope {
  if (!acceso || acceso.error) {
    const error = acceso?.error;
    return {
      ok: false,
      status: error?.status ?? 403,
      code: String(error?.body?.code ?? "MEMBERSHIP_REQUIRED"),
      error: String(error?.body?.error ?? "Se requiere una membresía activa."),
    };
  }
  const tenantId = String(scope?.tenant_id || "");
  const empresaId = String(scope?.empresa_id || "");
  const sedeId = String(scope?.sede_id || "");
  if (!tenantId || !empresaId || !sedeId) {
    return { ok: false, status: 400, code: "SCOPE_INCOMPLETE", error: "El ámbito debe incluir tenant, empresa y sede." };
  }
  if (acceso.platformAdmin) return { ok: true };
  if (!alcance.tenantId || alcance.tenantId !== tenantId) {
    return { ok: false, status: 403, code: "TENANT_SCOPE_MISMATCH", error: "El tenant del registro no coincide con el autorizado." };
  }
  if (!alcance.empresaId || alcance.empresaId !== empresaId) {
    return { ok: false, status: 403, code: "EMPRESA_SCOPE_MISMATCH", error: "La empresa del registro no coincide con la autorizada." };
  }
  if (alcance.empresaCompleta) return { ok: true };
  if (alcance.sedeIds.length === 0) {
    return { ok: false, status: 403, code: "SEDE_SCOPE_EMPTY", error: "No hay sedes autorizadas explícitamente para esta membresía." };
  }
  if (!alcance.sedeIds.includes(sedeId)) {
    return { ok: false, status: 403, code: "SEDE_SCOPE_DENIED", error: "La sede del registro no está autorizada." };
  }
  return { ok: true };
}