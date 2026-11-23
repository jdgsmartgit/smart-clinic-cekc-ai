import { createClientFromRequest } from "npm:@base44/sdk@0.8.23";
import { applyInventoryMovement } from "../../shared/inventoryMovementEngine.ts";

const ADMIN_ROLES = new Set(["superadmin", "admin_tenant", "admin_empresa", "admin_sede"]);
const SALE_PERMISSIONS = new Set(["ventas:crear", "ventas:editar", "inventarios:editar"]);
const PURCHASE_PERMISSIONS = new Set(["compras:devoluciones", "compras:editar", "inventarios:editar"]);

function canAccess(membership: any, scope: any) {
  if (!membership || membership.tenant_id !== scope.tenant_id) return false;
  if (["superadmin", "admin_tenant"].includes(membership.rol)) return true;
  if (membership.empresa_id !== scope.empresa_id) return false;
  if (membership.rol === "admin_empresa") return true;
  return membership.sede_id === scope.sede_id;
}

async function getActorContext(db: any, user: any) {
  const memberships = await db.UsuarioTenant.filter({ user_id: user.id }, undefined, 100);
  const active = (memberships || []).filter((m: any) => m.activo !== false);
  if (active.length > 1) return { error: "Múltiples membresías activas; operación bloqueada.", status: 409 };
  const membership = active[0] || null;
  const platformAdmin = !membership && (memberships || []).length === 0 && user.role === "admin";
  if (!membership && !platformAdmin) return { error: "Se requiere una membresía activa.", status: 403 };
  return { membership, platformAdmin, actor: user.full_name || user.email || "Usuario autenticado" };
}

async function hasPermission(db: any, user: any, membership: any, scope: any, allowed: Set<string>) {
  if (ADMIN_ROLES.has(membership?.rol)) return true;
  const roleIds: string[] = [...new Set<string>((Array.isArray(user.assigned_roles) ? user.assigned_roles : []).filter((id: unknown): id is string => typeof id === "string" && !!id))];
  const rows = await Promise.all(roleIds.map((id: string) => db.Role.filter({ id }, undefined, 1)));
  const roles = rows.flat().filter((r: any) => r?.activo !== false &&
    (!r.tenant_id || r.tenant_id === scope.tenant_id) &&
    (!r.empresa_id || r.empresa_id === scope.empresa_id) &&
    (!r.sede_id || r.sede_id === scope.sede_id));
  const permissions = new Set(roles.flatMap((r: any) => Array.isArray(r.permissions) ? r.permissions : []));
  return [...allowed].some(p => permissions.has(p));
}

async function reconcilePurchaseReturnStatus(db: any, order: any, actor: string) {
  const orderLines = await db.LineaOrdenCompra.filter({ orden_compra_id: order.id }, undefined, 500);
  const returns = await db.Devolucion.filter({ orden_compra_id: order.id }, undefined, 500);
  const groups = await Promise.all(returns.filter((d: any) => d.estado !== "Cancelada").map((d: any) =>
    db.LineaDevolucion.filter({ devolucion_id: d.id }, undefined, 500)));
  const returned = new Map<string, number>();
  for (const group of groups) for (const line of group) {
    returned.set(String(line.linea_oc_id), (returned.get(String(line.linea_oc_id)) || 0) + Number(line.cantidad_devuelta || 0));
  }
  const allReceivedReturned = orderLines.every((line: any) =>
    (Number(line.cantidad_recibida) || 0) <= (returned.get(String(line.id)) || 0));
  const allReceiptComplete = orderLines.every((line: any) =>
    (Number(line.cantidad_recibida) || 0) >= (Number(line.cantidad_pedida) || 0));
  const anyReturned = [...returned.values()].some((qty: number) => qty > 0);
  const total = allReceivedReturned && allReceiptComplete;
  const estado = total ? "DEVOLUCION" : order.estado;
  const estadoDevolucion = total ? "TOTAL" : anyReturned ? "PARCIAL" : "NINGUNA";
  await db.OrdenCompra.update(order.id, { estado, estado_devolucion: estadoDevolucion, modificado_por: actor });
  return { estado, estado_devolucion: estadoDevolucion };
}

function validOperationId(value: any) {
  return typeof value === "string" && /^[a-zA-Z0-9-]{16,80}$/.test(value);
}

function fechaLocalEnZonaHoraria(instante: Date, zonaHoraria: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: zonaHoraria || "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instante);
  const get = (type: string) => parts.find((part) => part.type === type)?.value || "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function fechaHoraLocalEnZonaHoraria(instante: Date, zonaHoraria: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: zonaHoraria || "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(instante);
  const get = (type: string) => parts.find((part) => part.type === type)?.value || "";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}`;
}

Deno.serve(async (req: Request) => {
  try {
    if (req.method !== "POST") return Response.json({ error: "Método no permitido." }, { status: 405 });
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Autenticación requerida." }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "");
    const operationId = String(body?.operacion_id || "");
    if (!validOperationId(operationId)) return Response.json({ error: "Identificador de operación inválido." }, { status: 400 });

    const db = base44.asServiceRole.entities;
    const auth = await getActorContext(db, user);
    if (auth.error) {
      console.warn("DEVOLUCION_COMPRA_AUTH_REJECT", { stage: "actor_context", status: auth.status, reason: auth.error });
      return Response.json({ error: auth.error }, { status: auth.status });
    }
    const { membership, platformAdmin, actor } = auth;

    // ── Devoluciones a proveedor: se confirma y descuenta inventario al registrar ──
    if (action === "registrar_devolucion_compra") {
      const orderId = String(body?.orden_compra_id || "");
      const requested = body?.lineas;
      if (!orderId || !Array.isArray(requested) || requested.length === 0) {
        return Response.json({ error: "Orden de compra y líneas requeridas." }, { status: 400 });
      }
      const order = (await db.OrdenCompra.filter({ id: orderId }, undefined, 1))?.[0];
      if (!order) return Response.json({ error: "Orden de compra no encontrada." }, { status: 404 });
      const scope = { tenant_id: order.tenant_id || null, empresa_id: order.empresa_id || null, sede_id: order.sede_id || null };
      if (!scope.tenant_id || !scope.empresa_id || !scope.sede_id) return Response.json({ error: "La orden no tiene ámbito completo.", code: "SOURCE_SCOPE_INCOMPLETE" }, { status: 409 });
      if (!platformAdmin && !canAccess(membership, scope)) {
        console.warn("DEVOLUCION_COMPRA_AUTH_REJECT", { stage: "order_scope", code: "ORDER_SCOPE_FORBIDDEN", role: membership?.rol || null });
        return Response.json({ error: "Orden fuera del ámbito autorizado.", code: "ORDER_SCOPE_FORBIDDEN" }, { status: 403 });
      }
      if (!platformAdmin && !await hasPermission(db, user, membership, scope, PURCHASE_PERMISSIONS)) {
        console.warn("DEVOLUCION_COMPRA_AUTH_REJECT", { stage: "purchase_permission", code: "PURCHASE_PERMISSION_REQUIRED", role: membership?.rol || null });
        return Response.json({ error: "No tienes permiso para registrar devoluciones a proveedor.", code: "PURCHASE_PERMISSION_REQUIRED" }, { status: 403 });
      }
      if (!["RECIBIDA_PARCIAL", "RECIBIDA_TOTAL", "DEVOLUCION"].includes(order.estado)) {
        return Response.json({ error: "La orden no tiene recepción confirmada y no admite devolución.", code: "ORDER_NOT_RETURNABLE" }, { status: 409 });
      }

      const orderReturns = await db.Devolucion.filter({ orden_compra_id: order.id }, undefined, 500);
      const pendingOther = orderReturns.find((d: any) => d.estado === "Procesando" && d.referencia_operacion !== operationId);
      if (pendingOther) return Response.json({ error: "La orden tiene una devolución anterior parcialmente procesada; requiere conciliación antes de registrar otra.", code: "ORDER_RETURN_PENDING", devolucion_id: pendingOther.id, operacion_id: pendingOther.referencia_operacion || null }, { status: 409 });
      const prior = await db.Devolucion.filter({ referencia_operacion: operationId }, undefined, 1);
      if (prior?.length) {
        const txRows = await db.TransaccionInventario.filter({ documento_id: prior[0].id, tipo_movimiento: "Devolución de OC" }, undefined, 500);
        const tx = txRows.filter((row: any) => row.referencia_operacion === operationId || String(row.referencia_operacion || "").startsWith(`${operationId}:OC:`));
        const savedLines = await db.LineaDevolucion.filter({ devolucion_id: prior[0].id }, undefined, 500);
        const samePayload = prior[0].orden_compra_id === order.id &&
          savedLines.length === requested.length &&
          requested.every((item: any) => savedLines.some((line: any) =>
            line.linea_oc_id === String(item?.linea_oc_id || "") &&
            Number(line.cantidad_devuelta) === Number(item?.cantidad)
          ));
        const expectedMovements = new Set(savedLines.map((line: any) => String(line.linea_oc_id))).size;
        if (samePayload && tx.length === expectedMovements) {
          await db.Devolucion.update(prior[0].id, { estado: "Confirmada", modificado_por: actor });
          const reconciled = await reconcilePurchaseReturnStatus(db, order, actor);
          return Response.json({ success: true, duplicate: true, devolucion_id: prior[0].id, transacciones_creadas: tx.length, ...reconciled });
        }
        return Response.json({ error: "La operación ya existe con datos distintos o quedó parcialmente procesada; requiere conciliación.", code: "PARTIAL_RETURN_REQUIRES_REVIEW", operacion_id: operationId }, { status: 409 });
      }

      const orderLines = await db.LineaOrdenCompra.filter({ orden_compra_id: order.id }, undefined, 500);
      const previousReturns = orderReturns;
      const previousLineGroups = await Promise.all(previousReturns.filter((d: any) => d.estado !== "Cancelada").map((d: any) =>
        db.LineaDevolucion.filter({ devolucion_id: d.id }, undefined, 500)));
      const returnedByLine = new Map<string, number>();
      for (const group of previousLineGroups) for (const l of group) {
        returnedByLine.set(String(l.linea_oc_id), (returnedByLine.get(String(l.linea_oc_id)) || 0) + Number(l.cantidad_devuelta || 0));
      }
      const lineMap = new Map(orderLines.map((l: any) => [l.id, l]));
      const seen = new Set<string>();
      const prepared = [];
      for (const item of requested) {
        const lineId = String(item?.linea_oc_id || "");
        const qty = Number(item?.cantidad);
        if (!lineId || !Number.isFinite(qty) || qty <= 0 || seen.has(lineId)) return Response.json({ error: "Línea duplicada o cantidad de devolución inválida." }, { status: 400 });
        seen.add(lineId);
        const line: any = lineMap.get(lineId);
        if (!line) {
          console.warn("DEVOLUCION_COMPRA_AUTH_REJECT", { stage: "order_line_relation", code: "LINE_SCOPE_MISMATCH" });
          return Response.json({ error: "Una línea no pertenece a la orden de compra.", code: "LINE_SCOPE_MISMATCH" }, { status: 403 });
        }
        const received = Number(line.cantidad_recibida) || 0;
        const alreadyReturned = returnedByLine.get(lineId) || 0;
        const available = Math.max(0, received - alreadyReturned);
        if (qty > available) return Response.json({ error: `${line.producto_nombre}: disponibles para devolver ${available}; solicitadas ${qty}.`, code: "RETURN_EXCEEDS_RECEIVED" }, { status: 409 });
        const inv = (await db.Inventario.filter({ id: line.producto_id }, undefined, 1))?.[0];
        if (!inv || inv.tenant_id !== scope.tenant_id || inv.empresa_id !== scope.empresa_id || inv.sede_id !== scope.sede_id) {
          console.warn("DEVOLUCION_COMPRA_AUTH_REJECT", { stage: "inventory_scope", code: "INVENTORY_SCOPE_MISMATCH", role: membership?.rol || null });
          return Response.json({ error: `El producto ${line.producto_nombre} no pertenece al inventario de la sede de la orden.`, code: "INVENTORY_SCOPE_MISMATCH" }, { status: 403 });
        }
        const stock = Number(inv.stock_actual) || 0;
        if (stock < qty) return Response.json({ error: `Stock insuficiente de ${inv.nombre}. Disponible: ${stock}; solicitado: ${qty}.`, code: "INSUFFICIENT_STOCK" }, { status: 409 });
        const unitCost = Number(line.costo_unitario) || 0;
        prepared.push({ line, inv, qty, unitCost, note: String(item?.nota_linea || "") });
      }
      const total = prepared.reduce((sum: number, x: any) => sum + x.qty * x.unitCost, 0);
      const today = new Date().toISOString().slice(0, 10);
      const header = await db.Devolucion.create({
        numero: String(body?.numero || `DEV-${Date.now().toString().slice(-6)}`),
        orden_compra_id: order.id, orden_compra_numero: order.numero || "", fecha: today,
        fecha_devolucion: String(body?.fecha_devolucion || today), fecha_modificacion: today,
        nota_devolucion: String(body?.nota_devolucion || ""), total_devuelto: total,
        creado_por: actor, modificado_por: actor, devuelto_por: String(body?.devuelto_por || actor),
        estado_producto: body?.estado_producto || undefined,
        accion_requerida_id: String(body?.accion_requerida_id || ""),
        accion_requerida_nombre: String(body?.accion_requerida_nombre || ""),
        proveedor_nombre: order.proveedor_nombre || "",
        costo_devolucion: Math.max(0, Number(body?.costo_devolucion) || 0),
        costo_asumido_por: body?.costo_asumido_por || undefined,
        estado: "Procesando", referencia_operacion: operationId,
        tenant_id: scope.tenant_id, empresa_id: scope.empresa_id, sede_id: scope.sede_id
      });
      let created = 0;
      try {
        for (const item of prepared) {
          const movementRef = `${operationId}:OC:${item.line.id}:${item.inv.id}`;
          const movement = await applyInventoryMovement(db, {
            inventoryId: item.inv.id,
            delta: -item.qty,
            operationRef: movementRef,
            actor,
            transaction: {
              fecha: new Date().toISOString(), tipo_movimiento: "Devolución de OC",
              documento: header.numero, documento_id: header.id,
              producto_codigo: item.inv.codigo || "", producto_nombre: item.inv.nombre || "",
              precio_unitario: item.unitCost, precio_total: item.qty * item.unitCost,
              motor_inventario: "IME_V1",
              tenant_id: scope.tenant_id, empresa_id: scope.empresa_id, sede_id: scope.sede_id
            }
          });
          await db.LineaDevolucion.create({
            devolucion_id: header.id, linea_oc_id: item.line.id, producto_id: item.inv.id,
            producto_nombre: item.inv.nombre || item.line.producto_nombre, cantidad_devuelta: item.qty,
            costo_unitario: item.unitCost, subtotal: item.qty * item.unitCost, nota_linea: item.note,
            tenant_id: scope.tenant_id, empresa_id: scope.empresa_id, sede_id: scope.sede_id
          });
          if (!movement.duplicate) created++;
        }
      } catch (error) {
        console.error("Devolución de compra parcial:", { returnId: header.id, operationId, created, error });
        return Response.json({ error: "La devolución se procesó parcialmente y requiere conciliación. No generes otra operación.", code: "PARTIAL_RETURN_REQUIRES_REVIEW", operacion_id: operationId, transacciones_creadas: created }, { status: 500 });
      }

      await db.Devolucion.update(header.id, { estado: "Confirmada", modificado_por: actor, fecha_modificacion: today });
      const cumulative = new Map(returnedByLine);
      for (const item of prepared) cumulative.set(item.line.id, (cumulative.get(item.line.id) || 0) + item.qty);
      const allReceivedReturned = orderLines.every((l: any) => (Number(l.cantidad_recibida) || 0) <= (cumulative.get(l.id) || 0));
      const anyReturned = [...cumulative.values()].some((n: number) => n > 0);
      const allReceiptComplete = orderLines.every((l: any) => (Number(l.cantidad_recibida) || 0) >= (Number(l.cantidad_pedida) || 0));
      const totalReturn = allReceivedReturned && allReceiptComplete;
      await db.OrdenCompra.update(order.id, {
        estado: totalReturn ? "DEVOLUCION" : order.estado,
        estado_devolucion: totalReturn ? "TOTAL" : anyReturned ? "PARCIAL" : "NINGUNA",
        modificado_por: actor
      });
      return Response.json({ success: true, devolucion_id: header.id, estado: header.estado, transacciones_creadas: created, total_devuelto: total });
    }

    // ── Devoluciones de cliente: borrador, confirmación financiera y recepción física ──
    if (["crear_devolucion_venta", "confirmar_devolucion_venta", "recibir_devolucion_venta", "cancelar_devolucion_venta"].includes(action)) {
      const returnId = String(body?.devolucion_venta_id || "");
      let dev: any = null;
      if (action === "crear_devolucion_venta") {
        const facturaId = String(body?.factura_id || "");
        const requested = body?.lineas;
        if (!facturaId || !Array.isArray(requested) || requested.length === 0) return Response.json({ error: "Factura y líneas de devolución requeridas." }, { status: 400 });
        const factura = (await db.Factura.filter({ id: facturaId }, undefined, 1))?.[0];
        if (!factura) return Response.json({ error: "Factura de origen no encontrada." }, { status: 404 });
        const scope = { tenant_id: factura.tenant_id || null, empresa_id: factura.empresa_id || null, sede_id: factura.sede_id || null };
        if (!scope.tenant_id || !scope.empresa_id || !scope.sede_id) return Response.json({ error: "La factura de origen no tiene ámbito completo.", code: "SOURCE_SCOPE_INCOMPLETE" }, { status: 409 });
        if (!platformAdmin && !canAccess(membership, scope)) return Response.json({ error: "Factura fuera del ámbito autorizado." }, { status: 403 });
        if (!platformAdmin && !await hasPermission(db, user, membership, scope, SALE_PERMISSIONS)) return Response.json({ error: "No tienes permiso para crear devoluciones de venta." }, { status: 403 });
        if (factura.estado_factura !== "Facturada" || factura.archivada) return Response.json({ error: "La factura debe estar facturada y activa.", code: "INVOICE_NOT_RETURNABLE" }, { status: 409 });
        const order = (await db.OrdenVenta.filter({ id: factura.orden_id }, undefined, 1))?.[0];
        if (!order) return Response.json({ error: "Orden de venta de origen no encontrada.", code: "SOURCE_ORDER_NOT_FOUND" }, { status: 404 });
        if (order.tenant_id !== scope.tenant_id || order.empresa_id !== scope.empresa_id || order.sede_id !== scope.sede_id) return Response.json({ error: "Factura u orden sin ámbito consistente.", code: "SOURCE_SCOPE_MISMATCH" }, { status: 409 });
        if (order.estado !== "Completada") return Response.json({ error: "La orden de venta no está completada.", code: "ORDER_NOT_COMPLETED" }, { status: 409 });
        const duplicate = await db.DevolucionVenta.filter({ operacion_creacion_id: operationId }, undefined, 1);
        if (duplicate?.length) {
          const existingLines = await db.LineaDevolucionVenta.filter({ devolucion_venta_id: duplicate[0].id }, undefined, 500);
          const samePayload = duplicate[0].factura_id === factura.id &&
            existingLines.length === requested.length &&
            requested.every((item: any) => existingLines.some((line: any) =>
              line.linea_orden_id === String(item?.linea_orden_id || "") &&
              Number(line.cantidad) === Number(item?.cantidad)
            ));
          if (samePayload) return Response.json({ success: true, duplicate: true, devolucion_id: duplicate[0].id });
          return Response.json({ error: "El identificador de operación ya existe con otros datos o el borrador quedó incompleto.", code: "PARTIAL_RETURN_DRAFT" }, { status: 409 });
        }

        const originalLines = await db.LineaOrden.filter({ orden_id: order.id }, undefined, 500);
        const lineMap = new Map(originalLines.map((l: any) => [l.id, l]));
        const oldReturns = await db.DevolucionVenta.filter({ factura_id: factura.id }, undefined, 500);
        const oldLineGroups = await Promise.all(oldReturns.filter((d: any) => d.estado !== "Cancelada").map((d: any) => db.LineaDevolucionVenta.filter({ devolucion_venta_id: d.id }, undefined, 500)));
        const returned = new Map<string, number>();
        for (const group of oldLineGroups) for (const l of group) returned.set(String(l.linea_orden_id), (returned.get(String(l.linea_orden_id)) || 0) + Number(l.cantidad || 0));
        const seen = new Set<string>();
        const prepared = [];
        for (const item of requested) {
          const lineId = String(item?.linea_orden_id || "");
          const qty = Number(item?.cantidad);
          if (!lineId || !Number.isFinite(qty) || qty <= 0 || seen.has(lineId)) return Response.json({ error: "Línea duplicada o cantidad inválida." }, { status: 400 });
          seen.add(lineId);
          const line: any = lineMap.get(lineId);
          if (!line) return Response.json({ error: "Una línea no pertenece a la orden de la factura.", code: "LINE_SCOPE_MISMATCH" }, { status: 403 });
          const available = Math.max(0, (Number(line.cantidad) || 0) - (returned.get(lineId) || 0));
          if (qty > available) return Response.json({ error: `${line.nombre}: cantidad disponible para devolver ${available}; solicitada ${qty}.`, code: "RETURN_EXCEEDS_SOLD" }, { status: 409 });
          const inventoryId = line.tipo === "Producto" ? String(line.producto_id || "").replace(/^inv_/, "") : "";
          let inv = null;
          if (line.tipo === "Producto") {
            if (inventoryId) inv = (await db.Inventario.filter({ id: inventoryId }, undefined, 1))?.[0] || null;
            if (!inv && line.codigo) {
              const candidates = await db.Inventario.filter({ codigo: line.codigo, tenant_id: scope.tenant_id, empresa_id: scope.empresa_id, sede_id: scope.sede_id }, undefined, 5);
              if (candidates.length > 1) return Response.json({ error: `Hay productos duplicados para ${line.nombre} en inventario.`, code: "AMBIGUOUS_INVENTORY_ITEM" }, { status: 409 });
              inv = candidates[0] || null;
            }
            if (!inv || inv.tenant_id !== scope.tenant_id || inv.empresa_id !== scope.empresa_id || inv.sede_id !== scope.sede_id) return Response.json({ error: `No se encontró el producto vendido ${line.nombre} en la sede de origen.`, code: "INVENTORY_SCOPE_MISMATCH" }, { status: 409 });
          }
          const unitPrice = Number(line.precio) || 0;
          const condition = item?.condicion_reingreso === "No apto" ? "No apto" : "Apto";
          prepared.push({ line, qty, inv, unitPrice, subtotal: unitPrice * qty, condition });
        }
        const lineTotal = prepared.reduce((sum: number, x: any) => sum + x.subtotal, 0);
        const refundAmount = Number(body?.monto_reembolso);
        if (!Number.isFinite(refundAmount) || refundAmount < 0 || refundAmount > lineTotal) return Response.json({ error: "El monto de reembolso debe ser válido y no superar el valor de los artículos seleccionados." }, { status: 400 });
        const priorRefundTotal = oldReturns.filter((d: any) => d.estado !== "Cancelada").reduce((sum: number, d: any) => sum + (Number(d.monto_reembolso) || 0), 0);
        if (refundAmount + priorRefundTotal > Number(factura.total || 0)) return Response.json({ error: "El reembolso acumulado superaría el total de la factura.", code: "REFUND_EXCEEDS_INVOICE_TOTAL" }, { status: 409 });
        const types = [...new Set(prepared.map((x: any) => x.line.tipo))];
        const type = types.includes("Producto") && types.length > 1 ? "Mixto" : types[0] === "Producto" ? "Producto" : "Servicio";
        const today = new Date().toISOString().slice(0, 10);
        dev = await db.DevolucionVenta.create({
          numero: String(body?.numero || `DEV-${Date.now().toString().slice(-6)}`),
          factura_id: factura.id, factura_numero: factura.numero || "", orden_id: order.id,
          cliente_nombre: factura.cliente_nombre || "", fecha: today, estado: "Borrador", tipo: type,
          monto_reembolso: refundAmount, metodo_reembolso_id: String(body?.metodo_reembolso_id || ""),
          metodo_reembolso_nombre: String(body?.metodo_reembolso_nombre || ""),
          motivo: String(body?.motivo || ""), notas: String(body?.notas || ""),
          tenant_id: scope.tenant_id, empresa_id: scope.empresa_id, sede_id: scope.sede_id,
          operacion_creacion_id: operationId
        });
        for (const item of prepared) {
          await db.LineaDevolucionVenta.create({
            devolucion_venta_id: dev.id, linea_orden_id: item.line.id, nombre: item.line.nombre,
            tipo: item.line.tipo, codigo: item.line.codigo || "", precio_unitario: item.unitPrice,
            cantidad: item.qty, subtotal: item.subtotal, inventario_id: item.inv?.id || "",
            condicion_reingreso: item.condition,
            tenant_id: scope.tenant_id, empresa_id: scope.empresa_id, sede_id: scope.sede_id
          });
        }
        return Response.json({ success: true, devolucion_id: dev.id, estado: "Borrador" });
      }

      dev = (await db.DevolucionVenta.filter({ id: returnId }, undefined, 1))?.[0];
      if (!dev) return Response.json({ error: "Devolución de venta no encontrada." }, { status: 404 });
      const sourceInvoice = (await db.Factura.filter({ id: dev.factura_id }, undefined, 1))?.[0];
      if (!sourceInvoice) return Response.json({ error: "Factura de origen no encontrada.", code: "SOURCE_INVOICE_NOT_FOUND" }, { status: 404 });
      const scope = { tenant_id: sourceInvoice.tenant_id || null, empresa_id: sourceInvoice.empresa_id || null, sede_id: sourceInvoice.sede_id || null };
      if (!scope.tenant_id || !scope.empresa_id || !scope.sede_id) return Response.json({ error: "La factura de origen no tiene ámbito completo.", code: "RETURN_SCOPE_INCOMPLETE" }, { status: 409 });
      if ((dev.tenant_id && dev.tenant_id !== scope.tenant_id) || (dev.empresa_id && dev.empresa_id !== scope.empresa_id) || (dev.sede_id && dev.sede_id !== scope.sede_id)) {
        return Response.json({ error: "La devolución contiene un ámbito distinto al de su factura de origen.", code: "RETURN_SCOPE_MISMATCH" }, { status: 409 });
      }
      if (!platformAdmin && !canAccess(membership, scope)) return Response.json({ error: "Devolución fuera del ámbito autorizado." }, { status: 403 });
      if (!platformAdmin && !await hasPermission(db, user, membership, scope, SALE_PERMISSIONS)) return Response.json({ error: "No tienes permiso para gestionar devoluciones de venta." }, { status: 403 });
      if (!dev.tenant_id || !dev.empresa_id || !dev.sede_id) {
        await db.DevolucionVenta.update(dev.id, { tenant_id: scope.tenant_id, empresa_id: scope.empresa_id, sede_id: scope.sede_id });
        dev = { ...dev, tenant_id: scope.tenant_id, empresa_id: scope.empresa_id, sede_id: scope.sede_id };
      }

      if (action === "cancelar_devolucion_venta") {
        if (dev.estado !== "Borrador") return Response.json({ error: "Solo se pueden cancelar devoluciones en borrador.", code: "RETURN_NOT_DRAFT" }, { status: 409 });
        await db.DevolucionVenta.update(dev.id, { estado: "Cancelada" });
        return Response.json({ success: true, estado: "Cancelada" });
      }

      if (action === "confirmar_devolucion_venta") {
        if (dev.estado === "Confirmado" || dev.estado === "Devuelto") {
          if (dev.operacion_confirmacion_id === operationId) return Response.json({ success: true, duplicate: true, estado: dev.estado, gasto_id: dev.gasto_id || null });
          return Response.json({ error: "La devolución ya fue confirmada.", code: "RETURN_ALREADY_CONFIRMED" }, { status: 409 });
        }
        if (dev.estado !== "Borrador") return Response.json({ error: "La devolución no está en borrador.", code: "RETURN_NOT_DRAFT" }, { status: 409 });
        if (dev.operacion_confirmacion_pendiente_id && dev.operacion_confirmacion_pendiente_id !== operationId) return Response.json({ error: "Existe una confirmación pendiente de conciliación.", code: "PENDING_CONFIRMATION", operacion_id: dev.operacion_confirmacion_pendiente_id }, { status: 409 });
        const factura = (await db.Factura.filter({ id: dev.factura_id }, undefined, 1))?.[0];
        if (!factura || factura.tenant_id !== scope.tenant_id || factura.empresa_id !== scope.empresa_id || factura.sede_id !== scope.sede_id) return Response.json({ error: "La factura de origen no coincide con el ámbito de la devolución." }, { status: 409 });
        const metodo = dev.metodo_reembolso_id ? (await db.MetodoPago.filter({ id: dev.metodo_reembolso_id }, undefined, 1))?.[0] : null;
        if (!metodo || metodo.activo === false || (metodo.tenant_id && metodo.tenant_id !== scope.tenant_id) || (metodo.empresa_id && metodo.empresa_id !== scope.empresa_id) || (metodo.sede_id && metodo.sede_id !== scope.sede_id)) {
          return Response.json({ error: "El método de reembolso no existe, está inactivo o pertenece a otro ámbito.", code: "INVALID_REFUND_METHOD" }, { status: 409 });
        }
        const currentLines = await db.LineaDevolucionVenta.filter({ devolucion_venta_id: dev.id }, undefined, 500);
        const originalLines = await db.LineaOrden.filter({ orden_id: dev.orden_id }, undefined, 500);
        const originalById = new Map(originalLines.map((l: any) => [l.id, l]));
        const allReturns = await db.DevolucionVenta.filter({ factura_id: factura.id }, undefined, 500);
        const otherReturns = allReturns.filter((d: any) => d.id !== dev.id && d.estado !== "Cancelada");
        const otherLineGroups = await Promise.all(otherReturns.map((d: any) => db.LineaDevolucionVenta.filter({ devolucion_venta_id: d.id }, undefined, 500)));
        const alreadyReturned = new Map<string, number>();
        for (const group of otherLineGroups) for (const line of group) {
          alreadyReturned.set(String(line.linea_orden_id), (alreadyReturned.get(String(line.linea_orden_id)) || 0) + Number(line.cantidad || 0));
        }
        for (const line of currentLines) {
          const original: any = originalById.get(String(line.linea_orden_id));
          if (!original) return Response.json({ error: "Una línea de devolución ya no coincide con la orden de venta original.", code: "RETURN_LINE_SOURCE_MISMATCH" }, { status: 409 });
          const available = Math.max(0, Number(original.cantidad || 0) - (alreadyReturned.get(String(line.linea_orden_id)) || 0));
          if (Number(line.cantidad || 0) > available) return Response.json({ error: `${line.nombre}: la cantidad a devolver excede el saldo disponible de ${available}.`, code: "RETURN_EXCEEDS_SOLD" }, { status: 409 });
        }
        const cumulativeAmount = otherReturns.reduce((sum: number, d: any) => sum + (Number(d.monto_reembolso) || 0), Number(dev.monto_reembolso) || 0);
        if (cumulativeAmount > Number(factura.total || 0)) return Response.json({ error: "El reembolso acumulado superaría el total de la factura.", code: "REFUND_EXCEEDS_INVOICE_TOTAL" }, { status: 409 });
        await db.DevolucionVenta.update(dev.id, { operacion_confirmacion_pendiente_id: operationId });
        let gasto = null;
        // La fecha contable debe corresponder al día local de la sede,
        // nunca al día UTC (que puede ser el siguiente después de las 19:00 en Bogotá).
        const regionalConfigs = await db.ConfiguracionRegional.filter({
          tenant_id: scope.tenant_id,
          empresa_id: scope.empresa_id,
          sede_id: scope.sede_id,
        }, undefined, 5);
        const zonaHoraria = regionalConfigs.find((config: any) => config.zona_horaria)?.zona_horaria || "America/Bogota";
        const fechaContable = fechaLocalEnZonaHoraria(new Date(), zonaHoraria);
        const fechaHoraContable = fechaHoraLocalEnZonaHoraria(new Date(), zonaHoraria);
        const priorExpense = await db.Gasto.filter({ devolucion_venta_id: dev.id, categoria: "Devolución" }, undefined, 5);
        if (priorExpense.length > 1) return Response.json({ error: "Hay gastos duplicados asociados a esta devolución; requiere conciliación.", code: "DUPLICATE_REFUND_EXPENSE" }, { status: 409 });
        gasto = priorExpense[0] || null;
        if (!gasto) {
          const rawType = String(metodo.tipo || metodo.nombre || "").toLowerCase();
          const paymentType = rawType.includes("efectivo") ? "Efectivo"
            : rawType.includes("transferencia") || rawType.includes("nequi") || rawType.includes("daviplata") ? "Transferencia"
            : rawType.includes("tarjeta") ? "Tarjeta" : rawType.includes("cheque") ? "Cheque" : "Otro";
          gasto = await db.Gasto.create({
            numero: `GDV-${dev.numero}`, fecha: fechaContable, categoria: "Devolución",
            descripcion: `Reembolso devolución ${dev.numero} - ${dev.cliente_nombre || ""} (Factura ${dev.factura_numero || ""})`,
            valor: Number(dev.monto_reembolso) || 0, metodo_pago: paymentType, estado: "Pagado",
            origen: "Manual", devolucion_venta_id: dev.id, creado_por: actor,
            tenant_id: scope.tenant_id, empresa_id: scope.empresa_id, sede_id: scope.sede_id
          });
        }
        const invoiceReturns = await db.DevolucionVenta.filter({ factura_id: factura.id }, undefined, 500);
        const cumulativeRefund = invoiceReturns.filter((d: any) => d.id !== dev.id && d.estado !== "Cancelada")
          .reduce((sum: number, d: any) => sum + (Number(d.monto_reembolso) || 0), Number(dev.monto_reembolso) || 0);
        const fullRefund = cumulativeRefund >= Number(factura.total || 0);
        // El saldo facturado debe reflejar lo efectivamente pagado menos lo reembolsado.
        const invoicePayments = await db.TransaccionPago.filter({ factura_id: factura.id }, undefined, 500);
        const totalPaid = invoicePayments.reduce((sum: number, p: any) => sum + (Number(p.monto) || 0), 0);
        const netoPagado = Math.max(0, totalPaid - cumulativeRefund);
        const saldoFactura = Math.max(0, Math.min(Number(factura.total || 0), Number(factura.total || 0) - netoPagado));
        await db.Factura.update(factura.id, {
          saldo: saldoFactura,
          estado_factura: fullRefund ? "Reembolsada" : "Facturada",
          estado_pago: fullRefund ? "Reembolsada Total" : cumulativeRefund > 0 ? "Reembolsada Parcial" : factura.estado_pago,
          modificado_por: actor,
          fecha_modificacion: fechaHoraContable
        });
        const productLines = await db.LineaDevolucionVenta.filter({ devolucion_venta_id: dev.id }, undefined, 500);
        const hasProducts = productLines.some((l: any) => l.tipo === "Producto");
        const nextState = hasProducts ? "Confirmado" : "Devuelto";
        await db.DevolucionVenta.update(dev.id, {
          estado: nextState, gasto_id: gasto.id, operacion_confirmacion_id: operationId,
          operacion_confirmacion_pendiente_id: null
        });
        return Response.json({ success: true, estado: nextState, gasto_id: gasto.id });
      }

      if (action === "recibir_devolucion_venta") {
        if (dev.estado === "Devuelto" && dev.operacion_recepcion_id === operationId) return Response.json({ success: true, duplicate: true, estado: "Devuelto", transacciones_creadas: 0 });
        if (dev.estado !== "Confirmado") return Response.json({ error: "Solo se pueden recibir productos de una devolución confirmada.", code: "RETURN_NOT_CONFIRMED" }, { status: 409 });
        if (dev.operacion_recepcion_pendiente_id && dev.operacion_recepcion_pendiente_id !== operationId) return Response.json({ error: "Existe una recepción pendiente de conciliación.", code: "PENDING_RETURN_RECEIPT", operacion_id: dev.operacion_recepcion_pendiente_id }, { status: 409 });
        const lines = await db.LineaDevolucionVenta.filter({ devolucion_venta_id: dev.id }, undefined, 500);
        const products = lines.filter((l: any) => l.tipo === "Producto");
        if (!products.length) return Response.json({ error: "La devolución no contiene productos." }, { status: 400 });
        const stockableProducts = products.filter((l: any) => l.condicion_reingreso !== "No apto");
        if (!stockableProducts.length) {
          await db.DevolucionVenta.update(dev.id, { estado: "Devuelto", operacion_recepcion_id: operationId });
          return Response.json({ success: true, estado: "Devuelto", transacciones_creadas: 0, no_reingresados: products.length });
        }
        const existingRows = await db.TransaccionInventario.filter({ documento_id: dev.id, tipo_movimiento: "Devolución de OV" }, undefined, 500);
        const existing = existingRows.filter((row: any) => row.referencia_operacion === operationId || String(row.referencia_operacion || "").startsWith(`${operationId}:OV:`));
        if (existing.length === stockableProducts.length) {
          await db.DevolucionVenta.update(dev.id, { estado: "Devuelto", operacion_recepcion_id: operationId, operacion_recepcion_pendiente_id: null });
          return Response.json({ success: true, duplicate: true, estado: "Devuelto", transacciones_creadas: existing.length });
        }
        // Las líneas ya registradas por IME son idempotentes; permitir reintentar
        // el mismo operationId para completar las líneas que aún no tienen movimiento.
        if (existing.length > 0 && existing.some((row: any) => !String(row.referencia_operacion || "").startsWith(`${operationId}:OV:`))) {
          return Response.json({ error: "Hay movimientos legados parciales que requieren conciliación.", code: "PARTIAL_RETURN_RECEIPT" }, { status: 409 });
        }
        if (dev.operacion_recepcion_pendiente_id && dev.operacion_recepcion_pendiente_id !== operationId) {
          return Response.json({ error: "Existe otra recepción iniciada que requiere conciliación del stock y del kardex.", code: "PENDING_RETURN_RECEIPT", operacion_id: dev.operacion_recepcion_pendiente_id }, { status: 409 });
        }
        const factura = (await db.Factura.filter({ id: dev.factura_id }, undefined, 1))?.[0];
        if (!factura || factura.tenant_id !== scope.tenant_id || factura.empresa_id !== scope.empresa_id || factura.sede_id !== scope.sede_id) return Response.json({ error: "Factura de origen fuera del ámbito." }, { status: 409 });
        const prepared = [];
        for (const line of stockableProducts) {
          const inv = (await db.Inventario.filter({ id: line.inventario_id }, undefined, 1))?.[0];
          if (!inv || inv.tenant_id !== scope.tenant_id || inv.empresa_id !== scope.empresa_id || inv.sede_id !== scope.sede_id) return Response.json({ error: `Producto de devolución fuera del ámbito: ${line.nombre}.`, code: "INVENTORY_SCOPE_MISMATCH" }, { status: 409 });
          const qty = Number(line.cantidad);
          if (!Number.isFinite(qty) || qty <= 0) return Response.json({ error: "Cantidad de recepción inválida." }, { status: 409 });
          prepared.push({ line, inv, qty });
        }
        await db.DevolucionVenta.update(dev.id, { operacion_recepcion_pendiente_id: operationId });
        let created = 0;
        try {
          for (const item of prepared) {
            const movementRef = `${operationId}:OV:${item.line.id}:${item.inv.id}`;
            const movement = await applyInventoryMovement(db, {
              inventoryId: item.inv.id,
              delta: item.qty,
              operationRef: movementRef,
              actor,
              transaction: {
                fecha: new Date().toISOString(), tipo_movimiento: "Devolución de OV",
                documento: dev.numero || "", documento_id: dev.id,
                producto_codigo: item.inv.codigo || "", producto_nombre: item.inv.nombre || "",
                precio_unitario: Number(item.line.precio_unitario) || 0,
                precio_total: Number(item.line.subtotal) || 0,
                motor_inventario: "IME_V1",
                tenant_id: scope.tenant_id, empresa_id: scope.empresa_id, sede_id: scope.sede_id
              }
            });
            if (!movement.duplicate) created++;
          }
        } catch (error) {
          console.error("Recepción parcial de devolución de venta:", { returnId: dev.id, operationId, created, error });
          return Response.json({ error: "La recepción quedó parcialmente procesada y requiere conciliación. Conserva el mismo identificador.", code: "PARTIAL_RETURN_RECEIPT", operacion_id: operationId, transacciones_creadas: created }, { status: 500 });
        }
        await db.DevolucionVenta.update(dev.id, { estado: "Devuelto", operacion_recepcion_id: operationId, operacion_recepcion_pendiente_id: null });
        return Response.json({ success: true, estado: "Devuelto", transacciones_creadas: created, no_reingresados: products.length - stockableProducts.length });
      }
    }

    return Response.json({ error: "Acción no reconocida." }, { status: 400 });
  } catch (error) {
    console.error("procesarDevolucionesInventario:", error);
    return Response.json({ error: "No fue posible procesar la devolución." }, { status: 500 });
  }
});