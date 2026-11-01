import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

const ESTADOS_NO_RESERVAN = new Set(['Cancelada', 'Reprogramada', 'Inasistencia']);

function minutos(hora: string): number | null {
  if (!/^\d{2}:\d{2}$/.test(hora || '')) return null;
  const [h, m] = hora.split(':').map(Number);
  if (h > 23 || m > 59) return null;
  return h * 60 + m;
}

async function validarBloqueoColaborador(base44: any, cita: any) {
  if (!cita.profesional || ESTADOS_NO_RESERVAN.has(cita.estado)) return;
  const duracion = Number(cita.duracion);
  if (!cita.fecha || !cita.hora || !Number.isFinite(duracion) || duracion <= 0) return;
  const inicioCita = new Date(`${cita.fecha}T${cita.hora}:00`).getTime();
  if (!Number.isFinite(inicioCita)) return;
  const finCita = inicioCita + duracion * 60000;
  const bloqueos = await base44.entities.BloqueoDisponibilidad.filter({
    tenant_id: cita.tenant_id, empresa_id: cita.empresa_id, sede_id: cita.sede_id, estado: "ACTIVO"
  });
  const normalizar = (valor: string) => String(valor || "").trim().toLowerCase();
  const bloqueo = (bloqueos || []).find((item: any) => {
    if (normalizar(item.colaborador_nombre) !== normalizar(cita.profesional)) return false;
    const inicioTexto = String(item.fecha_inicio || "").replace(" ", "T");
    const finTexto = String(item.fecha_fin || "").replace(" ", "T");
    const inicio = new Date(inicioTexto.length === 16 ? inicioTexto + ":00" : inicioTexto).getTime();
    const fin = new Date(finTexto.length === 16 ? finTexto + ":00" : finTexto).getTime();
    return Number.isFinite(inicio) && Number.isFinite(fin) && inicioCita < fin && finCita > inicio;
  });
  if (bloqueo) {
    const rangoInicio = String(bloqueo.fecha_inicio || "").replace("T", " ");
    const rangoFin = String(bloqueo.fecha_fin || "").replace("T", " ");
    throw new Error(`El profesional ${cita.profesional} tiene un bloqueo de disponibilidad (${bloqueo.motivo || "No especificado"}) desde ${rangoInicio} hasta ${rangoFin}. Selecciona otro horario o profesional.`);
  }
}

async function validarExcepcion(base44: any, cita: any, existente?: any) {
  const cambioAgenda = !existente ||
    cita.fecha !== existente.fecha ||
    cita.hora !== existente.hora ||
    cita.profesional !== existente.profesional ||
    String(cita.duracion || '') !== String(existente.duracion || '');
  if (!cambioAgenda) return;
  if (!cita.fecha || !cita.sede_id || !cita.tenant_id || !cita.empresa_id) {
    throw new Error('No se puede validar la agenda: falta fecha o ámbito de sede.');
  }
  await validarBloqueoColaborador(base44, cita);

  const horarioRows = await base44.entities.HorarioAtencion.filter({
    tenant_id: cita.tenant_id,
    empresa_id: cita.empresa_id,
    sede_id: cita.sede_id,
    activo: true,
  });
  const horario = horarioRows?.[0];
  // Sin configuración de excepciones no se introduce un bloqueo nuevo;
  // se conserva el comportamiento previo de agenda para esa sede.
  if (!horario) return;

  const excepcion = (horario.excepciones || []).find((item: any) => item.fecha === cita.fecha);
  if (!excepcion) return;

  if (ESTADOS_NO_RESERVAN.has(cita.estado)) return;

  if (excepcion.tipo === 'CERRADO') {
    const motivo = excepcion.motivo ? ` Motivo: ${excepcion.motivo}.` : '';
    throw new Error(`La agenda está bloqueada para ${cita.fecha} porque la sede tiene una excepción de cierre.${motivo}`);
  }

  if (excepcion.tipo === 'HORARIO_ESPECIAL') {
    const inicio = minutos(cita.hora);
    const duracion = Number(cita.duracion);
    const apertura = minutos(excepcion.apertura);
    const cierre = minutos(excepcion.cierre);
    if (inicio === null || !Number.isFinite(duracion) || duracion <= 0 || apertura === null || cierre === null || inicio < apertura || inicio + duracion > cierre) {
      throw new Error(`La cita debe estar completamente dentro del horario especial de ${excepcion.apertura || '—'} a ${excepcion.cierre || '—'}.`);
    }
  }
}

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'No autorizado' }, { status: 401 });

    const payload = await req.json();
    let usuarioTenant = await base44.entities.UsuarioTenant.filter({ user_id: user.id }, null, 1);
    if (!usuarioTenant?.length && user.email) usuarioTenant = await base44.entities.UsuarioTenant.filter({ email: user.email }, null, 1);
    const scopeUsuario = usuarioTenant?.[0] || null;

    if (payload.action === 'crear') {
      const cita = payload.cita || {};
      if (!cita.tenant_id || !cita.empresa_id || !cita.sede_id) throw new Error('La cita debe tener tenant, empresa y sede asignados.');
      if (scopeUsuario && (cita.tenant_id !== scopeUsuario.tenant_id || cita.empresa_id !== scopeUsuario.empresa_id || (scopeUsuario.sede_id && cita.sede_id !== scopeUsuario.sede_id))) {
        return Response.json({ error: 'La cita no pertenece al ámbito autorizado para este usuario.' }, { status: 403 });
      }
      if (!scopeUsuario && user.role !== 'admin') return Response.json({ error: 'El usuario no tiene un ámbito de clínica asignado.' }, { status: 403 });
      await validarExcepcion(base44, cita);
      const creada = await base44.entities.Cita.create(cita);
      return Response.json({ success: true, cita: creada });
    }

    if (payload.action === 'actualizar') {
      if (!payload.cita_id || !payload.cambios || typeof payload.cambios !== 'object') {
        return Response.json({ error: 'Faltan datos para actualizar la cita.' }, { status: 400 });
      }
      const existente = await base44.entities.Cita.get(payload.cita_id);
      if (!existente) return Response.json({ error: 'Cita no encontrada.' }, { status: 404 });

      const cambios = { ...payload.cambios };
      // El ámbito de la cita existente no puede cambiarse desde esta operación.
      for (const key of ['tenant_id', 'empresa_id', 'sede_id']) delete cambios[key];
      if (scopeUsuario && (existente.tenant_id !== scopeUsuario.tenant_id || existente.empresa_id !== scopeUsuario.empresa_id || (scopeUsuario.sede_id && existente.sede_id !== scopeUsuario.sede_id))) {
        return Response.json({ error: 'La cita no pertenece al ámbito autorizado para este usuario.' }, { status: 403 });
      }
      if (!scopeUsuario && user.role !== 'admin') return Response.json({ error: 'El usuario no tiene un ámbito de clínica asignado.' }, { status: 403 });
      const destino = { ...existente, ...cambios };
      await validarExcepcion(base44, destino, existente);
      const actualizada = await base44.entities.Cita.update(payload.cita_id, cambios);
      return Response.json({ success: true, cita: actualizada });
    }

    return Response.json({ error: 'Acción no válida.' }, { status: 400 });
  } catch (error) {
    const message = error?.message || 'No fue posible validar la agenda.';
    const status = /no encontrado/i.test(message) ? 404 : 400;
    return Response.json({ error: message }, { status });
  }
}
