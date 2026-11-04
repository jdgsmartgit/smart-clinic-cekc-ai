import { createClientFromRequest } from 'npm:@base44/sdk@0.8.23';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { count_id, line_ids } = await req.json();
    if (!count_id || !line_ids || line_ids.length === 0) {
      return Response.json({ error: 'Datos incompletos' }, { status: 400 });
    }

    const count = await base44.entities.InventoryCount.get(count_id);
    if (!count?.tenant_id || count.tenant_id !== user.tenant_id) {
      return Response.json({ error: 'Conteo fuera del tenant activo o sin scope válido' }, { status: 403 });
    }
    const scope = {
      tenant_id: count.tenant_id,
      empresa_id: count.empresa_id || null,
      sede_id: count.sede_id || null,
    };
    const consecutivo = count?.consecutivo || count_id;

    let ajustados = 0;
    for (const line_id of line_ids) {
      const line = await base44.entities.InventoryCountLine.get(line_id);
      if (!line || line.count_id !== count_id || line.tenant_id !== scope.tenant_id || !line.adjustment_required || line.adjustment_applied) continue;

      const inventario = await base44.entities.Inventario.get(line.product_id);
      if (!inventario || inventario.tenant_id !== scope.tenant_id) {
        return Response.json({ error: 'Producto fuera del tenant del conteo' }, { status: 403 });
      }

      const final_diff = line.final_difference || 0;
      if (final_diff === 0) continue;

      const nuevo_stock = Math.max(0, Number(inventario.stock_actual || 0) + final_diff);

      // Update stock
      await base44.entities.Inventario.update(line.product_id, { stock_actual: nuevo_stock });

      // Create transaction
      await base44.entities.TransaccionInventario.create({
        fecha: new Date().toISOString(),
        tipo_movimiento: 'Ajuste de Inventario',
        tipo: final_diff > 0 ? 'Ingreso' : 'Salida',
        documento: consecutivo,
        documento_id: count_id,
        inventario_id: line.product_id,
        producto_codigo: line.product_codigo || '',
        producto_nombre: line.product_nombre || '',
        cantidad: Math.abs(final_diff),
        nuevo_stock,
        precio_unitario: 0,
        precio_total: 0,
        creado_por: user.email,
        modificado_por: user.email,
        autorizado_por: user.email,
        fecha_ajuste: new Date().toISOString().split('T')[0],
        ...scope
      });

      // Mark line as applied
      await base44.entities.InventoryCountLine.update(line_id, {
        adjustment_applied: true,
        apply_adjustment: true,
        ...scope
      });

      ajustados++;
    }

    return Response.json({ success: true, ajustados });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});