import { createClientFromRequest } from "npm:@base44/sdk@0.8.23";

const ADMIN_ROLES = new Set(["superadmin", "admin_tenant", "admin_empresa", "admin_sede"]);
const PERMISSION = "inventarios:editar";
const PRODUCT_FIELDS = [
  "nombre", "codigo", "descripcion", "marca", "categoria", "foto_url", "fotos",
  "stock_minimo", "stock_maximo", "precio_compra", "precio_venta", "unidad", "paquete",
  "leadtime", "origen", "inventariable", "venta_publica", "comision_venta",
  "peso_neto", "largo", "ancho", "alto", "proveedor"
];

function canAccessScope(membership: any, scope: any) {
  if (!membership || membership.tenant_id !== scope.tenant_id) return false;
  if (["superadmin", "admin_tenant"].includes(membership.rol)) return true;
  if (membership.empresa_id !== scope.empresa_id) return false;
  if (membership.rol === "admin_empresa") return true;
  return membership.sede_id === scope.sede_id;
}

Deno.serve(async (req: Request) => {
  try {
    if (req.method !== "POST") return Response.json({ success: false, error: "Método no permitido." }, { status: 405 });
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ success: false, error: "Autenticación requerida." }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const source = body?.producto && typeof body.producto === "object" ? body.producto : {};
    const requestedScope = body?.scope || {};
    const nombre = String(source.nombre || "").trim();
    const tenantId = String(requestedScope.tenant_id || "");
    const empresaId = String(requestedScope.empresa_id || "");
    const sedeId = String(requestedScope.sede_id || "");
    if (!nombre || !tenantId || !empresaId || !sedeId) {
      return Response.json({ success: false, error: "Nombre y ámbito completo (tenant, empresa y sede) son obligatorios.", code: "PRODUCT_SCOPE_REQUIRED" }, { status: 400 });
    }

    const db = base44.asServiceRole.entities;
    const memberships = await db.UsuarioTenant.filter({ user_id: user.id }, undefined, 100);
    const activeMemberships = (memberships || []).filter((m: any) => m.activo !== false);
    if (activeMemberships.length > 1) {
      return Response.json({ success: false, error: "Múltiples membresías activas; creación bloqueada.", code: "AMBIGUOUS_MEMBERSHIP" }, { status: 409 });
    }
    const membership = activeMemberships[0] || null;
    const platformAdmin = !membership && (memberships || []).length === 0 && user.role === "admin";
    if (!membership && !platformAdmin) {
      return Response.json({ success: false, error: "Se requiere una membresía activa.", code: "MEMBERSHIP_REQUIRED" }, { status: 403 });
    }

    const scope = { tenant_id: tenantId, empresa_id: empresaId, sede_id: sedeId };
    if (!platformAdmin && !canAccessScope(membership, scope)) {
      return Response.json({ success: false, error: "No tienes acceso al ámbito solicitado.", code: "PRODUCT_SCOPE_FORBIDDEN" }, { status: 403 });
    }
    if (!platformAdmin && !ADMIN_ROLES.has(membership.rol)) {
      const roleIds = [...new Set(Array.isArray(user.assigned_roles) ? user.assigned_roles : [])].filter(Boolean);
      const roleRows = await Promise.all(roleIds.map((id: string) => db.Role.filter({ id }, undefined, 1)));
      const roles = roleRows.flat().filter((r: any) => r?.activo !== false &&
        (!r.tenant_id || r.tenant_id === tenantId) &&
        (!r.empresa_id || r.empresa_id === empresaId) &&
        (!r.sede_id || r.sede_id === sedeId));
      const permissions = new Set(roles.flatMap((r: any) => Array.isArray(r.permissions) ? r.permissions : []));
      if (!permissions.has(PERMISSION)) {
        return Response.json({ success: false, error: "No tienes permiso para crear productos de inventario.", code: "INVENTORY_CREATE_PERMISSION_REQUIRED" }, { status: 403 });
      }
    }

    const [tenant, empresa, sede] = await Promise.all([
      db.Tenant.filter({ id: tenantId }, undefined, 1),
      db.Empresa.filter({ id: empresaId, tenant_id: tenantId }, undefined, 1),
      db.Sede.filter({ id: sedeId, tenant_id: tenantId, empresa_id: empresaId }, undefined, 1)
    ]);
    if (!tenant?.[0] || tenant[0].estado !== "Activo" ||
        !empresa?.[0] || empresa[0].estado !== "Activa" ||
        !sede?.[0] || sede[0].estado !== "Activa") {
      return Response.json({ success: false, error: "Tenant, empresa o sede inexistente, inactivo o fuera de la relación organizacional.", code: "PRODUCT_SCOPE_INVALID" }, { status: 409 });
    }

    const product: Record<string, any> = {};
    for (const field of PRODUCT_FIELDS) {
      if (Object.prototype.hasOwnProperty.call(source, field)) product[field] = source[field];
    }
    product.nombre = nombre;
    product.tenant_id = tenantId;
    product.empresa_id = empresaId;
    product.sede_id = sedeId;
    product.stock_actual = 0;
    product.stock_version = 0;
    product.stock_last_operation_status = "JOURNALED";
    product.creado_por = user.full_name || user.email || user.id;
    product.fecha_creacion = new Date().toISOString();

    const created = await db.Inventario.create(product);
    return Response.json({ success: true, producto: created });
  } catch (error) {
    console.error("crearProductoInventario:", error);
    return Response.json({ success: false, error: "No fue posible crear el producto de inventario." }, { status: 500 });
  }
});
