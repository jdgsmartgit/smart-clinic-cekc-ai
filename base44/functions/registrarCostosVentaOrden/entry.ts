import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';

const esNumero = (valor) => typeof valor === 'number' && !Number.isNaN(valor);

const fechaHoraRegional = (configRegional) => new Intl.DateTimeFormat('sv-SE', {
  timeZone: configRegional?.zona_horaria || 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
}).format(new Date()).replace('T', ' ').slice(0, 16);

const obtenerItems = async (consulta) => (await consulta).items || [];

const validarLinea = (linea) => {
  if (!linea.snapshot_costeo_generado) return 'Snapshot de costeo no generado';
  if (!esNumero(linea.costo_directo_unitario_snapshot)) return 'Costo directo unitario snapshot no configurado';
  if (!linea.servicio_id && !linea.producto_id) return 'Línea sin artículo relacionado';
  return null;
};

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { ordenId, facturaId, pagoIds, autor, configRegional } = await req.json();
    const idsPago = [...new Set((Array.isArray(pagoIds) ? pagoIds : []).filter(Boolean))];
    if (!ordenId || !facturaId || idsPago.length === 0) {
      console.warn('Costo de venta no registrado: faltan referencias de orden, factura o pagos persistidos.');
      return Response.json({ exito: false, motivo: 'La venta no está consolidada: faltan orden, factura o pagos registrados.' }, { status: 409 });
    }

    const ordenes = await obtenerItems(base44.entities.OrdenVenta.filter({ id: ordenId }, { limit: 1 }));
    const ordenVenta = ordenes[0];
    if (!ordenVenta || ordenVenta.estado !== 'Completada') {
      console.warn('Costo de venta no registrado: la orden no existe o no está completada.', ordenId);
      return Response.json({ exito: false, motivo: 'La orden no existe o no está completada.' }, { status: 409 });
    }

    const facturas = await obtenerItems(base44.entities.Factura.filter({ id: facturaId, orden_id: ordenId }, { limit: 1 }));
    const factura = facturas[0];
    if (!factura || factura.estado_factura !== 'Facturada') {
      console.warn('Costo de venta no registrado: factura inexistente, no relacionada o no facturada.', { ordenId, facturaId });
      return Response.json({ exito: false, motivo: 'La factura no está persistida, relacionada con la orden o facturada.' }, { status: 409 });
    }

    const pagos = await obtenerItems(base44.entities.TransaccionPago.filter({
      id: { $in: idsPago },
      factura_id: factura.id,
      orden_id: ordenId,
    }, { limit: 5000 }));
    if (pagos.length !== idsPago.length) {
      console.warn('Costo de venta no registrado: faltan pagos persistidos o relacionados.', { ordenId, facturaId });
      return Response.json({ exito: false, motivo: 'No están persistidos todos los pagos requeridos para la factura.' }, { status: 409 });
    }

    const lineasTodas = await obtenerItems(base44.entities.LineaOrden.filter({ orden_id: ordenId }, { limit: 5000 }));
    const lineas = lineasTodas.filter((l) => ['Servicio', 'Sesión Individual', 'Producto'].includes(l.tipo));
    const creadas = [];
    const ignoradas = [];
    const incompletas = [];
    const ctx = (r) => `${r?.tenant_id || ''}|${r?.empresa_id || ''}|${r?.sede_id || ''}`;
    const coherenteCon = (a, b) => ctx(a) === ctx(b);
    if (!coherenteCon(ordenVenta, factura)) {
      return Response.json({ exito: false, motivo: 'Tenant, empresa o sede no coinciden entre la orden y la factura.', creadas, ignoradas, incompletas: lineas.map((l) => ({ lineaId: l.id, nombre: l.nombre, motivo: 'Contexto orden/factura incoherente' })) }, { status: 409 });
    }
    for (const linea of lineas) {
      let motivo = validarLinea(linea);
      if (!motivo && !coherenteCon(ordenVenta, linea)) motivo = 'Tenant, empresa o sede de la línea no coinciden con la orden';
      if (!motivo && linea.tipo === 'Producto') {
        const inv = await base44.entities.Inventario.get(String(linea.producto_id).replace(/^inv_/, '')).catch(() => null);
        if (!inv) motivo = 'Producto de inventario no encontrado';
        else if (!coherenteCon(ordenVenta, inv)) motivo = 'Tenant, empresa o sede del producto no coinciden con la orden';
      }
      if (motivo) incompletas.push({ lineaId: linea.id, nombre: linea.nombre, motivo });
      if (motivo) {
        ignoradas.push({ lineaId: linea.id, motivo });
        continue;
      }

      const tenantId = linea.tenant_id || ordenVenta.tenant_id || 'global';
      const idempotencyKey = `${tenantId}_${linea.id}_COSTO_VENTA`;
      const existentes = await obtenerItems(base44.entities.TransaccionCostoVenta.filter({ idempotency_key: idempotencyKey }, { limit: 1 }));
      if (existentes.length > 0) {
        ignoradas.push({ lineaId: linea.id, motivo: `Transacción existente en estado ${existentes[0].estado}.`, transaccionId: existentes[0].id });
        continue;
      }

      const ahora = fechaHoraRegional(configRegional);
      const costoUnitario = linea.costo_directo_unitario_snapshot;
      const cantidad = esNumero(linea.cantidad) && linea.cantidad > 0 ? linea.cantidad : 1;
      const nueva = await base44.entities.TransaccionCostoVenta.create({
        tenant_id: tenantId,
        empresa_id: linea.empresa_id || ordenVenta.empresa_id || null,
        sede_id: linea.sede_id || ordenVenta.sede_id || null,
        orden_venta_id: ordenVenta.id,
        factura_id: factura.id,
        linea_orden_id: linea.id,
        servicio_id: linea.servicio_id || null,
        producto_id: linea.producto_id || null,
        cliente_id: ordenVenta.cliente_id || null,
        cliente_nombre: ordenVenta.cliente_nombre || '',
        fecha_transaccion: ahora.slice(0, 10),
        costo_directo_unitario: costoUnitario,
        cantidad,
        costo_directo_total: Number((costoUnitario * cantidad).toFixed(2)),
        total_costo_servicio_snapshot: linea.total_costo_servicio_snapshot ?? null,
        total_costo_servicio_m_snapshot: linea.total_costo_servicio_m_snapshot ?? null,
        tipo_costeo_snapshot: linea.tipo_costeo_snapshot ?? null,
        costo_insumos_snapshot: linea.costo_insumos_snapshot ?? null,
        costo_productos_consumidos_snapshot: linea.costo_productos_consumidos_snapshot ?? null,
        costo_mano_obra_directa_snapshot: linea.costo_mano_obra_directa_snapshot ?? null,
        costo_equipos_snapshot: linea.costo_equipos_snapshot ?? null,
        costo_recursos_cabina_snapshot: linea.costo_recursos_cabina_snapshot ?? null,
        costo_otro_directo_snapshot: linea.costo_otro_directo_snapshot ?? null,
        costo_indirecto_asignado_snapshot: linea.costo_indirecto_asignado_snapshot ?? null,
        costo_completo_unitario_snapshot: linea.costo_completo_unitario_snapshot ?? null,
        version_costeo_snapshot: linea.version_costeo_snapshot ?? null,
        estado: 'REGISTRADO',
        idempotency_key: idempotencyKey,
        creado_en: ahora,
        actualizado_en: ahora,
        creado_por: autor || user.full_name || user.email || '',
        fecha_creacion: ahora,
        modificado_por: autor || user.full_name || user.email || '',
        fecha_modificacion: ahora,
      });
      creadas.push(nueva);
    }

    if (incompletas.length > 0) {
      return Response.json({ exito: false, parcial: true, motivo: `${incompletas.length} línea(s) sin costo registrado.`, creadas, ignoradas, incompletas });
    }
    return Response.json({ exito: true, creadas, ignoradas, incompletas });
  } catch (error) {
    console.error('Error registrando costos de venta:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}