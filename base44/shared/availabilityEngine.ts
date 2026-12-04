export const ESTADOS_CITA_NO_RESERVAN = new Set(["Cancelada", "Reprogramada", "Inasistencia"]);

type JornadaDia = {
  activo?: boolean;
  apertura?: string;
  cierre?: string;
  pausa_inicio?: string;
  pausa_fin?: string;
};

type ExcepcionHorario = {
  fecha?: string;
  tipo?: string;
  apertura?: string;
  cierre?: string;
  motivo?: string;
};

type HorarioAgenda = {
  horario_semanal?: Record<string, JornadaDia>;
  excepciones?: ExcepcionHorario[];
};

type ProfesionalAgenda = {
  id?: string;
  nombre?: string;
  apellido?: string;
  estado?: string;
  horario_semanal?: Record<string, JornadaDia>;
  pausas_agenda?: Array<{ dia?: string; inicio?: string; fin?: string }>;
};

type CitaAgenda = {
  fecha?: string;
  estado?: string;
  profesional?: string;
  hora?: string;
  duracion?: number | string;
};

type BloqueoDisponibilidadAgenda = {
  estado?: string;
  colaborador_id?: string;
  colaborador_nombre?: string;
  fecha_inicio?: string;
  fecha_fin?: string;
};

export function minutosHora(hora: unknown): number | null {
  const match = String(hora ?? "").trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const horas = Number(match[1]);
  const minutos = Number(match[2]);
  return horas <= 23 && minutos <= 59 ? horas * 60 + minutos : null;
}

export function intervaloLocalEnMinutos(fechaHora: unknown): number | null {
  const match = String(fechaHora ?? "").trim().match(/^(\d{4}-\d{2}-\d{2})[ T](\d{1,2}):(\d{2})/);
  if (!match) return null;
  const hora = Number(match[2]);
  const minuto = Number(match[3]);
  if (hora > 23 || minuto > 59) return null;
  const [anio, mes, dia] = match[1].split("-").map(Number);
  const fecha = Date.UTC(anio, mes - 1, dia);
  if (!Number.isFinite(fecha)) return null;
  return Math.floor(fecha / 60000) + hora * 60 + minuto;
}

export function intervalosSeSolapan(
  inicioA: number | null,
  finA: number | null,
  inicioB: number | null,
  finB: number | null,
): boolean {
  return inicioA != null && finA != null && inicioB != null && finB != null &&
    Number.isFinite(inicioA) && Number.isFinite(finA) &&
    Number.isFinite(inicioB) && Number.isFinite(finB) &&
    inicioA < finB && finA > inicioB;
}

function fechaHoraAMinutos(fecha: string, hora: unknown): number | null {
  return intervaloLocalEnMinutos(`${fecha} ${hora}`);
}

export function consultarJornadaSede({ horario, fecha }: { horario: HorarioAgenda; fecha: string }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fecha ?? ""))) {
    return { estado: "DATOS_INVALIDOS" };
  }
  if (!horario?.horario_semanal || !Array.isArray(horario.excepciones || [])) {
    return { estado: "SIN_HORARIO_CONFIGURADO" };
  }
  const excepcion = (horario.excepciones || []).find((item) => item?.fecha === fecha);
  if (excepcion?.tipo === "CERRADO") {
    return { estado: "CERRADO", motivo_cierre: String(excepcion.motivo ?? "").trim() };
  }
  const fechaBase = new Date(`${fecha}T12:00:00Z`);
  const diaSemana = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"][fechaBase.getUTCDay()];
  const jornada = horario.horario_semanal?.[diaSemana] || {};
  const apertura = minutosHora(excepcion?.tipo === "HORARIO_ESPECIAL" ? excepcion.apertura : jornada.apertura);
  const cierre = minutosHora(excepcion?.tipo === "HORARIO_ESPECIAL" ? excepcion.cierre : jornada.cierre);
  const activa = excepcion?.tipo === "HORARIO_ESPECIAL" || jornada.activo === true;
  if (!activa || apertura == null || cierre == null || cierre <= apertura) {
    return { estado: "CERRADO" };
  }
  const formato = (minutos: number) => `${String(Math.floor(minutos / 60)).padStart(2, "0")}:${String(minutos % 60).padStart(2, "0")}`;
  return {
    estado: "ABIERTO",
    apertura: formato(apertura),
    cierre: formato(cierre),
    pausa_inicio: textoHora(jornada.pausa_inicio),
    pausa_fin: textoHora(jornada.pausa_fin),
    horario_especial: excepcion?.tipo === "HORARIO_ESPECIAL",
    motivo: String(excepcion?.motivo ?? "").trim(),
  };
}

function textoHora(valor: unknown): string {
  return minutosHora(valor) == null ? "" : String(valor).trim();
}

function nombreNormalizado(valor: unknown): string {
  return String(valor ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/\s+/g, " ");
}

function profesionalDeCita(cita: CitaAgenda): string {
  return nombreNormalizado(cita?.profesional);
}

function profesionalDeBloqueo(bloqueo: BloqueoDisponibilidadAgenda): string {
  return nombreNormalizado(bloqueo?.colaborador_nombre);
}

function minutosActualesEnZona(zonaHoraria = "America/Bogota", ahora = new Date()) {
  try {
    const partes = new Intl.DateTimeFormat("en-GB", {
      timeZone: zonaHoraria,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(ahora);
    const hora = Number(partes.find((p) => p.type === "hour")?.value);
    const minuto = Number(partes.find((p) => p.type === "minute")?.value);
    return Number.isInteger(hora) && Number.isInteger(minuto) ? hora * 60 + minuto : null;
  } catch {
    return null;
  }
}

function fechaActualEnZona(zonaHoraria = "America/Bogota", ahora = new Date()) {
  try {
    const partes = new Intl.DateTimeFormat("en-CA", {
      timeZone: zonaHoraria,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(ahora);
    const obtener = (tipo: string) => partes.find((p) => p.type === tipo)?.value;
    return `${obtener("year")}-${obtener("month")}-${obtener("day")}`;
  } catch {
    return "";
  }
}

export function calcularDisponibilidadProfesionales({
  horario,
  citas = [],
  bloqueos = [],
  profesionales = [],
  fecha,
  duracion,
  pasoMinutos = 30,
  zonaHoraria = "America/Bogota",
  ahora = new Date(),
}: {
  horario: HorarioAgenda;
  citas?: CitaAgenda[];
  bloqueos?: BloqueoDisponibilidadAgenda[];
  profesionales?: ProfesionalAgenda[];
  fecha: string;
  duracion: number | string;
  pasoMinutos?: number;
  zonaHoraria?: string;
  ahora?: Date;
}) {
  const minutosDuracion = Number(duracion);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fecha ?? "")) ||
      !Number.isFinite(minutosDuracion) || minutosDuracion <= 0 || minutosDuracion > 360 ||
      !Number.isInteger(pasoMinutos) || pasoMinutos <= 0) {
    return { estado: "DATOS_INVALIDOS", horarios: [], profesionales_consultados: 0 };
  }

  const fechaBase = new Date(`${fecha}T12:00:00Z`);
  const diaSemana = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"][fechaBase.getUTCDay()];
  const excepcion = (horario?.excepciones || []).find((item) => item?.fecha === fecha);
  if (excepcion?.tipo === "CERRADO") {
    return { estado: "CERRADO", horarios: [], profesionales_consultados: profesionales.length, motivo_cierre: String(excepcion.motivo ?? "").trim() };
  }

  const jornada = horario?.horario_semanal?.[diaSemana] || {};
  const apertura = minutosHora(excepcion?.tipo === "HORARIO_ESPECIAL" ? excepcion.apertura : jornada.apertura);
  const cierre = minutosHora(excepcion?.tipo === "HORARIO_ESPECIAL" ? excepcion.cierre : jornada.cierre);
  const jornadaActiva = excepcion?.tipo === "HORARIO_ESPECIAL" || jornada.activo === true;
  if (!jornadaActiva || apertura == null || cierre == null || cierre <= apertura) {
    return { estado: "CERRADO_O_SIN_HORARIO", horarios: [], profesionales_consultados: profesionales.length };
  }

  const pausaInicio = minutosHora(jornada.pausa_inicio);
  const pausaFin = minutosHora(jornada.pausa_fin);
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const baseDia = Math.floor(Date.UTC(anio, mes - 1, dia) / 60000);
  const profesionalesActivos = profesionales.filter((p) => p?.estado !== "Inactivo" && p?.estado !== "Vacaciones");
  if (!profesionalesActivos.length) {
    return { estado: "SIN_PROFESIONALES", horarios: [], profesionales_consultados: 0 };
  }

  const fechaHoy = fechaActualEnZona(zonaHoraria, ahora);
  const minutoActual = fecha === fechaHoy ? minutosActualesEnZona(zonaHoraria, ahora) : null;
  const disponibilidad = [];
  for (const profesional of profesionalesActivos) {
    const nombre = [profesional.nombre, profesional.apellido].filter(Boolean).join(" ").trim();
    if (!nombre) continue;
    // La jornada de sede no sustituye la disponibilidad individual.
    const jornadaProfesional = profesional.horario_semanal?.[diaSemana];
    if (!jornadaProfesional || jornadaProfesional.activo !== true) continue;
    const aperturaProfesional = minutosHora(jornadaProfesional.apertura);
    const cierreProfesional = minutosHora(jornadaProfesional.cierre);
    if (aperturaProfesional == null || cierreProfesional == null || cierreProfesional <= aperturaProfesional) continue;
    const inicioJornada = Math.max(apertura, aperturaProfesional);
    const finJornada = Math.min(cierre, cierreProfesional);
    const pausasProfesional: Array<[number, number]> = (profesional.pausas_agenda || [])
      .filter((pausa) => pausa?.dia === diaSemana)
      .map((pausa): [number | null, number | null] => [minutosHora(pausa.inicio), minutosHora(pausa.fin)])
      .filter((intervalo): intervalo is [number, number] =>
        intervalo[0] != null && intervalo[1] != null && intervalo[1] > intervalo[0]
      );
    const claveNombre = nombreNormalizado(nombre);
    const ocupadas = [];

    for (const cita of citas) {
      if (ESTADOS_CITA_NO_RESERVAN.has(cita?.estado ?? "") || profesionalDeCita(cita) !== claveNombre) continue;
      const inicio = fechaHoraAMinutos(fecha, cita.hora);
      const minutos = Number(cita.duracion);
      if (inicio == null || !Number.isFinite(minutos) || minutos <= 0 || minutos > 360) {
        return { estado: "DATOS_AGENDA_INCONSISTENTES", horarios: [], profesionales_consultados: profesionalesActivos.length };
      }
      ocupadas.push([inicio, inicio + minutos]);
    }

    for (const bloqueo of bloqueos) {
      if (bloqueo?.estado !== "ACTIVO") continue;
      const coincideId = bloqueo.colaborador_id && profesional.id && bloqueo.colaborador_id === profesional.id;
      const coincideNombre = profesionalDeBloqueo(bloqueo) === claveNombre;
      if (!coincideId && !coincideNombre) continue;
      const inicio = intervaloLocalEnMinutos(bloqueo.fecha_inicio);
      const fin = intervaloLocalEnMinutos(bloqueo.fecha_fin);
      if (inicio == null || fin == null || fin <= inicio) {
        return { estado: "DATOS_AGENDA_INCONSISTENTES", horarios: [], profesionales_consultados: profesionalesActivos.length };
      }
      ocupadas.push([inicio, fin]);
    }

    for (let slot = inicioJornada; slot + minutosDuracion <= finJornada; slot += pasoMinutos) {
      const inicio = baseDia + slot;
      const fin = inicio + minutosDuracion;
      const cruzaPausaSede = pausaInicio != null && pausaFin != null && slot < pausaFin && slot + minutosDuracion > pausaInicio;
      const cruzaPausaProfesional = pausasProfesional.some(([desde, hasta]) => slot < hasta && slot + minutosDuracion > desde);
      const ocupado = ocupadas.some(([a, b]) => intervalosSeSolapan(inicio, fin, a, b));
      const yaPaso = minutoActual != null && slot <= minutoActual;
      if (!cruzaPausaSede && !cruzaPausaProfesional && !ocupado && !yaPaso) {
        const hora = `${String(Math.floor(slot / 60)).padStart(2, "0")}:${String(slot % 60).padStart(2, "0")}`;
        disponibilidad.push({ hora, profesional: nombre, profesional_id: profesional.id || null });
      }
    }
  }

  const agrupados = new Map();
  for (const item of disponibilidad) {
    if (!agrupados.has(item.hora)) agrupados.set(item.hora, []);
    agrupados.get(item.hora).push({ profesional: item.profesional, profesional_id: item.profesional_id });
  }
  const horarios = [...agrupados.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([hora, disponibles]) => ({ hora, profesionales: disponibles }));

  return {
    estado: "CONSULTADO",
    horarios,
    profesionales_consultados: profesionalesActivos.length,
    total_asignaciones_disponibles: disponibilidad.length,
  };
}