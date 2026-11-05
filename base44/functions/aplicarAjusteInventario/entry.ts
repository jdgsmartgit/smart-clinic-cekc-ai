import { createClientFromRequest } from "npm:@base44/sdk@0.8.23";

const ADMIN_ROLES = new Set(["superadmin", "admin_tenant", "admin_empresa", "admin_sede"]);
const EDIT_PERMISSIONS = new Set(["inventarios:editar"]);

function canAccess(membership: any, scope: any) {
  if (!membership || membership.tenant_id !== scope.tenant_id) return false;
  if (membership.rol === "superadmin" || membership.rol === "admin_tenant") return true;
  if (membership.empresa_id !== scope.empresa_id) return false;
  if (membership.rol === "admin_empresa") return true;
  return membership.sede_id === scope.sede_id;
}

Deno.serve(async (req: Request) => {
  try {
    if (req.method !== "POST") return Response.json({ error: "Método no permitido." }, { status: 405 });
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Autenticación requerida." }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const productoId = String(body?.producto_id || "");
    const tipo = String(body?.tipo || "");
    const cantidad = Number(body?.cantidad);
    const motivo = String(body?.motivo || "").trim();
    const autorizadoPor = String(body?.autorizado_por || "").trim();
    if (!productoId || !["entrada", "salida", "ajuste"].includes(tipo) ||
        !Number.isFinite(cantidad) || cantidad <= 0 || !motivo || !autorizadoPor) {
      return Response.json({ error: "Datos de ajuste incompletos o inválidos." }, { status: 400 });
    }

    const db = base44.asServiceRole.entities;
    const memberships = await db.UsuarioTenant.filter({ user_id: user.id }, undefined, 100);
    const active = (memberships || []).filter((m: any) => m.activo !== false);
    if (active.length > 1) return Response.json({ error: "Múltiples membresías activas; operación bloqueada." }, { status: 409 });
    const membership = active[0] || null;
    const platformAdmin = !membership && (memberships || []).length === 0 && user.role === "admin";
    if (!membership && !platformAdmin) return Response.json({ error: "Membresía activa requerida." }, { status: 403 });

    const inv = (await db.Inventario.filter({ id: productoId }, undefined, 1))?.[0];
    if (!inv) return Response.json({ error: "Producto de inventario no encontrado." }, { status: 404 });
    const scope = { tenant_id: inv.tenant_id, empresa_id: inv.empresa_id || null, sede_id: inv.sede_id || null };
    if (!scope.tenant_id) return Response.json({ error: "El producto no tiene tenant asignado." }, { status: 409 });
    if (!platformAdmin && !canAccess(membership, scope)) {
      return Response.json({ error: "Producto fuera del ámbito autorizado." }, { status: 403 });
    }

    if (!platformAdmin && !ADMIN_ROLES.has(membership.rol)) {
      const roleIds = [...new Set(Array.isArray(user.assigned_roles) ? user.assigned_roles : [])].filter(Boolean);
      const roleRows = await Promise.all(roleIds.map((id: string) => db.Role.filter({ id }, undefined, 1)));
      const roles = roleRows.flat().filter((r: any) =>
        r?.activo !== false &&
        (!r.tenant_id || r.tenant_id === scope.tenant_id) &&
        (!r.empresa_id || r.empresa_id === scope.empresa_id) &&
        (!r.sede_id || r.sede_id === scope.sede_id)
      );
      const permissions = new Set(roles.flatMap((r: any) => Array.isArray(r.permissions) ? r.permissions : []));
      if (![...EDIT_PERMISSIONS].some(p => permissions.has(p))) {
        return Response.json({ error: "No tienes permiso para ajustar inventario." }, { status: 403 });
      }
    }

    const stockActual = Number(inv.stock_actual) || 0;
    const nuevoStock = tipo === "entrada" ? stockActual + cantidad
      : tipo === "salida" ? Math.max(0, stockActual - cantidad)
      : cantidad;
    const delta = nuevoStock - stockActual;
    const isPositive = delta >= 0;
    const consecutivo = `${isPositive ? "AJP" : "AJN"}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const now = new Date().toISOString();
    const actor = user.full_name || user.email || "Usuario autenticado";

    // Prevalidación completada antes de las escrituras. Base44 no ofrece transacción multi-entidad.
    await db.Inventario.update(productoId, { stock_actual: nuevoStock, modificado_por: actor, fecha_modificacion: now });
    const transaction = await db.TransaccionInventario.create({
      fecha: now,
      fecha_ajuste: now.slice(0, 10),
      tipo_movimiento: "Ajuste de Inventario",
      tipo: delta < 0 ? "Salida" : "Ingreso",
      documento: consecutivo,
      documento_id: "",
      inventario_id: productoId,
      producto_codigo: inv.codigo || "",
      producto_nombre: inv.nombre || "",
      cantidad: Math.abs(delta),
      nuevo_stock: nuevoStock,
      precio_unitario: Number(inv.precio_compra) || 0,
      precio_total: (tipo === "ajuste" ? Math.abs(delta) : cantidad) * (Number(inv.precio_compra) || 0),
      creado_por: actor,
      autorizado_por: autorizadoPor,
      motivo,
      notas: String(body?.notas || "").trim(),
      ...scope,
    });

    return Response.json({ success: true, consecutivo, stock_anterior: stockActual, nuevo_stock: nuevoStock, transaccion_id: transaction?.id });
  } catch (error) {
    console.error("aplicarAjusteInventario:", error);
    return Response.json({ error: "No fue posible aplicar el ajuste de inventario." }, { status: 500 });
  }
});
