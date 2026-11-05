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
    const countId = String(body?.count_id || "");
    const lineIds = Array.isArray(body?.line_ids) ? [...new Set(body.line_ids.map((id: unknown) => String(id || "")).filter(Boolean))] : [];
    if (!countId || lineIds.length === 0 || lineIds.length > 500) {
      return Response.json({ error: "Conteo o líneas inválidas." }, { status: 400 });
    }

    const db = base44.asServiceRole.entities;
    const memberships = await db.UsuarioTenant.filter({ user_id: user.id }, undefined, 100);
    const activeMemberships = (memberships || []).filter((m: any) => m.activo !== false);
    if (activeMemberships.length > 1) {
      return Response.json({ error: "El usuario tiene varias membresías activas. Operación bloqueada.", code: "AMBIGUOUS_MEMBERSHIP" }, { status: 409 });
    }
    const membership = activeMemberships[0] || null;
    const platformAdmin = !membership && (memberships || []).length === 0 && user.role === "admin";
    if (!membership && !platformAdmin) {
      return Response.json({ error: "No existe una membresía activa.", code: "ACTIVE_MEMBERSHIP_REQUIRED" }, { status: 403 });
    }

    const count = (await db.InventoryCount.filter({ id: countId }, undefined, 1))?.[0];
    if (!count) return Response.json({ error: "Conteo no encontrado." }, { status: 404 });
    const scope = {
      tenant_id: count.tenant_id || null,
      empresa_id: count.empresa_id || null,
      sede_id: count.sede_id || null,
    };
    if (!scope.tenant_id || !scope.empresa_id || !scope.sede_id) {
      return Response.json({ error: "El conteo no tiene tenant, empresa y sede completos.", code: "INCOMPLETE_COUNT_SCOPE" }, { status: 409 });
    }
    if (!platformAdmin && !canAccess(membership, scope)) {
      return Response.json({ error: "Conteo fuera del ámbito autorizado.", code: "COUNT_SCOPE_FORBIDDEN" }, { status: 403 });
    }
    if (count.status !== "pendiente_ajuste") {
      return Response.json({ error: "El conteo no está en estado pendiente de ajuste.", code: "COUNT_NOT_READY" }, { status: 409 });
    }

    if (!platformAdmin && !ADMIN_ROLES.has(membership.rol)) {
      const roleIds = [...new Set(Array.isArray(user.assigned_roles) ? user.assigned_roles : [])].filter(Boolean);
      const roleRows = await Promise.all(roleIds.map((id: string) => db.Role.filter({ id }, undefined, 1)));
      const roles = roleRows.flat().filter((role: any) =>
        role?.activo !== false &&
        (!role.tenant_id || role.tenant_id === scope.tenant_id) &&
        (!role.empresa_id || role.empresa_id === scope.empresa_id) &&
        (!role.sede_id || role.sede_id === scope.sede_id)
      );
      const permissions = new Set(roles.flatMap((role: any) => Array.isArray(role.permissions) ? role.permissions : []));
      if (![...EDIT_PERMISSIONS].some(permission => permissions.has(permission))) {
        return Response.json({ error: "No tienes permiso para aplicar ajustes de inventario.", code: "PERMISSION_DENIED" }, { status: 403 });
      }
    }

    // Prevalidar todas las líneas y productos antes de iniciar escrituras.
    const prepared = [];
    for (const lineId of lineIds) {
      const line = (await db.InventoryCountLine.filter({ id: lineId }, undefined, 1))?.[0];
      if (!line || line.count_id !== countId) {
        return Response.json({ error: "Una línea no pertenece al conteo.", code: "COUNT_LINE_MISMATCH" }, { status: 403 });
      }
      if (line.tenant_id !== scope.tenant_id || line.empresa_id !== scope.empresa_id || line.sede_id !== scope.sede_id) {
        return Response.json({ error: "Una línea tiene un ámbito diferente al conteo.", code: "COUNT_LINE_SCOPE_MISMATCH" }, { status: 403 });
      }
      if (line.adjustment_applied) continue;
      if (!line.apply_adjustment || !line.adjustment_required) {
        return Response.json({ error: "Una línea seleccionada no está autorizada para ajuste.", code: "LINE_NOT_APPROVED" }, { status: 409 });
      }
      const diff = Number(line.final_difference);
      if (!Number.isFinite(diff)) {
        return Response.json({ error: "Diferencia final inválida.", code: "INVALID_FINAL_DIFFERENCE" }, { status: 400 });
      }
      if (diff === 0) continue;

      const inventory = (await db.Inventario.filter({ id: line.product_id }, undefined, 1))?.[0];
      if (!inventory || inventory.tenant_id !== scope.tenant_id ||
          inventory.empresa_id !== scope.empresa_id || inventory.sede_id !== scope.sede_id) {
        return Response.json({ error: "Producto fuera del ámbito del conteo.", code: "INVENTORY_SCOPE_MISMATCH" }, { status: 403 });
      }
      const currentStock = Number(inventory.stock_actual);
      if (!Number.isFinite(currentStock) || currentStock < 0) {
        return Response.json({ error: "El stock actual del producto es inválido.", code: "INVALID_CURRENT_STOCK" }, { status: 409 });
      }
      const targetStock = currentStock + diff;
      if (targetStock < 0) {
        return Response.json({ error: `El ajuste produciría stock negativo para ${inventory.nombre || line.product_nombre}.`, code: "NEGATIVE_STOCK" }, { status: 409 });
      }
      const stockVersion = Number(inventory.stock_version);
      if (!Number.isInteger(stockVersion) || stockVersion < 0) {
        return Response.json({ error: "La versión del inventario no está inicializada.", code: "INVALID_STOCK_STATE" }, { status: 409 });
      }
      prepared.push({ line, inventory, diff, currentStock, targetStock, stockVersion });
    }

    const actor = user.full_name || user.email || "Usuario autenticado";
    const now = new Date().toISOString();
    let adjusted = 0;
    let alreadyApplied = 0;

    for (const item of prepared) {
      const operationRef = `COUNTADJ:${countId}:${item.line.id}`;
      const existing = (await db.TransaccionInventario.filter({
        referencia_operacion: operationRef,
        tipo_movimiento: "Ajuste de Inventario"
      }, undefined, 2))?.[0];

      if (existing) {
        // Reintento seguro: no repetir el delta. Solo completar la marca si stock y transacción coinciden.
        const freshInventory = (await db.Inventario.filter({ id: item.inventory.id }, undefined, 1))?.[0];
        if (existing.motor_inventario !== "IME_V1" && Number(freshInventory?.stock_actual) !== Number(existing.nuevo_stock)) {
          return Response.json({
            error: "Se detectó una operación previa incompleta o un movimiento posterior. Requiere conciliación manual antes de continuar.",
            code: "PARTIAL_ADJUSTMENT_REQUIRES_RECONCILIATION",
            line_id: item.line.id,
            operation_ref: operationRef,
            adjusted,
            already_applied: alreadyApplied
          }, { status: 409 });
        }
        await db.InventoryCountLine.update(item.line.id, {
          adjustment_applied: true,
          apply_adjustment: true,
          adjustment_doc_id: existing.id,
          ...scope
        });
        alreadyApplied++;
        continue;
      }

      // final_difference se calculó contra system_quantity al iniciar el conteo.
      // No aplicar una diferencia obsoleta si el stock cambió antes de confirmar.
      if (item.currentStock !== Number(item.line.system_quantity)) {
        return Response.json({
          error: `El stock de ${item.inventory.nombre || item.line.product_nombre} cambió desde el inicio del conteo. Actualiza o reconcilia el conteo antes de aplicar.`,
          code: "COUNT_STOCK_CHANGED",
          line_id: item.line.id,
          stock_inicial_conteo: Number(item.line.system_quantity),
          stock_actual: item.currentStock
        }, { status: 409 });
      }

      const movement = await applyInventoryMovement(db, {
        inventoryId: item.inventory.id,
        delta: item.diff,
        operationRef,
        actor,
        expectedStockVersion: item.stockVersion,
        transaction: {
          fecha: now,
          tipo_movimiento: "Ajuste de Inventario",
          documento: count.consecutivo || countId,
          documento_id: countId,
          producto_codigo: item.inventory.codigo || item.line.product_codigo || "",
          producto_nombre: item.inventory.nombre || item.line.product_nombre || "",
          precio_unitario: 0,
          precio_total: 0,
          autorizado_por: actor,
          fecha_ajuste: now.slice(0, 10),
          motor_inventario: "IME_V1",
          ...scope
        }
      });

      if (movement.duplicate && movement.transaction?.motor_inventario !== "IME_V1") {
        const freshInventory = (await db.Inventario.filter({ id: item.inventory.id }, undefined, 1))?.[0];
        if (Number(freshInventory?.stock_actual) !== Number(movement.transaction?.nuevo_stock)) {
          return Response.json({
            error: "Existe un ajuste legado sin saldo verificable o con movimientos posteriores. Requiere conciliación manual.",
            code: "PARTIAL_ADJUSTMENT_REQUIRES_RECONCILIATION",
            line_id: item.line.id,
            operation_ref: operationRef,
            adjusted,
            already_applied: alreadyApplied
          }, { status: 409 });
        }
      }

      await db.InventoryCountLine.update(item.line.id, {
        adjustment_applied: true,
        apply_adjustment: true,
        adjustment_doc_id: movement.transaction?.id,
        ...scope
      });
      adjusted++;
    }

    return Response.json({ success: true, ajustados: adjusted, recuperados: alreadyApplied });
  } catch (error: any) {
    console.error("aplicarAjusteConteo:", error);
    const code = String(error?.code || "");
    if (["INSUFFICIENT_STOCK", "STOCK_CONCURRENCY_CONFLICT", "STOCK_BUSY", "STOCK_RECONCILIATION_REQUIRED", "INVALID_STOCK_STATE"].includes(code)) {
      return Response.json({ error: error.message || "No fue posible completar los ajustes.", code }, { status: 409 });
    }
    return Response.json({ error: "No fue posible completar los ajustes. Revisa el estado del conteo antes de reintentar.", code: code || "COUNT_ADJUSTMENT_FAILED" }, { status: 500 });
  }
});
