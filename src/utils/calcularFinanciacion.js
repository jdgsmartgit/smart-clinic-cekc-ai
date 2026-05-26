/**
 * Utilidades para calcular fechas de desembolso, comisiones y valores netos
 * para proveedores de financiación externa (Sistecrédito, Addi, etc.)
 */

export function calcularFechaCorte(fechaFactura, proveedor) {
  const { frecuencia_corte, dias_corte } = proveedor;
  if (!frecuencia_corte || frecuencia_corte === "diaria") return fechaFactura;

  const fecha = new Date(fechaFactura + "T12:00:00");
  const dia = fecha.getDate();
  const mes = fecha.getMonth();
  const anio = fecha.getFullYear();

  const diasArr = (dias_corte || "30")
    .split(",")
    .map(d => parseInt(d.trim()))
    .filter(d => !isNaN(d) && d > 0)
    .sort((a, b) => a - b);

  if (diasArr.length === 0) diasArr.push(30);

  let targetDia = diasArr.find(d => d >= dia);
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

export function addDias(dateStr, dias) {
  const d = new Date(dateStr + "T12:00:00");
  d.setDate(d.getDate() + dias);
  return d.toISOString().slice(0, 10);
}

export function calcularFechaDesembolso(fechaBase, negociacion) {
  const total = (Number(negociacion.plazo_dias) || 0) + (Number(negociacion.dias_tolerancia) || 0);
  return addDias(fechaBase, total);
}

export function calcularComisionYDescuentos(valorBruto, negociacion, descuentos = []) {
  let comision = 0;
  const tipo = negociacion.tipo_comision || "porcentaje";

  if (tipo === "porcentaje") {
    comision = valorBruto * ((Number(negociacion.comision_porcentaje) || 0) / 100);
  } else if (tipo === "fija") {
    comision = Number(negociacion.comision_fija) || 0;
  } else {
    comision = valorBruto * ((Number(negociacion.comision_porcentaje) || 0) / 100) + (Number(negociacion.comision_fija) || 0);
  }

  let descuentosTotal = 0;
  (descuentos || []).filter(d => d.activo !== false).forEach(d => {
    const base = d.aplicar_cuando === "antes_comision" ? valorBruto : valorBruto - comision;
    descuentosTotal += d.tipo === "porcentaje"
      ? base * ((Number(d.valor) || 0) / 100)
      : (Number(d.valor) || 0);
  });

  return {
    comision: Math.round(comision * 100) / 100,
    descuentosTotal: Math.round(descuentosTotal * 100) / 100,
    valorNeto: Math.round((valorBruto - comision - descuentosTotal) * 100) / 100,
  };
}

/**
 * Calcula todos los valores financieros para una transacción financiada.
 * @param {object} factura - { fecha, total }
 * @param {object} proveedor - ProveedorFinanciero record
 * @param {object} negociacion - NegociacionFinanciera record
 * @param {Array} descuentos - DescuentoAjuste records para este proveedor
 */
export function calcularFinanciacion({ factura, proveedor, negociacion, descuentos = [] }) {
  const fechaFactura = factura.fecha || new Date().toISOString().slice(0, 10);
  const valorBruto = Number(factura.total || factura.valor_bruto || 0);

  let fechaBase = fechaFactura;
  if (proveedor.tipo_calculo_plazo === "desde_corte" || proveedor.tipo_calculo_plazo === "siguiente_ciclo") {
    fechaBase = calcularFechaCorte(fechaFactura, proveedor);
  }

  const fechaEstimadaDesembolso = calcularFechaDesembolso(fechaBase, negociacion);
  const { comision, descuentosTotal, valorNeto } = calcularComisionYDescuentos(valorBruto, negociacion, descuentos);

  return {
    fecha_factura: fechaFactura,
    fecha_corte_estimada: fechaBase,
    fecha_estimada_desembolso: fechaEstimadaDesembolso,
    valor_bruto: valorBruto,
    comision_esperada: comision,
    descuentos_esperados: descuentosTotal,
    valor_neto_esperado: valorNeto,
  };
}