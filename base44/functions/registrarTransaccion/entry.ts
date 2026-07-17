import { createClientFromRequest } from 'npm:@base44/sdk@0.8.23';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { 
      tipo_movimiento, 
      documento, 
      documento_id, 
      lineas,
      usuario,
      tipo_forzado,
      fecha_override,
      tenant_id,
      empresa_id,
      sede_id
    } = await req.json();

    if (!tipo_movimiento || !documento || !lineas || lineas.length === 0) {
      return Response.json({ error: 'Datos incompletos' }, { status: 400 });
    }

    const transacciones = [];
    // tipo_forzado permite pasar explícitamente "Ingreso" o "Salida" (usado en Orden Insumo)
    const tipo = tipo_forzado || (['Orden de Compra', 'Transferencia Recibo', 'Devolución de OC'].includes(tipo_movimiento) ? 'Ingreso' : 'Salida');
    const fechaTx = fecha_override || new Date().toISOString();

    for (const linea of lineas) {
      if (!linea.inventario_id || linea.cantidad == null || linea.cantidad === undefined) continue;
      if (Number(linea.cantidad) <= 0) continue;

      let inventario = null;
      try {
        const invArr = await base44.asServiceRole.entities.Inventario.filter({ id: linea.inventario_id });
        inventario = invArr?.[0] || null;
      } catch(_) {}

      // Si la línea ya trae nuevo_stock calculado (Orden Insumo), usarlo directamente
      let nuevo_stock;
      if (linea.nuevo_stock !== undefined && linea.nuevo_stock !== null) {
        nuevo_stock = linea.nuevo_stock;
      } else {
        const stock_actual = inventario?.stock_actual || 0;
        nuevo_stock = tipo === 'Ingreso'
          ? stock_actual + Number(linea.cantidad)
          : stock_actual - Number(linea.cantidad);
      }

      const tx = {
        fecha: fechaTx,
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
        modificado_por: usuario,
        tenant_id: tenant_id || null,
        empresa_id: empresa_id || null,
        sede_id: sede_id || null
      };

      transacciones.push(tx);
    }

    if (transacciones.length > 0) {
      await base44.asServiceRole.entities.TransaccionInventario.bulkCreate(transacciones);
    }

    return Response.json({ 
      success: true, 
      transacciones_creadas: transacciones.length 
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});