import { base44 } from "@/api/base44Client";

const obtenerItems = async (consulta) => (await consulta).items || [];

export async function validarVentaConsolidadaPersistida({ ordenId, facturaId, pagoIds }) {
  const idsPago = [...new Set((Array.isArray(pagoIds) ? pagoIds : []).filter(Boolean))];
  if (!ordenId || !facturaId || idsPago.length === 0) {
    return { valida: false, motivo: "Faltan referencias persistidas de orden, factura o pagos." };
  }

  const facturas = await obtenerItems(base44.entities.Factura.filter(
    { id: facturaId, orden_id: ordenId },
    { limit: 1 }
  ));
  const factura = facturas[0];
  if (!factura || factura.estado_factura !== "Facturada") {
    return { valida: false, motivo: "La factura no está persistida, relacionada con la orden o facturada." };
  }

  const pagos = await obtenerItems(base44.entities.TransaccionPago.filter(
    { id: { $in: idsPago }, factura_id: factura.id, orden_id: ordenId },
    { limit: 5000 }
  ));
  if (pagos.length !== idsPago.length) {
    return { valida: false, motivo: "No están persistidos todos los pagos requeridos para la factura." };
  }

  return { valida: true, factura, pagos };
}