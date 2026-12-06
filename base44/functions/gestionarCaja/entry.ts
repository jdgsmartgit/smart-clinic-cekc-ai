import { createClientFromRequest } from "npm:@base44/sdk@0.8.25";

const VERSION = "CCE-1.0.0";
const WORKFLOW_SECRET_NAME = "CCE_CASH_WORKFLOW_TOKEN";

function safeEqual(left: string, right: string) {
  if (!left || !right || left.length !== right.length) return false;
  let mismatch = 0;
  for (let i = 0; i < left.length; i++) mismatch |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return mismatch === 0;
}
const CASH_METHOD = /efectivo/i;

function asText(value: unknown): string {
  return String(value ?? "").trim();
}

function parseLocalDateTime(value: unknown): { date: string; time: string } | null {
  const match = asText(value).match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::(\d{2}))?$/);
  return match ? { date: match[1], time: match[2] + ":" + (match[3] || "00") } : null;
}

function localDateTimeToUtc(value: string, timeZone: string): string | null {
  const parsed = parseLocalDateTime(value);
  if (!parsed) return null;
  const [year, month, day] = parsed.date.split("-").map(Number);
  const [hour, minute, second] = parsed.time.split(":").map(Number);
  const desired = Date.UTC(year, month - 1, day, hour, minute, second);
  let guess = desired;
  for (let i = 0; i < 3; i++) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
    }).formatToParts(new Date(guess));
    const get = (type: string) => Number(parts.find((part) => part.type === type)?.value || 0);
    const represented = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
    guess += desired - represented;
  }
  return new Date(guess).toISOString();
}

function localDateFromUtc(value: string, timeZone: string): string {
  const date = new Date(value);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit"
  }).format(date);
}

function stableKey(parts: unknown[]): string {
  return parts.map((part) => encodeURIComponent(String(part ?? ""))).join("|");
}

function reverseDirection(direction: string): string {
  return direction === "ENTRADA" ? "SALIDA" : "ENTRADA";
}

function sameEconomicMovement(a: any, b: any): boolean {
  return a &&
    a.direccion === b.direccion &&
    Number(a.monto) === Number(b.monto) &&
    a.metodo_pago === b.metodo_pago &&
    a.fecha_operativa === b.fecha_operativa &&
    a.ocurrido_en === b.ocurrido_en &&
    a.estado === b.estado;
}

async function getTimeZone(db: any, scope: any): Promise<string> {
  const rows = await db.ConfiguracionRegional.filter({
    tenant_id: scope.tenant_id,
    empresa_id: scope.empresa_id,
    sede_id: scope.sede_id
  }, "-updated_date", 5);
  return asText(rows?.[0]?.zona_horaria) || "America/Bogota";
}

async function ensureMovement(db: any, movement: any): Promise<{ action: string; id?: string }> {
  const matches = await db.MovimientoCaja.filter({
    tenant_id: movement.tenant_id,
    empresa_id: movement.empresa_id,
    sede_id: movement.sede_id,
    idempotency_key: movement.idempotency_key
  }, undefined, 2);
  if (matches?.length) return { action: "duplicate", id: matches[0].id };
  const created = await db.MovimientoCaja.create(movement);
  return { action: "created", id: created?.id };
}

async function syncSource(db: any, entityName: string, source: any, oldSource: any, timeZone: string) {
  const scope = {
    tenant_id: asText(source?.tenant_id || oldSource?.tenant_id),
    empresa_id: asText(source?.empresa_id || oldSource?.empresa_id),
    sede_id: asText(source?.sede_id || oldSource?.sede_id)
  };
  if (!scope.tenant_id || !scope.empresa_id || !scope.sede_id) {
    return { success: false, code: "SOURCE_SCOPE_INCOMPLETE" };
  }
  const sourceId = asText(source?.id || oldSource?.id);
  if (!sourceId) return { success: false, code: "SOURCE_ID_REQUIRED" };

  const oldRows = await db.MovimientoCaja.filter({
    ...scope, origen_entidad: entityName, origen_id: sourceId,
    tipo_movimiento: { $ne: "REVERSO" }, estado: { $in: ["CONTABILIZADO", "PENDIENTE_CONCILIACION"] }
  }, "-created_date", 20);
  const active = oldRows?.[0] || null;

  let desired: any = null;
  const record = source || oldSource;
  if (entityName === "TransaccionPago") {
    const method = asText(record?.metodo);
    const amount = Number(record?.monto);
    const parsed = parseLocalDateTime(record?.fecha);
    if (CASH_METHOD.test(method) && Number.isFinite(amount) && amount > 0 && parsed) {
      const occurredAt = localDateTimeToUtc(record.fecha, timeZone);
      const recordedAt = asText(record.created_date);
      const recordedMs = recordedAt ? new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(recordedAt) ? recordedAt : recordedAt + "Z").getTime() : 0;
      const occurredMs = occurredAt ? new Date(occurredAt).getTime() : 0;
      const sameDateClosures = await db.CierreCaja.filter({ ...scope, fecha: parsed.date }, "-created_date", 10);
      const sameDateCutoff = (sameDateClosures || []).reduce((latest: number, c: any) => Math.max(latest, new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(String(c.created_date || "")) ? c.created_date : String(c.created_date || "") + "Z").getTime()), 0);
      const lateCapture = !!sameDateCutoff && recordedMs > sameDateCutoff && occurredMs <= sameDateCutoff;
      if (occurredAt) {
        desired = {
          ...scope, tipo_movimiento: "VENTA_EFECTIVO", direccion: "ENTRADA",
          monto: amount, metodo_pago: method, fecha_operativa: parsed.date,
          ocurrido_en: occurredAt, precision_temporal: "INSTANTE",
          origen_entidad: entityName, origen_id: sourceId,
          origen_numero: asText(record.factura_numero),
          estado: lateCapture ? "PENDIENTE_CONCILIACION" : "CONTABILIZADO",
          motivo_revision: lateCapture ? "Pago capturado después del corte, con hora operativa anterior al cierre. Validar si el efectivo ingresó antes o después del arqueo." : "",
          snapshot_origen: JSON.stringify({ id: sourceId, factura_id: record.factura_id, factura_numero: record.factura_numero, fecha: record.fecha, metodo: method, monto: amount, created_date: record.created_date }),
          version_motor: VERSION
        };
      }
    }
  } else if (entityName === "Gasto") {
    const method = asText(record?.metodo_pago);
    const amount = Number(record?.valor);
    const date = asText(record?.fecha).slice(0, 10);
    if (record?.estado === "Pagado" && CASH_METHOD.test(method) && Number.isFinite(amount) && amount > 0 && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      const recordedAt = asText(record.created_date);
      const recordedLocalDate = recordedAt ? localDateFromUtc(recordedAt, timeZone) : "";
      const recordedMs = recordedAt ? new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(recordedAt) ? recordedAt : recordedAt + "Z").getTime() : 0;
      const sameDateClosures = await db.CierreCaja.filter({ ...scope, fecha: date }, "-created_date", 10);
      const enteredAfterSameDayClose = (sameDateClosures || []).some((c: any) => recordedMs > new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(String(c.created_date || "")) ? c.created_date : String(c.created_date || "") + "Z").getTime());
      const exactSameDay = recordedLocalDate === date && !enteredAfterSameDayClose;
      const occurredAt = recordedLocalDate === date && recordedAt
        ? new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(recordedAt) ? recordedAt : recordedAt + "Z").toISOString()
        : localDateTimeToUtc(date + " 12:00", timeZone);
      desired = {
        ...scope, tipo_movimiento: "GASTO_EFECTIVO", direccion: "SALIDA",
        monto: amount, metodo_pago: method, fecha_operativa: date,
        ocurrido_en: occurredAt, precision_temporal: "FECHA_SIN_HORA",
        origen_entidad: entityName, origen_id: sourceId,
        origen_numero: asText(record.numero),
        estado: exactSameDay ? "CONTABILIZADO" : "PENDIENTE_CONCILIACION",
        motivo_revision: exactSameDay ? "" : "Gasto retroactivo: la fecha operativa difiere de la fecha de registro. Requiere validar el momento real del desembolso.",
        snapshot_origen: JSON.stringify({ id: sourceId, numero: record.numero, fecha: date, metodo: method, valor: amount, estado: record.estado, created_date: record.created_date }),
        version_motor: VERSION
      };
    }
  }

  const snapshotKey = desired
    ? stableKey([desired.direccion, desired.monto, desired.metodo_pago, desired.fecha_operativa, desired.ocurrido_en, desired.estado])
    : "NO_CASH";
  const desiredKey = stableKey([entityName, sourceId, snapshotKey]);

  if (active && desired && sameEconomicMovement(active, desired)) {
    return { success: true, action: "unchanged", movement_id: active.id };
  }
  if (!active && !desired) return { success: true, action: "no_cash_impact" };

  if (active) {
    const wasPosted = active.estado === "CONTABILIZADO";
    await db.MovimientoCaja.update(active.id, { estado: "REVERSADO" });
    // Un movimiento pendiente nunca afectó el saldo: no debe generar una reversa contable.
    if (wasPosted) {
      const reversalKey = stableKey(["REVERSO", active.id, desiredKey]);
      await ensureMovement(db, {
        ...scope, tipo_movimiento: "REVERSO",
        direccion: reverseDirection(active.direccion), monto: Number(active.monto),
        metodo_pago: active.metodo_pago, fecha_operativa: active.fecha_operativa,
        ocurrido_en: new Date().toISOString(), precision_temporal: "INSTANTE",
        origen_entidad: entityName, origen_id: sourceId,
        origen_numero: active.origen_numero || "",
        idempotency_key: reversalKey, estado: "CONTABILIZADO",
        motivo_revision: "Reversión automática por cambio del registro origen.",
        reversa_de_id: active.id, snapshot_origen: JSON.stringify({ movimiento_revertido: active.id, origen: active.snapshot_origen || "" }),
        version_motor: VERSION
      });
    }
  }
  if (!desired) return { success: true, action: active ? "reversed" : "no_cash_impact" };

  desired.idempotency_key = desiredKey;
  const result = await ensureMovement(db, desired);
  return { success: true, action: active ? "reversed_and_replaced" : result.action, movement_id: result.id, review_required: desired.estado === "PENDIENTE_CONCILIACION" };
}


async function processReconciliationBatch(db: any, batch: any, scope: any) {
  if (batch.estado === "COMPLETADO") return { success: true, idempotent: true, procesados: batch.procesados || 0 };
  if (batch.tenant_id !== scope.tenant_id || batch.empresa_id !== scope.empresa_id || batch.sede_id !== scope.sede_id) {
    throw new Error("El lote de conciliación está fuera del ámbito autorizado.");
  }
  await db.ReconciliacionCajaBatch.update(batch.id, { estado: "PROCESANDO", procesados: 0 });
  try {
    const patches = JSON.parse(batch.patches_json || "[]");
    if (!Array.isArray(patches) || !patches.length || patches.length !== Number(batch.total_registros)) {
      throw new Error("Lote de conciliación inválido: cantidad de parches inconsistente.");
    }
    if (patches.some((item: any) => !item?.id || !item?.patch)) {
      throw new Error("Lote de conciliación inválido: falta id o patch.");
    }
    const ids = patches.map((item: any) => String(item.id));
    const targetRows = await db.CierreCaja.filter({ id: { $in: ids }, ...scope }, undefined, 100);
    if ((targetRows || []).length !== patches.length) throw new Error("Uno o más cierres no pertenecen al ámbito autorizado.");
    let processed = 0;
    const results = [];
    for (let i = 0; i < patches.length; i += 6) {
      const group = patches.slice(i, i + 6);
      const outcomes = await Promise.allSettled(group.map((item: any) => db.CierreCaja.update(item.id, item.patch)));
      const failed = outcomes.find((result: any) => result.status === "rejected");
      if (failed) throw new Error("Falló una actualización de cierre dentro del lote.");
      processed += outcomes.length;
      results.push(...group.map((item: any) => ({ id: item.id, ok: true })));
      await db.ReconciliacionCajaBatch.update(batch.id, { procesados: processed });
    }
    await db.ReconciliacionCajaBatch.update(batch.id, {
      estado: "COMPLETADO", procesados: processed,
      resultado_json: JSON.stringify(results), error: ""
    });
    return { success: true, batch_id: batch.id, procesados: processed };
  } catch (batchError) {
    await db.ReconciliacionCajaBatch.update(batch.id, {
      estado: "ERROR", error: String((batchError as Error)?.message || batchError)
    });
    throw batchError;
  }
}

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const payload = await req.json().catch(() => ({}));
    const args = payload?.args || payload?.input || payload?.data || payload;
    const suppliedToken = String(payload?.workflow_token || args?.workflow_token || payload?.input?.workflow_token || payload?.data?.workflow_token || "");
    const expectedToken = Deno.env.get(WORKFLOW_SECRET_NAME) || "";
    const trustedWorkflow = safeEqual(suppliedToken, expectedToken);
    const event = payload?.event || args?.event || payload?.trigger?.event || null;
    const isHook = !!event?.entity_name && !!event?.entity_id && ["create", "update"].includes(String(event?.type || ""));
    const trustedSourceHook = isHook && ["TransaccionPago", "Gasto"].includes(String(event.entity_name));
    const user = await base44.auth.me().catch((error: any) => error?.status === 401 ? null : Promise.reject(error));
    if (!trustedWorkflow && !user && !trustedSourceHook) return Response.json({ error: "Autenticación requerida.", status: 401, code: "AUTHENTICATION_REQUIRED" });

    const isManual = !isHook;
    const db = base44.asServiceRole.entities;

    if (isHook) {
      const entityName = String(event.entity_name);
      if (entityName === "ReconciliacionCajaBatch" && event.type === "create") {
        const rows = await db.ReconciliacionCajaBatch.filter({ id: String(event.entity_id) }, undefined, 1);
        const batch = rows?.[0];
        if (!batch) return Response.json({ success: false, code: "BATCH_NOT_FOUND" }, { status: 404 });
        const result = await processReconciliationBatch(db, batch, {
          tenant_id: batch.tenant_id, empresa_id: batch.empresa_id, sede_id: batch.sede_id
        });
        return Response.json(result);
      }
      if (!["TransaccionPago", "Gasto"].includes(entityName)) {
        return Response.json({ success: true, skipped: true, reason: "Entidad no gestionada." });
      }
      const sourceRows = await db[entityName].filter({ id: String(event.entity_id) }, undefined, 1);
      const source = sourceRows?.[0] || null;
      if (!source) return Response.json({ success: true, skipped: true, reason: "Registro origen no disponible." });
      const scope = { tenant_id: source.tenant_id, empresa_id: source.empresa_id, sede_id: source.sede_id };
      const timeZone = await getTimeZone(db, scope);
      const result = await syncSource(db, entityName, source, payload?.old_data || null, timeZone);
      return Response.json(result);
    }

    if (trustedWorkflow && args?.action === "process_batch" && args?.batch_id) {
      const batchRows = await db.ReconciliacionCajaBatch.filter({ id: String(args.batch_id) }, undefined, 1);
      const batch = batchRows?.[0];
      if (!batch) return Response.json({ error: "Lote no encontrado.", code: "BATCH_NOT_FOUND" }, { status: 404 });
      const result = await processReconciliationBatch(db, batch, {
        tenant_id: batch.tenant_id, empresa_id: batch.empresa_id, sede_id: batch.sede_id
      });
      return Response.json(result);
    }
    if (trustedWorkflow && args?.action === "sync_source" && ["TransaccionPago", "Gasto"].includes(String(args.entity_name || "")) && args?.entity_id) {
      const entityName = String(args.entity_name);
      const sourceRows = await db[entityName].filter({ id: String(args.entity_id) }, undefined, 1);
      const source = sourceRows?.[0];
      if (!source) return Response.json({ error: "Registro origen no encontrado.", code: "SOURCE_NOT_FOUND" }, { status: 404 });
      const scope = { tenant_id: source.tenant_id, empresa_id: source.empresa_id, sede_id: source.sede_id };
      const timeZone = await getTimeZone(db, scope);
      const result = await syncSource(db, entityName, source, null, timeZone);
      return Response.json(result);
    }

    if (!user) return Response.json({ error: "Autenticación requerida.", code: "AUTH_REQUIRED" }, { status: 401 });

    if (args?.action === "editar_efectivo_real") {
      if (!user) return Response.json({ error: "Autenticación requerida.", code: "AUTH_REQUIRED" }, { status: 401 });
      const cierreId = String(args?.cierre_id || "").trim();
      const motivo = String(args?.motivo || "").trim();
      const nuevoReal = Number(args?.nuevo_efectivo_real);
      if (!cierreId) return Response.json({ error: "Falta el identificador del cierre.", code: "CIERRE_ID_REQUIRED" }, { status: 400 });
      if (!Number.isFinite(nuevoReal) || nuevoReal < 0) return Response.json({ error: "El efectivo real debe ser un número válido mayor o igual a cero.", code: "INVALID_AMOUNT" }, { status: 400 });
      if (motivo.length < 8 || motivo.length > 500) return Response.json({ error: "El motivo debe tener entre 8 y 500 caracteres.", code: "INVALID_REASON" }, { status: 400 });

      const editMemberships = await db.UsuarioTenant.filter({ user_id: user.id }, undefined, 100);
      const editActive = (editMemberships || []).filter((item: any) => item.activo !== false);
      if (editActive.length !== 1 || !["admin_tenant", "superadmin"].includes(String(editActive[0]?.rol || ""))) {
        return Response.json({ error: "Solo el administrador del tenant puede corregir el efectivo real.", code: "TENANT_ADMIN_REQUIRED" }, { status: 403 });
      }
      const editMembership = editActive[0];
      const cierreRows = await db.CierreCaja.filter({ id: cierreId, tenant_id: editMembership.tenant_id }, undefined, 1);
      const cierre = cierreRows?.[0];
      if (!cierre) return Response.json({ error: "Cierre no encontrado en el tenant autorizado.", code: "CIERRE_NOT_FOUND" }, { status: 404 });

      const anterior = Number(cierre.efectivo_real ?? 0);
      if (anterior === nuevoReal) return Response.json({ success: true, unchanged: true, cierre });
      const esperado = Number(cierre.efectivo_esperado ?? 0);
      const diferencia = nuevoReal - esperado;
      const estado = Math.abs(diferencia) < 0.005 ? "Cuadre Exacto" : diferencia > 0 ? "Sobrante" : "Faltante";
      const historial = Array.isArray(cierre.historial_ediciones_efectivo_real) ? cierre.historial_ediciones_efectivo_real : [];
      const registro = {
        valor_anterior: anterior,
        valor_nuevo: nuevoReal,
        motivo,
        actor_user_id: String(user.id),
        actor_email: String(user.email || ""),
        actor_rol: String(editMembership.rol || ""),
        fecha_utc: new Date().toISOString()
      };
      const patch: any = {
        efectivo_real: nuevoReal,
        diferencia,
        estado,
        historial_ediciones_efectivo_real: [...historial, registro]
      };
      if (cierre.efectivo_real_original == null) patch.efectivo_real_original = anterior;
      await db.CierreCaja.update(cierreId, patch);
      const updatedRows = await db.CierreCaja.filter({ id: cierreId, tenant_id: editMembership.tenant_id }, undefined, 1);
      return Response.json({ success: true, cierre: updatedRows?.[0] || { ...cierre, ...patch } });
    }

    const memberships = await db.UsuarioTenant.filter({ user_id: user.id }, undefined, 100);
    const activeMemberships = (memberships || []).filter((item: any) => item.activo !== false);
    if (activeMemberships.length !== 1) {
      return Response.json({ error: "Se requiere exactamente una membresía activa.", code: "MEMBERSHIP_SCOPE_INVALID" }, { status: 403 });
    }
    const membership = activeMemberships[0];

    if (args?.action === "listar_destinos_retiro") {
      const tenantId = String(membership.tenant_id || "");
      let rows = await db.DestinoRetiroCaja.filter({ tenant_id: tenantId }, "nombre", 200);
      if (!rows?.length) {
        const defaults = [
          { nombre: "Consignación bancaria", descripcion: "Retiro destinado a consignación en una cuenta bancaria." },
          { nombre: "Pago a proveedor", descripcion: "Retiro destinado al pago de proveedores." },
          { nombre: "Entrega a custodia", descripcion: "Efectivo entregado a una persona responsable de su custodia." }
        ];
        for (const item of defaults) {
          await db.DestinoRetiroCaja.create({ tenant_id: tenantId, ...item, activo: true, created_by: String(user.id), updated_by: String(user.id) });
        }
        rows = await db.DestinoRetiroCaja.filter({ tenant_id: tenantId }, "nombre", 200);
      }
      return Response.json({ success: true, destinos: rows || [] });
    }
    if (args?.action === "guardar_destino_retiro" || args?.action === "cambiar_estado_destino_retiro") {
      if (!["admin_tenant", "superadmin"].includes(String(membership.rol || ""))) return Response.json({ error: "Solo el administrador del tenant puede administrar destinos.", code: "TENANT_ADMIN_REQUIRED" }, { status: 403 });
      const tenantId = String(membership.tenant_id || "");
      if (args.action === "guardar_destino_retiro") {
        const nombre = asText(args?.nombre).trim();
        const descripcion = asText(args?.descripcion).trim();
        const cuentaFinancieraId = asText(args?.cuenta_financiera_id);
        const id = asText(args?.destino_id);
        if (cuentaFinancieraId) {
          const accountRows = await db.CuentaFinanciera.filter({ id: cuentaFinancieraId, tenant_id: tenantId, activa: true }, undefined, 1);
          if (!accountRows?.length) return Response.json({ error: "La cuenta financiera seleccionada no existe o está inactiva en este tenant.", code: "INVALID_FINANCIAL_ACCOUNT" }, { status: 400 });
        }
        if (nombre.length < 2 || nombre.length > 80) return Response.json({ error: "El nombre debe tener entre 2 y 80 caracteres.", code: "INVALID_NAME" }, { status: 400 });
        const all = await db.DestinoRetiroCaja.filter({ tenant_id: tenantId }, undefined, 200);
        if ((all || []).some((x: any) => String(x.nombre || "").trim().toLowerCase() === nombre.toLowerCase() && String(x.id) !== id)) return Response.json({ error: "Ya existe un destino con ese nombre.", code: "DUPLICATE_NAME" }, { status: 409 });
        if (id) {
          const current = (all || []).find((x: any) => String(x.id) === id);
          if (!current) return Response.json({ error: "Destino no encontrado en el tenant.", code: "DESTINATION_NOT_FOUND" }, { status: 404 });
          await db.DestinoRetiroCaja.update(id, { nombre, descripcion, cuenta_financiera_id: cuentaFinancieraId, updated_by: String(user.id) });
        } else {
          await db.DestinoRetiroCaja.create({ tenant_id: tenantId, nombre, descripcion, cuenta_financiera_id: cuentaFinancieraId, activo: true, created_by: String(user.id), updated_by: String(user.id) });
        }
      } else {
        const id = asText(args?.destino_id);
        const currentRows = await db.DestinoRetiroCaja.filter({ id, tenant_id: tenantId }, undefined, 1);
        const current = currentRows?.[0];
        if (!current) return Response.json({ error: "Destino no encontrado en el tenant.", code: "DESTINATION_NOT_FOUND" }, { status: 404 });
        const activo = args?.activo === true;
        await db.DestinoRetiroCaja.update(id, { activo, updated_by: String(user.id) });
      }
      const rows = await db.DestinoRetiroCaja.filter({ tenant_id: tenantId }, "nombre", 200);
      return Response.json({ success: true, destinos: rows || [] });
    }

    if (args?.action === "listar_retiros_caja") {
      const tenantId = asText(membership.tenant_id);
      const role = String(membership.rol || "");
      if (!["superadmin", "admin_tenant", "admin_empresa", "admin_sede", "operador"].includes(role)) return Response.json({ error: "Membresía no autorizada.", code: "ROLE_FORBIDDEN" }, { status: 403 });
      const empresaId = asText(args?.empresa_id || membership.empresa_id);
      const sedeId = asText(args?.sede_id || membership.sede_id);
      if (!tenantId || !empresaId || !sedeId) return Response.json({ error: "Selecciona una empresa y sede válidas.", code: "SCOPE_REQUIRED" }, { status: 400 });
      if (["admin_sede", "operador"].includes(role) && (membership.empresa_id !== empresaId || membership.sede_id !== sedeId)) {
        return Response.json({ error: "Fuera del ámbito autorizado.", code: "SCOPE_FORBIDDEN" }, { status: 403 });
      }
      if (role === "admin_empresa" && membership.empresa_id !== empresaId) return Response.json({ error: "Fuera del ámbito autorizado.", code: "SCOPE_FORBIDDEN" }, { status: 403 });
      const companyRows = await db.Empresa.filter({ id: empresaId, tenant_id: tenantId }, undefined, 1);
      const siteRows = await db.Sede.filter({ id: sedeId, tenant_id: tenantId, empresa_id: empresaId }, undefined, 1);
      if (!companyRows?.length || !siteRows?.length) return Response.json({ error: "Empresa o sede no encontrada en el tenant.", code: "SCOPE_NOT_FOUND" }, { status: 404 });
      const [members, retiros, destinos] = await Promise.all([
        db.UsuarioTenant.filter({ tenant_id: tenantId, activo: true }, undefined, 100),
        db.RetiroCaja.filter({ tenant_id: tenantId, empresa_id: empresaId, sede_id: sedeId }, "-ocurrido_en", 50),
        db.DestinoRetiroCaja.filter({ tenant_id: tenantId, activo: true }, "nombre", 200)
      ]);
      const miembros = (members || []).filter((m: any) =>
        m.user_id && m.user_id !== String(user.id) &&
        (!m.empresa_id || m.empresa_id === empresaId) &&
        (!m.sede_id || m.sede_id === sedeId)
      ).map((m: any) => ({ user_id: m.user_id, nombre: m.nombre || m.email, email: m.email, rol: m.rol }));
      return Response.json({ success: true, current_user_id: String(user.id), miembros, retiros: retiros || [], destinos: destinos || [], scope: { tenant_id: tenantId, empresa_id: empresaId, sede_id: sedeId } });
    }

    if (args?.action === "registrar_retiro_caja") {
      const amount = Number(args?.monto);
      const motivo = asText(args?.motivo);
      const destinoId = asText(args?.destino_id);
      const receiverId = asText(args?.recibido_por_user_id);
      const idempotencyKey = asText(args?.idempotency_key);
      if (!Number.isFinite(amount) || amount <= 0) return Response.json({ error: "El monto debe ser mayor que cero.", code: "INVALID_AMOUNT" }, { status: 400 });
      if (motivo.length < 8 || motivo.length > 500) return Response.json({ error: "El motivo debe tener entre 8 y 500 caracteres.", code: "INVALID_REASON" }, { status: 400 });
      if (!destinoId) return Response.json({ error: "Selecciona un destino válido.", code: "INVALID_DESTINATION" }, { status: 400 });
      if (!receiverId || !idempotencyKey) return Response.json({ error: "Falta receptor o clave de idempotencia.", code: "RECEIVER_AND_KEY_REQUIRED" }, { status: 400 });
      const tenantId = asText(membership.tenant_id);
      const empresaId = asText(membership.empresa_id);
      const sedeId = asText(args?.sede_id || membership.sede_id);
      const requestedEmpresaId = asText(args?.empresa_id || membership.empresa_id);
      const empresaFinalId = requestedEmpresaId || empresaId;
      if (!tenantId || !empresaFinalId || !sedeId) return Response.json({ error: "Selecciona una empresa y sede válidas.", code: "SCOPE_INCOMPLETE" }, { status: 403 });
      if (["admin_sede", "operador"].includes(String(membership.rol || "")) && (membership.empresa_id !== empresaFinalId || membership.sede_id !== sedeId)) return Response.json({ error: "Fuera del ámbito autorizado.", code: "SITE_SCOPE_FORBIDDEN" }, { status: 403 });
      if (membership.rol === "admin_empresa" && membership.empresa_id !== empresaFinalId) return Response.json({ error: "Fuera del ámbito autorizado.", code: "COMPANY_SCOPE_FORBIDDEN" }, { status: 403 });
      const companyCheck = await db.Empresa.filter({ id: empresaFinalId, tenant_id: tenantId }, undefined, 1);
      const siteCheck = await db.Sede.filter({ id: sedeId, tenant_id: tenantId, empresa_id: empresaFinalId }, undefined, 1);
      if (!companyCheck?.length || !siteCheck?.length) return Response.json({ error: "Empresa o sede no encontrada en el tenant.", code: "SCOPE_NOT_FOUND" }, { status: 404 });
      if (!["superadmin", "admin_tenant", "admin_empresa", "admin_sede", "operador"].includes(String(membership.rol || ""))) return Response.json({ error: "Membresía no autorizada.", code: "ROLE_FORBIDDEN" }, { status: 403 });
      if (membership.rol === "admin_sede" && sedeId !== membership.sede_id) return Response.json({ error: "No puedes registrar retiros de otra sede.", code: "SITE_SCOPE_FORBIDDEN" }, { status: 403 });
      if (membership.rol === "operador" && sedeId !== membership.sede_id) return Response.json({ error: "No puedes registrar retiros de otra sede.", code: "SITE_SCOPE_FORBIDDEN" }, { status: 403 });
      const destinoRows = await db.DestinoRetiroCaja.filter({ id: destinoId, tenant_id: tenantId, activo: true }, undefined, 1);
      const destino = destinoRows?.[0];
      if (!destino) return Response.json({ error: "El destino no existe, está inactivo o pertenece a otro tenant.", code: "DESTINATION_NOT_AVAILABLE" }, { status: 400 });
      const receiverRows = await db.UsuarioTenant.filter({ user_id: receiverId, tenant_id: tenantId }, undefined, 10);
      const receiver = (receiverRows || []).find((item: any) => item.activo !== false && (!item.empresa_id || item.empresa_id === empresaFinalId) && (!item.sede_id || item.sede_id === sedeId));
      if (!receiver) return Response.json({ error: "El receptor debe ser un miembro activo autorizado de la misma sede.", code: "RECEIVER_NOT_AUTHORIZED" }, { status: 400 });
      const duplicate = await db.RetiroCaja.filter({ tenant_id: tenantId, idempotency_key: idempotencyKey }, undefined, 1);
      if (duplicate?.length) return Response.json({ success: true, duplicate: true, retiro: duplicate[0] });
      const now = new Date();
      const timeZone = await getTimeZone(db, { tenant_id: tenantId, empresa_id: empresaFinalId, sede_id: sedeId });
      const occurredAt = now.toISOString();
      const fechaLocal = localDateFromUtc(occurredAt, timeZone);
      const retiro = await db.RetiroCaja.create({
        tenant_id: tenantId, empresa_id: empresaFinalId, sede_id: sedeId,
        monto: amount, fecha_operativa: fechaLocal, ocurrido_en: occurredAt,
        destino_id: destinoId, destino_nombre_snapshot: String(destino.nombre), tipo_destino: String(destino.nombre), motivo, notas: asText(args?.notas),
        soporte_url: asText(args?.soporte_url),
        entregado_por_user_id: String(user.id), entregado_por_email: asText(user.email),
        recibido_por_user_id: receiverId, recibido_por_email: asText(receiver.email),
        estado: "PENDIENTE_RECEPCION", idempotency_key: idempotencyKey,
        auditoria: [{ accion: "RETIRO_REGISTRADO", actor_user_id: String(user.id), actor_email: asText(user.email), fecha_utc: occurredAt, detalle: "Salida de caja registrada; pendiente confirmación del receptor." }]
      });
      const movementKey = stableKey(["RETIRO_CAJA", retiro.id, idempotencyKey]);
      const movement = await ensureMovement(db, {
        tenant_id: tenantId, empresa_id: empresaFinalId, sede_id: sedeId,
        tipo_movimiento: "RETIRO", direccion: "SALIDA", monto: amount,
        metodo_pago: "Efectivo", fecha_operativa: fechaLocal, ocurrido_en: occurredAt,
        precision_temporal: "INSTANTE", origen_entidad: "Manual", origen_id: String(retiro.id),
        origen_numero: String(retiro.id), idempotency_key: movementKey,
        estado: "CONTABILIZADO", motivo_revision: "", notas: "Retiro de efectivo: " + String(destino.nombre) + ". " + motivo,
        snapshot_origen: JSON.stringify({ retiro_id: retiro.id, destino: String(destino.nombre), receptor_id: receiverId }),
        version_motor: VERSION
      });
      await db.RetiroCaja.update(retiro.id, { movimiento_caja_id: movement.id || "" });
      return Response.json({ success: true, retiro: { ...retiro, movimiento_caja_id: movement.id || "" } });
    }

    if (args?.action === "confirmar_recepcion_retiro") {
      const retiroId = asText(args?.retiro_id);
      const retiroRows = await db.RetiroCaja.filter({ id: retiroId, tenant_id: membership.tenant_id }, undefined, 1);
      const retiro = retiroRows?.[0];
      if (!retiro) return Response.json({ error: "Retiro no encontrado en el tenant autorizado.", code: "RETIRO_NOT_FOUND" }, { status: 404 });
      if (String(retiro.recibido_por_user_id) !== String(user.id)) return Response.json({ error: "Solo el receptor designado puede confirmar la recepción.", code: "RECEIVER_ONLY" }, { status: 403 });
      if (retiro.estado === "RECIBIDO") return Response.json({ success: true, unchanged: true, retiro });
      if (retiro.estado !== "PENDIENTE_RECEPCION") return Response.json({ error: "El retiro no está pendiente de recepción.", code: "INVALID_STATUS" }, { status: 409 });
      const now = new Date().toISOString();
      const audit = Array.isArray(retiro.auditoria) ? retiro.auditoria : [];
      await db.RetiroCaja.update(retiroId, {
        estado: "RECIBIDO", recibido_en: now,
        auditoria: [...audit, { accion: "RECEPCION_CONFIRMADA", actor_user_id: String(user.id), actor_email: asText(user.email), fecha_utc: now, detalle: "El receptor confirma la recepción del efectivo." }]
      });
      if (retiro.movimiento_caja_id) {
        await db.MovimientoCaja.update(retiro.movimiento_caja_id, {
          estado: "CONTABILIZADO", motivo_revision: ""
        });
      }
      const updated = await db.RetiroCaja.filter({ id: retiroId, tenant_id: membership.tenant_id }, undefined, 1);
      return Response.json({ success: true, retiro: updated?.[0] || retiro });
    }
    const adminRoles = new Set(["superadmin", "admin_tenant", "admin_empresa", "admin_sede"]);
    if (!adminRoles.has(String(membership.rol || "")) && user.role !== "admin") {
      return Response.json({ error: "Operación reservada a administradores.", code: "ADMIN_REQUIRED" }, { status: 403 });
    }
    if (args?.action === "sync_source" && ["TransaccionPago", "Gasto"].includes(String(args.entity_name || "")) && args?.entity_id) {
      const entityName = String(args.entity_name);
      const sourceRows = await db[entityName].filter({ id: String(args.entity_id) }, undefined, 1);
      const source = sourceRows?.[0];
      if (!source) return Response.json({ error: "Registro origen no encontrado.", code: "SOURCE_NOT_FOUND" }, { status: 404 });
      const tenantAdmin = ["superadmin", "admin_tenant"].includes(String(membership.rol || "")) || user.role === "admin";
      const empresaAdmin = tenantAdmin || (membership.empresa_id === source.empresa_id && membership.rol === "admin_empresa");
      const sedeAllowed = empresaAdmin || (membership.empresa_id === source.empresa_id && membership.sede_id === source.sede_id && membership.rol === "admin_sede");
      if (membership.tenant_id !== source.tenant_id || !sedeAllowed) return Response.json({ error: "Registro origen fuera del ámbito autorizado.", code: "SOURCE_SCOPE_FORBIDDEN" }, { status: 403 });
      const timeZone = await getTimeZone(db, { tenant_id: source.tenant_id, empresa_id: source.empresa_id, sede_id: source.sede_id });
      return Response.json(await syncSource(db, entityName, source, null, timeZone));
    }
    if (args?.action === "process_batch" && args?.batch_id) {
      const batchRows = await db.ReconciliacionCajaBatch.filter({ id: String(args.batch_id), tenant_id: membership.tenant_id }, undefined, 1);
      const batch = batchRows?.[0];
      if (!batch) return Response.json({ error: "Lote no encontrado en el tenant autorizado.", code: "BATCH_NOT_FOUND" }, { status: 404 });
      const tenantAdmin = ["superadmin", "admin_tenant"].includes(String(membership.rol || "")) || user.role === "admin";
      const empresaAdmin = tenantAdmin || (membership.empresa_id === batch.empresa_id && membership.rol === "admin_empresa");
      const sedeAllowed = empresaAdmin || (membership.empresa_id === batch.empresa_id && membership.sede_id === batch.sede_id && membership.rol === "admin_sede");
      if (!sedeAllowed) return Response.json({ error: "Lote fuera del ámbito de la membresía.", code: "BATCH_SCOPE_FORBIDDEN" }, { status: 403 });
      const result = await processReconciliationBatch(db, batch, {
        tenant_id: batch.tenant_id, empresa_id: batch.empresa_id, sede_id: batch.sede_id
      });
      return Response.json(result);
    }
    return Response.json({ error: "Acción manual no implementada.", code: "ACTION_NOT_SUPPORTED" }, { status: 400 });
  } catch (error) {
    console.error("gestionarCaja:", error);
    return Response.json({ error: "No fue posible registrar el movimiento de caja." }, { status: 500 });
  }
}