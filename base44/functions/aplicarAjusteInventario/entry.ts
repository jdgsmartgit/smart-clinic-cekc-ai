import { createClientFromRequest } from "npm:@base44/sdk@0.8.23";
import { applyInventoryMovement } from "../../shared/inventoryMovementEngine.ts";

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
    const requestId = String(body?.request_id || "").trim();
    if (!productoId || !requestId || !["entrada", "salida", "ajuste", "apertura"].includes(tipo) ||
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

    const stockActual = Number(inv.stock_actual);
    const stockVersion = Number(inv.stock_version);
    if (!Number.isFinite(stockActual) || stockActual < 0 || !Number.isInteger(stockVersion) || stockVersion < 0) {
      return Response.json({ error: "El stock o la versión del inventario no están inicializados.", code: "INVALID_STOCK_STATE" }, { status: 409 });
    }
    if (tipo === "apertura" && (stockActual !== 0 || stockVersion !== 0 || inv.stock_last_operation_ref || inv.stock_last_operation_status !== "JOURNALED")) {
      return Response.json({ error: "La apertura inicial solo se permite una vez sobre un producto sin movimientos.", code: "OPENING_STOCK_NOT_ALLOWED" }, { status: 409 });
    }
    const delta = tipo === "entrada" || tipo === "apertura" ? cantidad : tipo === "salida" ? -cantidad : cantidad - stockActual;
    if (delta === 0) return Response.json({ success: true, duplicate: false, no_op: true, stock_anterior: stockActual, nuevo_stock: stockActual });
    const isPositive = delta > 0;
    const operationRef = tipo === "apertura" ? `APERTURA:${requestId}:${productoId}` : `AJUSTE:${requestId}:${productoId}`;
    const consecutivo = tipo === "apertura"
      ? `AIN-${requestId.replace(/[^a-zA-Z0-9]/g, "").slice(-8).toUpperCase()}`
      : `${isPositive ? "AJP" : "AJN"}-${requestId.replace(/[^a-zA-Z0-9]/g, "").slice(-8).toUpperCase()}`;
    const now = new Date().toISOString();
    const actor = user.full_name || user.email || "Usuario autenticado";
    const unitCost = Number(inv.precio_compra) || 0;

    const movement = await applyInventoryMovement(db, {
      inventoryId: productoId,
      delta,
      operationRef,
      actor,
      expectedStockVersion: tipo === "ajuste" || tipo === "apertura" ? stockVersion : undefined,
      transaction: {
        fecha: now,
        fecha_ajuste: now.slice(0, 10),
        tipo_movimiento: tipo === "apertura" ? "Apertura de Inventario" : "Ajuste de Inventario",
        documento: consecutivo,
        documento_id: "",
        producto_codigo: inv.codigo || "",
        producto_nombre: inv.nombre || "",
        precio_unitario: unitCost,
        precio_total: Math.abs(delta) * unitCost,
        autorizado_por: autorizadoPor,
        motivo,
        notas: String(body?.notas || "").trim(),
        ...scope,
      }
    });

    return Response.json({
      success: true, duplicate: movement.duplicate === true, consecutivo,
      stock_anterior: Number(movement.transaction?.nuevo_stock) - delta,
      nuevo_stock: Number(movement.transaction?.nuevo_stock),
      transaccion_id: movement.transaction?.id
    });
  } catch (error: any) {
    console.error("aplicarAjusteInventario:", error);
    const code = String(error?.code || "");
    if (["INSUFFICIENT_STOCK", "STOCK_CONCURRENCY_CONFLICT", "STOCK_BUSY", "STOCK_RECONCILIATION_REQUIRED", "INVALID_STOCK_STATE"].includes(code)) {
      return Response.json({ error: error.message || "No fue posible aplicar el ajuste.", code }, { status: 409 });
    }
    return Response.json({ error: "No fue posible aplicar el ajuste de inventario.", code: code || "ADJUSTMENT_FAILED" }, { status: 500 });
  }
});
