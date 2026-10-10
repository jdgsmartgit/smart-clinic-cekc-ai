import { createClientFromRequest } from 'npm:@base44/sdk@0.8.23';

// Crea un TreatmentPlan por cada línea de Servicio de la orden facturada.
// Reejecutable: no duplica si ya existe un plan con la misma factura_id + linea_orden_id.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'No autorizado' }, { status: 401 });

    const { facturaId, autor, zonaHoraria } = await req.json();
    if (!facturaId) return Response.json({ error: 'facturaId requerido' }, { status: 400 });

    const db = base44.asServiceRole.entities;
    const factura = (await db.Factura.filter({ id: facturaId }))?.[0];
    if (!factura) return Response.json({ error: 'Factura no encontrada' }, { status: 404 });
    if (!factura.cliente_id) return Response.json({ success: true, creados: 0, motivo: 'Factura sin paciente' });

    const tz = zonaHoraria || 'America/Bogota';
    const hoy = new Date().toLocaleDateString('en-CA', { timeZone: tz });
    const ahora = `${hoy} ${new Date().toLocaleTimeString('es-CO', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false })}`;
    const usuario = autor || user.full_name || user.email || 'Sistema';

    const lineas = await db.LineaOrden.filter({ orden_id: factura.orden_id }, '-created_date', 500);
    const servicios = lineas.filter((l) => l.tipo === 'Servicio');

    let creados = 0;
    let existentes = 0;
    for (const linea of servicios) {
      const previos = await db.TreatmentPlan.filter({ factura_id: factura.id, linea_orden_id: linea.id }, '-created_date', 1);
      if (previos.length > 0) { existentes++; continue; }

      const servicio = linea.servicio_id ? (await db.Servicio.filter({ id: linea.servicio_id }))?.[0] : null;
      await db.TreatmentPlan.create({
        patient_id: factura.cliente_id,
        treatment_name: linea.nombre,
        treatment_type: servicio?.tipo_servicio === 'Corporal' ? 'Corporal'
          : servicio?.tipo_servicio === 'Facial' ? 'Facial'
          : servicio?.tipo_servicio === 'Medico' ? 'Médico-estético' : 'Combinado',
        total_sessions: servicio?.numero_sesiones || linea.cantidad || 1,
        start_date: hoy,
        status: 'Activo',
        completed_sessions: 0,
        origen: 'Venta',
        factura_id: factura.id,
        linea_orden_id: linea.id,
        creado_por: usuario,
        modificado_por: usuario,
        fecha_creacion: ahora,
        fecha_modificacion: ahora,
        tenant_id: linea.tenant_id || factura.tenant_id || null,
        empresa_id: linea.empresa_id || factura.empresa_id || null,
        sede_id: linea.sede_id || factura.sede_id || null,
      });
      creados++;
    }

    return Response.json({ success: true, creados, existentes });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});