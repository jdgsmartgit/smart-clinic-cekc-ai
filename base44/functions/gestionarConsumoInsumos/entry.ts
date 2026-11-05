import { createClientFromRequest } from "npm:@base44/sdk@0.8.23";
import { applyInventoryMovement } from "../../shared/inventoryMovementEngine.ts";

const ADMIN_ROLES = new Set(["superadmin", "admin_tenant", "admin_empresa", "admin_sede"]);
const PERMISSIONS = new Set(["inventarios:editar", "inventarios:ajuste", "tratamiento:sesion:crear", "tratamiento:sesion:editar", "tratamiento:sesion:eliminar"]);

function canAccess(m: any, s: any) {
  if (!m || m.tenant_id !== s.tenant_id) return false;
  if (["superadmin", "admin_tenant"].includes(m.rol)) return true;
  if (m.empresa_id !== s.empresa_id) return false;
  if (m.rol === "admin_empresa") return true;
  return m.sede_id === s.sede_id;
}
function validQty(v: unknown) { const n = Number(v); return Number.isFinite(n) && n > 0; }

Deno.serve(async (req: Request) => {
  try {
    if (req.method !== "POST") return Response.json({ error: "Método no permitido." }, { status: 405 });
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Autenticación requerida." }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "");
    const sessionId = String(body?.session_id || "");
    const requestId = String(body?.request_id || "");
    if (!["consume", "return_one", "return_session"].includes(action) || !sessionId || !requestId) {
      return Response.json({ error: "Acción, sesión o identificador de operación inválido." }, { status: 400 });
    }

    const db = base44.asServiceRole.entities;
    const memberships = await db.UsuarioTenant.filter({ user_id: user.id }, undefined, 100);
    const active = (memberships || []).filter((m: any) => m.activo !== false);
    if (active.length > 1) return Response.json({ error: "Múltiples membresías activas; operación bloqueada.", code: "AMBIGUOUS_MEMBERSHIP" }, { status: 409 });
    const membership = active[0] || null;
    const platformAdmin = !membership && (!memberships || memberships.length === 0) && user.role === "admin";
    if (!membership && !platformAdmin) return Response.json({ error: "Membresía activa requerida." }, { status: 403 });

    const session = (await db.SessionEvolution.filter({ id: sessionId }, undefined, 1))?.[0];
    if (!session) return Response.json({ error: "Sesión no encontrada." }, { status: 404 });
    const scope = { tenant_id: session.tenant_id || null, empresa_id: session.empresa_id || null, sede_id: session.sede_id || null };
    if (!scope.tenant_id || !scope.empresa_id || !scope.sede_id) return Response.json({ error: "La sesión no tiene tenant, empresa y sede completos.", code: "INCOMPLETE_SESSION_SCOPE" }, { status: 409 });
    if (!platformAdmin && !canAccess(membership, scope)) return Response.json({ error: "Sesión fuera del ámbito autorizado." }, { status: 403 });

    if (!platformAdmin && !ADMIN_ROLES.has(membership.rol)) {
      const roleIds = [...new Set(Array.isArray(user.assigned_roles) ? user.assigned_roles : [])].filter(Boolean);
      const rows = await Promise.all(roleIds.map((id: string) => db.Role.filter({ id }, undefined, 1)));
      const roles = rows.flat().filter((r: any) => r?.activo !== false && (!r.tenant_id || r.tenant_id === scope.tenant_id) && (!r.empresa_id || r.empresa_id === scope.empresa_id) && (!r.sede_id || r.sede_id === scope.sede_id));
      const permissions = new Set(roles.flatMap((r: any) => Array.isArray(r.permissions) ? r.permissions : []));
      if (![...PERMISSIONS].some(p => permissions.has(p))) return Response.json({ error: "Sin permiso para gestionar consumo de insumos.", code: "PERMISSION_DENIED" }, { status: 403 });
    }

    const actor = user.full_name || user.email || "Usuario autenticado";
    const now = new Date().toISOString();
    const today = now.slice(0, 10);
    const order = String(body?.orden_insumo || "");
    const recordBase = body?.record && typeof body.record === "object" ? body.record : {};
    const lineas = action === "consume" ? body?.lineas : [];
    if (action === "consume" && (!order || !Array.isArray(lineas) || !lineas.length || lineas.length > 100)) return Response.json({ error: "Orden o líneas inválidas." }, { status: 400 });

    if (action === "consume") {
      const prepared = [];
      const seen = new Set();
      for (let i = 0; i < lineas.length; i++) {
        const line = lineas[i] || {};
        const invId = String(line.inventario_id || "");
        const requested = Number(line.cantidad_solicitada ?? line.cantidad);
        if (!validQty(requested) || (invId && seen.has(invId))) return Response.json({ error: "Línea inválida o producto repetido; consolida cantidades por producto.", code: "INVALID_OR_DUPLICATE_LINE" }, { status: 400 });
        if (invId) seen.add(invId);
        const allowPartial = line.allow_partial === true;
        const inv = invId ? (await db.Inventario.filter({ id: invId }, undefined, 1))?.[0] : null;
        if (invId && (!inv || inv.tenant_id !== scope.tenant_id || inv.empresa_id !== scope.empresa_id || inv.sede_id !== scope.sede_id)) return Response.json({ error: "Producto fuera del ámbito de la sesión.", code: "INVENTORY_SCOPE_MISMATCH" }, { status: 403 });
        if (!inv && !allowPartial) return Response.json({ error: "Producto de inventario no encontrado.", code: "INVENTORY_NOT_FOUND" }, { status: 404 });
        const stock = inv ? Number(inv.stock_actual) : 0;
        if (!Number.isFinite(stock) || stock < 0) return Response.json({ error: "Stock actual inválido.", code: "INVALID_STOCK" }, { status: 409 });
        if (!allowPartial && requested > stock) return Response.json({ error: `Stock insuficiente para ${inv?.nombre || "el producto"}. Disponible: ${stock}.`, code: "INSUFFICIENT_STOCK" }, { status: 409 });
        const quantity = inv ? (allowPartial ? Math.min(requested, stock) : requested) : 0;
        prepared.push({ line, inv, requested, quantity, stock, next: stock - quantity, pending: !inv || quantity < requested });
      }

      const created = [];
      for (let i = 0; i < prepared.length; i++) {
        const item = prepared[i];
        const opRef = `INSUMO:CONSUME:${requestId}:${i}`;
        const existingRecord = (await db.InsumoConsumo.filter({ operacion_id: opRef }, undefined, 2))?.[0];
        if (existingRecord) { created.push(existingRecord); continue; }

        const price = item.inv ? (Number(item.inv.precio_compra) || 0) : 0;
        let appliedQuantity = item.quantity;
        let appliedPrice = price;
        let stockAtConsumption = item.stock;
        if (item.inv && item.quantity > 0) {
          const movement = await applyInventoryMovement(db, {
            inventoryId: item.inv.id,
            delta: -item.quantity,
            operationRef: opRef,
            actor,
            transaction: {
              fecha: now, tipo_movimiento: "Orden Insumo", documento: order,
              documento_id: session.id, producto_codigo: item.inv.codigo || "",
              producto_nombre: item.inv.nombre || "", precio_unitario: price,
              precio_total: item.quantity * price, modificado_por: actor,
              motor_inventario: "IME_V1", ...scope
            }
          });
          appliedQuantity = Number(movement.transaction?.cantidad ?? item.quantity);
          appliedPrice = Number(movement.transaction?.precio_unitario ?? price);
          stockAtConsumption = Number(movement.transaction?.nuevo_stock) + appliedQuantity;
          if (movement.duplicate && movement.transaction?.motor_inventario !== "IME_V1") {
            const fresh = (await db.Inventario.filter({ id: item.inv.id }, undefined, 1))?.[0];
            if (Number(fresh?.stock_actual) !== Number(movement.transaction?.nuevo_stock)) {
              return Response.json({ error: "Movimiento legado sin registro de consumo y con saldo posterior diferente; requiere conciliación manual.", code: "RECONCILIATION_REQUIRED", operation_ref: opRef }, { status: 409 });
            }
          }
        }
        const record = await db.InsumoConsumo.create({
          ...recordBase, operacion_id: opRef, orden_insumo: order, inventario_id: item.inv?.id || "",
          producto_nombre: item.inv?.nombre || String(item.line.producto_nombre || "Insumo sin correspondencia"),
          codigo: item.inv?.codigo || "", cantidad: appliedQuantity,
          unidad: item.inv?.unidad || "", costo_unitario: appliedPrice, costo_total: appliedQuantity * appliedPrice,
          stock_al_consumo: stockAtConsumption, pendiente_cantidad: item.requested > appliedQuantity,
          session_evolution_id: session.id, treatment_plan_id: session.treatment_plan_id || recordBase.treatment_plan_id || "",
          paciente_id: session.patient_id || recordBase.paciente_id || "",
          fecha: today, creado_por: actor, fecha_creacion: now, modificado_por: actor, fecha_modificacion: now,
          ...scope
        });
        created.push(record);
      }
      return Response.json({ success: true, creados: created.length, registros: created });
    }

    const records = action === "return_one"
      ? [((await db.InsumoConsumo.filter({ id: String(body?.insumo_id || "") }, undefined, 1)) || [])[0]].filter(Boolean)
      : await db.InsumoConsumo.filter({ session_evolution_id: session.id }, undefined, 500);
    if (action === "return_one" && !body?.insumo_id) return Response.json({ error: "Registro de consumo requerido." }, { status: 400 });
    const preparedReturns = [];
    for (const record of records) {
      if (record.session_evolution_id !== session.id ||
          (record.tenant_id && record.tenant_id !== scope.tenant_id) ||
          (record.empresa_id && record.empresa_id !== scope.empresa_id) ||
          (record.sede_id && record.sede_id !== scope.sede_id)) return Response.json({ error: "Registro de consumo fuera del ámbito de la sesión.", code: "CONSUMPTION_SCOPE_MISMATCH" }, { status: 403 });
      const qty = Number(record.cantidad) || 0;
      if (qty <= 0 || !record.inventario_id) { preparedReturns.push({ record, inv: null, qty: 0 }); continue; }
      const inv = (await db.Inventario.filter({ id: record.inventario_id }, undefined, 1))?.[0];
      if (!inv || inv.tenant_id !== scope.tenant_id || inv.empresa_id !== scope.empresa_id || inv.sede_id !== scope.sede_id) return Response.json({ error: "Inventario del consumo fuera del ámbito.", code: "INVENTORY_SCOPE_MISMATCH" }, { status: 403 });
      preparedReturns.push({ record, inv, qty });
    }
    let returned = 0;
    for (let i = 0; i < preparedReturns.length; i++) {
      const item = preparedReturns[i];
      const opRef = `INSUMO:RETURN:${item.record.id}`;
      if (item.inv && item.qty > 0) {
        const movement = await applyInventoryMovement(db, {
          inventoryId: item.inv.id,
          delta: item.qty,
          operationRef: opRef,
          actor,
          transaction: {
            fecha: now, tipo_movimiento: "Orden Insumo",
            documento: item.record.orden_insumo || "", documento_id: session.id,
            producto_codigo: item.inv.codigo || "", producto_nombre: item.inv.nombre || "",
            precio_unitario: Number(item.record.costo_unitario) || 0,
            precio_total: item.qty * (Number(item.record.costo_unitario) || 0),
            modificado_por: actor, motor_inventario: "IME_V1", ...scope
          }
        });
        if (movement.duplicate && movement.transaction?.motor_inventario !== "IME_V1") {
          const fresh = (await db.Inventario.filter({ id: item.inv.id }, undefined, 1))?.[0];
          if (Number(fresh?.stock_actual) !== Number(movement.transaction?.nuevo_stock)) {
            return Response.json({ error: "Devolución legada sin saldo verificable; requiere conciliación manual.", code: "RETURN_RECONCILIATION_REQUIRED", operation_ref: opRef }, { status: 409 });
          }
        }
      }
      if (item.record.id) await db.InsumoConsumo.delete(item.record.id);
      returned++;
    }
    return Response.json({ success: true, devueltos: returned });
  } catch (error) {
    console.error("gestionarConsumoInsumos:", error);
    return Response.json({ error: "No fue posible gestionar el consumo. Verifica el estado antes de reintentar." }, { status: 500 });
  }
});
