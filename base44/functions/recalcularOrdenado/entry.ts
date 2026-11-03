import { createClientFromRequest } from 'npm:@base44/sdk@0.8.23';

const ESTADOS_OC_ACTIVOS = ["POR_RECIBIR", "RECIBIDA_PARCIAL"];
const ESTADOS_TRF_ACTIVOS = ["POR_RECIBIR", "RECIBIDA_PARCIAL"];

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);

  // Obtener todas las OC activas
  const todasOC = await base44.asServiceRole.entities.OrdenCompra.list();
  const ocActivasIds = new Set(todasOC.filter(oc => ESTADOS_OC_ACTIVOS.includes(oc.estado)).map(oc => oc.id));

  // Obtener todas las Transferencias activas
  const todasTRF = await base44.asServiceRole.entities.Transferencia.list();
  const trfActivasIds = new Set(todasTRF.filter(t => ESTADOS_TRF_ACTIVOS.includes(t.estado)).map(t => t.id));

  // Obtener todas las líneas de OC y Transferencia
  const [lineasOC, lineasTRF, inventario] = await Promise.all([
    base44.asServiceRole.entities.LineaOrdenCompra.list(),
    base44.asServiceRole.entities.LineaTransferencia.list(),
    base44.asServiceRole.entities.Inventario.list(),
  ]);

  // Sumar cantidad_pendiente por producto_id de OCs activas
  const ordenadoMap = {};
  for (const l of lineasOC) {
    if (ocActivasIds.has(l.orden_compra_id) && l.producto_id) {
      ordenadoMap[l.producto_id] = (ordenadoMap[l.producto_id] || 0) + (l.cantidad_pendiente || 0);
    }
  }

  // Sumar cantidad_pendiente por producto_id de Transferencias activas
  for (const l of lineasTRF) {
    const productoDestinoId = l.producto_destino_id || l.producto_id;
    if (trfActivasIds.has(l.transferencia_id) && productoDestinoId) {
      ordenadoMap[productoDestinoId] = (ordenadoMap[productoDestinoId] || 0) + (l.cantidad_pendiente || 0);
    }
  }

  // Actualizar stock_ordenado en cada producto del inventario
  const updates = inventario.map(prod => {
    const nuevoOrdenado = Math.max(0, ordenadoMap[prod.id] || 0);
    if ((prod.stock_ordenado || 0) !== nuevoOrdenado) {
      return base44.asServiceRole.entities.Inventario.update(prod.id, { stock_ordenado: nuevoOrdenado });
    }
    return Promise.resolve();
  });

  await Promise.all(updates);

  return Response.json({ ok: true, updated: inventario.length, map: ordenadoMap });
});