import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { factura_id } = await req.json();
    if (!factura_id) return Response.json({ error: 'factura_id requerido' }, { status: 400 });

    // 1. Obtener la factura
    const facturas = await base44.asServiceRole.entities.Factura.filter({ id: factura_id });
    const factura = facturas[0];
    if (!factura) return Response.json({ error: 'Factura no encontrada' }, { status: 404 });

    // 2. Eliminar todas las TransaccionPago asociadas
    const transacciones = await base44.asServiceRole.entities.TransaccionPago.filter({ factura_id });
    for (const t of transacciones) {
      await base44.asServiceRole.entities.TransaccionPago.delete(t.id);
    }

    // 3. Revertir la OrdenVenta asociada si existe
    if (factura.orden_id) {
      const ordenes = await base44.asServiceRole.entities.OrdenVenta.filter({ id: factura.orden_id });
      if (ordenes.length > 0) {
        await base44.asServiceRole.entities.OrdenVenta.update(factura.orden_id, {
          estado: 'Cancelada'
        });
      }
    }

    // 4. Eliminar la factura
    await base44.asServiceRole.entities.Factura.delete(factura_id);

    return Response.json({ success: true, transacciones_eliminadas: transacciones.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});