import { createClientFromRequest } from "npm:@base44/sdk@0.8.23";

const ACTIVE_ORDER_STATES = new Set(["POR_RECIBIR", "RECIBIDA_PARCIAL"]);
const ACTIVE_TRANSFER_STATES = new Set(["POR_RECIBIR", "RECIBIDA_PARCIAL"]);
const ADMIN_ROLES = new Set(["admin_tenant", "admin_empresa", "admin_sede"]);
const RECALC_PERMISSIONS = new Set(["compras:editar", "compras:transferencias", "inventarios:editar"]);

function responseError(status: number, code: string, message: string) {
  return Response.json({ success: false, code, error: message }, { status });
}

async function resolveScope(db: any, user: any, body: any) {
  const memberships = await db.UsuarioTenant.filter({ user_id: user.id }, undefined, 100);
  const active = (memberships || []).filter((m: any) => m.activo !== false);

  if (active.length > 1) {
    return { error: responseError(409, "AMBIGUOUS_MEMBERSHIP", "El usuario tiene varias membresías activas. Operación bloqueada.") };
  }

  const membership = active[0] || null;
  const platformAdmin = !membership && (memberships || []).length === 0 && user.role === "admin";
  const globalTenantAdmin = membership?.rol === "superadmin" || platformAdmin;

  let scope: any;
  if (globalTenantAdmin) {
    const tenantId = String(body?.tenant_id || (membership?.rol === "superadmin" ? membership.tenant_id : "") || "");
    const empresaId = String(body?.empresa_id || "");
    const sedeId = String(body?.sede_id || "");
    if (!tenantId || (sedeId && !empresaId)) {
      return { error: responseError(400, "EXPLICIT_SCOPE_REQUIRED", "El administrador global debe indicar tenant y, cuando aplique, empresa y sede.") };
    }
    const tenant = (await db.Tenant.filter({ id: tenantId }, undefined, 1))?.[0];
    if (!tenant) return { error: responseError(404, "TENANT_NOT_FOUND", "El tenant solicitado no existe.") };
    if (empresaId) {
      const empresa = (await db.Empresa.filter({ id: empresaId, tenant_id: tenantId }, undefined, 1))?.[0];
      if (!empresa) return { error: responseError(403, "COMPANY_SCOPE_INVALID", "La empresa no pertenece al tenant solicitado.") };
    }
    if (sedeId) {
      const sede = (await db.Sede.filter({ id: sedeId, tenant_id: tenantId, empresa_id: empresaId }, undefined, 1))?.[0];
      if (!sede) return { error: responseError(403, "SITE_SCOPE_INVALID", "La sede no pertenece a la empresa y tenant solicitados.") };
    }
    scope = { tenant_id: tenantId, ...(empresaId ? { empresa_id: empresaId } : {}), ...(sedeId ? { sede_id: sedeId } : {}) };
  } else if (membership?.rol === "admin_tenant") {
    if (!membership.tenant_id) return { error: responseError(403, "TENANT_SCOPE_MISSING", "La membresía no tiene tenant asignado.") };
    scope = { tenant_id: membership.tenant_id };
  } else if (membership?.rol === "admin_empresa") {
    if (!membership.tenant_id || !membership.empresa_id) return { error: responseError(403, "COMPANY_SCOPE_MISSING", "La membresía no tiene tenant y empresa asignados.") };
    scope = { tenant_id: membership.tenant_id, empresa_id: membership.empresa_id };
  } else if (membership?.rol === "admin_sede" || membership?.rol === "operador") {
    if (!membership.tenant_id || !membership.empresa_id || !membership.sede_id) {
      return { error: responseError(403, "SITE_SCOPE_MISSING", "La membresía requiere tenant, empresa y sede asignados.") };
    }
    scope = { tenant_id: membership.tenant_id, empresa_id: membership.empresa_id, sede_id: membership.sede_id };
  } else {
    return { error: responseError(403, "ACTIVE_MEMBERSHIP_REQUIRED", "Se requiere una membresía activa con rol autorizado.") };
  }

  if (!globalTenantAdmin && !ADMIN_ROLES.has(String(membership?.rol || ""))) {
    const roleIds: string[] = Array.isArray(user.assigned_roles) ? user.assigned_roles.map((value: unknown) => String(value || "")).filter((value: string) => value.length > 0) : [];
    const roleRows = await Promise.all(roleIds.map((id: string) => db.Role.filter({ id }, undefined, 1)));
    const roles = roleRows.flat().filter((role: any) =>
      role?.activo !== false &&
      (!role.tenant_id || role.tenant_id === scope.tenant_id) &&
      (!role.empresa_id || role.empresa_id === scope.empresa_id) &&
      (!role.sede_id || role.sede_id === scope.sede_id)
    );
    const permissions = new Set(roles.flatMap((role: any) => Array.isArray(role.permissions) ? role.permissions : []));
    if (![...RECALC_PERMISSIONS].some(permission => permissions.has(permission))) {
      return { error: responseError(403, "PERMISSION_DENIED", "No tienes permiso para recalcular cantidades pendientes de compras y transferencias.") };
    }
  }

  return { scope, membership, platformAdmin, globalTenantAdmin };
}

Deno.serve(async (req: Request) => {
  try {
    if (req.method !== "POST") return responseError(405, "METHOD_NOT_ALLOWED", "Método no permitido.");

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return responseError(401, "AUTHENTICATION_REQUIRED", "Autenticación requerida.");

    const body = await req.json().catch(() => ({}));
    const db = base44.asServiceRole.entities;
    const resolved = await resolveScope(db, user, body);
    if (resolved.error) return resolved.error;
    const scope = resolved.scope;

    const inventoryFilter = { ...scope };
    const orderFilter = { ...scope, estado: { $in: [...ACTIVE_ORDER_STATES] } };
    // Transferencia.sede_id representa el origen en algunos flujos. No se filtra
    // por sede aquí: solo se actualizan productos destino que estén en inventoryFilter.
    const transferFilter = {
      tenant_id: scope.tenant_id,
      ...(scope.empresa_id ? { empresa_id: scope.empresa_id } : {}),
      estado: { $in: [...ACTIVE_TRANSFER_STATES] }
    };

    const [orders, transfers, inventory] = await Promise.all([
      db.OrdenCompra.filter(orderFilter, undefined, 5000),
      db.Transferencia.filter(transferFilter, undefined, 5000),
      db.Inventario.filter(inventoryFilter, undefined, 5000)
    ]);

    const orderRows = orders || [];
    const transferRows = transfers || [];
    const inventoryRows = inventory || [];
    const inventoryById = new Map(inventoryRows.map((item: any) => [item.id, item]));
    const orderedByProduct = new Map<string, number>();

    const orderIds = orderRows.filter((order: any) => ACTIVE_ORDER_STATES.has(order.estado)).map((order: any) => order.id);
    const transferIds = transferRows.filter((transfer: any) => ACTIVE_TRANSFER_STATES.has(transfer.estado)).map((transfer: any) => transfer.id);

    const [orderLines, transferLines] = await Promise.all([
      orderIds.length ? db.LineaOrdenCompra.filter({ orden_compra_id: { $in: orderIds } }, undefined, 10000) : [],
      transferIds.length ? db.LineaTransferencia.filter({ transferencia_id: { $in: transferIds } }, undefined, 10000) : []
    ]);

    const ordersById = new Map(orderRows.map((order: any) => [order.id, order]));
    for (const line of orderLines || []) {
      const order: any = ordersById.get(line.orden_compra_id);
      if (!order || !line.producto_id) continue;
      if (line.tenant_id && line.tenant_id !== order.tenant_id) continue;
      if (line.empresa_id && line.empresa_id !== order.empresa_id) continue;
      if (line.sede_id && line.sede_id !== order.sede_id) continue;
      if (scope.empresa_id && order.empresa_id !== scope.empresa_id) continue;
      if (scope.sede_id && order.sede_id !== scope.sede_id) continue;
      if (!inventoryById.has(line.producto_id)) continue;
      const pending = Number(line.cantidad_pendiente) || 0;
      if (pending > 0) orderedByProduct.set(line.producto_id, (orderedByProduct.get(line.producto_id) || 0) + pending);
    }

    const transfersById = new Map(transferRows.map((transfer: any) => [transfer.id, transfer]));
    for (const line of transferLines || []) {
      const transfer: any = transfersById.get(line.transferencia_id);
      if (!transfer) continue;
      if (line.tenant_id && line.tenant_id !== transfer.tenant_id) continue;
      if (line.empresa_id && line.empresa_id !== transfer.empresa_id) continue;

      const destinationId = String(line.producto_destino_id || "");
      const destinationInventory: any = destinationId ? inventoryById.get(destinationId) : null;
      // Compatibilidad legacy: producto_id solo se acepta si apunta inequívocamente
      // al inventario de la sede destino; nunca se suma al producto de origen por defecto.
      const legacyDestination: any = !destinationInventory && !destinationId && transfer.sede_destino_id
        ? inventoryById.get(line.producto_id)
        : null;
      const target: any = destinationInventory || (
        legacyDestination && legacyDestination.sede_id === transfer.sede_destino_id ? legacyDestination : null
      );
      if (!target) continue;
      if (target.tenant_id !== transfer.tenant_id || target.empresa_id !== transfer.empresa_id) continue;
      if (transfer.sede_destino_id && target.sede_id !== transfer.sede_destino_id) continue;
      if (scope.empresa_id && target.empresa_id !== scope.empresa_id) continue;
      if (scope.sede_id && target.sede_id !== scope.sede_id) continue;

      const pending = Number(line.cantidad_pendiente) || 0;
      if (pending > 0) orderedByProduct.set(target.id, (orderedByProduct.get(target.id) || 0) + pending);
    }

    let updated = 0;
    for (const product of inventoryRows) {
      // Fail closed if an inventory row does not exactly match the resolved scope.
      if (product.tenant_id !== scope.tenant_id) continue;
      if (scope.empresa_id && product.empresa_id !== scope.empresa_id) continue;
      if (scope.sede_id && product.sede_id !== scope.sede_id) continue;
      const nextOrdered = Math.max(0, orderedByProduct.get(product.id) || 0);
      if ((Number(product.stock_ordenado) || 0) !== nextOrdered) {
        await db.Inventario.update(product.id, { stock_ordenado: nextOrdered });
        updated++;
      }
    }

    return Response.json({
      success: true,
      updated,
      scope,
      orders_scanned: orderRows.length,
      transfers_scanned: transferRows.length,
      products_scanned: inventoryRows.length
    });
  } catch (error) {
    console.error("recalcularOrdenado:", error);
    return responseError(500, "RECALCULATION_FAILED", "No fue posible recalcular las cantidades pendientes.");
  }
});
