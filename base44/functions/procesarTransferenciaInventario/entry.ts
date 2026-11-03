import { createClientFromRequest } from "npm:@base44/sdk@0.8.23";

const ADMIN_ROLES = new Set(["superadmin", "admin_tenant", "admin_empresa", "admin_sede"]);
const TRANSFER_PERMISSION = "compras:transferencias";

function canAccessSede(membership: any, sede: any) {
  if (!membership || membership.tenant_id !== sede.tenant_id) return false;
  if (membership.rol === "superadmin" || membership.rol === "admin_tenant") return true;
  if (membership.empresa_id !== sede.empresa_id) return false;
  if (membership.rol === "admin_empresa") return true;
  return membership.sede_id === sede.id;
}

function validOperationId(value: unknown) {
  return typeof value === "string" && /^[a-zA-Z0-9-]{16,80}$/.test(value);
}

async function resolveDestinationInventory(db: any, source: any, tenantId: string, companyId: string, destinationSedeId: string, actor: string) {
  const key = source.codigo ? { codigo: source.codigo } : { nombre: source.nombre };
  const matches = await db.Inventario.filter({
    ...key, tenant_id: tenantId, empresa_id: companyId, sede_id: destinationSedeId
  }, undefined, 20);
  if (matches.length > 1) throw new Error(`Catálogo destino ambiguo para ${source.nombre}`);
  if (matches[0]) return matches[0];
  return await db.Inventario.create({
    nombre: source.nombre, codigo: source.codigo || "",
    descripcion: source.descripcion || "", marca: source.marca || "",
    categoria: source.categoria || "", foto_url: source.foto_url || "",
    fotos: Array.isArray(source.fotos) ? source.fotos : [],
    stock_actual: 0, stock_minimo: source.stock_minimo || 0,
    stock_maximo: source.stock_maximo || 0, precio_compra: source.precio_compra || 0,
    precio_venta: source.precio_venta || 0, unidad: source.unidad || "",
    paquete: source.paquete || "", inventariable: source.inventariable !== false,
    venta_publica: source.venta_publica === true, comision_venta: source.comision_venta === true,
    peso_neto: source.peso_neto || 0, largo: source.largo || 0,
    ancho: source.ancho || 0, alto: source.alto || 0,
    proveedor: source.proveedor || "", origen: "Transferencia",
    tenant_id: tenantId, empresa_id: companyId, sede_id: destinationSedeId,
    creado_por: actor, modificado_por: actor
  });
}

Deno.serve(async (req: Request) => {
  try {
    if (req.method !== "POST") return Response.json({ error: "Método no permitido." }, { status: 405 });
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Autenticación requerida." }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const transferId = String(body?.transferencia_id || "");
    const action = String(body?.accion || "");
    const operationId = String(body?.operacion_id || "");
    const receipts = body?.recepciones;
    if (!transferId || !["enviar", "recibir", "cancelar"].includes(action)) {
      return Response.json({ error: "Transferencia o acción inválida." }, { status: 400 });
    }
    if (action !== "cancelar" && !validOperationId(operationId)) {
      return Response.json({ error: "Identificador de operación inválido." }, { status: 400 });
    }

    const db = base44.asServiceRole.entities;
    const memberships = await db.UsuarioTenant.filter({ user_id: user.id }, undefined, 100);
    const active = (memberships || []).filter((m: any) => m.activo !== false);
    if (active.length > 1) return Response.json({ error: "Múltiples membresías activas; operación bloqueada.", code: "AMBIGUOUS_MEMBERSHIP" }, { status: 409 });
    const membership = active[0] || null;
    const platformAdmin = !membership && (memberships || []).length === 0 && user.role === "admin";
    if (!membership && !platformAdmin) return Response.json({ error: "Membresía activa requerida." }, { status: 403 });

    const transfer = (await db.Transferencia.filter({ id: transferId }, undefined, 1))?.[0];
    if (!transfer) return Response.json({ error: "Transferencia no encontrada." }, { status: 404 });
    const tenantId = transfer.tenant_id || null;
    const companyId = transfer.empresa_id || null;
    if (!tenantId || !companyId || !transfer.sede_origen_id || !transfer.sede_destino_id) {
      return Response.json({ error: "La transferencia no tiene tenant, empresa y sedes de origen/destino normalizadas.", code: "TRANSFER_SCOPE_INCOMPLETE" }, { status: 409 });
    }
    if (transfer.sede_origen_id === transfer.sede_destino_id) {
      return Response.json({ error: "La sede de origen y destino deben ser diferentes." }, { status: 400 });
    }

    const [origin, destination] = await Promise.all([
      db.Sede.filter({ id: transfer.sede_origen_id }, undefined, 1),
      db.Sede.filter({ id: transfer.sede_destino_id }, undefined, 1)
    ]);
    const originSede = origin?.[0];
    const destinationSede = destination?.[0];
    if (!originSede || !destinationSede ||
        originSede.tenant_id !== tenantId || destinationSede.tenant_id !== tenantId ||
        originSede.empresa_id !== companyId || destinationSede.empresa_id !== companyId ||
        originSede.estado === "Inactiva" || destinationSede.estado === "Inactiva") {
      return Response.json({ error: "Las sedes no pertenecen a la misma empresa/tenant o están inactivas.", code: "TRANSFER_SEDE_SCOPE_INVALID" }, { status: 409 });
    }

    const authorizedSede = action === "recibir" ? destinationSede : originSede;
    if (!platformAdmin && !canAccessSede(membership, authorizedSede)) {
      return Response.json({ error: "No tienes acceso a la sede requerida para esta operación." }, { status: 403 });
    }
    if (!platformAdmin && !ADMIN_ROLES.has(membership.rol)) {
      const roleIds = [...new Set(Array.isArray(user.assigned_roles) ? user.assigned_roles : [])].filter(Boolean);
      const roleRows = await Promise.all(roleIds.map((id: string) => db.Role.filter({ id }, undefined, 1)));
      const roles = roleRows.flat().filter((r: any) =>
        r?.activo !== false && (!r.tenant_id || r.tenant_id === tenantId) &&
        (!r.empresa_id || r.empresa_id === companyId) &&
        (!r.sede_id || r.sede_id === authorizedSede.id)
      );
      const permissions = new Set(roles.flatMap((r: any) => Array.isArray(r.permissions) ? r.permissions : []));
      if (!permissions.has(TRANSFER_PERMISSION)) {
        return Response.json({ error: "No tienes permiso para gestionar transferencias." }, { status: 403 });
      }
    }

    const lines = await db.LineaTransferencia.filter({ transferencia_id: transfer.id }, undefined, 500);
    if (!lines?.length) return Response.json({ error: "La transferencia no tiene líneas." }, { status: 409 });
    const actor = user.full_name || user.email || "Usuario autenticado";
    const now = new Date().toISOString();

    if (action === "cancelar") {
      if (transfer.estado !== "BORRADOR") return Response.json({ error: "Solo se pueden cancelar transferencias en borrador." }, { status: 409 });
      await db.Transferencia.update(transfer.id, { estado: "CANCELADA", modificado_por: actor });
      return Response.json({ success: true, estado: "CANCELADA" });
    }

    if (action === "enviar") {
      if (transfer.estado !== "BORRADOR") {
        if (["POR_RECIBIR", "RECIBIDA_PARCIAL", "RECIBIDA_TOTAL"].includes(transfer.estado)) {
          return Response.json({ success: true, duplicate: true, estado: transfer.estado, transacciones_creadas: 0 });
        }
        return Response.json({ error: "La transferencia ya no está en borrador.", code: "TRANSFER_NOT_DRAFT" }, { status: 409 });
      }
      if (transfer.operacion_envio_pendiente_id && transfer.operacion_envio_pendiente_id !== operationId) {
        return Response.json({ error: "Existe un envío anterior pendiente de conciliación. Reintenta con el identificador de esa operación.", code: "PENDING_SEND_OPERATION", operacion_id: transfer.operacion_envio_pendiente_id }, { status: 409 });
      }
      const existing = await db.TransaccionInventario.filter({
        documento_id: transfer.id, tipo_movimiento: "Transferencia Envío", referencia_operacion: operationId
      }, undefined, 500);
      if ((existing || []).length > 0) {
        if (existing.length !== lines.length) return Response.json({ error: "Envío parcialmente registrado; requiere conciliación. Conserva el mismo identificador de operación.", code: "PARTIAL_TRANSFER_REQUIRES_REVIEW" }, { status: 409 });
        await db.Transferencia.update(transfer.id, { estado: "POR_RECIBIR", operacion_envio_id: operationId, operacion_envio_pendiente_id: null, modificado_por: actor });
        return Response.json({ success: true, duplicate: true, estado: "POR_RECIBIR", transacciones_creadas: existing.length });
      }

      const prepared = [];
      const sourceProductIds = new Set<string>();
      for (const line of lines) {
        if (sourceProductIds.has(String(line.producto_id))) return Response.json({ error: "La transferencia contiene productos duplicados. Consolida las líneas antes de enviar.", code: "DUPLICATE_TRANSFER_PRODUCT" }, { status: 409 });
        sourceProductIds.add(String(line.producto_id));
        const qty = Number(line.cantidad_enviada);
        if (!Number.isFinite(qty) || qty <= 0) return Response.json({ error: "Cantidad enviada inválida.", code: "INVALID_TRANSFER_QUANTITY" }, { status: 400 });
        const inv = (await db.Inventario.filter({ id: line.producto_id }, undefined, 1))?.[0];
        if (!inv) return Response.json({ error: `Producto no encontrado: ${line.producto_nombre}.`, code: "SOURCE_PRODUCT_NOT_FOUND" }, { status: 404 });
        if (inv.tenant_id !== tenantId || inv.empresa_id !== companyId || inv.sede_id !== originSede.id) {
          return Response.json({ error: `El producto ${line.producto_nombre} no pertenece a la sede de origen.`, code: "SOURCE_PRODUCT_SCOPE_MISMATCH" }, { status: 403 });
        }
        const stock = Number(inv.stock_actual) || 0;
        if (stock < qty) return Response.json({ error: `Stock insuficiente de ${inv.nombre}. Disponible: ${stock}; solicitado: ${qty}.`, code: "INSUFFICIENT_STOCK" }, { status: 409 });
        prepared.push({ line, inv, qty, newStock: stock - qty });
      }

      // Crear o resolver el artículo equivalente en destino antes del envío. Así el stock ordenado se asigna a la sede correcta.
      try {
        for (const item of prepared) {
          const destinationInv = await resolveDestinationInventory(db, item.inv, tenantId, companyId, destinationSede.id, actor);
          await db.LineaTransferencia.update(item.line.id, { producto_destino_id: destinationInv.id });
          item.destinationInv = destinationInv;
        }
      } catch (error) {
        console.error("Preparación de catálogo destino:", { transferId, error });
        return Response.json({ error: "No fue posible preparar el producto equivalente en la sede destino. Revisa posibles duplicados de catálogo.", code: "DESTINATION_CATALOG_PREPARATION_FAILED" }, { status: 409 });
      }

      await db.Transferencia.update(transfer.id, { operacion_envio_pendiente_id: operationId, modificado_por: actor });
      let created = 0;
      try {
        for (const item of prepared) {
          await db.Inventario.update(item.inv.id, { stock_actual: item.newStock, modificado_por: actor });
          await db.TransaccionInventario.create({
            fecha: now, tipo_movimiento: "Transferencia Envío", tipo: "Salida",
            documento: transfer.numero || "", documento_id: transfer.id,
            referencia_operacion: operationId, inventario_id: item.inv.id,
            producto_codigo: item.inv.codigo || "", producto_nombre: item.inv.nombre || "",
            cantidad: item.qty, nuevo_stock: item.newStock,
            precio_unitario: Number(item.inv.precio_compra) || 0,
            precio_total: item.qty * (Number(item.inv.precio_compra) || 0),
            creado_por: actor, tenant_id: tenantId, empresa_id: companyId, sede_id: originSede.id
          });
          created++;
        }
      } catch (error) {
        console.error("Envío parcial de transferencia:", { transferId, operationId, created, error });
        return Response.json({ error: "El envío quedó parcialmente procesado y requiere conciliación. No generes otro identificador de operación.", code: "PARTIAL_TRANSFER_REQUIRES_REVIEW", operacion_id: operationId, transacciones_creadas: created }, { status: 500 });
      }
      await db.Transferencia.update(transfer.id, { estado: "POR_RECIBIR", operacion_envio_id: operationId, operacion_envio_pendiente_id: null, modificado_por: actor });
      return Response.json({ success: true, estado: "POR_RECIBIR", transacciones_creadas: created });
    }

    if (!["POR_RECIBIR", "RECIBIDA_PARCIAL"].includes(transfer.estado)) {
      if (transfer.estado === "RECIBIDA_TOTAL" && transfer.operacion_recibo_id === operationId) {
        return Response.json({ success: true, duplicate: true, estado: transfer.estado, transacciones_creadas: 0 });
      }
      return Response.json({ error: "La transferencia no está habilitada para recepción.", code: "TRANSFER_NOT_RECEIVABLE" }, { status: 409 });
    }
    if (!Array.isArray(receipts) || receipts.length === 0) return Response.json({ error: "Debes enviar cantidades a recibir." }, { status: 400 });
    const requested = new Map<string, number>();
    for (const receipt of receipts) {
      const lineId = String(receipt?.linea_id || "");
      const qty = Number(receipt?.cantidad);
      if (!lineId || !Number.isFinite(qty) || qty < 0 || requested.has(lineId)) {
        return Response.json({ error: "Línea o cantidad de recepción inválida." }, { status: 400 });
      }
      requested.set(lineId, qty);
    }
    const lineMap = new Map(lines.map((line: any) => [line.id, line]));
    for (const lineId of requested.keys()) {
      if (!lineMap.has(lineId)) return Response.json({ error: "Una línea no pertenece a esta transferencia.", code: "TRANSFER_LINE_MISMATCH" }, { status: 403 });
    }

    if (transfer.operacion_recibo_pendiente_id && transfer.operacion_recibo_pendiente_id !== operationId) {
      return Response.json({ error: "Existe una recepción anterior pendiente de conciliación. Debes reintentar con el identificador de esa operación.", code: "PENDING_RECEIPT_OPERATION", operacion_id: transfer.operacion_recibo_pendiente_id }, { status: 409 });
    }
    const existing = await db.TransaccionInventario.filter({
      documento_id: transfer.id, tipo_movimiento: "Transferencia Recibo", referencia_operacion: operationId
    }, undefined, 500);
    const expected = [...requested.values()].filter(q => q > 0).length;
    if ((existing || []).length > 0) {
      if (existing.length !== expected) return Response.json({ error: "Recepción parcialmente registrada; requiere conciliación. Conserva el mismo identificador.", code: "PARTIAL_TRANSFER_REQUIRES_REVIEW" }, { status: 409 });
      const alreadyUpdatedLines = await db.LineaTransferencia.filter({ transferencia_id: transfer.id }, undefined, 500);
      const done = alreadyUpdatedLines.every((line: any) => Number(line.cantidad_recibida || 0) >= Number(line.cantidad_enviada || 0));
      const recoveredStatus = done ? "RECIBIDA_TOTAL" : "RECIBIDA_PARCIAL";
      const recoveredDate = new Date().toISOString().slice(0, 10);
      await db.Transferencia.update(transfer.id, { estado: recoveredStatus, fecha_recibo: recoveredDate, operacion_recibo_id: operationId, operacion_recibo_pendiente_id: null, modificado_por: actor, recibido_por: actor });
      return Response.json({ success: true, duplicate: true, estado: recoveredStatus, transacciones_creadas: existing.length });
    }

    const prepared = [];
    for (const line of lines) {
      const qty = requested.get(line.id) || 0;
      if (qty === 0) continue;
      const sent = Number(line.cantidad_enviada) || 0;
      const received = Number(line.cantidad_recibida) || 0;
      const pending = Math.max(0, sent - received);
      if (qty > pending) return Response.json({ error: `${line.producto_nombre}: excede las ${pending} unidades pendientes.`, code: "RECEIPT_EXCEEDS_PENDING" }, { status: 409 });
      const source = (await db.Inventario.filter({ id: line.producto_id }, undefined, 1))?.[0];
      if (!source || source.tenant_id !== tenantId || source.empresa_id !== companyId || source.sede_id !== originSede.id) {
        return Response.json({ error: `No se puede validar el producto origen ${line.producto_nombre}.`, code: "SOURCE_PRODUCT_SCOPE_MISMATCH" }, { status: 409 });
      }
      let destinationInv = null;
      if (line.producto_destino_id) {
        destinationInv = (await db.Inventario.filter({ id: line.producto_destino_id }, undefined, 1))?.[0] || null;
        if (destinationInv && (destinationInv.tenant_id !== tenantId || destinationInv.empresa_id !== companyId || destinationInv.sede_id !== destinationSede.id)) {
          return Response.json({ error: "El producto destino guardado pertenece a otro ámbito.", code: "DESTINATION_PRODUCT_SCOPE_MISMATCH" }, { status: 409 });
        }
      } else {
        const key = source.codigo ? { codigo: source.codigo } : { nombre: source.nombre };
        const candidates = await db.Inventario.filter({ ...key, tenant_id: tenantId, empresa_id: companyId, sede_id: destinationSede.id }, undefined, 20);
        if (candidates.length > 1) return Response.json({ error: `Hay varios productos coincidentes en destino para ${source.nombre}; requiere depuración del catálogo.`, code: "AMBIGUOUS_DESTINATION_PRODUCT" }, { status: 409 });
        destinationInv = candidates[0] || null;
      }
      prepared.push({ line, source, destinationInv, qty });
    }
    if (prepared.length === 0) return Response.json({ error: "No hay cantidades mayores que cero para recibir." }, { status: 400 });

    await db.Transferencia.update(transfer.id, { operacion_recibo_pendiente_id: operationId, modificado_por: actor });
    let created = 0;
    const updatedLines = [];
    try {
      for (const item of prepared) {
        let destinationInv = item.destinationInv;
        if (!destinationInv) {
          destinationInv = await db.Inventario.create({
            nombre: item.source.nombre, codigo: item.source.codigo || "",
            descripcion: item.source.descripcion || "", marca: item.source.marca || "",
            categoria: item.source.categoria || "", foto_url: item.source.foto_url || "",
            fotos: Array.isArray(item.source.fotos) ? item.source.fotos : [],
            stock_actual: 0, stock_minimo: item.source.stock_minimo || 0,
            stock_maximo: item.source.stock_maximo || 0, precio_compra: item.source.precio_compra || 0,
            precio_venta: item.source.precio_venta || 0, unidad: item.source.unidad || "",
            paquete: item.source.paquete || "", inventariable: item.source.inventariable !== false,
            venta_publica: item.source.venta_publica === true, comision_venta: item.source.comision_venta === true,
            peso_neto: item.source.peso_neto || 0, largo: item.source.largo || 0,
            ancho: item.source.ancho || 0, alto: item.source.alto || 0,
            proveedor: item.source.proveedor || "", origen: "Transferencia",
            tenant_id: tenantId, empresa_id: companyId, sede_id: destinationSede.id,
            creado_por: actor, modificado_por: actor
          });
        }
        const newStock = (Number(destinationInv.stock_actual) || 0) + item.qty;
        await db.Inventario.update(destinationInv.id, { stock_actual: newStock, modificado_por: actor });
        await db.LineaTransferencia.update(item.line.id, {
          producto_destino_id: destinationInv.id,
          cantidad_recibida: (Number(item.line.cantidad_recibida) || 0) + item.qty,
          cantidad_pendiente: Math.max(0, (Number(item.line.cantidad_enviada) || 0) - (Number(item.line.cantidad_recibida) || 0) - item.qty)
        });
        await db.TransaccionInventario.create({
          fecha: now, tipo_movimiento: "Transferencia Recibo", tipo: "Ingreso",
          documento: transfer.numero || "", documento_id: transfer.id,
          referencia_operacion: operationId, inventario_id: destinationInv.id,
          producto_codigo: destinationInv.codigo || "", producto_nombre: destinationInv.nombre || "",
          cantidad: item.qty, nuevo_stock: newStock,
          precio_unitario: Number(item.source.precio_compra) || 0,
          precio_total: item.qty * (Number(item.source.precio_compra) || 0),
          creado_por: actor, tenant_id: tenantId, empresa_id: companyId, sede_id: destinationSede.id
        });
        created++;
        updatedLines.push(item.line.id);
      }
    } catch (error) {
      console.error("Recepción parcial de transferencia:", { transferId, operationId, created, error });
      return Response.json({ error: "La recepción quedó parcialmente procesada y requiere conciliación. No generes otro identificador.", code: "PARTIAL_TRANSFER_REQUIRES_REVIEW", operacion_id: operationId, transacciones_creadas: created }, { status: 500 });
    }

    const freshLines = await db.LineaTransferencia.filter({ transferencia_id: transfer.id }, undefined, 500);
    const allDone = freshLines.every((line: any) => Number(line.cantidad_recibida || 0) >= Number(line.cantidad_enviada || 0));
    const newStatus = allDone ? "RECIBIDA_TOTAL" : "RECIBIDA_PARCIAL";
    const today = new Date().toISOString().slice(0, 10);
    await db.Transferencia.update(transfer.id, {
      estado: newStatus, fecha_recibo: today, operacion_recibo_id: operationId,
      operacion_recibo_pendiente_id: null, modificado_por: actor, recibido_por: actor
    });
    return Response.json({ success: true, estado: newStatus, fecha_recibo: today, transacciones_creadas: created });
  } catch (error) {
    console.error("procesarTransferenciaInventario:", error);
    return Response.json({ error: "No fue posible procesar la transferencia." }, { status: 500 });
  }
});
