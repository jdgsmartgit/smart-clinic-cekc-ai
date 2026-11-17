import { createClientFromRequest } from 'npm:@base44/sdk@0.8.23';
import { resolverAcceso, puedeAcceder } from '../../shared/tenantScope.ts';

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

    // asServiceRole ignora el RLS: se valida explícitamente que la factura pertenezca al ámbito del usuario.
    const acceso = await resolverAcceso(db, user);
    if (acceso.error) return Response.json(acceso.error.body, { status: acceso.error.status });
    if (!puedeAcceder(acceso, factura)) return Response.json({ error: 'Factura fuera del ámbito autorizado.' }, { status: 403 });
    if (!factura.cliente_id) return Response.json({ success: true, creados: 0, motivo: 'Factura sin paciente' });

    const tz = zonaHoraria || 'America/Bogota';
    const hoy = new Date().toLocaleDateString('en-CA', { timeZone: tz });
    const ahora = `${hoy} ${new Date().toLocaleTimeString('es-CO', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false })}`;
    const usuario = autor || user.full_name || user.email || 'Sistema';

    const lineas = await db.LineaOrden.filter({ orden_id: factura.orden_id }, '-created_date', 500);
    // El POS trata Servicio y Sesión Individual como servicios vendibles.
    const servicios = lineas.filter((l) => ['Servicio', 'Sesión Individual'].includes(l.tipo) && (!l.tenant_id || l.tenant_id === factura.tenant_id));
    if (servicios.length === 0) {
      return Response.json({ success: true, creados: 0, existentes: 0, totalServicios: 0, faltantes: [], motivo: 'sin_servicios' });
    }

    let creados = 0;
    let existentes = 0;
    const faltantes = [];
    for (const linea of servicios) {
      try {
        const previos = await db.TreatmentPlan.filter({ factura_id: factura.id, linea_orden_id: linea.id }, '-created_date', 1);
        if (previos.length > 0) { existentes++; continue; }

        // Resuelve el servicio por ID. Si la línea histórica no guardó servicio_id,
        // permite únicamente una coincidencia exacta y única por nombre + tenant.
        let servicio = linea.servicio_id
          ? (await db.Servicio.filter({ id: linea.servicio_id, tenant_id: factura.tenant_id }))?.[0]
          : null;
        if (!servicio && !linea.servicio_id) {
          const coincidencias = await db.Servicio.filter(
            { nombre: linea.nombre, tenant_id: factura.tenant_id },
            '-created_date',
            5
          );
          if (coincidencias.length === 1) servicio = coincidencias[0];
          else if (coincidencias.length > 1) {
            faltantes.push({
              lineaId: linea.id,
              nombre: linea.nombre,
              error: 'No se creó el plan: hay varias coincidencias exactas de servicio en el tenant.'
            });
            continue;
          }
        }
        if (!servicio && linea.tipo === 'Servicio') {
          faltantes.push({
            lineaId: linea.id,
            nombre: linea.nombre,
            error: 'No se creó el plan: la línea no tiene servicio_id y no existe una coincidencia exacta y única en el catálogo del tenant.'
          });
          continue;
        }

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

        // Confirmar persistencia antes de reportar éxito.
        const verificados = await db.TreatmentPlan.filter({ factura_id: factura.id, linea_orden_id: linea.id }, '-created_date', 1);
        if (verificados.length > 0) creados++;
        else faltantes.push({ lineaId: linea.id, nombre: linea.nombre, error: 'El registro no apareció después de crearlo' });
      } catch (lineError) {
        faltantes.push({ lineaId: linea.id, nombre: linea.nombre, error: lineError?.message || String(lineError) });
      }
    }

    return Response.json({
      success: faltantes.length === 0 && (creados + existentes === servicios.length),
      creados,
      existentes,
      totalServicios: servicios.length,
      faltantes,
    });
  } catch (error) {
    console.error('crearPlanesDesdeFactura:', error);
    return Response.json({ error: 'No fue posible crear los planes de tratamiento.' }, { status: 500 });
  }
});