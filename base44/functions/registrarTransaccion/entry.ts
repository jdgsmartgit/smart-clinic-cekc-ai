import { createClientFromRequest } from 'npm:@base44/sdk@0.8.23';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { 
      tipo_movimiento, 
      documento, 
      documento_id, 
      lineas,
      usuario 
    } = await req.json();

    if (!tipo_movimiento || !documento || !lineas || lineas.length === 0) {
      return Response.json({ error: 'Datos incompletos' }, { status: 400 });
    }

    const transacciones = [];
    const tipo = ['Orden de Compra', 'Transferencia Recibo', 'Devolución de OC'].includes(tipo_movimiento) ? 'Ingreso' : 'Salida';

    for (const linea of lineas) {
      if (!linea.inventario_id || !linea.cantidad) continue;

      const inventario = await base44.entities.Inventario.get(linea.inventario_id);
      const stock_actual = inventario?.stock_actual || 0;
      const nuevo_stock = tipo === 'Ingreso' 
        ? stock_actual + Number(linea.cantidad) 
        : stock_actual - Number(linea.cantidad);

      const tx = {
        fecha: new Date().toISOString(),
        tipo_movimiento,
        tipo,
        documento,
        documento_id,
        inventario_id: linea.inventario_id,
        producto_codigo: inventario?.codigo || '',
        producto_nombre: inventario?.nombre || '',
        cantidad: Number(linea.cantidad),
        nuevo_stock: Math.max(0, nuevo_stock),
        precio_unitario: Number(linea.precio_unitario || 0),
        precio_total: Number(linea.cantidad || 0) * Number(linea.precio_unitario || 0),
        creado_por: usuario,
        modificado_por: usuario
      };

      transacciones.push(tx);
    }

    if (transacciones.length > 0) {
      await base44.entities.TransaccionInventario.bulkCreate(transacciones);
    }

    return Response.json({ 
      success: true, 
      transacciones_creadas: transacciones.length 
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});