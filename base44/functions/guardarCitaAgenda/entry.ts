import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { intervalosSeSolapan, intervaloLocalEnMinutos } from '../../shared/availabilityEngine.ts';
import { evaluarElegibilidadServicio } from '../../shared/elegibilidadServicio.ts';

const ESTADOS_NO_RESERVAN = new Set(['Cancelada', 'Reprogramada', 'Inasistencia']);
const ADMIN_ROLES = new Set(['superadmin', 'admin_tenant', 'admin_empresa', 'admin_sede']);

function membershipCanAccessScope(membership: any, scope: any) {
  if (!membership || membership.tenant_id !== scope.tenant_id) return false;
  if (membership.rol === 'superadmin' || membership.rol === 'admin_tenant') return true;
  if (membership.empresa_id !== scope.empresa_id) return false;
  if (membership.rol === 'admin_empresa') return true;
  return membership.sede_id === scope.sede_id;
}

async function hasAgendaDeletePermission(db: any, user: any, membership: any, scope: any) {
  if (ADMIN_ROLES.has(membership?.rol)) return true;
  const roleIds: string[] = [...new Set<string>((Array.isArray(user.assigned_roles) ? user.assigned_roles : []).filter((id: unknown): id is string => typeof id === 'string' && !!id))];
  const rows = await Promise.all(roleIds.map((id: string) => db.Role.filter({ id }, undefined, 1)));
  const roles = rows.flat().filter((role: any) => role?.activo !== false &&
    (!role.tenant_id || role.tenant_id === scope.tenant_id) &&
    (!role.empresa_id || role.empresa_id === scope.empresa_id) &&
    (!role.sede_id || role.sede_id === scope.sede_id));
  const permissions = new Set(roles.flatMap((role: any) => Array.isArray(role.permissions) ? role.permissions : []));
  return permissions.has('agenda:eliminar');
}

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
  const bloqueos = await base44.asServiceRole.entities.BloqueoDisponibilidad.filter({
    tenant_id: cita.tenant_id, empresa_id: cita.empresa_id, sede_id: cita.sede_id, estado: "ACTIVO"
  });
  const normalizar = (valor: string) => String(valor || "").trim().toLowerCase();
  const bloqueo = (bloqueos || []).find((item: any) => {
    if (normalizar(item.colaborador_nombre) !== normalizar(cita.profesional)) return false;
    const inicioTexto = String(item.fecha_inicio || "").replace(" ", "T");
    const finTexto = String(item.fecha_fin || "").replace(" ", "T");
    const inicio = new Date(inicioTexto.length === 16 ? inicioTexto + ":00" : inicioTexto).getTime();
    const fin = new Date(finTexto.length === 16 ? finTexto + ":00" : finTexto).getTime();
    return intervalosSeSolapan(inicioCita, finCita, inicio, fin);
  });
  if (bloqueo) {
    const horaInicio = String(bloqueo.fecha_inicio || "").slice(-5);
    const horaFin = String(bloqueo.fecha_fin || "").slice(-5);
    throw new Error(`Profesional no disponible en el horario ${horaInicio}–${horaFin}.`);
  }
}

async function validarConflictoCita(base44: any, cita: any, citaIdExcluir?: string) {
  if (!cita.profesional || ESTADOS_NO_RESERVAN.has(cita.estado)) return;
  const duracion = Number(cita.duracion);
  const inicio = intervaloLocalEnMinutos(`${cita.fecha} ${cita.hora}`);
  if (inicio == null || !Number.isFinite(duracion) || duracion <= 0) {
    throw new Error('No se puede validar el cruce de agenda: fecha, hora o duración inválidas.');
  }
  const citasDia = await base44.asServiceRole.entities.Cita.filter({
    tenant_id: cita.tenant_id,
    empresa_id: cita.empresa_id,
    sede_id: cita.sede_id,
    fecha: cita.fecha,
  }, 'hora', 500);
  const normalizar = (valor: string) => String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, ' ');
  const profesional = normalizar(cita.profesional);
  const fin = inicio + duracion;
  const conflicto = (citasDia || []).find((otra: any) => {
    if (otra.id === citaIdExcluir || ESTADOS_NO_RESERVAN.has(otra.estado)) return false;
    if (normalizar(otra.profesional) !== profesional) return false;
    const inicioOtra = intervaloLocalEnMinutos(`${otra.fecha} ${otra.hora}`);
    const duracionOtra = Number(otra.duracion);
    if (inicioOtra == null || !Number.isFinite(duracionOtra) || duracionOtra <= 0) return false;
    return intervalosSeSolapan(inicio, fin, inicioOtra, inicioOtra + duracionOtra);
  });
  if (conflicto) {
    throw new Error(`El profesional ${cita.profesional} ya tiene una cita que se cruza con ese horario. Consulta nuevamente la disponibilidad.`);
  }
}

async function ejecutarConBloqueoAgenda(base44: any, tenantId: string, operacion: () => Promise<any>) {
  const locks = await base44.asServiceRole.entities.BloqueoAgenda.filter({
    tenant_id: tenantId,
    lock_key: "AGENDA_GLOBAL",
  }, undefined, 1);
  const lock = locks?.[0];
  if (!lock?.id) {
    throw new Error("La agenda no tiene configurado su bloqueo transaccional. No se creó ni modificó la cita.");
  }

  const token = crypto.randomUUID();
  const ahora = new Date();
  const expira = new Date(ahora.getTime() + 120000).toISOString();
  const reclamo = await base44.asServiceRole.entities.BloqueoAgenda.updateMany({
    id: lock.id,
    tenant_id: tenantId,
    $or: [
      { estado: "LIBRE" },
      { expira_en: { $lt: ahora.toISOString() } },
    ],
  }, {
    $set: {
      estado: "OCUPADO",
      token,
      expira_en: expira,
      actualizado_en: ahora.toISOString(),
    },
  });

  if (Number(reclamo?.updated || 0) !== 1) {
    throw new Error("La agenda está procesando otra reserva. Vuelve a consultar disponibilidad e inténtalo nuevamente.");
  }

  try {
    return await operacion();
  } finally {
    await base44.asServiceRole.entities.BloqueoAgenda.updateMany({
      id: lock.id,
      tenant_id: tenantId,
      estado: "OCUPADO",
      token,
    }, {
      $set: { estado: "LIBRE", token: "", expira_en: "", actualizado_en: new Date().toISOString() },
    }).catch(() => null);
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

  const horarioRows = await base44.asServiceRole.entities.HorarioAtencion.filter({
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
    const db = base44.asServiceRole.entities;
    let membresias = await db.UsuarioTenant.filter({ user_id: user.id }, undefined, 100);
    if ((!membresias || membresias.length === 0) && user.email) {
      membresias = await db.UsuarioTenant.filter({ email: user.email }, undefined, 100);
    }
    const membresiasActivas = (membresias || []).filter((item: any) => item.activo !== false);
    if (membresiasActivas.length > 1) {
      return Response.json({ error: 'El usuario tiene más de una membresía activa. El acceso se bloqueó por seguridad.' }, { status: 409 });
    }
    const scopeUsuario = membresiasActivas[0] || null;
    const esSuperAdminPlataforma = !scopeUsuario && (membresias || []).length === 0 && user.role === 'admin';
    if (!scopeUsuario && !esSuperAdminPlataforma) {
      return Response.json({ error: 'El usuario no tiene una membresía activa ni privilegios de plataforma válidos.' }, { status: 403 });
    }

    const validarAmbito = async (cita: any) => {
      if (!cita.tenant_id || !cita.empresa_id || !cita.sede_id) return false;
      const [tenants, empresas, sedes] = await Promise.all([
        db.Tenant.filter({ id: cita.tenant_id }, undefined, 1),
        db.Empresa.filter({ id: cita.empresa_id, tenant_id: cita.tenant_id }, undefined, 1),
        db.Sede.filter({ id: cita.sede_id, tenant_id: cita.tenant_id, empresa_id: cita.empresa_id }, undefined, 1),
      ]);
      const tenant = tenants?.[0];
      const empresa = empresas?.[0];
      const sede = sedes?.[0];
      if (!tenant || tenant.estado !== 'Activo' || !empresa || empresa.estado !== 'Activa' || !sede || sede.estado !== 'Activa') return false;
      if (scopeUsuario && (
        cita.tenant_id !== scopeUsuario.tenant_id ||
        cita.empresa_id !== scopeUsuario.empresa_id ||
        (scopeUsuario.sede_id && cita.sede_id !== scopeUsuario.sede_id)
      )) return false;
      return true;
    };

    const validarElegibilidadServicioCita = async (cita: any, validar: boolean) => {
      if (!validar || cita.treatment_plan_id || !cita.servicio) return;
      const [servicios, configuraciones] = await Promise.all([
        db.Servicio.filter({ tenant_id: cita.tenant_id }, 'nombre', 500),
        db.ConfiguracionServicios.filter({ tenant_id: cita.tenant_id }, '-fecha_modificacion', 1),
      ]);
      const servicio = (servicios || []).find((item: any) => String(item.nombre || '').trim().toLowerCase() === String(cita.servicio || '').trim().toLowerCase());
      // Valoraciones y tratamientos históricos fuera del catálogo no se alteran.
      if (!servicio) return;
      const resultado = evaluarElegibilidadServicio(servicio, configuraciones?.[0] || { disponibilidad_comercial_activa: true }, 'AGENDA');
      if (!resultado.elegible) throw new Error('El servicio seleccionado ya no es elegible para agendar. Revisa su estado comercial o la configuración de servicios.');
    };

    if (payload.action === 'eliminar') {
      const citaId = String(payload.cita_id || '').trim();
      if (!citaId) return Response.json({ error: 'Falta el identificador de la cita.' }, { status: 400 });
      const existente = await db.Cita.get(citaId).catch((error: any) => error?.status === 404 ? null : Promise.reject(error));
      if (!existente) return Response.json({ error: 'Cita no encontrada.' }, { status: 404 });
      const scope = { tenant_id: existente.tenant_id, empresa_id: existente.empresa_id, sede_id: existente.sede_id };
      if (!(await validarAmbito(existente))) {
        return Response.json({ error: 'La cita no pertenece a un ámbito activo y autorizado para este usuario.' }, { status: 403 });
      }
      if (!esSuperAdminPlataforma && !membershipCanAccessScope(scopeUsuario, scope)) {
        return Response.json({ error: 'No tienes acceso a la sede de esta cita.' }, { status: 403 });
      }
      if (!esSuperAdminPlataforma && !await hasAgendaDeletePermission(db, user, scopeUsuario, scope)) {
        return Response.json({ error: 'No tienes el permiso agenda:eliminar para eliminar citas.' }, { status: 403 });
      }

      // Preserve clinical traceability: completed appointments and those linked to an evolution cannot be hard-deleted.
      const evoluciones = await db.SessionEvolution.filter({ cita_id: citaId, tenant_id: existente.tenant_id }, undefined, 2);
      if (existente.cita_realizada || existente.session_evolution_id || existente.estado === 'Completada' || (evoluciones || []).length > 0) {
        return Response.json({
          error: 'Esta cita tiene una evolución clínica o está marcada como realizada. No se puede eliminar sin afectar el historial del tratamiento. Conserva el registro y utiliza el estado correspondiente de la cita.',
          code: 'CITA_CON_HISTORIAL_CLINICO'
        }, { status: 409 });
      }

      await db.Cita.delete(citaId);
      return Response.json({ success: true, cita_id: citaId });
    }

    if (payload.action === 'crear') {
      const cita = payload.cita || {};
      if (!cita.tenant_id || !cita.empresa_id || !cita.sede_id) throw new Error('La cita debe tener tenant, empresa y sede asignados.');
      if (!(await validarAmbito(cita))) {
        return Response.json({ error: 'La cita no pertenece a un ámbito activo y autorizado para este usuario.' }, { status: 403 });
      }
      const creada = await ejecutarConBloqueoAgenda(base44, cita.tenant_id, async () => {
        await validarElegibilidadServicioCita(cita, true);
        await validarExcepcion(base44, cita);
        await validarConflictoCita(base44, cita);
        return await db.Cita.create(cita);
      });
      return Response.json({ success: true, cita: creada });
    }

    if (payload.action === 'actualizar') {
      if (!payload.cita_id || !payload.cambios || typeof payload.cambios !== 'object') {
        return Response.json({ error: 'Faltan datos para actualizar la cita.' }, { status: 400 });
      }
      const existente = await db.Cita.get(payload.cita_id);
      if (!existente) return Response.json({ error: 'Cita no encontrada.' }, { status: 404 });
      if (!(await validarAmbito(existente))) {
        return Response.json({ error: 'La cita no pertenece a un ámbito activo y autorizado para este usuario.' }, { status: 403 });
      }

      const cambios = { ...payload.cambios };
      // El ámbito de la cita existente no puede cambiarse desde esta operación.
      for (const key of ['tenant_id', 'empresa_id', 'sede_id']) delete cambios[key];
      const destino = { ...existente, ...cambios };
      const actualizada = await ejecutarConBloqueoAgenda(base44, existente.tenant_id, async () => {
        await validarElegibilidadServicioCita(destino, destino.servicio !== existente.servicio);
        await validarExcepcion(base44, destino, existente);
        await validarConflictoCita(base44, destino, payload.cita_id);
        return await db.Cita.update(payload.cita_id, cambios);
      });
      return Response.json({ success: true, cita: actualizada });
    }

    return Response.json({ error: 'Acción no válida.' }, { status: 400 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'No fue posible validar la agenda.';
    const status = /no encontrado/i.test(message) ? 404 : 400;
    return Response.json({ error: message }, { status });
  }
}