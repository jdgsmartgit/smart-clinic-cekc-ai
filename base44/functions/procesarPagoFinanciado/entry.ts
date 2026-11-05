import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

/**
 * Se llama automáticamente cuando se crea una TransaccionPago.
 * Detecta si el método de pago es de tipo "Financiación Externa",
 * busca la negociación vigente del proveedor y registra/actualiza
 * una TransaccionFinanciada con todos los cálculos automáticos.
 */
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const payload = await req.json();

    // Puede venir desde automation (event/data) o llamada directa (transaccion_pago)
    const transaccionPago = payload.data || payload.transaccion_pago;
    if (!transaccionPago) {
      return Response.json({ error: 'No se proporcionó transaccion_pago' }, { status: 400 });
    }

    const { metodo, monto, factura_id, factura_numero, orden_id, orden_numero, fecha, sede_id, empresa_id, tenant_id } = transaccionPago;

    // Un pago sin tenant no puede generar una obligación financiera multi-tenant.
    if (!tenant_id) {
      return Response.json({ error: 'Transacción de pago sin tenant_id; operación bloqueada' }, { status: 403 });
    }

    if (!metodo || !monto || monto <= 0) {
      return Response.json({ skipped: true, reason: 'Monto inválido o sin método' });
    }

    // 1. Buscar el MetodoPago por nombre y verificar que sea Financiación Externa
    const metodosPago = await base44.asServiceRole.entities.MetodoPago.filter({ nombre: metodo });
    const metodoPago = metodosPago?.[0];

    if (!metodoPago || metodoPago.tipo !== 'Financiación Externa' || !metodoPago.proveedor_financiero_id) {
      return Response.json({ skipped: true, reason: 'Método no es Financiación Externa o sin proveedor vinculado' });
    }

    const proveedorId = metodoPago.proveedor_financiero_id;

    // 2. Obtener configuración del proveedor financiero
    const proveedores = await base44.asServiceRole.entities.ProveedorFinanciero.filter({ id: proveedorId });
    const proveedor = proveedores?.[0];

    if (!proveedor || !proveedor.estado) {
      return Response.json({ skipped: true, reason: 'Proveedor inactivo o no encontrado' });
    }

    // 3. Buscar la negociación vigente activa
    const hoy = new Date().toISOString().slice(0, 10);
    const negociaciones = await base44.asServiceRole.entities.NegociacionFinanciera.filter({
      proveedor_id: proveedorId,
      activo: true
    });

    // Filtrar vigentes por fecha
    const negVigentes = negociaciones.filter(n => {
      const inicioOk = !n.fecha_inicio || n.fecha_inicio <= hoy;
      const finOk = !n.fecha_fin || n.fecha_fin >= hoy;
      return inicioOk && finOk;
    });

    const negociacion = negVigentes[0] || negociaciones[0];
    if (!negociacion) {
      return Response.json({ skipped: true, reason: 'No hay negociación activa para este proveedor' });
    }

    // 4. Obtener descuentos activos del proveedor
    const descuentos = await base44.asServiceRole.entities.DescuentoAjuste.filter({
      proveedor_id: proveedorId,
      activo: true
    });

    // 5. Calcular comisión y descuentos
    const valorBruto = Number(monto);
    let comision = 0;
    const tipoComision = negociacion.tipo_comision || 'porcentaje';

    if (tipoComision === 'porcentaje') {
      comision = valorBruto * ((Number(negociacion.comision_porcentaje) || 0) / 100);
    } else if (tipoComision === 'fija') {
      comision = Number(negociacion.comision_fija) || 0;
    } else { // mixta
      comision = valorBruto * ((Number(negociacion.comision_porcentaje) || 0) / 100) + (Number(negociacion.comision_fija) || 0);
    }

    let descuentosTotal = 0;
    for (const d of descuentos) {
      const base = d.aplicar_cuando === 'antes_comision' ? valorBruto : valorBruto - comision;
      descuentosTotal += d.tipo === 'porcentaje'
        ? base * ((Number(d.valor) || 0) / 100)
        : (Number(d.valor) || 0);
    }

    comision = Math.round(comision * 100) / 100;
    descuentosTotal = Math.round(descuentosTotal * 100) / 100;
    const valorNeto = Math.round((valorBruto - comision - descuentosTotal) * 100) / 100;

    // 6. Calcular fecha corte y fecha estimada desembolso
    const fechaFactura = fecha ? fecha.slice(0, 10) : hoy;
    let fechaBase = fechaFactura;

    if (proveedor.tipo_calculo_plazo === 'desde_corte' || proveedor.tipo_calculo_plazo === 'siguiente_ciclo') {
      fechaBase = calcularFechaCorte(fechaFactura, proveedor);
    }

    const totalDias = (Number(negociacion.plazo_dias) || 0) + (Number(negociacion.dias_tolerancia) || 0);
    const fechaDesembolso = addDias(fechaBase, totalDias);

    // 7. Crear o actualizar TransaccionFinanciada
    // Evitar duplicados: buscar si ya existe para esta transacción de pago
    const existing = factura_id
      ? await base44.asServiceRole.entities.TransaccionFinanciada.filter({
          factura_id: factura_id,
          proveedor_id: proveedorId,
          tenant_id
        })
      : [];

    const record = {
      factura_id: factura_id || null,
      factura_numero: factura_numero || orden_numero || null,
      proveedor_id: proveedorId,
      proveedor_nombre: proveedor.nombre,
      negociacion_id: negociacion.id,
      negociacion_nombre: negociacion.nombre,
      fecha_factura: fechaFactura,
      fecha_corte_estimada: fechaBase,
      fecha_estimada_desembolso: fechaDesembolso,
      valor_bruto: valorBruto,
      comision_esperada: comision,
      descuentos_esperados: descuentosTotal,
      valor_neto_esperado: valorNeto,
      estado: 'pendiente',
      ...(sede_id && { sede_id }),
      ...(empresa_id && { empresa_id }),
      ...(tenant_id && { tenant_id }),
    };

    let resultado;
    if (existing && existing.length > 0) {
      // Actualizar el registro existente sumando montos si es un abono adicional
      const prev = existing[0];
      const nuevoBruto = (Number(prev.valor_bruto) || 0) + valorBruto;
      let nuevaComision = 0;
      if (tipoComision === 'porcentaje') {
        nuevaComision = nuevoBruto * ((Number(negociacion.comision_porcentaje) || 0) / 100);
      } else if (tipoComision === 'fija') {
        nuevaComision = comision; // fija no cambia por monto
      } else {
        nuevaComision = nuevoBruto * ((Number(negociacion.comision_porcentaje) || 0) / 100) + (Number(negociacion.comision_fija) || 0);
      }
      let nuevoDesc = 0;
      for (const d of descuentos) {
        const base = d.aplicar_cuando === 'antes_comision' ? nuevoBruto : nuevoBruto - nuevaComision;
        nuevoDesc += d.tipo === 'porcentaje' ? base * ((Number(d.valor) || 0) / 100) : (Number(d.valor) || 0);
      }
      nuevaComision = Math.round(nuevaComision * 100) / 100;
      nuevoDesc = Math.round(nuevoDesc * 100) / 100;

      await base44.asServiceRole.entities.TransaccionFinanciada.update(prev.id, {
        valor_bruto: Math.round(nuevoBruto * 100) / 100,
        comision_esperada: nuevaComision,
        descuentos_esperados: nuevoDesc,
        valor_neto_esperado: Math.round((nuevoBruto - nuevaComision - nuevoDesc) * 100) / 100,
        fecha_corte_estimada: fechaBase,
        fecha_estimada_desembolso: fechaDesembolso,
        negociacion_id: negociacion.id,
        negociacion_nombre: negociacion.nombre,
        tenant_id,
        empresa_id: empresa_id || prev.empresa_id || null,
        sede_id: sede_id || prev.sede_id || null,
      });
      resultado = { accion: 'actualizado', id: prev.id };
    } else {
      const created = await base44.asServiceRole.entities.TransaccionFinanciada.create(record);
      resultado = { accion: 'creado', id: created?.id };
    }

    return Response.json({ success: true, ...resultado, proveedor: proveedor.nombre, negociacion: negociacion.nombre, valor_bruto: valorBruto, comision, valor_neto: valorNeto });

  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 500 });
  }
});

// ---- Helpers (inlineados, no se pueden importar) ----

function calcularFechaCorte(fechaFactura: string, proveedor: Record<string, any>): string {
  const { frecuencia_corte, dias_corte } = proveedor;
  if (!frecuencia_corte || frecuencia_corte === 'diaria') return fechaFactura;

  const fecha = new Date(fechaFactura + 'T12:00:00');
  const dia = fecha.getDate();
  const mes = fecha.getMonth();
  const anio = fecha.getFullYear();

  const diasArr = (dias_corte || '30')
    .split(',')
    .map((d: string) => parseInt(d.trim()))
    .filter((d: number) => !isNaN(d) && d > 0)
    .sort((a: number, b: number) => a - b);

  if (diasArr.length === 0) diasArr.push(30);

  let targetDia = diasArr.find((d: number) => d >= dia);
  let targetMes = mes;
  let targetAnio = anio;

  if (targetDia === undefined) {
    targetDia = diasArr[0];
    targetMes = mes + 1;
    if (targetMes > 11) { targetMes = 0; targetAnio++; }
  }

  const diasEnMes = new Date(targetAnio, targetMes + 1, 0).getDate();
  targetDia = Math.min(targetDia, diasEnMes);

  return `${targetAnio}-${String(targetMes + 1).padStart(2, '0')}-${String(targetDia).padStart(2, '0')}`;
}

function addDias(dateStr: string, dias: number): string {
  const d = new Date(dateStr + 'T12:00:00');
  d.setDate(d.getDate() + dias);
  return d.toISOString().slice(0, 10);
}