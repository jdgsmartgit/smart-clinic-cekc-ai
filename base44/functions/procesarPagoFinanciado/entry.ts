import { createClientFromRequest } from "npm:@base44/sdk@0.8.25";

const WORKFLOW_SECRET_NAME = "FINANCED_PAYMENT_WORKFLOW_TOKEN";
const ADMIN_ROLES = new Set(["superadmin", "admin_tenant", "admin_empresa", "admin_sede"]);
const PAYMENT_PERMISSIONS = new Set(["ventas:crear", "ventas:editar", "finanzas:editar", "pagos:gestionar"]);

function response(status: number, body: Record<string, unknown>) {
  return Response.json(body, { status });
}

function safeEqual(left: string, right: string) {
  if (!left || !right || left.length !== right.length) return false;
  let mismatch = 0;
  for (let i = 0; i < left.length; i++) mismatch |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return mismatch === 0;
}

function canAccessPayment(membership: any, scope: any) {
  if (!membership || membership.tenant_id !== scope.tenant_id) return false;
  if (membership.rol === "superadmin" || membership.rol === "admin_tenant") return true;
  if (membership.empresa_id !== scope.empresa_id) return false;
  if (membership.rol === "admin_empresa") return true;
  return membership.sede_id === scope.sede_id;
}

async function authorizeManualCaller(db: any, user: any, scope: any) {
  const memberships = await db.UsuarioTenant.filter({ user_id: user.id }, undefined, 100);
  const active = (memberships || []).filter((item: any) => item.activo !== false);
  if (active.length > 1) return { error: response(409, { error: "Múltiples membresías activas; operación bloqueada.", code: "AMBIGUOUS_MEMBERSHIP" }) };

  const membership = active[0] || null;
  const platformAdmin = !membership && (memberships || []).length === 0 && user.role === "admin";
  if (!membership && !platformAdmin) {
    return { error: response(403, { error: "Se requiere una membresía activa.", code: "ACTIVE_MEMBERSHIP_REQUIRED" }) };
  }
  if (!platformAdmin && !canAccessPayment(membership, scope)) {
    return { error: response(403, { error: "La transacción está fuera del ámbito autorizado.", code: "PAYMENT_SCOPE_FORBIDDEN" }) };
  }

  if (!platformAdmin && !ADMIN_ROLES.has(String(membership?.rol || ""))) {
    const roleIds: string[] = [...new Set((Array.isArray(user.assigned_roles) ? user.assigned_roles : []).filter((value: unknown): value is string => typeof value === "string" && value.length > 0))];
    const roleRows = await Promise.all(roleIds.map((id: string) => db.Role.filter({ id }, undefined, 1)));
    const roles = roleRows.flat().filter((role: any) =>
      role?.activo !== false &&
      (!role.tenant_id || role.tenant_id === scope.tenant_id) &&
      (!role.empresa_id || role.empresa_id === scope.empresa_id) &&
      (!role.sede_id || role.sede_id === scope.sede_id)
    );
    const permissions = new Set(roles.flatMap((role: any) => Array.isArray(role.permissions) ? role.permissions : []));
    if (![...PAYMENT_PERMISSIONS].some(permission => permissions.has(permission))) {
      return { error: response(403, { error: "No tienes permiso para gestionar pagos financiados.", code: "PERMISSION_DENIED" }) };
    }
  }
  return { ok: true };
}

async function setPaymentState(db: any, paymentId: string, lockId: string, patch: Record<string, unknown>) {
  await db.TransaccionPago.updateMany(
    { id: paymentId, financiacion_lock_id: lockId },
    { $set: patch }
  );
}

function calcularFechaCorte(fechaFactura: string, proveedor: Record<string, any>): string {
  const { frecuencia_corte, dias_corte } = proveedor;
  if (!frecuencia_corte || frecuencia_corte === "diaria") return fechaFactura;

  const fecha = new Date(fechaFactura + "T12:00:00");
  const dia = fecha.getDate();
  const mes = fecha.getMonth();
  const anio = fecha.getFullYear();
  const diasArr = (dias_corte || "30")
    .split(",")
    .map((value: string) => parseInt(value.trim(), 10))
    .filter((value: number) => !isNaN(value) && value > 0)
    .sort((a: number, b: number) => a - b);

  if (diasArr.length === 0) diasArr.push(30);
  let targetDia = diasArr.find((value: number) => value >= dia);
  let targetMes = mes;
  let targetAnio = anio;
  if (targetDia === undefined) {
    targetDia = diasArr[0];
    targetMes = mes + 1;
    if (targetMes > 11) { targetMes = 0; targetAnio++; }
  }
  const diasEnMes = new Date(targetAnio, targetMes + 1, 0).getDate();
  targetDia = Math.min(targetDia, diasEnMes);
  return `${targetAnio}-${String(targetMes + 1).padStart(2, "0")}-${String(targetDia).padStart(2, "0")}`;
}

function addDias(dateStr: string, dias: number): string {
  const date = new Date(dateStr + "T12:00:00");
  date.setDate(date.getDate() + dias);
  return date.toISOString().slice(0, 10);
}

function calcularTotales(bruto: number, negociacion: any, descuentos: any[]) {
  const tipoComision = negociacion.tipo_comision || "porcentaje";
  let comision = 0;
  if (tipoComision === "porcentaje") {
    comision = bruto * ((Number(negociacion.comision_porcentaje) || 0) / 100);
  } else if (tipoComision === "fija") {
    comision = Number(negociacion.comision_fija) || 0;
  } else {
    comision = bruto * ((Number(negociacion.comision_porcentaje) || 0) / 100) + (Number(negociacion.comision_fija) || 0);
  }

  let descuentoTotal = 0;
  for (const descuento of descuentos) {
    const base = descuento.aplicar_cuando === "antes_comision" ? bruto : bruto - comision;
    descuentoTotal += descuento.tipo === "porcentaje"
      ? base * ((Number(descuento.valor) || 0) / 100)
      : (Number(descuento.valor) || 0);
  }

  comision = Math.round(comision * 100) / 100;
  descuentoTotal = Math.round(descuentoTotal * 100) / 100;
  return {
    comision,
    descuentos: descuentoTotal,
    neto: Math.round((bruto - comision - descuentoTotal) * 100) / 100
  };
}

async function aggregatePayment(db: any, payment: any, provider: any, negotiation: any, discounts: any[], invoice: any, scope: any, fechaFactura: string, fechaBase: string, fechaDesembolso: string) {
  const entity = db.TransaccionFinanciada;
  const filter = {
    factura_id: invoice.id,
    proveedor_id: provider.id,
    tenant_id: scope.tenant_id,
    empresa_id: scope.empresa_id
  };
  const existingRows = await entity.filter(filter, "-created_date", 10);
  if ((existingRows || []).length > 1) {
    throw new Error("FINANCED_RECORD_DUPLICATE");
  }

  const existing = existingRows?.[0] || null;
  if (!existing) {
    const totals = calcularTotales(Number(payment.monto), negotiation, discounts);
    const created = await entity.create({
      factura_id: invoice.id,
      factura_numero: invoice.numero || payment.factura_numero || null,
      proveedor_id: provider.id,
      proveedor_nombre: provider.nombre,
      negociacion_id: negotiation.id,
      negociacion_nombre: negotiation.nombre,
      fecha_factura: fechaFactura,
      fecha_corte_estimada: fechaBase,
      fecha_estimada_desembolso: fechaDesembolso,
      valor_bruto: Number(payment.monto),
      comision_esperada: totals.comision,
      descuentos_esperados: totals.descuentos,
      valor_neto_esperado: totals.neto,
      estado: "pendiente",
      tenant_id: scope.tenant_id,
      empresa_id: scope.empresa_id,
      sede_id: scope.sede_id,
      transaccion_pago_ids: [payment.id]
    });
    return { id: created?.id, accion: "creado" };
  }

  for (let attempt = 0; attempt < 6; attempt++) {
    const currentRows = await entity.filter({ id: existing.id }, undefined, 1);
    const current = currentRows?.[0];
    if (!current) throw new Error("FINANCED_RECORD_NOT_FOUND");
    const processedIds = Array.isArray(current.transaccion_pago_ids) ? current.transaccion_pago_ids : [];
    if (processedIds.includes(payment.id)) return { id: current.id, accion: "duplicado" };

    const nextGross = Math.round(((Number(current.valor_bruto) || 0) + Number(payment.monto)) * 100) / 100;
    const totals = calcularTotales(nextGross, negotiation, discounts);
    const compareQuery: Record<string, any> = {
      id: current.id,
      valor_bruto: current.valor_bruto ?? 0,
      transaccion_pago_ids: Array.isArray(current.transaccion_pago_ids)
        ? current.transaccion_pago_ids
        : { $exists: false }
    };
    const update = await entity.updateMany(compareQuery, {
      $set: {
        valor_bruto: nextGross,
        comision_esperada: totals.comision,
        descuentos_esperados: totals.descuentos,
        valor_neto_esperado: totals.neto,
        fecha_corte_estimada: fechaBase,
        fecha_estimada_desembolso: fechaDesembolso,
        negociacion_id: negotiation.id,
        negociacion_nombre: negotiation.nombre,
        transaccion_pago_ids: [...processedIds, payment.id]
      }
    });
    const afterRows = await entity.filter({ id: current.id }, undefined, 1);
    const after = afterRows?.[0];
    if (Array.isArray(after?.transaccion_pago_ids) && after.transaccion_pago_ids.includes(payment.id)) {
      return { id: current.id, accion: "actualizado" };
    }
    if (Number(update?.updated || 0) === 0) continue;
  }
  throw new Error("FINANCED_CONCURRENT_UPDATE");
}

Deno.serve(async (req: Request) => {
  let paymentId = "";
  let lockId = "";
  let db: any = null;
  try {
    if (req.method !== "POST") return response(405, { error: "Método no permitido." });
    const base44 = createClientFromRequest(req);
    db = base44.asServiceRole.entities;

    const payload = await req.json().catch(() => ({}));
    const suppliedToken = String(payload?.workflow_token || payload?.args?.workflow_token || payload?.input?.workflow_token || "");
    const expectedToken = Deno.env.get(WORKFLOW_SECRET_NAME) || "";
    const trustedWorkflow = safeEqual(suppliedToken, expectedToken);

    const user = await base44.auth.me().catch(() => null);
    if (!trustedWorkflow && !user) {
      return response(401, { error: "Autenticación requerida.", code: "AUTHENTICATION_REQUIRED" });
    }

    const triggerData = payload?.data || payload?.event?.data || payload?.trigger?.data || payload?.transaccion_pago || null;
    paymentId = String(triggerData?.id || payload?.entity_id || payload?.event?.entity_id || payload?.transaccion_pago_id || "");
    if (!paymentId) return response(400, { error: "Se requiere el ID persistido de la transacción de pago.", code: "PAYMENT_ID_REQUIRED" });

    const paymentRows = await db.TransaccionPago.filter({ id: paymentId }, undefined, 1);
    const payment = paymentRows?.[0];
    if (!payment) return response(404, { error: "Transacción de pago no encontrada.", code: "PAYMENT_NOT_FOUND" });

    const scope = {
      tenant_id: String(payment.tenant_id || ""),
      empresa_id: String(payment.empresa_id || ""),
      sede_id: String(payment.sede_id || "")
    };
    if (!scope.tenant_id || !scope.empresa_id || !scope.sede_id) {
      return response(409, { error: "La transacción no tiene un ámbito completo; procesamiento bloqueado.", code: "PAYMENT_SCOPE_INCOMPLETE" });
    }

    if (user && !trustedWorkflow) {
      const authz = await authorizeManualCaller(db, user, scope);
      if (authz.error) return authz.error;
    }

    const invoiceRows = await db.Factura.filter({ id: payment.factura_id }, undefined, 1);
    const invoice = invoiceRows?.[0];
    if (!invoice) return response(404, { error: "Factura de origen no encontrada.", code: "INVOICE_NOT_FOUND" });
    if (invoice.tenant_id !== scope.tenant_id || invoice.empresa_id !== scope.empresa_id || invoice.sede_id !== scope.sede_id) {
      return response(403, { error: "La factura y el pago no comparten el mismo ámbito.", code: "INVOICE_SCOPE_MISMATCH" });
    }
    if (payment.orden_id && invoice.orden_id && payment.orden_id !== invoice.orden_id) {
      return response(409, { error: "La orden del pago no coincide con la factura.", code: "PAYMENT_INVOICE_MISMATCH" });
    }

    const amount = Number(payment.monto);
    if (!Number.isFinite(amount) || amount <= 0 || !String(payment.metodo || "").trim()) {
      return response(400, { error: "La transacción persistida tiene monto o método inválido.", code: "INVALID_PAYMENT_RECORD" });
    }

    if (["PROCESADO", "NO_APLICA"].includes(String(payment.financiacion_estado || ""))) {
      return response(200, { success: true, duplicate: true, estado: payment.financiacion_estado });
    }

    lockId = crypto.randomUUID();
    const staleBefore = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    await db.TransaccionPago.updateMany({
      id: paymentId,
      $or: [
        { financiacion_estado: "PENDIENTE" },
        { financiacion_estado: "ERROR" },
        { financiacion_estado: { $exists: false } },
        { financiacion_estado: "PROCESANDO", financiacion_procesando_en: { $lt: staleBefore } }
      ]
    }, {
      $set: {
        financiacion_estado: "PROCESANDO",
        financiacion_procesando_en: new Date().toISOString(),
        financiacion_lock_id: lockId,
        financiacion_error: ""
      }
    });

    const claimedRows = await db.TransaccionPago.filter({ id: paymentId }, undefined, 1);
    const claimed = claimedRows?.[0];
    if (!claimed || claimed.financiacion_lock_id !== lockId) {
      const state = String(claimed?.financiacion_estado || "PENDIENTE");
      return response(409, {
        success: false,
        duplicate: state === "PROCESADO" || state === "NO_APLICA",
        code: state === "PROCESANDO" ? "PAYMENT_PROCESSING" : "PAYMENT_ALREADY_CLAIMED",
        estado: state
      });
    }

    const methodRows = await db.MetodoPago.filter({
      nombre: String(payment.metodo),
      tenant_id: scope.tenant_id
    }, undefined, 20);
    const methods = (methodRows || []).filter((method: any) =>
      method.activo !== false &&
      (!method.empresa_id || method.empresa_id === scope.empresa_id) &&
      (!method.sede_id || method.sede_id === scope.sede_id)
    );
    if (methods.length > 1) throw new Error("PAYMENT_METHOD_AMBIGUOUS");
    const method = methods[0];

    if (!method || method.tipo !== "Financiación Externa" || !method.proveedor_financiero_id) {
      await setPaymentState(db, paymentId, lockId, {
        financiacion_estado: "NO_APLICA",
        financiacion_procesada_en: new Date().toISOString(),
        financiacion_lock_id: ""
      });
      return response(200, { success: true, skipped: true, reason: "El método persistido no corresponde a financiación externa." });
    }

    const providerRows = await db.ProveedorFinanciero.filter({
      id: method.proveedor_financiero_id,
      tenant_id: scope.tenant_id
    }, undefined, 2);
    const provider = providerRows?.[0];
    if (providerRows?.length > 1) throw new Error("FINANCIAL_PROVIDER_AMBIGUOUS");
    if (!provider || provider.estado !== true ||
        (provider.empresa_id && provider.empresa_id !== scope.empresa_id) ||
        (provider.sede_id && provider.sede_id !== scope.sede_id)) {
      await setPaymentState(db, paymentId, lockId, {
        financiacion_estado: "NO_APLICA",
        financiacion_procesada_en: new Date().toISOString(),
        financiacion_lock_id: ""
      });
      return response(200, { success: true, skipped: true, reason: "Proveedor financiero inactivo o fuera del ámbito del pago." });
    }

    const today = new Date().toISOString().slice(0, 10);
    const negotiationRows = await db.NegociacionFinanciera.filter({
      proveedor_id: provider.id,
      tenant_id: scope.tenant_id,
      activo: true
    }, "-fecha_inicio", 100);
    const negotiations = (negotiationRows || []).filter((item: any) =>
      (!item.empresa_id || item.empresa_id === scope.empresa_id) &&
      (!item.sede_id || item.sede_id === scope.sede_id) &&
      (!item.fecha_inicio || item.fecha_inicio <= today) &&
      (!item.fecha_fin || item.fecha_fin >= today)
    );
    if (negotiations.length === 0) {
      await setPaymentState(db, paymentId, lockId, {
        financiacion_estado: "NO_APLICA",
        financiacion_procesada_en: new Date().toISOString(),
        financiacion_lock_id: ""
      });
      return response(200, { success: true, skipped: true, reason: "No existe negociación financiera vigente para el ámbito del pago." });
    }
    const negotiation = negotiations[0];

    const discountRows = await db.DescuentoAjuste.filter({
      proveedor_id: provider.id,
      tenant_id: scope.tenant_id,
      activo: true
    }, undefined, 500);
    const discounts = (discountRows || []).filter((item: any) =>
      (!item.empresa_id || item.empresa_id === scope.empresa_id) &&
      (!item.sede_id || item.sede_id === scope.sede_id)
    );

    const paymentDate = String(payment.fecha || invoice.fecha_venta || today);
    const fechaFactura = paymentDate.slice(0, 10);
    const fechaBase = ["desde_corte", "siguiente_ciclo"].includes(String(provider.tipo_calculo_plazo))
      ? calcularFechaCorte(fechaFactura, provider)
      : fechaFactura;
    const totalDays = (Number(negotiation.plazo_dias) || 0) + (Number(negotiation.dias_tolerancia) || 0);
    const fechaDesembolso = addDias(fechaBase, totalDays);

    const result = await aggregatePayment(db, payment, provider, negotiation, discounts, invoice, scope, fechaFactura, fechaBase, fechaDesembolso);
    await setPaymentState(db, paymentId, lockId, {
      financiacion_estado: "PROCESADO",
      financiacion_procesada_en: new Date().toISOString(),
      financiacion_transaccion_id: result.id || "",
      financiacion_lock_id: "",
      financiacion_error: ""
    });

    return response(200, {
      success: true,
      accion: result.accion,
      transaccion_financiada_id: result.id || null,
      transaccion_pago_id: paymentId
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "FINANCED_PAYMENT_FAILED";
    if (db && paymentId && lockId) {
      try {
        await setPaymentState(db, paymentId, lockId, {
          financiacion_estado: "ERROR",
          financiacion_error: code.slice(0, 120),
          financiacion_lock_id: ""
        });
      } catch (stateError) {
        console.error("No se pudo marcar el estado del pago financiado:", stateError);
      }
    }
    console.error("procesarPagoFinanciado:", code);
    return response(500, { error: "No fue posible procesar el pago financiado.", code: "FINANCED_PAYMENT_FAILED" });
  }
});
