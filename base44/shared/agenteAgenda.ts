// Agenda del asistente conversacional. Extraído de automatizacionBandeja para
// concentrar la resolución de servicio por ámbito exacto y elegibilidad central.
import { normalizarTexto } from "./agenteConversacion.ts";
import { calcularDisponibilidadProfesionales, consultarJornadaSede } from "./availabilityEngine.ts";
import { evaluarElegibilidadAgente, evaluarScopeServicio } from "./elegibilidadServicio.ts";

const texto = (valor: unknown) => String(valor ?? "").trim();

const MESES_ES: Record<string, number> = { enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12 };

export function fechaConDiaSemana(fecha: string, zonaHoraria: string) {
  const [anio, mes, dia] = String(fecha ?? "").split("-").map(Number);
  const instante = new Date(Date.UTC(anio, mes - 1, dia, 12));
  if (!Number.isFinite(instante.getTime())) return String(fecha ?? "");
  const diaSemana = new Intl.DateTimeFormat("es-CO", {
    weekday: "long",
    timeZone: zonaHoraria || "America/Bogota",
  }).format(instante);
  return `${diaSemana} ${fecha}`;
}

function fechaISOEnZona(instante: Date, zonaHoraria: string) {
  const partes = new Intl.DateTimeFormat("en-US", { timeZone: zonaHoraria || "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(instante);
  const valores = Object.fromEntries(partes.map((parte) => [parte.type, parte.value]));
  return `${valores.year}-${valores.month}-${valores.day}`;
}

export function extraerFechaSolicitada(mensaje: string, zonaHoraria: string) {
  const limpio = normalizarTexto(mensaje);
  // Una fecha absoluta explícita prevalece sobre expresiones relativas como "mañana".
  const iso = limpio.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const numerica = limpio.match(/\b(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](20\d{2}))?\b/);
  if (numerica) {
    const anio = Number(numerica[3] || fechaISOEnZona(new Date(), zonaHoraria).slice(0, 4));
    const mes = Number(numerica[2]), dia = Number(numerica[1]);
    if (mes >= 1 && mes <= 12 && dia >= 1 && dia <= 31) return `${anio}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
  }
  const textual = limpio.match(/\b(\d{1,2})\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)(?:\s+de\s+(20\d{2}))?\b/);
  if (textual) {
    const anio = Number(textual[3] || fechaISOEnZona(new Date(), zonaHoraria).slice(0, 4));
    const mes = MESES_ES[textual[2]], dia = Number(textual[1]);
    if (dia >= 1 && dia <= 31) return `${anio}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
  }
  if (/\b(hoy)\b/.test(limpio) || /\b(mañana|manana)\b/.test(limpio)) {
    const fechaLocal = fechaISOEnZona(new Date(), zonaHoraria);
    const [anio, mes, dia] = fechaLocal.split("-").map(Number);
    const incremento = /\b(mañana|manana)\b/.test(limpio) ? 1 : 0;
    return new Date(Date.UTC(anio, mes - 1, dia + incremento)).toISOString().slice(0, 10);
  }
  return "";
}

// Resuelve el servicio solicitado dentro del ámbito exacto de la agenda y aplica
// la elegibilidad central del agente. Los servicios invasivos nunca se nombran.
export function seleccionarServicioAgenda({ servicios, configServicios, mensaje, scope }: {
  servicios?: any[];
  configServicios?: any;
  mensaje?: string;
  scope?: { tenant_id?: string; empresa_id?: string; sede_id?: string };
}) {
  const consulta = normalizarTexto(mensaje);
  const coincideNombre = (servicio: any) => {
    const nombre = normalizarTexto(servicio?.nombre);
    return nombre.length >= 3 && consulta.includes(nombre);
  };
  const elegibles = (servicios || []).filter((servicio) =>
    evaluarScopeServicio(servicio, scope).en_scope
    && evaluarElegibilidadAgente(servicio, configServicios).elegible
  );
  const coincidentes = elegibles.filter(coincideNombre);
  const noElegibles = (servicios || []).filter((servicio) =>
    !elegibles.includes(servicio) && servicio?.is_invasive !== true && coincideNombre(servicio)
  );
  return {
    coincidentes,
    nombres_no_elegibles: [...new Set(noElegibles.map((servicio) => texto(servicio?.nombre)).filter(Boolean))],
  };
}

export async function contextoAgenda(base44: any, config: any, regional: any, mensaje: string, fechaForzada = "") {
  const fecha = fechaForzada || extraerFechaSolicitada(mensaje, regional?.zona_horaria || "America/Bogota");
  if (!fecha) return { contenido: "AGENDA NO CONSULTADA: falta fecha. Si preguntan por disponibilidad, solicita qué día desea consultar y, si tampoco se identificó, qué servicio desea. Usa la sede predeterminada asignada al agente, salvo que el contacto indique otra.", diagnostico: { consultada: false, motivo: "Falta fecha; solicitar dato al contacto." } };
  if (!config?.tenant_id || !config?.empresa_id || !config?.sede_id) return { contenido: "AGENDA: falta el ámbito de sede. Pregunta la sede y no confirmes disponibilidad.", diagnostico: { consultada: false, fecha } };
  const [citas, horarios, servicios, bloqueos, profesionales, configServiciosAgenda] = await Promise.all([
    base44.asServiceRole.entities.Cita.filter({ tenant_id: config.tenant_id, empresa_id: config.empresa_id, sede_id: config.sede_id, fecha }, "hora", 500),
    base44.asServiceRole.entities.HorarioAtencion.filter({ tenant_id: config.tenant_id, empresa_id: config.empresa_id, sede_id: config.sede_id, activo: true }, "-fecha_modificacion", 1),
    // Alcance exacto: un servicio sin sede no se interpreta como compartido.
    base44.asServiceRole.entities.Servicio.filter({ tenant_id: config.tenant_id, empresa_id: config.empresa_id, sede_id: config.sede_id }, "nombre", 500),
    base44.asServiceRole.entities.BloqueoDisponibilidad.filter({ tenant_id: config.tenant_id, empresa_id: config.empresa_id, sede_id: config.sede_id, estado: "ACTIVO" }, "fecha_inicio", 500),
    base44.asServiceRole.entities.Empleado.filter({ tenant_id: config.tenant_id, empresa_id: config.empresa_id, sede_id: config.sede_id, estado: "Activo" }, "nombre", 200),
    base44.asServiceRole.entities.ConfiguracionServicios.filter({ tenant_id: config.tenant_id }, "-fecha_modificacion", 1),
  ]);
  const horario = horarios?.[0];
  const fechaEtiqueta = fechaConDiaSemana(fecha, regional?.zona_horaria || "America/Bogota");
  if (!horario?.horario_semanal) return { contenido: `JORNADA FECHA NO VERIFICADA — ${fechaEtiqueta}: ${texto(config.sede_nombre) || "La sede seleccionada"} existe en Smart Clinik, pero no tiene horario de atención activo configurado. No está confirmado que pueda atender ese día. No afirmes que está disponible, no ofrezcas horarios y no vuelvas a pedir la fecha, porque ya fue identificada. Informa esta limitación y pregunta si desea consultar otra sede o si prefiere que el equipo confirme la configuración.`, diagnostico: { consultada: true, fecha, fecha_dia_semana: fechaEtiqueta, citas: citas?.length || 0, horario: false, estado_jornada: "SIN_HORARIO_CONFIGURADO", motivo: "SIN_HORARIO_CONFIGURADO" } };
  const jornada = consultarJornadaSede({ horario, fecha });
  if (jornada.estado === "CERRADO") {
    return { contenido: `JORNADA FECHA VERIFICADA — ${fechaEtiqueta}: sede CERRADA${jornada.motivo_cierre ? ` por ${jornada.motivo_cierre}` : ""}. No hay atención ni disponibilidad en esta sede para esa fecha. No ofrezcas otra sede sin una validación específica para la misma fecha.`, diagnostico: { consultada: true, fecha, fecha_dia_semana: fechaEtiqueta, horario: true, estado_jornada: "CERRADO", motivo_cierre: jornada.motivo_cierre || "", apertura: jornada.apertura || "", cierre: jornada.cierre || "", pausa_inicio: jornada.pausa_inicio || "", pausa_fin: jornada.pausa_fin || "" } };
  }
  if (jornada.estado !== "ABIERTO") {
    return { contenido: `JORNADA FECHA NO VERIFICABLE — ${fechaEtiqueta}: no se pudo confirmar una jornada activa para esa fecha. No informes el horario semanal como si aplicara a esta fecha ni ofrezcas disponibilidad.`, diagnostico: { consultada: true, fecha, fecha_dia_semana: fechaEtiqueta, estado_jornada: jornada.estado, apertura: jornada.apertura || "", cierre: jornada.cierre || "", pausa_inicio: jornada.pausa_inicio || "", pausa_fin: jornada.pausa_fin || "" } };
  }
  const detallePausa = jornada.pausa_inicio && jornada.pausa_fin ? `; pausa ${jornada.pausa_inicio}–${jornada.pausa_fin}` : "";
  const resumenJornada = `JORNADA FECHA VERIFICADA — ${fechaEtiqueta}: sede ABIERTA de ${jornada.apertura} a ${jornada.cierre}${detallePausa}${jornada.horario_especial ? "; horario especial" : ""}.`;
  const citasActivas = (citas || []).filter((c: any) => !["Cancelada", "Reprogramada", "Inasistencia"].includes(c.estado));
  const configServicios = configServiciosAgenda?.[0] || {};
  const { coincidentes: serviciosCoincidentes, nombres_no_elegibles: nombresNoElegibles } = seleccionarServicioAgenda({
    servicios,
    configServicios,
    mensaje,
    scope: { tenant_id: config.tenant_id, empresa_id: config.empresa_id, sede_id: config.sede_id },
  });
  if (!serviciosCoincidentes.length && nombresNoElegibles.length) {
    return { contenido: `${resumenJornada} El servicio solicitado (${nombresNoElegibles.join(", ")}) no está habilitado para ofrecerse ni agendarse por este canal en Smart Clinik. No lo ofrezcas ni calcules disponibilidad para ese servicio.`, diagnostico: { consultada: true, fecha, estado_jornada: jornada.estado, servicio_no_elegible: true, servicios_no_elegibles: nombresNoElegibles } };
  }
  if (serviciosCoincidentes.length > 1) {
    return { contenido: `${resumenJornada} Hay varias coincidencias en el catálogo (${serviciosCoincidentes.map((s: any) => texto(s.nombre)).join("; ")}). Pregunta cuál servicio exacto desea antes de consultar disponibilidad.`, diagnostico: { consultada: true, fecha, estado_jornada: jornada.estado, coincidencias_ambiguas: serviciosCoincidentes.length } };
  }
  if (!serviciosCoincidentes.length) {
    return { contenido: `${resumenJornada} No se identificó con certeza el servicio y su duración en el catálogo. Si pregunta por horario de atención, informa la jornada verificada; si pregunta por citas, solicita el nombre exacto del servicio antes de calcular espacios.`, diagnostico: { consultada: true, fecha, fecha_dia_semana: fechaEtiqueta, estado_jornada: jornada.estado, apertura: jornada.apertura || "", cierre: jornada.cierre || "", pausa_inicio: jornada.pausa_inicio || "", pausa_fin: jornada.pausa_fin || "", servicios_coincidentes: 0 } };
  }
  const servicioSeleccionado = serviciosCoincidentes[0];
  const coincidenciaSesion = mensaje.match(/\bsesi[oó]n\s*(?:n(?:ú|u)m(?:ero)?)?\s*(\d+)/i);
  const sesionSolicitada = coincidenciaSesion ? Number(coincidenciaSesion[1]) : null;
  let duracion: number | null = null;

  if (Number.isInteger(sesionSolicitada) && (sesionSolicitada as number) > 0) {
    const sesiones = await base44.asServiceRole.entities.SesionServicio.filter({ servicio_id: servicioSeleccionado.id });
    const sesion = (sesiones || []).find((s: any) => Number(s.numero_sesion) === sesionSolicitada);
    const duracionSesion = Number(sesion?.duracion_minutos);

    // Una sesión explícita debe tener duración propia; nunca heredar la duración general.
    if (!sesion || !Number.isFinite(duracionSesion) || duracionSesion <= 0) {
      const sesionNoEncontrada = !sesion;
      const detalle = sesionNoEncontrada ? "no está registrada en el catálogo" : "no tiene una duración válida configurada";
      return {
        contenido: "AGENDA " + fechaEtiqueta + ": no se puede calcular disponibilidad para la sesión " + sesionSolicitada + " de " + texto(servicioSeleccionado.nombre) + " porque " + detalle + ". No ofrezcas horarios ni utilices la duración general del servicio. Solicita revisión del equipo.",
        diagnostico: {
          consultada: true,
          fecha,
          servicio_id: servicioSeleccionado.id,
          sesion_solicitada: sesionSolicitada,
          sesion_encontrada: Boolean(sesion),
          duracion_sesion: sesion?.duracion_minutos ?? null,
          duracion_no_configurada: !sesionNoEncontrada,
          sesion_no_encontrada: sesionNoEncontrada,
          motivo: sesionNoEncontrada ? "SESION_NO_ENCONTRADA" : "DURACION_SESION_NO_CONFIGURADA",
        },
      };
    }
    duracion = duracionSesion;
  } else {
    // Solo cuando no se especifica una sesión se utiliza la duración general.
    duracion = Number(servicioSeleccionado.duracion_minutos);
  }
  if (!Number.isFinite(duracion) || (duracion as number) <= 0) {
    return { contenido: `AGENDA ${fecha}: el servicio ${texto(servicioSeleccionado.nombre)} no tiene duración efectiva configurada. No calcules horarios; solicita revisión del equipo.`, diagnostico: { consultada: true, fecha, servicio_id: servicioSeleccionado.id, duracion_no_configurada: true } };
  }
  const resultado = calcularDisponibilidadProfesionales({ horario, citas: citasActivas, bloqueos: bloqueos || [], profesionales: profesionales || [], fecha, duracion, zonaHoraria: regional?.zona_horaria || "America/Bogota" });
  const resumenHorarios = (resultado.horarios || []).map((item: any) => `${item.hora} (${item.profesionales.map((p: any) => p.profesional).join(" / ")})`);
  const contenido = resultado.estado === "CONSULTADO"
    ? `${resumenJornada} AGENDA VERIFICADA — ${fechaEtiqueta}. Duración considerada: ${duracion} minutos. Profesionales activos consultados: ${resultado.profesionales_consultados}. Horarios libres por profesional: ${resumenHorarios.length ? resumenHorarios.join(", ") : "ninguno"}. Si no hay horarios, informa únicamente que no se encontraron espacios libres para esa fecha; no atribuyas la causa a falta de asignación profesional. No reserves, agendes ni confirmes citas. Puedes preguntar si desea consultar otra fecha o profesional.`
    : resultado.estado === "CERRADO"
      ? `AGENDA VERIFICADA — ${fechaEtiqueta}: la sede estará cerrada${resultado.motivo_cierre ? ` por ${resultado.motivo_cierre}` : ""}. No hay horarios disponibles ese día. Pregunta qué otra fecha le gustaría consultar.`
      : resultado.estado === "CERRADO_O_SIN_HORARIO"
        ? `AGENDA — ${fechaEtiqueta}: la sede no tiene jornada de atención activa para ese día según su horario semanal. No ofrezcas horarios; pregunta por otra fecha.`
        : resultado.estado === "SIN_PROFESIONALES"
          ? `AGENDA — ${fechaEtiqueta}: no hay profesionales activas registradas para esta sede. No confirmes disponibilidad y solicita revisión del equipo.`
          : `AGENDA — ${fechaEtiqueta}: hay datos de agenda, profesionales o bloqueos inconsistentes. No confirmes disponibilidad; requiere revisión humana.`;
  return { contenido, diagnostico: { consultada: true, fecha, fecha_dia_semana: fechaEtiqueta, citas_consultadas: citasActivas.length, bloqueos_consultados: (bloqueos || []).length, profesionales_consultados: resultado.profesionales_consultados || 0, estado: resultado.estado, horarios_disponibles: resultado.horarios?.length || 0, horarios_detalle: (resultado.horarios || []).map((item: any) => ({ hora: item.hora, profesionales: (item.profesionales || []).map((p: any) => p.profesional) })), duracion_considerada: duracion } };
}