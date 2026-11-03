import { createClientFromRequest } from "npm:@base44/sdk@0.8.23";

const ADMIN_ROLES = new Set(["superadmin", "admin_tenant", "admin_empresa", "admin_sede"]);
const PURCHASE_PERMISSIONS = new Set(["compras:devoluciones", "compras:editar", "inventarios:editar"]);

function getScopeDenialCode(membership: any, scope: any) {
  if (!membership) return "MEMBERSHIP_REQUIRED";
  if (membership.tenant_id !== scope.tenant_id) return "TENANT_SCOPE_MISMATCH";
  if (["superadmin", "admin_tenant"].includes(membership.rol)) return null;
  if (membership.empresa_id !== scope.empresa_id) return "COMPANY_SCOPE_MISMATCH";
  if (membership.rol === "admin_empresa") return null;
  if (membership.sede_id !== scope.sede_id) return "BRANCH_SCOPE_MISMATCH";
  if (!["admin_sede", "operador"].includes(membership.rol)) return "UNSUPPORTED_MEMBERSHIP_ROLE";
  return null;
}

async function hasPermission(db: any, user: any, membership: any, scope: any) {
  if (ADMIN_ROLES.has(membership?.rol)) return true;
  const roleIds = [...new Set(Array.isArray(user.assigned_roles) ? user.assigned_roles : [])].filter(Boolean);
  const rows = await Promise.all(roleIds.map((id: string) => db.Role.filter({ id }, undefined, 1)));
  const roles = rows.flat().filter((r: any) => r?.activo !== false &&
    (!r.tenant_id || r.tenant_id === scope.tenant_id) &&
    (!r.empresa_id || r.empresa_id === scope.empresa_id) &&
    (!r.sede_id || r.sede_id === scope.sede_id));
  const permissions = new Set(roles.flatMap((r: any) => Array.isArray(r.permissions) ? r.permissions : []));
  return [...PURCHASE_PERMISSIONS].some(p => permissions.has(p));
}

Deno.serve(async (req: Request) => {
  try {
    if (req.method !== "POST") return Response.json({ success: false, error: "Método no permitido." }, { status: 405 });
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ success: false, error: "Autenticación requerida." }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const orderId = String(body?.orden_compra_id || "");
    if (!orderId) return Response.json({ success: false, error: "Orden de compra requerida." }, { status: 400 });

    const db = base44.asServiceRole.entities;
    const memberships = await db.UsuarioTenant.filter({ user_id: user.id }, undefined, 100);
    const active = (memberships || []).filter((m: any) => m.activo !== false);
    if (active.length > 1) return Response.json({ success: false, error: "Múltiples membresías activas; consulta bloqueada.", code: "AMBIGUOUS_MEMBERSHIP" }, { status: 409 });
    const membership = active[0] || null;
    const platformAdmin = !membership && (memberships || []).length === 0 && user.role === "admin";
    if (!membership && !platformAdmin) return Response.json({ success: false, error: "Se requiere una membresía activa." }, { status: 403 });

    const order = (await db.OrdenCompra.filter({ id: orderId }, undefined, 1))?.[0];
    if (!order) return Response.json({ success: false, error: "Orden de compra no encontrada." }, { status: 404 });
    const scope = { tenant_id: order.tenant_id || null, empresa_id: order.empresa_id || null, sede_id: order.sede_id || null };
    if (!scope.tenant_id || !scope.empresa_id || !scope.sede_id) {
      return Response.json({ success: false, error: "La orden no tiene ámbito completo; no se pueden consultar sus líneas.", code: "SOURCE_SCOPE_INCOMPLETE" }, { status: 409 });
    }
    if (!platformAdmin) {
      const denialCode = getScopeDenialCode(membership, scope);
      if (denialCode) {
        return Response.json({
          success: false,
          error: "La membresía activa no coincide con el ámbito requerido por la orden.",
          code: "ORDER_SCOPE_FORBIDDEN",
          reason: denialCode,
          membership_role: membership?.rol || null
        }, { status: 403 });
      }
    }
    if (!platformAdmin && !await hasPermission(db, user, membership, scope)) {
      return Response.json({ success: false, error: "No tienes permiso para consultar devoluciones de compra.", code: "PURCHASE_PERMISSION_REQUIRED" }, { status: 403 });
    }

    const lines = await db.LineaOrdenCompra.filter({ orden_compra_id: order.id }, undefined, 500);
    const inconsistent = (lines || []).filter((line: any) =>
      (line.tenant_id && line.tenant_id !== scope.tenant_id) ||
      (line.empresa_id && line.empresa_id !== scope.empresa_id) ||
      (line.sede_id && line.sede_id !== scope.sede_id)
    );
    if (inconsistent.length) {
      return Response.json({
        success: false, error: "Hay líneas con ámbito distinto al de la orden. Se bloqueó su exposición.",
        code: "LINE_SCOPE_MISMATCH", lineas_bloqueadas: inconsistent.length
      }, { status: 409 });
    }

    const safeLines = (lines || []).map((line: any) => ({
      id: line.id,
      orden_compra_id: line.orden_compra_id,
      producto_id: line.producto_id,
      producto_nombre: line.producto_nombre || "",
      producto_codigo: line.producto_codigo || "",
      cantidad_pedida: Number(line.cantidad_pedida) || 0,
      cantidad_recibida: Number(line.cantidad_recibida) || 0,
      cantidad_pendiente: Number(line.cantidad_pendiente) || 0,
      costo_unitario: Number(line.costo_unitario) || 0,
      subtotal: Number(line.subtotal) || 0
    }));
    return Response.json({ success: true, orden_compra_id: order.id, total: safeLines.length, lineas: safeLines });
  } catch (error) {
    console.error("obtenerLineasOrdenCompra:", error);
    return Response.json({ success: false, error: "No fue posible consultar las líneas de la orden." }, { status: 500 });
  }
});
