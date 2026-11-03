import { createClientFromRequest } from "npm:@base44/sdk@0.8.23";

const MOVIMIENTO_PERMITIDO = "Orden Insumo";
const TIPOS_PERMITIDOS = new Set(["Ingreso", "Salida"]);
const ROLES_TENANT = new Set(["admin_tenant", "superadmin"]);
const ROLES_EMPRESA = new Set(["admin_empresa"]);
const ROLES_ADMIN = new Set(["admin_tenant", "superadmin", "admin_empresa", "admin_sede"]);
const PERMISOS_SESION_INSUMOS = new Set([
  "inventarios:editar",
  "inventarios:ajuste",
  "tratamiento:sesion:crear",
  "tratamiento:sesion:editar",
  "tratamiento:sesion:eliminar"
]);

function membershipCanAccessScope(membership: any, scope: any) {
  if (!membership || membership.tenant_id !== scope.tenant_id) return false;
  if (ROLES_TENANT.has(membership.rol)) return true;
  if (membership.empresa_id !== scope.empresa_id) return false;
  if (ROLES_EMPRESA.has(membership.rol)) return true;
  return membership.sede_id === scope.sede_id;
}

function validQuantity(value: unknown) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0;
}

Deno.serve(async (req: Request) => {
  try {
    if (req.method !== "POST") {
      return Response.json({ error: "Método no permitido." }, { status: 405 });
    }

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) {
      return Response.json({ error: "Autenticación requerida." }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const {
      tipo_movimiento,
      documento,
      documento_id,
      lineas,
      tipo_forzado,
      fecha_override
    } = body || {};

    // Este endpoint solo admite movimientos de insumos vinculados a una sesión.
    // Los demás documentos requieren handlers de workflow específicos.
    if (tipo_movimiento !== MOVIMIENTO_PERMITIDO) {
      return Response.json({
        error: "Tipo de movimiento no habilitado en este endpoint.",
        code: "MOVEMENT_TYPE_NOT_ALLOWED"
      }, { status: 403 });
    }

    if (
      typeof documento !== "string" ||
      !documento.trim() ||
      typeof documento_id !== "string" ||
      !documento_id.trim() ||
      !Array.isArray(lineas) ||
      lineas.length === 0 ||
      !TIPOS_PERMITIDOS.has(tipo_forzado)
    ) {
      return Response.json({ error: "Datos incompletos o inválidos." }, { status: 400 });
    }

    const db = base44.asServiceRole.entities;
    const memberships = await db.UsuarioTenant.filter({ user_id: user.id }, undefined, 100);
    const activeMemberships = (memberships || []).filter((m: any) => m.activo !== false);

    if (activeMemberships.length > 1) {
      return Response.json({
        error: "El usuario tiene varias membresías activas. Operación bloqueada.",
        code: "AMBIGUOUS_TENANT_MEMBERSHIP"
      }, { status: 409 });
    }

    const membership = activeMemberships[0] || null;
    const platformAdmin = !membership && (!memberships || memberships.length === 0) && user.role === "admin";

    if (!membership && !platformAdmin) {
      return Response.json({ error: "No existe una membresía activa para este usuario." }, { status: 403 });
    }

    // El scope se obtiene de la sesión persistida, nunca del cuerpo de la petición.
    const sessionRows = await db.SessionEvolution.filter({ id: documento_id }, undefined, 1);
    const session = sessionRows?.[0];
    if (!session) {
      return Response.json({ error: "La sesión origen no existe." }, { status: 404 });
    }

    const scope = {
      tenant_id: session.tenant_id || null,
      empresa_id: session.empresa_id || null,
      sede_id: session.sede_id || null
    };

    if (!scope.tenant_id || !scope.empresa_id || !scope.sede_id) {
      return Response.json({
        error: "La sesión no tiene un ámbito completo de tenant, empresa y sede.",
        code: "SOURCE_SCOPE_INCOMPLETE"
      }, { status: 409 });
    }

    if (!platformAdmin && !membershipCanAccessScope(membership, scope)) {
      return Response.json({ error: "La sesión está fuera del ámbito autorizado." }, { status: 403 });
    }

    if (!platformAdmin && !ROLES_ADMIN.has(membership.rol)) {
      const assignedRoleIds = [...new Set(Array.isArray(user.assigned_roles) ? user.assigned_roles : [])].filter(Boolean);
      const roleRows = await Promise.all(assignedRoleIds.map((roleId: string) =>
        db.Role.filter({ id: roleId }, undefined, 1)
      ));
      const roles = roleRows.flat().filter((role: any) =>
        role?.activo !== false &&
        (!role.tenant_id || role.tenant_id === scope.tenant_id) &&
        (!role.empresa_id || role.empresa_id === scope.empresa_id) &&
        (!role.sede_id || role.sede_id === scope.sede_id)
      );
      const permissions = new Set(roles.flatMap((role: any) => Array.isArray(role.permissions) ? role.permissions : []));
      if (![...PERMISOS_SESION_INSUMOS].some((permission) => permissions.has(permission))) {
        return Response.json({ error: "No tienes permisos para registrar consumo de insumos." }, { status: 403 });
      }
    }

    const actor = user.full_name || user.email || "Usuario autenticado";
    const fechaTx = typeof fecha_override === "string" && !Number.isNaN(Date.parse(fecha_override))
      ? new Date(fecha_override).toISOString()
      : new Date().toISOString();

    const transacciones = [];

    for (const linea of lineas) {
      const inventarioId = String(linea?.inventario_id || "");
      if (!inventarioId || !validQuantity(linea?.cantidad)) {
        return Response.json({ error: "Una línea contiene inventario o cantidad inválida." }, { status: 400 });
      }

      const inventarioRows = await db.Inventario.filter({ id: inventarioId }, undefined, 1);
      const inventario = inventarioRows?.[0];
      if (!inventario) {
        return Response.json({ error: "Un producto de inventario no existe." }, { status: 404 });
      }

      // No se admiten productos de otro tenant, empresa, sede ni registros legacy sin tenant.
      if (
        inventario.tenant_id !== scope.tenant_id ||
        inventario.empresa_id !== scope.empresa_id ||
        inventario.sede_id !== scope.sede_id
      ) {
        return Response.json({
          error: "Un producto de la solicitud pertenece a otro ámbito.",
          code: "INVENTORY_SCOPE_MISMATCH"
        }, { status: 403 });
      }

      const cantidad = Number(linea.cantidad);
      const precioUnitario = Number(linea.precio_unitario ?? inventario.precio_compra ?? 0);
      if (!Number.isFinite(precioUnitario) || precioUnitario < 0) {
        return Response.json({ error: "Precio unitario inválido." }, { status: 400 });
      }

      // El stock reportado se lee del registro persistido, no del cliente.
      const nuevoStock = Math.max(0, Number(inventario.stock_actual) || 0);

      transacciones.push({
        fecha: fechaTx,
        tipo_movimiento: MOVIMIENTO_PERMITIDO,
        tipo: tipo_forzado,
        documento: documento.trim(),
        documento_id: session.id,
        inventario_id: inventario.id,
        producto_codigo: inventario.codigo || "",
        producto_nombre: inventario.nombre || "",
        cantidad,
        nuevo_stock: nuevoStock,
        precio_unitario: precioUnitario,
        precio_total: cantidad * precioUnitario,
        creado_por: actor,
        modificado_por: actor,
        tenant_id: scope.tenant_id,
        empresa_id: scope.empresa_id,
        sede_id: scope.sede_id
      });
    }

    if (transacciones.length > 0) {
      await db.TransaccionInventario.bulkCreate(transacciones);
    }

    return Response.json({
      success: true,
      transacciones_creadas: transacciones.length,
      documento_id: session.id
    });
  } catch (error) {
    console.error("registrarTransaccion:", error);
    return Response.json({ error: "No fue posible registrar el movimiento de inventario." }, { status: 500 });
  }
});