import { createClientFromRequest } from "npm:@base44/sdk@0.8.23";
import { applyInventoryMovement } from "../../shared/inventoryMovementEngine.ts";

const ADMIN_ROLES = new Set(["superadmin", "admin_tenant", "admin_empresa", "admin_sede"]);
const RECEIVE_PERMISSIONS = new Set(["compras:editar", "inventarios:editar"]);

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
    const ordenId = String(body?.orden_compra_id || "");
    const operationId = String(body?.operacion_id || "");
    const receipts = body?.recepciones;
    if (!ordenId || !/^[a-zA-Z0-9-]{16,80}$/.test(operationId) || !Array.isArray(receipts) || receipts.length === 0) {
      return Response.json({ error: "Orden, operación o líneas de recepción inválidas." }, { status: 400 });
    }

    const db = base44.asServiceRole.entities;
    const memberships = await db.UsuarioTenant.filter({ user_id: user.id }, undefined, 100);
    const active = (memberships || []).filter((m: any) => m.activo !== false);
    if (active.length > 1) return Response.json({ error: "Múltiples membresías activas; operación bloqueada.", code: "AMBIGUOUS_MEMBERSHIP" }, { status: 409 });
    const membership = active[0] || null;
    const platformAdmin = !membership && (memberships || []).length === 0 && user.role === "admin";
    if (!membership && !platformAdmin) return Response.json({ error: "Membresía activa requerida." }, { status: 403 });

    const order = (await db.OrdenCompra.filter({ id: ordenId }, undefined, 1))?.[0];
    if (!order) return Response.json({ error: "Orden de compra no encontrada." }, { status: 404 });
    const scope = { tenant_id: order.tenant_id || null, empresa_id: order.empresa_id || null, sede_id: order.sede_id || null };
    if (!scope.tenant_id || !scope.empresa_id || !scope.sede_id) {
      return Response.json({ error: "La orden no tiene ámbito completo.", code: "SOURCE_SCOPE_INCOMPLETE" }, { status: 409 });
    }
    if (!platformAdmin && !canAccess(membership, scope)) return Response.json({ error: "Orden fuera del ámbito autorizado." }, { status: 403 });

    if (!platformAdmin && !ADMIN_ROLES.has(membership.rol)) {
      const roleIds = [...new Set(Array.isArray(user.assigned_roles) ? user.assigned_roles : [])].filter(Boolean);
      const roleRows = await Promise.all(roleIds.map((id: string) => db.Role.filter({ id }, undefined, 1)));
      const roles = roleRows.flat().filter((r: any) =>
        r?.activo !== false && (!r.tenant_id || r.tenant_id === scope.tenant_id) &&
        (!r.empresa_id || r.empresa_id === scope.empresa_id) && (!r.sede_id || r.sede_id === scope.sede_id)
      );
      const permissions = new Set(roles.flatMap((r: any) => Array.isArray(r.permissions) ? r.permissions : []));
      if (![...RECEIVE_PERMISSIONS].some(p => permissions.has(p))) {
        return Response.json({ error: "No tienes permiso para recibir órdenes de compra." }, { status: 403 });
      }
    }

    if (order.operacion_recepcion_id === operationId && !order.operacion_recepcion_pendiente_id) {
      return Response.json({ success: true, duplicate: true, estado: order.estado, transacciones_creadas: 0, message: "Esta recepción ya fue finalizada." });
    }
    if (order.operacion_recepcion_pendiente_id && order.operacion_recepcion_pendiente_id !== operationId) {
      return Response.json({
        error: "La orden tiene una recepción pendiente. Reintenta con el mismo identificador de operación; no inicies otra recepción.",
        code: "RECEIPT_OPERATION_IN_PROGRESS",
        operacion_id_pendiente: order.operacion_recepcion_pendiente_id
      }, { status: 409 });
    }
    if (!["POR_RECIBIR", "RECIBIDA_PARCIAL"].includes(order.estado)) {
      return Response.json({ error: "La orden no está habilitada para recepción.", code: "ORDER_NOT_RECEIVABLE" }, { status: 409 });
    }

    const lines = await db.LineaOrdenCompra.filter({ orden_compra_id: order.id }, undefined, 500);
    const requested = new Map<string, number>();
    for (const receipt of receipts) {
      const lineId = String(receipt?.linea_id || "");
      const qty = Number(receipt?.cantidad);
      if (!lineId || !Number.isFinite(qty) || qty < 0 || requested.has(lineId)) {
        return Response.json({ error: "Cada línea debe tener un ID único y una cantidad no negativa." }, { status: 400 });
      }
      requested.set(lineId, qty);
    }
    const lineMap = new Map((lines || []).map((l: any) => [l.id, l]));
    for (const lineId of requested.keys()) {
      if (!lineMap.has(lineId)) return Response.json({ error: "Una línea no pertenece a esta orden.", code: "LINE_SCOPE_MISMATCH" }, { status: 403 });
    }

    // Detectar asientos del flujo legado (referencia padre sin granularidad por línea).
    // No reejecutarlos a través del motor porque el stock pudo haberse aplicado previamente.
    const legacyOperation = await db.TransaccionInventario.filter({
      documento_id: order.id, tipo_movimiento: "Orden de Compra", referencia_operacion: operationId
    }, undefined, 500);
    if ((legacyOperation || []).length > 0) {
      return Response.json({
        error: "Se detectó una recepción registrada con el formato anterior. Requiere conciliación antes de continuar.",
        code: "LEGACY_RECEIPT_REQUIRES_REVIEW", operacion_id: operationId,
        transacciones_registradas: legacyOperation.length
      }, { status: 409 });
    }

    const prepared = [];
    for (const line of lines || []) {
      const requestedQty = requested.get(line.id) || 0;
      const ordered = Number(line.cantidad_pedida) || 0;
      const received = Number(line.cantidad_recibida) || 0;
      const inv = (await db.Inventario.filter({ id: line.producto_id }, undefined, 1))?.[0];
      if (!inv) return Response.json({ error: `Producto no encontrado: ${line.producto_nombre}.`, code: "INVENTORY_NOT_FOUND" }, { status: 404 });
      if (inv.tenant_id !== scope.tenant_id || inv.empresa_id !== scope.empresa_id || inv.sede_id !== scope.sede_id) {
        return Response.json({ error: `Producto fuera del ámbito de la orden: ${line.producto_nombre}.`, code: "INVENTORY_SCOPE_MISMATCH" }, { status: 403 });
      }
      const operationRef = `${operationId}:PO:${line.id}:${inv.id}`;
      const priorRows = await db.TransaccionInventario.filter({
        referencia_operacion: operationRef, inventario_id: inv.id
      }, undefined, 2);
      const priorTransaction = (priorRows || [])[0] || null;
      if (requestedQty === 0 && !priorTransaction) continue;
      if (priorTransaction && requestedQty > 0 && Number(priorTransaction.cantidad) !== requestedQty) {
        return Response.json({
          error: "El mismo identificador de recepción ya fue utilizado con una cantidad diferente.",
          code: "OPERATION_PAYLOAD_MISMATCH", operacion_id: operationId
        }, { status: 409 });
      }
      // Si la pantalla se recargó durante una operación pendiente, el kardex
      // conserva la cantidad aplicada y permite reconciliar aunque el formulario envíe cero.
      const qty = priorTransaction ? Number(priorTransaction.cantidad) : requestedQty;
      const unitCost = priorTransaction
        ? Number(priorTransaction.precio_unitario)
        : Number(line.costo_unitario);
      if (!Number.isFinite(unitCost) || unitCost < 0) return Response.json({ error: "Costo unitario inválido." }, { status: 400 });
      const pending = Math.max(0, ordered - received);
      if (!priorTransaction && qty > pending) {
        return Response.json({ error: `${line.producto_nombre}: excede las ${pending} unidades pendientes.`, code: "RECEIPT_EXCEEDS_PENDING" }, { status: 409 });
      }
      const priorLineRows = await db.TransaccionInventario.filter({
        documento_id: order.id, tipo_movimiento: "Orden de Compra",
        linea_orden_compra_id: line.id
      }, undefined, 500);
      const priorMotorQty = (priorLineRows || []).reduce((sum: number, tx: any) => sum + Number(tx.cantidad || 0), 0);
      const legacyReceivedBase = line.cantidad_recibida_base_motor !== undefined && line.cantidad_recibida_base_motor !== null
        ? Number(line.cantidad_recibida_base_motor)
        : Math.max(0, received - priorMotorQty);
      prepared.push({ line, inv, qty, ordered, received, unitCost, operationRef, legacyReceivedBase });
    }
    if (prepared.length === 0) return Response.json({ error: "No hay cantidades mayores que cero para recibir." }, { status: 400 });

    const actor = user.full_name || user.email || "Usuario autenticado";
    const now = new Date().toISOString();
    if (!order.operacion_recepcion_pendiente_id) {
      await db.OrdenCompra.update(order.id, {
        operacion_recepcion_pendiente_id: operationId,
        modificado_por: actor
      });
    }
    const updatedLines = new Map();
    let created = 0;
    try {
      for (const item of prepared) {
        // Congelar el saldo recibido previo a la migración para conservar histórico legado.
        if (item.line.cantidad_recibida_base_motor === undefined || item.line.cantidad_recibida_base_motor === null) {
          await db.LineaOrdenCompra.update(item.line.id, {
            cantidad_recibida_base_motor: item.legacyReceivedBase,
            modificado_por: actor
          });
        }
        const movement = await applyInventoryMovement(db, {
          inventoryId: item.inv.id,
          delta: item.qty,
          operationRef: item.operationRef,
          actor,
          transaction: {
            fecha: now, tipo_movimiento: "Orden de Compra",
            documento: order.numero || "", documento_id: order.id,
            producto_codigo: item.inv.codigo || "",
            producto_nombre: item.inv.nombre || "",
            precio_unitario: item.unitCost,
            precio_total: item.qty * item.unitCost,
            tenant_id: scope.tenant_id, empresa_id: scope.empresa_id, sede_id: scope.sede_id,
            linea_orden_compra_id: item.line.id
          },
          // Recalcular el costo promedio con el saldo vigente dentro de cada intento CAS.
          inventoryPatch: (currentInventory: any, currentStock: number, nextStock: number) => {
            const currentAverage = Number(currentInventory.precio_compra) || 0;
            const weightedAverage = nextStock > 0
              ? (currentStock * currentAverage + item.qty * item.unitCost) / nextStock
              : item.unitCost;
            return { precio_compra: Math.round(weightedAverage) };
          }
        });
        if (!movement.duplicate) created++;

        // La cantidad recibida se deriva del kardex por línea para que el reintento
        // no incremente dos veces la línea si el movimiento ya quedó aplicado.
        const lineTransactions = await db.TransaccionInventario.filter({
          documento_id: order.id,
          tipo_movimiento: "Orden de Compra",
          linea_orden_compra_id: item.line.id
        }, undefined, 500);
        const motorReceived = (lineTransactions || []).reduce((sum: number, tx: any) => sum + Number(tx.cantidad || 0), 0);
        const totalReceived = item.legacyReceivedBase + motorReceived;
        const pending = Math.max(0, item.ordered - totalReceived);
        await db.LineaOrdenCompra.update(item.line.id, {
          cantidad_recibida: totalReceived,
          cantidad_pendiente: pending,
          modificado_por: actor
        });
        updatedLines.set(item.line.id, {
          ...item.line, cantidad_recibida: totalReceived, cantidad_pendiente: pending
        });
      }
    } catch (writeError) {
      console.error("Recepción parcial en OrdenCompra:", { ordenId, operationId, created, error: writeError });
      return Response.json({
        error: "La recepción quedó parcialmente procesada. No reintentes con una operación nueva; requiere conciliación del inventario.",
        code: "PARTIAL_RECEIPT_REQUIRES_REVIEW", operacion_id: operationId, transacciones_creadas: created
      }, { status: 500 });
    }

    const finalLines = (lines || []).map((l: any) => updatedLines.get(l.id) || l);
    const allReceived = finalLines.every((l: any) => Number(l.cantidad_recibida || 0) >= Number(l.cantidad_pedida || 0));
    const newStatus = allReceived ? "RECIBIDA_TOTAL" : "RECIBIDA_PARCIAL";
    const today = new Date().toISOString().slice(0, 10);
    await db.OrdenCompra.update(order.id, {
      estado: newStatus, fecha_recibo: today, modificado_por: actor, recibido_por: actor,
      operacion_recepcion_id: operationId,
      operacion_recepcion_pendiente_id: null
    });

    return Response.json({
      success: true, transacciones_creadas: created, estado: newStatus, fecha_recibo: today,
      lineas: finalLines.map((l: any) => ({
        id: l.id, cantidad_recibida: Number(l.cantidad_recibida) || 0,
        cantidad_pendiente: Number(l.cantidad_pendiente) || 0
      }))
    });
  } catch (error) {
    console.error("procesarRecepcionCompra:", error);
    return Response.json({ error: "No fue posible procesar la recepción de compra." }, { status: 500 });
  }
});
