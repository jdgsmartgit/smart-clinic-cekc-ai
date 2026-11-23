// Saldo real de una factura: total facturado menos lo efectivamente pagado,
// considerando los reembolsos de devoluciones de venta no canceladas.
export function calcularSaldoFactura({ total, pagos, devoluciones }) {
  const montoTotal = Number(total) || 0;
  const pagado = (pagos || []).reduce((sum, p) => sum + (Number(p?.monto) || 0), 0);
  const devuelto = (devoluciones || [])
    .filter((d) => d?.estado !== "Cancelada")
    .reduce((sum, d) => sum + (Number(d?.monto_reembolso) || 0), 0);
  const netoPagado = Math.max(0, pagado - devuelto);
  const saldo = Math.max(0, Math.min(montoTotal, montoTotal - netoPagado));
  return { pagado, devuelto, netoPagado, saldo };
}