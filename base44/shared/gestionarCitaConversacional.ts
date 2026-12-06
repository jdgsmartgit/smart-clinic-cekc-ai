import { ejecutarConBloqueoAgenda } from "./agendaLock.ts";

const ESTADOS_ACTIVOS = new Set(["Pendiente", "Confirmada"]);
const texto = (v: unknown) => String(v ?? "").trim();

function fechaRegional(zonaHoraria: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: zonaHoraria || "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
}

function validarFechaHora(fecha: string, hora: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !/^\d{2}:\d{2}$/.test(hora)) return false;
  const [y, m, d] = fecha.split("-").map(Number);
  const [hh, mm] = hora.split(":").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1
    && date.getUTCDate() === d && hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59;
}

function minutos(fecha: string, hora: string) {
  const [y, m, d] = fecha.split("-").map(Number);
  const [hh, mm] = hora.split(":").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d, hh, mm) / 60000);
}

export async function gestionarCitaConversacional({
  db, tenantId, conversationRecordId, externalConversationId,
  operation, appointmentId = "", appointmentDate = "", appointmentTime = "", fecha = "", hora = "", zonaHoraria = "America/Bogota", ahoraRegional = "", actor = "SILOH IA",
}: {
  db: any; tenantId: string; conversationRecordId: string; externalConversationId: string;
  operation: "CONSULTAR" | "CANCELAR" | "REPROGRAMAR";
  appointmentId?: string; appointmentDate?: string; appointmentTime?: string; fecha?: string; hora?: string; zonaHoraria?: string; ahoraRegional?: string; actor?: string;
}) {
  if (!tenantId || !conversationRecordId || !externalConversationId) {
    return { estado: "ERROR", codigo: "CONTEXTO_INCOMPLETO", mensaje: "No se pudo validar la conversación y su tenant." };
  }
  const crmRows = await db.ZernioConversacion.filter({
    id: conversationRecordId, tenant_id: tenantId, conversacion_id: externalConversationId,
  }, undefined, 1);
  const crm = crmRows?.[0];
  if (!crm?.patient_id) {
    return { estado: "SIN_PACIENTE_VINCULADO", mensaje: "Para gestionar una cita primero debemos identificar el registro del paciente." };
  }

  const fechaHoy = fechaRegional(zonaHoraria);
  const rows = await db.Cita.filter({
    tenant_id: tenantId, paciente_id: crm.patient_id,
  }, "-fecha", 500);
  const registros = rows || [];
  const proyectarCita = (c: any) => ({
    id: c.id, servicio: c.servicio, fecha: c.fecha, hora: c.hora,
    profesional: c.profesional, sede_id: c.sede_id, estado: c.estado,
  });
  const citas = registros
    .filter((c: any) => ESTADOS_ACTIVOS.has(texto(c.estado)) && texto(c.fecha) >= fechaHoy)
    .sort((a: any, b: any) => (texto(a.fecha) + texto(a.hora)).localeCompare(texto(b.fecha) + texto(b.hora)));
  const citasHistoricasPendientes = registros
    .filter((c: any) => texto(c.estado) === "Pendiente" && texto(c.fecha) && texto(c.fecha) < fechaHoy)
    .sort((a: any, b: any) => (texto(b.fecha) + texto(b.hora)).localeCompare(texto(a.fecha) + texto(a.hora)));

  if (operation === "CONSULTAR") {
    return {
      estado: "CONSULTADAS",
      citas: citas.map(proyectarCita),
      citasHistoricasPendientes: citasHistoricasPendientes.map(proyectarCita),
      registrosConsultados: registros.length,
      hayRegistros: registros.length > 0,
      fechaConsulta: fechaHoy,
    };
  }

  let cita = appointmentId ? citas.find((c: any) => c.id === appointmentId) : null;
  if (!cita && (appointmentDate || appointmentTime)) {
    const candidatas = citas.filter((c: any) => (!appointmentDate || c.fecha === appointmentDate) && (!appointmentTime || c.hora === appointmentTime));
    if (candidatas.length === 1) cita = candidatas[0];
  }
  if (!appointmentId && !appointmentDate && !appointmentTime && citas.length === 1) cita = citas[0];
  if (!cita && citas.length > 1) {
    return { estado: "REQUIERE_SELECCION", citas: citas.map((c: any) => ({
      id: c.id, servicio: c.servicio, fecha: c.fecha, hora: c.hora,
      profesional: c.profesional, estado: c.estado,
    })) };
  }
  if (!cita) return { estado: "SIN_CITA_ACTIVA", mensaje: "No encontramos una cita futura activa vinculada a esta conversación." };

  return await ejecutarConBloqueoAgenda(db, tenantId, async () => {
    const actual = await db.Cita.get(cita.id);
    if (!actual || actual.tenant_id !== tenantId || actual.paciente_id !== crm.patient_id
      || !ESTADOS_ACTIVOS.has(texto(actual.estado))) {
      return { estado: "CITA_NO_VIGENTE", mensaje: "La cita ya no está activa o cambió mientras procesábamos la solicitud." };
    }

    if (operation === "CANCELAR") {
      const actualizado = await db.Cita.update(actual.id, {
        estado: "Cancelada", modificado_por: actor, fecha_modificacion: ahoraRegional || new Date().toISOString(),
        notas: [texto(actual.notas), "Cancelación solicitada por el contacto mediante WhatsApp y procesada por SILOH IA."]
          .filter(Boolean).join("\n"),
      });
      const verificada = await db.Cita.get(actual.id);
      if (!actualizado || verificada?.estado !== "Cancelada") {
        return { estado: "ERROR_VERIFICACION", mensaje: "No pudimos verificar la cancelación en la agenda." };
      }
      const restantes = await db.Cita.filter({ tenant_id: tenantId, paciente_id: crm.patient_id }, "-fecha", 100);
      const conservaCitaActiva = (restantes || []).some((item: any) => item.id !== actual.id
        && ESTADOS_ACTIVOS.has(texto(item.estado)) && texto(item.fecha) >= fechaRegional(zonaHoraria));
      if (!conservaCitaActiva) {
        await db.ZernioConversacion.update(crm.id, { estado_conversion: "SIN_CITA" });
      }
      return { estado: "CANCELADA", cita_id: actual.id, fecha: actual.fecha, hora: actual.hora, servicio: actual.servicio };
    }

    if (operation === "REPROGRAMAR") {
      if (!validarFechaHora(fecha, hora) || fecha < fechaRegional(zonaHoraria)) {
        return { estado: "REQUIERE_FECHA_HORA", mensaje: "Indícanos la nueva fecha y hora que prefieres." };
      }
      const duracion = Number(actual.duracion);
      if (!Number.isFinite(duracion) || duracion <= 0 || !texto(actual.profesional)) {
        return { estado: "AGENDA_INCOMPLETA", mensaje: "No podemos reprogramar automáticamente porque faltan datos de duración o profesional en la cita. Requiere revisión del equipo." };
      }

      const horarioRows = await db.HorarioAtencion.filter({
        tenant_id: tenantId, empresa_id: actual.empresa_id, sede_id: actual.sede_id, activo: true,
      }, "-fecha_modificacion", 1);
      const horario = horarioRows?.[0];
      if (!horario?.horario_semanal) {
        return { estado: "HORARIO_NO_CONFIGURADO", mensaje: "No podemos validar el nuevo horario en la agenda de esta sede. Requiere revisión del equipo." };
      }
      const dia = new Intl.DateTimeFormat("en-US", { timeZone: zonaHoraria || "America/Bogota", weekday: "long" }).format(new Date(fecha + "T12:00:00")).toLowerCase();
      const diaKey = ({ monday:"lunes", tuesday:"martes", wednesday:"miercoles", thursday:"jueves", friday:"viernes", saturday:"sabado", sunday:"domingo" } as Record<string,string>)[dia];
      const jornada = horario.horario_semanal?.[diaKey];
      if (!jornada?.activo) return { estado: "SEDE_CERRADA", mensaje: "La sede no tiene atención habilitada para esa fecha. Indícanos otra fecha." };
      const inicio = minutos(fecha, hora);
      const finCita = inicio + duracion;
      const apertura = minutos(fecha, texto(jornada.apertura));
      const cierre = minutos(fecha, texto(jornada.cierre));
      if (inicio < apertura || finCita > cierre) {
        return { estado: "FUERA_DE_JORNADA", mensaje: "La hora solicitada está fuera de la jornada de atención de la sede. Indícanos otra hora." };
      }
      const pausaInicio = texto(jornada.pausa_inicio) ? minutos(fecha, texto(jornada.pausa_inicio)) : null;
      const pausaFin = texto(jornada.pausa_fin) ? minutos(fecha, texto(jornada.pausa_fin)) : null;
      if (pausaInicio !== null && pausaFin !== null && inicio < pausaFin && pausaInicio < finCita) {
        return { estado: "FUERA_DE_JORNADA", mensaje: "La hora solicitada coincide con la pausa de atención de la sede. Indícanos otra hora." };
      }
      const excepcion = (horario.excepciones || []).find((e: any) => e.fecha === fecha);
      if (excepcion?.tipo === "CERRADO") return { estado: "SEDE_CERRADA", mensaje: "La sede estará cerrada en esa fecha. Indícanos otra fecha." };
      if (excepcion?.tipo === "HORARIO_ESPECIAL") {
        const inicioEspecial = minutos(fecha, texto(excepcion.apertura));
        const finEspecial = minutos(fecha, texto(excepcion.cierre));
        if (inicio < inicioEspecial || inicio + duracion > finEspecial) {
          return { estado: "FUERA_DE_JORNADA", mensaje: "La hora solicitada está fuera del horario especial de esa fecha. Indícanos otra hora." };
        }
      }
      const citasDia = await db.Cita.filter({
        tenant_id: tenantId, empresa_id: actual.empresa_id, sede_id: actual.sede_id, fecha,
      }, "hora", 500);
      const conflicto = (citasDia || []).some((otra: any) => {
        if (otra.id === actual.id || !ESTADOS_ACTIVOS.has(texto(otra.estado))) return false;
        if (texto(otra.profesional).trim().toLowerCase() !== texto(actual.profesional).trim().toLowerCase()) return false;
        const otraDuracion = Number(otra.duracion);
        if (!Number.isFinite(otraDuracion) || otraDuracion <= 0) return false;
        const otroInicio = minutos(texto(otra.fecha), texto(otra.hora));
        return inicio < otroInicio + otraDuracion && otroInicio < inicio + duracion;
      });
      if (conflicto) return { estado: "HORARIO_OCUPADO", mensaje: "Ese horario ya no está disponible para la profesional asignada. Indícanos otra opción." };
      const bloqueos = await db.BloqueoDisponibilidad.filter({ tenant_id: tenantId, empresa_id: actual.empresa_id, sede_id: actual.sede_id, estado: "ACTIVO" });
      const bloqueoProfesional = (bloqueos || []).some((b: any) => {
        if (texto(b.colaborador_nombre).trim().toLowerCase() !== texto(actual.profesional).trim().toLowerCase()) return false;
        const inicioBloqueo = String(b.fecha_inicio || "").replace(" ", "T");
        const finBloqueo = String(b.fecha_fin || "").replace(" ", "T");
        const fechaInicio = inicioBloqueo.slice(0, 10), fechaFin = finBloqueo.slice(0, 10);
        const horaInicio = inicioBloqueo.slice(11, 16), horaFin = finBloqueo.slice(11, 16);
        if (!fechaInicio || !fechaFin || !horaInicio || !horaFin) return false;
        return inicio < minutos(fechaFin, horaFin) && minutos(fechaInicio, horaInicio) < finCita;
      });
      if (bloqueoProfesional) return { estado: "PROFESIONAL_NO_DISPONIBLE", mensaje: "La profesional tiene un bloqueo en ese horario. Indícanos otra opción." };

      const cambios = {
        fecha, hora, estado: "Confirmada", modificado_por: actor,
        fecha_modificacion: ahoraRegional || new Date().toISOString(),
        notas: [texto(actual.notas), "Reprogramación conversacional SILOH IA: " + actual.fecha + " " + actual.hora + " → " + fecha + " " + hora + "."].filter(Boolean).join("\\n"),
      };
      const actualizado = await db.Cita.update(actual.id, cambios);
      const verificada = await db.Cita.get(actual.id);
      if (!actualizado || verificada?.fecha !== fecha || verificada?.hora !== hora) {
        return { estado: "ERROR_VERIFICACION", mensaje: "No pudimos verificar el cambio de horario en la agenda." };
      }
      return { estado: "REPROGRAMADA", cita_id: actual.id, fecha, hora, servicio: actual.servicio, profesional: actual.profesional };
    }

    return { estado: "ACCION_NO_SOPORTADA" };
  });
}
