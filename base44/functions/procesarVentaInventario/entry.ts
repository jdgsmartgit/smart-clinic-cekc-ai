import { createClientFromRequest } from "npm:@base44/sdk@0.8.23";
import { applyInventoryMovement } from "../../shared/inventoryMovementEngine.ts";

const ADMIN_ROLES = new Set(["superadmin", "admin_tenant", "admin_empresa", "admin_sede"]);
const SALE_PERMISSIONS = new Set(["ventas:crear", "inventarios:editar"]);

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
    const facturaId = String(body?.factura_id || "");
    if (!facturaId) return Response.json({ error: "factura_id es obligatorio." }, { status: 400 });

    const db = base44.asServiceRole.entities;
    const memberships = await db.UsuarioTenant.filter({ user_id: user.id }, undefined, 100);
    const active = (memberships || []).filter((m: any) => m.activo !== false);
    if (active.length > 1) return Response.json({ error: "Múltiples membresías activas; operación bloqueada.", code: "AMBIGUOUS_MEMBERSHIP" }, { status: 409 });
    const membership = active[0] || null;
    const platformAdmin = !membership && (memberships || []).length === 0 && user.role === "admin";
    if (!membership && !platformAdmin) return Response.json({ error: "Membresía activa requerida." }, { status: 403 });

    const factura = (await db.Factura.filter({ id: facturaId }, undefined, 1))?.[0];
    if (!factura) return Response.json({ error: "Factura no encontrada." }, { status: 404 });
    if (factura.estado_factura !== "Facturada") return Response.json({ error: "La factura no está en estado Facturada.", code: "INVOICE_NOT_FINAL" }, { status: 409 });
    if (!factura.orden_id) return Response.json({ error: "La factura no tiene orden asociada." }, { status: 409 });

    const orden = (await db.OrdenVenta.filter({ id: factura.orden_id }, undefined, 1))?.[0];
    if (!orden || orden.estado !== "Completada") return Response.json({ error: "La orden no está completada.", code: "ORDER_NOT_COMPLETED" }, { status: 409 });

    const scope = {
      tenant_id: factura.tenant_id || orden.tenant_id || null,
      empresa_id: factura.empresa_id || orden.empresa_id || null,
      sede_id: factura.sede_id || orden.sede_id || null,
    };
    if (!scope.tenant_id || !scope.empresa_id || !scope.sede_id ||
        factura.tenant_id !== orden.tenant_id ||
        factura.empresa_id !== orden.empresa_id ||
        factura.sede_id !== orden.sede_id) {
      return Response.json({ error: "Factura u orden sin ámbito consistente.", code: "SOURCE_SCOPE_INVALID" }, { status: 409 });
    }
    if (!platformAdmin && !canAccess(membership, scope)) return Response.json({ error: "Fuera del ámbito autorizado." }, { status: 403 });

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
      if (![...SALE_PERMISSIONS].some(p => permissions.has(p))) {
        return Response.json({ error: "No tienes permiso para descontar inventario por venta." }, { status: 403 });
      }
    }

    const lines = await db.LineaOrden.filter({ orden_id: orden.id }, undefined, 500);
    const quantities = new Map<string, { cantidad: number; precio: number }>();
    for (const line of lines || []) {
      if (line.tipo !== "Producto" || typeof line.producto_id !== "string" || !line.producto_id.startsWith("inv_")) continue;
      const inventoryId = line.producto_id.slice(4);
      const qty = Number(line.cantidad);
      if (!inventoryId || !Number.isFinite(qty) || qty <= 0) {
        return Response.json({ error: "Línea de producto de inventario inválida.", code: "INVALID_ORDER_LINE" }, { status: 400 });
      }
      const prev = quantities.get(inventoryId) || { cantidad: 0, precio: 0 };
      prev.cantidad += qty;
      prev.precio = Number(line.precio) || prev.precio;
      quantities.set(inventoryId, prev);
    }
    if (quantities.size === 0) return Response.json({ success: true, transacciones_creadas: 0, message: "La orden no contiene productos inventariables." });

    const existing = await db.TransaccionInventario.filter({
      documento_id: factura.id,
      tipo_movimiento: "Orden de Venta",
    }, undefined, 500);
    const alreadyProcessed = new Set((existing || []).map((t: any) => t.inventario_id));
    const actor = user.full_name || user.email || "Usuario autenticado";
    const prepared = [];

    for (const [inventoryId, item] of quantities.entries()) {
      if (alreadyProcessed.has(inventoryId)) continue;
      const inv = (await db.Inventario.filter({ id: inventoryId }, undefined, 1))?.[0];
      if (!inv) return Response.json({ error: "Producto de inventario no encontrado.", code: "INVENTORY_NOT_FOUND" }, { status: 404 });
      if (inv.tenant_id !== scope.tenant_id || inv.empresa_id !== scope.empresa_id || inv.sede_id !== scope.sede_id) {
        return Response.json({ error: "Producto fuera del ámbito de la factura.", code: "INVENTORY_SCOPE_MISMATCH" }, { status: 403 });
      }
      const current = Number(inv.stock_actual) || 0;
      if (current < item.cantidad) {
        return Response.json({ error: `Stock insuficiente para ${inv.nombre}. Disponible: ${current}; requerido: ${item.cantidad}.`, code: "INSUFFICIENT_STOCK" }, { status: 409 });
      }
      prepared.push({ inv, cantidad: item.cantidad, precio: item.precio, nuevoStock: current - item.cantidad });
    }

    // Cada SKU se descuenta mediante CAS y kardex idempotente en el motor central.
    let movementsApplied = 0;
    for (const item of prepared) {
      const price = item.precio || item.inv.precio_venta || 0;
      const movement = await applyInventoryMovement(db, {
        inventoryId: item.inv.id,
        delta: -item.cantidad,
        operationRef: `VENTA:${factura.id}:${item.inv.id}`,
        actor,
        transaction: {
          fecha: new Date().toISOString(),
          tipo_movimiento: "Orden de Venta",
          documento: factura.numero || orden.numero || "",
          documento_id: factura.id,
          producto_codigo: item.inv.codigo || "",
          producto_nombre: item.inv.nombre || "",
          precio_unitario: price,
          precio_total: item.cantidad * price,
          tenant_id: scope.tenant_id,
          empresa_id: scope.empresa_id,
          sede_id: scope.sede_id,
        },
      });
      if (!movement.duplicate) movementsApplied++;
    }

    return Response.json({
      success: true,
      transacciones_creadas: movementsApplied,
      omitidas_por_idempotencia: alreadyProcessed.size,
      factura_id: factura.id,
      orden_id: orden.id,
    });
  } catch (error) {
    console.error("procesarVentaInventario:", error);
    return Response.json({ error: "No fue posible procesar el inventario de la venta." }, { status: 500 });
  }
});
