import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((error: any) =>
      error?.status === 401 ? null : Promise.reject(error)
    );
    if (!user) {
      return Response.json({ error: "Autenticación requerida.", code: "AUTH_REQUIRED" }, { status: 401 });
    }

    const memberships = await base44.asServiceRole.entities.UsuarioTenant.filter(
      { user_id: user.id }, undefined, 100
    );
    const active = (memberships || []).filter((m: any) => m.activo !== false);
    if (active.length !== 1) {
      return Response.json({
        error: "La cuenta debe tener exactamente una membresía activa para consultar el histórico.",
        code: "MEMBERSHIP_SCOPE_INVALID"
      }, { status: 403 });
    }

    const membership = active[0];
    const role = String(membership.rol || "");
    const scope: Record<string, string> = { tenant_id: String(membership.tenant_id || "") };
    if (!scope.tenant_id) {
      return Response.json({ error: "La membresía no tiene tenant asignado.", code: "TENANT_REQUIRED" }, { status: 403 });
    }

    if (role === "admin_empresa") {
      if (!membership.empresa_id) return Response.json({ error: "La membresía no tiene empresa asignada.", code: "COMPANY_REQUIRED" }, { status: 403 });
      scope.empresa_id = String(membership.empresa_id);
    } else if (role === "admin_sede") {
      if (!membership.empresa_id || !membership.sede_id) {
        return Response.json({ error: "La membresía no tiene empresa y sede asignadas.", code: "SITE_REQUIRED" }, { status: 403 });
      }
      scope.empresa_id = String(membership.empresa_id);
      scope.sede_id = String(membership.sede_id);
    } else if (!["superadmin", "admin_tenant"].includes(role) && user.role !== "admin") {
      return Response.json({ error: "No tienes permisos para consultar el histórico de caja.", code: "ROLE_FORBIDDEN" }, { status: 403 });
    }

    const items = await base44.asServiceRole.entities.CierreCaja.filter(
      scope, "-created_date", 100
    );
    return Response.json({
      success: true,
      items: items || [],
      scope: { tenant_id: scope.tenant_id, empresa_id: scope.empresa_id || null, sede_id: scope.sede_id || null }
    });
  } catch (error) {
    console.error("listarHistoricoCaja:", error);
    return Response.json({
      error: "No fue posible cargar el histórico de caja.",
      code: "HISTORICAL_CASH_QUERY_FAILED"
    }, { status: 500 });
  }
}