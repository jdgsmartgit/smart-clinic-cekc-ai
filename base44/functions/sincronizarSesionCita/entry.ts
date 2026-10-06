import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

function timestampRegional() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(new Date()).reduce((acc, part) => ({ ...acc, [part.type]: part.value }), {});
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}

const sessionKey = (patientId, planId, number) => `${patientId}:${planId}:${number}`;

async function recalcularPlan(base44, planId, usuario, timestamp) {
  const plan = await base44.asServiceRole.entities.TreatmentPlan.filter({ id: planId }, null, 1);
  if (!plan[0]) return;
  const sesiones = await base44.asServiceRole.entities.SessionEvolution.filter({ treatment_plan_id: planId }, '-session_date', 5000);
  const total = plan[0].total_sessions || 0;
  const completed = sesiones.length;
  const nuevoEstado = (total > 0 && completed >= total) ? 'Completado' : (plan[0].status === 'Completado' ? 'Activo' : plan[0].status);
  
  await base44.asServiceRole.entities.TreatmentPlan.update(planId, {
    completed_sessions: completed,
    status: nuevoEstado,
    modificado_por: usuario,
    fecha_modificacion: timestamp
  });
}

async function buscarCita(base44, session) {
  if (session.cita_id) {
    const cita = await base44.asServiceRole.entities.Cita.get(session.cita_id);
    if (cita) return cita;
  }
  const citas = await base44.asServiceRole.entities.Cita.filter({
    paciente_id: session.patient_id,
    treatment_plan_id: session.treatment_plan_id,
    numero_sesion: session.session_number
  }, '-fecha', 5000);
  return citas.find((cita) => cita.fecha === session.session_date) || citas[0] || null;
}

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const payload = await req.json();
    const usuario = user.full_name || user.email || '';
    const timestamp = timestampRegional();

    if (payload.action === 'registrarEvolucion') {
      const session = await base44.asServiceRole.entities.SessionEvolution.get(payload.session_id);
      if (!session) return Response.json({ error: 'Sesión no encontrada' }, { status: 404 });
      const cita = await buscarCita(base44, session);
      if (cita) {
        await base44.asServiceRole.entities.Cita.update(cita.id, {
          estado: 'Completada', cita_realizada: true, session_evolution_id: session.id,
          estado_previo_sincronizacion: cita.estado,
          modificado_por: usuario, fecha_modificacion: timestamp
        });
        if (session.cita_id !== cita.id) await base44.asServiceRole.entities.SessionEvolution.update(session.id, {
          cita_id: cita.id, modificado_por: usuario, fecha_modificacion: timestamp
        });
      }
      await recalcularPlan(base44, session.treatment_plan_id, usuario, timestamp);
      return Response.json({ success: true, cita_id: cita?.id || null });
    }

    if (payload.action === 'citaRealizada') {
      const cita = await base44.asServiceRole.entities.Cita.get(payload.cita_id);
      if (!cita?.treatment_plan_id || !cita.numero_sesion) return Response.json({ error: 'La cita debe tener plan y número de sesión' }, { status: 400 });
      if (!['Inasistencia', 'Reprogramada'].includes(cita.estado) || !cita.cita_realizada) return Response.json({ success: true, skipped: true });
      const existentes = await base44.asServiceRole.entities.SessionEvolution.filter({ cita_id: cita.id }, null, 1);
      const coincidentes = existentes[0] ? existentes : await base44.asServiceRole.entities.SessionEvolution.filter({
        patient_id: cita.paciente_id, treatment_plan_id: cita.treatment_plan_id, session_number: cita.numero_sesion
      }, null, 1);
      const session = coincidentes[0] || await base44.asServiceRole.entities.SessionEvolution.create({
        patient_id: cita.paciente_id, treatment_plan_id: cita.treatment_plan_id, cita_id: cita.id,
        session_date: cita.fecha, session_number: cita.numero_sesion, professional_name: cita.profesional || '',
        procedure_performed: `Cita con inasistencia contaba como realizada · Sesión ${cita.numero_sesion}`,
        equipment_used: [], products_used: [], professional_signature: false,
        tenant_id: cita.tenant_id || null, empresa_id: cita.empresa_id || null, sede_id: cita.sede_id || null,
        creado_por: usuario, modificado_por: usuario, fecha_creacion: timestamp, fecha_modificacion: timestamp
      });
      await base44.asServiceRole.entities.Cita.update(cita.id, {
        session_evolution_id: session.id, modificado_por: usuario, fecha_modificacion: timestamp
      });
      await recalcularPlan(base44, cita.treatment_plan_id, usuario, timestamp);
      return Response.json({ success: true, session_id: session.id });
    }

    if (payload.action === 'eliminarEvolucion') {
      const session = await base44.asServiceRole.entities.SessionEvolution.get(payload.session_id);
      if (!session) return Response.json({ success: true });
      const cita = await buscarCita(base44, session);
      if (cita) await base44.asServiceRole.entities.Cita.update(cita.id, {
        estado: cita.estado_previo_sincronizacion || 'Pendiente', cita_realizada: false, session_evolution_id: null,
        modificado_por: usuario, fecha_modificacion: timestamp
      });
      await base44.asServiceRole.entities.SessionEvolution.delete(session.id);
      await recalcularPlan(base44, session.treatment_plan_id, usuario, timestamp);
      return Response.json({ success: true });
    }

    if (payload.action === 'backfill') {
      if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });
      const batchSize = Math.min(Math.max(Number(payload.limit) || 100, 1), 500);
      const citaQuery = payload.cursor
        ? { estado: 'Completada', created_date: { $gt: payload.cursor } }
        : { estado: 'Completada' };
      const citas = await base44.asServiceRole.entities.Cita.filter(citaQuery, 'created_date', batchSize);
      const sesiones = await base44.asServiceRole.entities.SessionEvolution.list('-created_date', 5000);
      const sessionMap = new Map(sesiones.map((session) => [sessionKey(session.patient_id, session.treatment_plan_id, session.session_number), session]));
      const nuevasSesiones = [];
      const citasValidas = citas.filter((cita) => cita.treatment_plan_id && cita.numero_sesion);

      for (const cita of citasValidas) {
        const key = sessionKey(cita.paciente_id, cita.treatment_plan_id, cita.numero_sesion);
        if (!sessionMap.has(key)) {
          nuevasSesiones.push({
            patient_id: cita.paciente_id, treatment_plan_id: cita.treatment_plan_id, cita_id: cita.id,
            session_date: cita.fecha, session_number: cita.numero_sesion, professional_name: cita.profesional || '',
            procedure_performed: `Evolución creada por sincronización histórica · Sesión ${cita.numero_sesion}`,
            equipment_used: [], products_used: [], professional_signature: false,
            tenant_id: cita.tenant_id || null, empresa_id: cita.empresa_id || null, sede_id: cita.sede_id || null,
            creado_por: usuario, modificado_por: usuario, fecha_creacion: timestamp, fecha_modificacion: timestamp
          });
        }
      }

      const creadas = nuevasSesiones.length ? await base44.asServiceRole.entities.SessionEvolution.bulkCreate(nuevasSesiones) : [];
      creadas.forEach((session) => sessionMap.set(sessionKey(session.patient_id, session.treatment_plan_id, session.session_number), session));
      const actualizaciones = citasValidas.map((cita) => {
        const session = sessionMap.get(sessionKey(cita.paciente_id, cita.treatment_plan_id, cita.numero_sesion));
        return { id: cita.id, cita_realizada: true, session_evolution_id: session?.id || null, modificado_por: usuario, fecha_modificacion: timestamp };
      });
      if (actualizaciones.length) await base44.asServiceRole.entities.Cita.bulkUpdate(actualizaciones);
      const planIds = [...new Set(citasValidas.map((cita) => cita.treatment_plan_id))];
      await Promise.all(planIds.map((planId) => recalcularPlan(base44, planId, usuario, timestamp)));
      return Response.json({
        success: true,
        procesadas: citas.length,
        creadas: creadas.length,
        has_more: citas.length === batchSize,
        next_cursor: citas.length ? citas[citas.length - 1].created_date : null
      });
    }

    return Response.json({ error: 'Acción no válida' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}