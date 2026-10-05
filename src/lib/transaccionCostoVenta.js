import { base44 } from "@/api/base44Client";

export function generarIdempotencyKeyCostoVenta({ tenantId, lineaOrdenId }) {
  return `${tenantId || "global"}_${lineaOrdenId}_COSTO_VENTA`;
}

export async function registrarCostosVentaOrden({ ordenId, factura, pagoIds, autor, configRegional }) {
  const response = await base44.functions.invoke("registrarCostosVentaOrden", {
    ordenId,
    facturaId: factura?.id,
    pagoIds,
    autor,
    configRegional,
  });
  return response.data;
}