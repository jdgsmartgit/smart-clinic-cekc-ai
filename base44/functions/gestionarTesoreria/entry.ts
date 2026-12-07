import { createClientFromRequest } from "npm:@base44/sdk@0.8.25";

const VERSION = "TREASURY-2.4.0";
const ADMIN_ROLES = new Set(["superadmin", "admin_tenant", "admin_empresa"]);
const OPERATOR_ROLES = new Set(["superadmin", "admin_tenant", "admin_empresa", "admin_sede", "tesoreria"]);

function txt(value: unknown): string { return String(value ?? "").trim(); }
function money(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round((n + Number.EPSILON) * 100) / 100 : NaN;
}
function key(parts: unknown[]): string {
  return parts.map((x) => encodeURIComponent(String(x ?? ""))).join("|");
}
function validDate(value: unknown): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(txt(value)) && !Number.isNaN(Date.parse(txt(value) + "T12:00:00Z"));
}
function responseError(message: string, code: string, status = 400) {
  return Response.json({ success: false, error: message, code }, { status });
}
function asObject(value: unknown): Record<string, any> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, any> : {};
}
function normalizeInput(payload: any): Record<string, any> {
  const root = asObject(payload);
  const data = asObject(root.data);
  const input = asObject(root.input);
  const args = asObject(root.args);
  const rootScope = asObject(root.scope);
  const dataScope = asObject(data.scope);
  const inputScope = asObject(input.scope);
  const argsScope = asObject(args.scope);
  // Base44 puede envolver el body en args/input/data. Conservamos los campos
  // del nivel raíz y damos prioridad al contenedor más específico.
  return {
    ...root,
    ...data,
    ...input,
    ...args,
    ...rootScope,
    ...dataScope,
    ...inputScope,
    ...argsScope
  };
}
async function getScope(db: any, user: any, args: any) {
  const tenantId = txt(args.tenant_id);
  const empresaId = txt(args.empresa_id);
  const sedeId = txt(args.sede_id);
  if (!tenantId || !empresaId) return { error: "Tenant y empresa son obligatorios.", code: "SCOPE_REQUIRED" };
  const rows = await db.UsuarioTenant.filter({ user_id: String(user.id), tenant_id: tenantId, activo: true }, undefined, 100);
  const memberships = (rows || []).filter((m: any) =>
    (!m.empresa_id || String(m.empresa_id) === empresaId) &&
    (!m.sede_id || !sedeId || String(m.sede_id) === sedeId)
  );
  if (!memberships.length) return { error: "No existe membresía activa para este ámbito.", code: "MEMBERSHIP_REQUIRED" };
  const membership = memberships.find((m: any) => m.empresa_id === empresaId && (!sedeId || m.sede_id === sedeId)) || memberships[0];
  const role = txt(membership.rol);
  if (!OPERATOR_ROLES.has(role) && user.role !== "admin") return { error: "Rol sin acceso a Tesorería.", code: "ROLE_FORBIDDEN" };
  if (["admin_sede", "operador"].includes(role) && (!sedeId || String(membership.sede_id) !== sedeId)) {
    return { error: "Fuera del ámbito autorizado.", code: "SITE_SCOPE_FORBIDDEN" };
  }
  if (role === "admin_empresa" && String(membership.empresa_id) !== empresaId) {
    return { error: "Fuera del ámbito autorizado.", code: "COMPANY_SCOPE_FORBIDDEN" };
  }
  const companies = await db.Empresa.filter({ id: empresaId, tenant_id: tenantId }, undefined, 1);
  if (!companies?.length) return { error: "Empresa no encontrada en el tenant.", code: "COMPANY_NOT_FOUND" };
  if (sedeId) {
    const sites = await db.Sede.filter({ id: sedeId, tenant_id: tenantId, empresa_id: empresaId }, undefined, 1);
    if (!sites?.length) return { error: "Sede no encontrada en la empresa.", code: "SITE_NOT_FOUND" };
  }
  return { scope: { tenant_id: tenantId, empresa_id: empresaId, sede_id: sedeId }, membership, role };
}
async function getAccount(db: any, scope: any, accountId: string) {
  const rows = await db.CuentaFinanciera.filter({ id: accountId, tenant_id: scope.tenant_id, empresa_id: scope.empresa_id, activa: true }, undefined, 1);
  const account = rows?.[0];
  if (!account) return null;
  if (account.sede_id && account.sede_id !== scope.sede_id) return null;
  return account;
}
async function getBalance(db: any, account: any, sedeScopeId = "") {
  // Evita aggregate(): no se asume soporte de agregaciones en el SDK de entidades.
  // Lee por páginas para no truncar silenciosamente el saldo de cuentas con historial extenso.
  // Si el actor está limitado a una sede, el saldo y el contador deben usar exactamente
  // el mismo ámbito que el listado de movimientos, incluso para cuentas compartidas.
  const query: any = {
    tenant_id: account.tenant_id,
    empresa_id: account.empresa_id,
    cuenta_financiera_id: account.id,
    estado: "CONTABILIZADO"
  };
  // El ámbito contable lo determina la cuenta, no la sede activa del usuario.
  // Las cuentas empresariales (sede_id vacío) consolidan todos sus movimientos;
  // las cuentas de sede calculan exclusivamente los movimientos de esa sede.
  if (account.sede_id) query.sede_id = account.sede_id;
  const pageSize = 500;
  let skip = 0;
  let entradas = 0;
  let salidas = 0;
  let total = 0;
  while (true) {
    const page = await db.MovimientoTesoreria.filter(query, undefined, pageSize, skip);
    const rows = Array.isArray(page) ? page : [];
    for (const row of rows) {
      const amount = Number(row.monto || 0);
      if (!Number.isFinite(amount)) {
        throw new Error("MovimientoTesoreria contiene un monto no numérico; no es posible calcular el saldo.");
      }
      if (row.direccion === "ENTRADA") entradas += amount;
      else if (row.direccion === "SALIDA") salidas += amount;
      else throw new Error("MovimientoTesoreria contiene una dirección inválida; no es posible calcular el saldo.");
      total += 1;
    }
    if (rows.length < pageSize) break;
    skip += pageSize;
  }
  return { entradas: money(entradas), salidas: money(salidas), saldo: money(entradas - salidas), movimientos_consultados: total };
}
async function createMovement(db: any, record: any) {
  const existing = await db.MovimientoTesoreria.filter({
    tenant_id: record.tenant_id, empresa_id: record.empresa_id, idempotency_key: record.idempotency_key
  }, undefined, 2);
  if (existing?.length) return { duplicate: true, movement: existing[0] };
  const movement = await db.MovimientoTesoreria.create(record);
  return { duplicate: false, movement };
}

async function syncFinancialSource(db: any, entityName: string, source: any) {
  const scope = { tenant_id: txt(source.tenant_id), empresa_id: txt(source.empresa_id), sede_id: txt(source.sede_id) };
  if (!scope.tenant_id || !scope.empresa_id || !scope.sede_id || !source.id) return { success: false, code: "SOURCE_SCOPE_INCOMPLETE" };
  const isPayment = entityName === "TransaccionPago";
  const amount = money(isPayment ? source.monto : source.valor);
  const method = txt(isPayment ? source.metodo : source.metodo_pago);
  const date = isPayment ? txt(source.fecha).slice(0, 10) : txt(source.fecha).slice(0, 10);
  const eligible = isPayment ? amount > 0 : source.estado === "Pagado" && amount > 0;
  if (!eligible) {
    const nextState = isPayment ? "NO_APLICA" : "PENDIENTE";
    if (source.tesoreria_estado !== nextState) await db[entityName].update(source.id, { tesoreria_estado: nextState, tesoreria_error: "" });
    return { success: true, action: "not_eligible" };
  }
  if (!validDate(date) || !Number.isFinite(amount)) return { success: false, code: "SOURCE_DATA_INVALID" };
  const accountRows = await db.CuentaFinanciera.filter({ tenant_id: scope.tenant_id, empresa_id: scope.empresa_id, activa: true }, "nombre", 200);
  const visible = (accountRows || []).filter((a: any) => !a.sede_id || a.sede_id === scope.sede_id);
  let candidates = visible.filter((a: any) => Array.isArray(a.metodos_pago) && a.metodos_pago.includes(method));
  if (!candidates.length && /^efectivo$/i.test(method)) candidates = visible.filter((a: any) => a.tipo === "CAJA" && a.sede_id === scope.sede_id);
  if (candidates.length !== 1) {
    const error = candidates.length ? "Hay más de una cuenta configurada para este método de pago." : "No existe una cuenta financiera vinculada a este método de pago.";
    if (source.tesoreria_estado !== "PENDIENTE_CONFIGURACION" || source.tesoreria_error !== error) {
      await db[entityName].update(source.id, { tesoreria_estado: "PENDIENTE_CONFIGURACION", tesoreria_error: error });
    }
    return { success: true, action: "pending_configuration", error };
  }
  const account = candidates[0];
  const movementKey = key(["SOURCE", entityName, source.id]);
  const existing = await db.MovimientoTesoreria.filter({
    tenant_id: scope.tenant_id, empresa_id: scope.empresa_id, idempotency_key: movementKey
  }, undefined, 1);
  if (existing?.length) {
    if (source.tesoreria_estado !== "CONTABILIZADO" || source.tesoreria_movimiento_id !== existing[0].id) {
      await db[entityName].update(source.id, { tesoreria_estado: "CONTABILIZADO", tesoreria_movimiento_id: existing[0].id, tesoreria_error: "" });
    }
    return { success: true, action: "duplicate", movimiento_id: existing[0].id };
  }
  const transactionId = crypto.randomUUID();
  const direction = isPayment ? "ENTRADA" : "SALIDA";
  const movement = await createMovement(db, {
    tenant_id: scope.tenant_id, empresa_id: scope.empresa_id, sede_id: scope.sede_id,
    cuenta_financiera_id: account.id, tipo_movimiento: isPayment ? "INGRESO" : "EGRESO",
    direccion: direction, monto: amount, moneda: account.moneda || "COP",
    fecha_operativa: date, ocurrido_en: isPayment ? undefined : (source.created_date || new Date().toISOString()),
    estado: "CONTABILIZADO", transaction_id: transactionId, idempotency_key: movementKey,
    origen_tipo: isPayment ? "POS_PAGO" : "GASTO", origen_id: String(source.id),
    tercero_id: isPayment ? txt(source.cliente_id) : txt(source.proveedor_id),
    tercero_nombre_snapshot: isPayment ? txt(source.cliente_nombre) : txt(source.proveedor_nombre),
    categoria: isPayment ? "Venta POS" : txt(source.categoria),
    descripcion: isPayment ? ("Pago " + txt(source.factura_numero)) : txt(source.descripcion),
    referencia_externa: txt(isPayment ? source.referencia : source.numero),
    comprobante_url: isPayment ? "" : txt(source.comprobante_url),
    conciliacion_estado: account.requiere_conciliacion ? "PENDIENTE" : "NO_APLICA",
    snapshot_origen: JSON.stringify({ entity: entityName, source_id: source.id, method, amount, reference: source.referencia || "", version: VERSION }),
    created_by: "AUTOMATION"
  });
  await db[entityName].update(source.id, { tesoreria_estado: "CONTABILIZADO", tesoreria_movimiento_id: movement.movement.id, tesoreria_error: "" });
  return { success: true, action: movement.duplicate ? "duplicate" : "created", movimiento_id: movement.movement.id };
}

async function syncRetiroTransfer(db: any, retiro: any) {
  const scope = { tenant_id: txt(retiro.tenant_id), empresa_id: txt(retiro.empresa_id), sede_id: txt(retiro.sede_id) };
  if (!scope.tenant_id || !scope.empresa_id || !scope.sede_id || !retiro.id) return { success: false, code: "RETIRO_SCOPE_INCOMPLETE" };
  if (retiro.estado !== "RECIBIDO") return { success: true, action: "awaiting_receipt" };
  if (retiro.tesoreria_estado === "CONTABILIZADO" && retiro.tesoreria_movimiento_salida_id && retiro.tesoreria_movimiento_entrada_id) {
    return { success: true, action: "duplicate", transferencia_id: retiro.tesoreria_transferencia_id };
  }
  const destinations = await db.DestinoRetiroCaja.filter({ id: txt(retiro.destino_id), tenant_id: scope.tenant_id, activo: true }, undefined, 1);
  const destination = destinations?.[0];
  const destinationAccountId = txt(destination?.cuenta_financiera_id);
  if (!destinationAccountId) {
    const error = "El destino del retiro no tiene una cuenta financiera asociada. Configura la cuenta destino y vuelve a procesar el retiro.";
    if (retiro.tesoreria_estado !== "PENDIENTE_CONFIGURACION" || retiro.tesoreria_error !== error) await db.RetiroCaja.update(retiro.id, { tesoreria_estado: "PENDIENTE_CONFIGURACION", tesoreria_error: error });
    return { success: true, action: "pending_configuration", error };
  }
  const sourceRows = await db.CuentaFinanciera.filter({
    tenant_id: scope.tenant_id, empresa_id: scope.empresa_id, tipo: "CAJA", activa: true, sede_id: scope.sede_id
  }, "nombre", 100);
  if ((sourceRows || []).length !== 1) {
    const error = sourceRows?.length ? "Hay más de una cuenta CAJA activa para la sede." : "No existe una cuenta CAJA activa para la sede.";
    if (retiro.tesoreria_estado !== "PENDIENTE_CONFIGURACION" || retiro.tesoreria_error !== error) await db.RetiroCaja.update(retiro.id, { tesoreria_estado: "PENDIENTE_CONFIGURACION", tesoreria_error: error });
    return { success: true, action: "pending_configuration", error };
  }
  const sourceAccount = sourceRows[0];
  const destinationAccount = await getAccount(db, scope, destinationAccountId);
  if (!destinationAccount || destinationAccount.id === sourceAccount.id) {
    const error = "La cuenta destino no es válida o coincide con la cuenta origen.";
    if (retiro.tesoreria_estado !== "PENDIENTE_CONFIGURACION" || retiro.tesoreria_error !== error) await db.RetiroCaja.update(retiro.id, { tesoreria_estado: "PENDIENTE_CONFIGURACION", tesoreria_error: error });
    return { success: true, action: "pending_configuration", error };
  }
  if (txt(destinationAccount.moneda || "COP") !== txt(sourceAccount.moneda || "COP")) {
    const error = "La transferencia requiere cuentas con la misma moneda.";
    if (retiro.tesoreria_estado !== "PENDIENTE_CONFIGURACION" || retiro.tesoreria_error !== error) await db.RetiroCaja.update(retiro.id, { tesoreria_estado: "PENDIENTE_CONFIGURACION", tesoreria_error: error });
    return { success: true, action: "pending_configuration", error };
  }
  const amount = money(retiro.monto);
  if (!Number.isFinite(amount) || amount <= 0 || !validDate(retiro.fecha_operativa)) return { success: false, code: "RETIRO_DATA_INVALID" };
  const outgoingKey = key(["RETIRO_TRANSFER", retiro.id, "OUT"]);
  const priorOutgoing = await db.MovimientoTesoreria.filter({ tenant_id: scope.tenant_id, empresa_id: scope.empresa_id, idempotency_key: outgoingKey }, undefined, 1);
  const balance = priorOutgoing?.length ? null : await getBalance(db, sourceAccount, scope.sede_id);
  if (!priorOutgoing?.length && sourceAccount.permite_saldo_negativo !== true && balance!.saldo + 0.0001 < amount) {
    const error = "Saldo insuficiente en la cuenta CAJA para completar el traslado.";
    if (retiro.tesoreria_estado !== "PENDIENTE_CONFIGURACION" || retiro.tesoreria_error !== error) await db.RetiroCaja.update(retiro.id, { tesoreria_estado: "PENDIENTE_CONFIGURACION", tesoreria_error: error });
    return { success: true, action: "pending_configuration", error, saldo_disponible: balance!.saldo };
  }
  const transferId = txt(retiro.tesoreria_transferencia_id) || String(retiro.id);
  const occurredAt = txt(retiro.recibido_en || retiro.ocurrido_en) || new Date().toISOString();
  const common = {
    tenant_id: scope.tenant_id, empresa_id: scope.empresa_id, monto: amount,
    moneda: sourceAccount.moneda || "COP", fecha_operativa: retiro.fecha_operativa,
    ocurrido_en: occurredAt, estado: "CONTABILIZADO", transaction_id: transferId,
    transferencia_id: transferId, origen_tipo: "RETIRO_CAJA", origen_id: String(retiro.id),
    descripcion: "Traslado de efectivo: " + txt(retiro.destino_nombre_snapshot || destination.nombre),
    tercero_nombre_snapshot: txt(retiro.recibido_por_email),
    snapshot_origen: JSON.stringify({ retiro_id: retiro.id, destino_id: destination.id, destino: destination.nombre, version: VERSION }),
    created_by: "AUTOMATION"
  };
  const outgoing = await createMovement(db, {
    ...common, sede_id: scope.sede_id, cuenta_financiera_id: sourceAccount.id,
    tipo_movimiento: "TRANSFERENCIA_SALIDA", direccion: "SALIDA",
    idempotency_key: outgoingKey,
    conciliacion_estado: sourceAccount.requiere_conciliacion ? "PENDIENTE" : "NO_APLICA"
  });
  const incoming = await createMovement(db, {
    ...common, sede_id: destinationAccount.sede_id || scope.sede_id, cuenta_financiera_id: destinationAccount.id,
    tipo_movimiento: "TRANSFERENCIA_ENTRADA", direccion: "ENTRADA",
    idempotency_key: key(["RETIRO_TRANSFER", retiro.id, "IN"]),
    conciliacion_estado: destinationAccount.requiere_conciliacion ? "PENDIENTE" : "NO_APLICA"
  });
  await db.RetiroCaja.update(retiro.id, {
    tesoreria_estado: "CONTABILIZADO", tesoreria_transferencia_id: transferId,
    tesoreria_cuenta_origen_id: sourceAccount.id, tesoreria_cuenta_destino_id: destinationAccount.id,
    tesoreria_movimiento_salida_id: outgoing.movement.id, tesoreria_movimiento_entrada_id: incoming.movement.id,
    tesoreria_error: ""
  });
  return { success: true, action: "transfer_created", transferencia_id: transferId, salida_id: outgoing.movement.id, entrada_id: incoming.movement.id };
}

async function linkCashClosure(db: any, cierre: any) {
  const scope = { tenant_id: txt(cierre.tenant_id), empresa_id: txt(cierre.empresa_id), sede_id: txt(cierre.sede_id) };
  if (!scope.tenant_id || !scope.empresa_id || !scope.sede_id) return { success: false, code: "CLOSURE_SCOPE_INCOMPLETE" };
  const rows = await db.CuentaFinanciera.filter({ tenant_id: scope.tenant_id, empresa_id: scope.empresa_id, tipo: "CAJA", activa: true }, "nombre", 50);
  const accounts = (rows || []).filter((account: any) => account.sede_id === scope.sede_id);
  if (accounts.length !== 1) {
    const state = accounts.length ? "CUENTA_AMBIGUA" : "SIN_CUENTA";
    await db.CierreCaja.update(cierre.id, { tesoreria_estado: state, tesoreria_cuenta_id: "", tesoreria_saldo_snapshot: 0, tesoreria_diferencia_snapshot: 0 });
    return { success: true, action: state };
  }
  const account = accounts[0];
  const balance = await getBalance(db, account, scope.sede_id);
  const difference = money(balance.saldo - Number(cierre.efectivo_esperado || 0));
  const state = Math.abs(difference) <= 0.01 ? "VINCULADO" : "DIFERENCIA";
  await db.CierreCaja.update(cierre.id, {
    tesoreria_cuenta_id: account.id, tesoreria_saldo_snapshot: balance.saldo,
    tesoreria_diferencia_snapshot: difference, tesoreria_estado: state
  });
  return { success: true, action: state, saldo: balance.saldo, diferencia: difference };
}

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const payload = await req.json().catch(() => ({}));
    const event = payload?.event || payload?.args?.event || payload?.input?.event || null;
    const entityName = txt(event?.entity_name);
    const trustedHook = !!event?.entity_id && ["create", "update"].includes(txt(event?.type)) &&
      ["TransaccionPago", "Gasto", "CierreCaja", "RetiroCaja"].includes(entityName);
    const user = await base44.auth.me().catch((e: any) => e?.status === 401 ? null : Promise.reject(e));
    if (!user && !trustedHook) return responseError("Autenticación requerida.", "AUTH_REQUIRED", 401);
    const args = normalizeInput(payload);
    const action = txt(args.action);
    const db = base44.asServiceRole.entities;

    if (trustedHook) {
      const sourceRows = await db[entityName].filter({ id: String(event.entity_id) }, undefined, 1);
      const source = sourceRows?.[0];
      if (!source) return Response.json({ success: true, skipped: true, reason: "Registro origen no disponible." });
      const result = entityName === "CierreCaja"
        ? (event.type === "create" ? await linkCashClosure(db, source) : { success: true, skipped: true, reason: "Cierre histórico no se recalcula en actualizaciones." })
        : entityName === "RetiroCaja"
          ? (event.type === "update" ? await syncRetiroTransfer(db, source) : { success: true, skipped: true, reason: "El retiro se contabiliza al confirmar recepción." })
          : await syncFinancialSource(db, entityName, source);
      return Response.json(result);
    }
    if (!user) return responseError("Autenticación requerida.", "AUTH_REQUIRED", 401);

    const access = await getScope(db, user, args);
    if ("error" in access) return responseError(String(access.error ?? "Acceso denegado."), String(access.code ?? "SCOPE_ERROR"), access.code === "ROLE_FORBIDDEN" ? 403 : 400);
    const { scope, role } = access;

    if (action === "procesar_retiro") {
      const retiroId = txt(args.retiro_id);
      const rows = await db.RetiroCaja.filter({
        id: retiroId, tenant_id: scope.tenant_id, empresa_id: scope.empresa_id, sede_id: scope.sede_id
      }, undefined, 1);
      const retiro = rows?.[0];
      if (!retiro) return responseError("Retiro no encontrado en el ámbito autorizado.", "RETIRO_NOT_FOUND", 404);
      if (retiro.estado !== "RECIBIDO") return responseError("Solo se procesan retiros con recepción confirmada.", "RECEIPT_REQUIRED", 409);
      if (!ADMIN_ROLES.has(role) && user.role !== "admin") return responseError("Solo administración puede reprocesar un traslado pendiente de configuración.", "ADMIN_REQUIRED", 403);
      return Response.json(await syncRetiroTransfer(db, retiro));
    }

    if (action === "listar_cuentas") {
      const accounts = await db.CuentaFinanciera.filter({
        tenant_id: scope.tenant_id, empresa_id: scope.empresa_id, activa: true
      }, "nombre", 200);
      // Las membresías limitadas a sede solo consultan cuentas de esa sede.
      // Las membresías empresariales pueden consultar el consolidado de la empresa.
      const siteScoped = Boolean(access.membership.sede_id);
      const visible = (accounts || []).filter((a: any) => siteScoped ? a.sede_id === scope.sede_id : true);
      const result = await Promise.all(visible.map(async (account: any) => ({
        ...account, ...(await getBalance(db, account))
      })));
      return Response.json({ success: true, version: VERSION, cuentas: result });
    }

    if (action === "crear_cuenta") {
      if (!ADMIN_ROLES.has(role) && user.role !== "admin") return responseError("Solo administración puede crear cuentas.", "ADMIN_REQUIRED", 403);
      const codigo = txt(args.codigo).toUpperCase();
      const nombre = txt(args.nombre);
      const tipo = txt(args.tipo);
      const moneda = txt(args.moneda || "COP").toUpperCase();
      const sedeId = txt(args.sede_id);
      if (!codigo || codigo.length > 30 || nombre.length < 2 || nombre.length > 100) return responseError("Código o nombre inválido.", "INVALID_ACCOUNT_DATA");
      if (!["CAJA", "BANCO", "CUSTODIA", "OTRO"].includes(tipo)) return responseError("Tipo de cuenta inválido.", "INVALID_ACCOUNT_TYPE");
      if (!/^[A-Z]{3}$/.test(moneda)) return responseError("Moneda debe ser un código ISO de tres letras.", "INVALID_CURRENCY");
      if (sedeId) {
        if (scope.sede_id && scope.sede_id !== sedeId && role !== "admin_tenant" && role !== "superadmin") return responseError("No puedes crear cuentas para otra sede.", "SITE_SCOPE_FORBIDDEN", 403);
        const sites = await db.Sede.filter({ id: sedeId, tenant_id: scope.tenant_id, empresa_id: scope.empresa_id }, undefined, 1);
        if (!sites?.length) return responseError("Sede no válida.", "SITE_NOT_FOUND");
      }
      const existing = await db.CuentaFinanciera.filter({ tenant_id: scope.tenant_id, empresa_id: scope.empresa_id, codigo }, undefined, 2);
      if (existing?.length) return responseError("Ya existe una cuenta con ese código en la empresa.", "DUPLICATE_ACCOUNT_CODE", 409);
      const account = await db.CuentaFinanciera.create({
        tenant_id: scope.tenant_id, empresa_id: scope.empresa_id, sede_id: sedeId,
        codigo, nombre, tipo, moneda, entidad_financiera: txt(args.entidad_financiera),
        titular: txt(args.titular), numero_cuenta_enmascarado: txt(args.numero_cuenta_enmascarado),
        fecha_apertura: validDate(args.fecha_apertura) ? txt(args.fecha_apertura) : new Date().toISOString().slice(0, 10),
        permite_saldo_negativo: args.permite_saldo_negativo === true,
        requiere_conciliacion: args.requiere_conciliacion === true,
        metodos_pago: Array.isArray(args.metodos_pago) ? [...new Set(args.metodos_pago.map((x: any) => txt(x)).filter(Boolean))] : [],
        activa: true, descripcion: txt(args.descripcion), created_by: String(user.id), updated_by: String(user.id)
      });
      return Response.json({ success: true, cuenta: account });
    }

    if (action === "registrar_apertura" || action === "registrar_movimiento") {
      const accountId = txt(args.cuenta_financiera_id);
      const account = await getAccount(db, scope, accountId);
      if (!account) return responseError("Cuenta financiera no encontrada o fuera del ámbito.", "ACCOUNT_NOT_FOUND", 404);
      if (["admin_sede", "operador"].includes(role) && (account.tipo !== "CAJA" || account.sede_id !== scope.sede_id)) {
        return responseError("Este rol solo puede operar la caja asignada a su sede.", "ACCOUNT_SCOPE_FORBIDDEN", 403);
      }
      const amount = money(args.monto);
      if (!Number.isFinite(amount) || amount <= 0) return responseError("El monto debe ser mayor que cero.", "INVALID_AMOUNT");
      const opening = action === "registrar_apertura";
      if (opening && !ADMIN_ROLES.has(role) && user.role !== "admin") return responseError("Solo administración puede registrar aperturas.", "ADMIN_REQUIRED", 403);
      const direction = opening ? "ENTRADA" : txt(args.direccion);
      const type = opening ? "APERTURA" : txt(args.tipo_movimiento);
      if (!["ENTRADA", "SALIDA"].includes(direction)) return responseError("Dirección inválida.", "INVALID_DIRECTION");
      if (opening && type !== "APERTURA") return responseError("Tipo de apertura inválido.", "INVALID_OPENING");
      if (!opening && !["INGRESO", "EGRESO", "AJUSTE_ENTRADA", "AJUSTE_SALIDA"].includes(type)) return responseError("Tipo de movimiento no permitido en esta acción.", "INVALID_MOVEMENT_TYPE");
      if ((type === "INGRESO" || type === "AJUSTE_ENTRADA") && direction !== "ENTRADA") return responseError("El tipo de movimiento requiere dirección de entrada.", "DIRECTION_MISMATCH");
      if ((type === "EGRESO" || type === "AJUSTE_SALIDA") && direction !== "SALIDA") return responseError("El tipo de movimiento requiere dirección de salida.", "DIRECTION_MISMATCH");
      if (type.startsWith("AJUSTE_") && !ADMIN_ROLES.has(role) && user.role !== "admin") return responseError("Solo administración puede realizar ajustes.", "ADMIN_REQUIRED", 403);
      const date = txt(args.fecha_operativa);
      if (!validDate(date)) return responseError("Fecha operativa inválida (YYYY-MM-DD).", "INVALID_DATE");
      const idempotency = txt(args.idempotency_key);
      if (idempotency.length < 12 || idempotency.length > 180) return responseError("Se requiere una clave de idempotencia de 12 a 180 caracteres.", "IDEMPOTENCY_KEY_REQUIRED");
      const idem = key([scope.tenant_id, scope.empresa_id, account.id, opening ? "APERTURA" : type, idempotency]);
      const prior = await db.MovimientoTesoreria.filter({ tenant_id: scope.tenant_id, empresa_id: scope.empresa_id, idempotency_key: idem }, undefined, 1);
      if (prior?.length) return Response.json({ success: true, duplicate: true, movimiento: prior[0] });
      const balance = await getBalance(db, account, access.membership.sede_id ? scope.sede_id : "");
      if (opening && balance.movimientos_consultados > 0) return responseError("La cuenta ya tiene movimientos; no admite otra apertura.", "OPENING_ALREADY_EXISTS", 409);
      if (direction === "SALIDA" && account.permite_saldo_negativo !== true && balance.saldo + 0.0001 < amount) {
        return Response.json({ success: false, error: "Saldo insuficiente.", code: "INSUFFICIENT_FUNDS", saldo_disponible: balance.saldo }, { status: 409 });
      }
      const transactionId = crypto.randomUUID();
      const record = {
        tenant_id: scope.tenant_id, empresa_id: scope.empresa_id, sede_id: account.sede_id || scope.sede_id,
        cuenta_financiera_id: account.id, tipo_movimiento: type, direccion: direction, monto: amount,
        moneda: account.moneda || "COP", fecha_operativa: date, ocurrido_en: new Date().toISOString(),
        estado: "CONTABILIZADO", transaction_id: transactionId, idempotency_key: idem,
        origen_tipo: opening ? "APERTURA_CUENTA" : (txt(args.origen_tipo) || "MANUAL"),
        origen_id: opening ? account.id : (txt(args.origen_id) || transactionId),
        tercero_id: txt(args.tercero_id), tercero_nombre_snapshot: txt(args.tercero_nombre_snapshot),
        categoria: txt(args.categoria), descripcion: txt(args.descripcion),
        referencia_externa: txt(args.referencia_externa), comprobante_url: txt(args.comprobante_url),
        conciliacion_estado: account.requiere_conciliacion ? "PENDIENTE" : "NO_APLICA",
        snapshot_origen: JSON.stringify({ version: VERSION, actor_user_id: String(user.id), source: opening ? "opening_balance" : "manual" }),
        created_by: String(user.id)
      };
      const created = await createMovement(db, record);
      return Response.json({ success: true, duplicate: created.duplicate, movimiento: created.movement, saldo: await getBalance(db, account, access.membership.sede_id ? scope.sede_id : "") });
    }

    if (action === "reversar_movimiento") {
      if (!ADMIN_ROLES.has(role) && user.role !== "admin") return responseError("Solo administración puede reversar movimientos.", "ADMIN_REQUIRED", 403);
      const movementId = txt(args.movimiento_id);
      const rows = await db.MovimientoTesoreria.filter({
        id: movementId, tenant_id: scope.tenant_id, empresa_id: scope.empresa_id
      }, undefined, 1);
      const original = rows?.[0];
      if (!original) return responseError("Movimiento no encontrado.", "MOVEMENT_NOT_FOUND", 404);
      if (original.estado !== "CONTABILIZADO") return responseError("Solo se pueden reversar movimientos contabilizados.", "INVALID_MOVEMENT_STATE", 409);
      if (original.tipo_movimiento === "REVERSO" || original.reversa_de_id) {
        return responseError("No se permite reversar una contrapartida de reverso.", "REVERSAL_OF_REVERSAL_FORBIDDEN", 409);
      }
      const account = await getAccount(db, scope, String(original.cuenta_financiera_id));
      if (!account) return responseError("Cuenta fuera del ámbito.", "ACCOUNT_NOT_FOUND", 404);
      const reversalKey = key(["REVERSO", original.id]);
      const existingReversal = await db.MovimientoTesoreria.filter({
        tenant_id: original.tenant_id, empresa_id: original.empresa_id,
        cuenta_financiera_id: original.cuenta_financiera_id, reversa_de_id: String(original.id),
        idempotency_key: reversalKey, estado: "CONTABILIZADO"
      }, undefined, 1);
      if (existingReversal?.length) {
        return Response.json({
          success: true, duplicate: true, reverso: existingReversal[0],
          movimiento_original: original, saldo: await getBalance(db, account, access.membership.sede_id ? scope.sede_id : "")
        });
      }
      const reversal = await createMovement(db, {
        tenant_id: original.tenant_id, empresa_id: original.empresa_id, sede_id: original.sede_id,
        cuenta_financiera_id: original.cuenta_financiera_id,
        tipo_movimiento: "REVERSO", direccion: original.direccion === "ENTRADA" ? "SALIDA" : "ENTRADA",
        monto: Number(original.monto), moneda: original.moneda, fecha_operativa: new Date().toISOString().slice(0, 10),
        ocurrido_en: new Date().toISOString(), estado: "CONTABILIZADO",
        transaction_id: crypto.randomUUID(), idempotency_key: reversalKey,
        origen_tipo: "REVERSO", origen_id: String(original.id), reversa_de_id: String(original.id),
        descripcion: txt(args.motivo) || "Reversión de movimiento", conciliacion_estado: original.conciliacion_estado || "PENDIENTE",
        snapshot_origen: JSON.stringify({ movimiento_original_id: original.id, actor_user_id: String(user.id), version: VERSION }),
        created_by: String(user.id)
      });
      // El movimiento original permanece CONTABILIZADO como evidencia histórica.
      // El efecto neto se compensa con la contrapartida contabilizada.
      return Response.json({
        success: true, duplicate: reversal.duplicate, reverso: reversal.movement,
        movimiento_original: original, saldo: await getBalance(db, account, access.membership.sede_id ? scope.sede_id : "")
      });
    }

    if (action === "listar_catalogos") {
      const [categoryRows, supplierRows] = await Promise.all([
        db.CategoriaGasto.filter({ tenant_id: scope.tenant_id }, "nombre", 500),
        db.Proveedor.filter({ tenant_id: scope.tenant_id, empresa_id: scope.empresa_id }, "nombre", 500)
      ]);
      const categorias = (categoryRows || []).filter((x: any) =>
        x.activa !== false && (!x.empresa_id || x.empresa_id === scope.empresa_id) &&
        (!x.sede_id || !scope.sede_id || x.sede_id === scope.sede_id)
      );
      const terceros = (supplierRows || []).filter((x: any) =>
        x.activo !== false && (!x.sede_id || !scope.sede_id || x.sede_id === scope.sede_id)
      );
      return Response.json({ success: true, categorias, terceros });
    }

    if (action === "registrar_conciliacion") {
      if (!OPERATOR_ROLES.has(role) && user.role !== "admin") {
        return responseError("Rol sin permiso para conciliar movimientos.", "RECONCILIATION_FORBIDDEN", 403);
      }
      const movementId = txt(args.movimiento_id);
      const movementRows = await db.MovimientoTesoreria.filter({
        id: movementId, tenant_id: scope.tenant_id, empresa_id: scope.empresa_id
      }, undefined, 1);
      const movement = movementRows?.[0];
      if (!movement || movement.estado !== "CONTABILIZADO") {
        return responseError("Movimiento contabilizado no encontrado en el ámbito.", "MOVEMENT_NOT_FOUND", 404);
      }
      const account = await getAccount(db, scope, String(movement.cuenta_financiera_id));
      if (!account || account.requiere_conciliacion !== true) {
        return responseError("La cuenta no requiere conciliación o está fuera del ámbito.", "RECONCILIATION_NOT_REQUIRED", 409);
      }
      if (movement.conciliacion_estado === "CONCILIADO") {
        return responseError("El movimiento ya está conciliado. No se permite sobrescribir la evidencia.", "ALREADY_RECONCILED", 409);
      }
      const statementDate = txt(args.fecha_extracto);
      const statementAmount = money(args.monto_extracto);
      if (!validDate(statementDate) || !Number.isFinite(statementAmount) || statementAmount < 0) {
        return responseError("Fecha o monto del extracto inválido.", "INVALID_STATEMENT_DATA");
      }
      const difference = money(statementAmount - Number(movement.monto));
      const state = Math.abs(difference) <= 0.01 ? "CONCILIADO" : "DIFERENCIA";
      const reconciliation = await db.ConciliacionTesoreria.create({
        tenant_id: scope.tenant_id, empresa_id: scope.empresa_id,
        sede_id: movement.sede_id || account.sede_id || scope.sede_id,
        cuenta_financiera_id: account.id, movimiento_id: movement.id,
        estado: state, fecha_extracto: statementDate, monto_extracto: statementAmount,
        monto_movimiento: Number(movement.monto), diferencia: difference,
        referencia_externa: txt(args.referencia_externa),
        observacion: txt(args.observacion),
        conciliado_por: String(user.id), conciliado_en: new Date().toISOString()
      });
      await db.MovimientoTesoreria.update(movement.id, {
        conciliacion_estado: state, conciliacion_id: reconciliation.id
      });
      return Response.json({ success: true, conciliacion: reconciliation, movimiento_id: movement.id });
    }

    if (action === "listar_conciliaciones") {
      const accountId = txt(args.cuenta_financiera_id);
      const query: any = { tenant_id: scope.tenant_id, empresa_id: scope.empresa_id };
      if (accountId) {
        const account = await getAccount(db, scope, accountId);
        if (!account) return responseError("Cuenta no encontrada.", "ACCOUNT_NOT_FOUND", 404);
        query.cuenta_financiera_id = accountId;
      }
      if (["admin_sede", "operador"].includes(role) || (access.membership as any).sede_id) {
        query.sede_id = scope.sede_id;
      }
      const rows = await db.ConciliacionTesoreria.filter(query, "-conciliado_en", Math.min(100, Math.max(1, Number(args.limit) || 50)));
      return Response.json({ success: true, conciliaciones: rows || [] });
    }

    if (action === "listar_movimientos") {
      const accountId = txt(args.cuenta_financiera_id);
      const query: any = { tenant_id: scope.tenant_id, empresa_id: scope.empresa_id };
      if (["admin_sede", "operador"].includes(role) || (access.membership as any).sede_id) query.sede_id = scope.sede_id;
      if (accountId) {
        const account = await getAccount(db, scope, accountId);
        if (!account) return responseError("Cuenta no encontrada.", "ACCOUNT_NOT_FOUND", 404);
        query.cuenta_financiera_id = accountId;
      }
      if (args.estado) query.estado = txt(args.estado);
      if (args.fecha_desde || args.fecha_hasta) {
        query.fecha_operativa = {};
        if (validDate(args.fecha_desde)) query.fecha_operativa.$gte = txt(args.fecha_desde);
        if (validDate(args.fecha_hasta)) query.fecha_operativa.$lte = txt(args.fecha_hasta);
      }
      const limit = Math.min(100, Math.max(1, Number(args.limit) || 50));
      const rows = await db.MovimientoTesoreria.filter(query, "-fecha_operativa", limit);
      return Response.json({ success: true, movimientos: rows || [], limit });
    }

    return responseError("Acción no soportada.", "ACTION_NOT_SUPPORTED", 400);
  } catch (error) {
    console.error("gestionarTesoreria:", error);
    return Response.json({ success: false, error: "Error interno del motor de Tesorería.", code: "TREASURY_INTERNAL_ERROR" }, { status: 500 });
  }
}
