/**
 * Reserva automática de la cita de valoración cuando el contacto elige un horario
 * de una oferta creada por el agente. La reclamación de la oferta (ENVIADA -> SELECCIONADA)
 * ya garantiza una sola reserva por oferta; aquí se revalida la disponibilidad real,
 * se crea la cita vinculada al lead, se detectan choques concurrentes y se confirma por chat.
 */
import { calcularDisponibilidadProfesionales, minutosHora } from "./availabilityEngine.ts";
import { sendZernioMessage } from "./zernioMessageEngine.ts";
import { ejecutarConBloqueoAgenda } from "./agendaLock.ts";

const txt = (valor: unknown) => String(valor ?? "").trim();
const ESTADOS_INACTIVOS = ["Cancelada", "Reprogramada"];

function fechaHumana(fecha: string, hora: string, zona: string) {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const base = new Date(Date.UTC(anio, mes - 1, dia, 12));
  const diaTexto = new Intl.DateTimeFormat("es-CO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(base);
  const [hh, mm] = hora.split(":").map(Number);
  const horaTexto = `${hh % 12 || 12}:${String(mm).padStart(2, "0")} ${hh < 12 ? "a. m." : "p. m."}`;
  return `${diaTexto} a las ${horaTexto}`;
}

const solapa = (a: any, b: any) => {
  const ai = minutosHora(a.hora), bi = minutosHora(b.hora);
  if (ai == null || bi == null) return false;
  const ad = Number(a.duracion) || 60, bd = Number(b.duracion) || 60;
  return ai < bi + bd && bi < ai + ad;
};

async function enviar(db: any, apiKey: string, oferta: any, crm: any, texto: string, clave: string) {
  return sendZernioMessage({
    db, apiKey,
    tenant: { tenant_id: oferta.tenant_id, empresa_id: oferta.empresa_id, sede_id: oferta.sede_id, profile_id: oferta.profile_id },
    conversation: { id: oferta.conversation_id, account_id: oferta.account_id, canal: oferta.canal },
    actor: { id: "workflow:reserva-valoracion", label: "Agente IA" },
    origin: "AI",
    payload: { type: "text", text: texto },
    idempotencyKey: clave,
  });
}

export async function reservarValoracionDesdeSeleccion({ db, apiKey, oferta, opcion, crm, ahoraRegional }: any) {
  const tenantId = oferta.tenant_id;
  const zona = txt(oferta.zona_horaria) || "America/Bogota";
  const fecha = txt(opcion.fecha);
  const hora = txt(opcion.hora);
  const duracion = Number(oferta.duracion_minutos || opcion.duracion_minutos) || 60;

  const pacientes = crm?.patient_id ? await db.Patient.filter({ id: crm.patient_id, tenant_id: tenantId }, null, 1) : [];
  const paciente = pacientes?.[0];
  if (!paciente) {
    await db.ZernioConversacion.update(crm.id, {
      agente_etapa: "CAPTURANDO_DATOS",
      agente_etapa_actualizada_at: new Date().toISOString(),
      agente_oferta_id: oferta.id,
      modificado_por: "Agente IA",
      fecha_modificacion: ahoraRegional,
    });
    await enviar(db, apiKey, oferta, crm,
      "¡Perfecto! 💗 Tengo seleccionado el horario que elegiste. Para registrar tus datos y confirmar la valoración, compárteme por favor en un solo mensaje:\n\n• Tipo de documento (CC, CE, TI, PA o RC)\n• Número de identificación\n• Nombres y apellidos completos\n• Número de celular\n• Correo electrónico",
      `valoracion-cita-${oferta.id}-solicitud-datos`);
    return { estado: "PENDIENTE_DATOS", motivo: "Horario seleccionado; se solicitaron los datos obligatorios antes de reservar." };
  }

  return await ejecutarConBloqueoAgenda(db, tenantId, async () => {
  const previas = await db.Cita.filter({ tenant_id: tenantId, conversacion_id: crm.id, fecha, hora }, null, 5);
  const yaReservada = (previas || []).find((c: any) => !ESTADOS_INACTIVOS.includes(c.estado));
  if (yaReservada) {
    // Si la creación de la cita se completó pero falló el envío de confirmación,
    // el reintento vuelve a emitir el mismo mensaje con la misma clave idempotente.
    const sedesPrevias = await db.Sede.filter({ id: oferta.sede_id, tenant_id: tenantId }, null, 1);
    const sedePrevia = sedesPrevias?.[0];
    const lugarPrevio = [txt(sedePrevia?.nombre), txt(sedePrevia?.direccion), txt(sedePrevia?.ciudad)].filter(Boolean).join(", ");
    await enviar(db, apiKey, oferta, crm,
      `¡Listo, ${txt(paciente.first_name) || "tu"} valoración quedó confirmada! 💗\n\n📅 ${fechaHumana(fecha, hora, zona)}\n👩‍⚕️ Te atiende ${txt(yaReservada.profesional)}${lugarPrevio ? `\n📍 ${lugarPrevio}` : ""}\n\nSi necesitas cambiar el horario, escríbenos por aquí.`,
      `valoracion-cita-${oferta.id}-confirmacion`);
    return { estado: "RESERVADA", cita_id: yaReservada.id, repetida: true };
  }

  const ambito = { tenant_id: tenantId, empresa_id: oferta.empresa_id, sede_id: oferta.sede_id };
  const [servicios, horarios, profesionales, citas, bloqueos, sedes] = await Promise.all([
    db.Servicio.filter({ ...ambito, tipo_servicio: "Valoracion", estado_comercial: "ACTIVO" }, "nombre", 100),
    db.HorarioAtencion.filter({ ...ambito, activo: true }, "-fecha_modificacion", 1),
    db.Empleado.filter({ ...ambito, estado: "Activo" }, "nombre", 200),
    db.Cita.filter({ ...ambito, fecha }, "hora", 500),
    db.BloqueoDisponibilidad.filter({
      ...ambito, estado: "ACTIVO", fecha_inicio: { $lte: `${fecha} 23:59` }, fecha_fin: { $gte: `${fecha} 00:00` },
    }, "fecha_inicio", 500),
    db.Sede.filter({ id: oferta.sede_id, tenant_id: tenantId }, null, 1),
  ]);
  const servicio = (servicios || []).find((s: any) => s.tipo_servicio_especial !== "COMODIN_AGENDA" && Number(s.duracion_minutos) > 0);
  const horario = horarios?.[0];
  if (!servicio || !horario) return { estado: "ERROR", motivo: "No hay servicio de valoración u horario de sede configurado." };

  const activas = (citas || []).filter((c: any) => !ESTADOS_INACTIVOS.includes(c.estado));
  const disponibilidad = calcularDisponibilidadProfesionales({
    horario, citas: activas, bloqueos: bloqueos || [], profesionales: profesionales || [], fecha, duracion, zonaHoraria: zona,
  });
  const slot = (disponibilidad.horarios || []).find((s: any) => txt(s.hora) === hora);
  const sede = sedes?.[0];
  const clave = `valoracion-cita-${oferta.id}`;

  const sinCupo = async () => {
    await db.ZernioConversacion.update(crm.id, { agente_etapa: "ESPERANDO_FRANJA", agente_etapa_actualizada_at: new Date().toISOString() });
    await enviar(db, apiKey, oferta, crm,
      "Ese horario acaba de ocuparse y no alcanzamos a reservarlo 🙏 ¿Qué franja te queda mejor para revisar otras opciones: mañana, tarde o noche?",
      `${clave}-sin-cupo`);
    return { estado: "NO_DISPONIBLE", motivo: "El horario elegido ya no estaba disponible al reservar." };
  };
  if (!slot) return await sinCupo();

  const preferidos = (opcion.profesionales_disponibles || []).map((p: any) => txt(p.profesional_id));
  const candidatos = slot.profesionales || [];
  const elegido = candidatos.find((p: any) => preferidos.includes(txt(p.profesional_id))) || candidatos[0];
  const profesional = txt(elegido?.profesional);
  if (!profesional) return await sinCupo();

  const nombrePaciente = txt(paciente.full_name) || `${txt(paciente.first_name)} ${txt(paciente.last_name)}`.trim();
  const cita = await db.Cita.create({
    ...ambito,
    paciente_id: paciente.id,
    paciente_nombre: nombrePaciente,
    servicio: servicio.nombre,
    fecha, hora,
    duracion: String(duracion),
    profesional,
    estado: "Confirmada",
    notas: "Valoración reservada automáticamente por el agente tras la elección del contacto.",
    conversacion_id: crm.id,
    creado_por: "Agente IA",
    fecha_creacion: ahoraRegional,
    modificado_por: "Agente IA",
    fecha_modificacion: ahoraRegional,
  });

  // Detección de choque concurrente: gana la cita creada primero para ese profesional.
  const mismas = await db.Cita.filter({ ...ambito, fecha, profesional }, "hora", 500);
  const choque = (mismas || []).find((c: any) =>
    c.id !== cita.id && !ESTADOS_INACTIVOS.includes(c.estado) && solapa(c, cita)
    && (String(c.created_date || "") < String(cita.created_date || "")
      || (String(c.created_date || "") === String(cita.created_date || "") && c.id < cita.id)));
  if (choque) {
    await db.Cita.delete(cita.id);
    return await sinCupo();
  }

  await db.ZernioConversacion.update(crm.id, {
    estado_conversion: crm.estado_conversion === "CONVERTIDO_PACIENTE" ? "CONVERTIDO_PACIENTE" : "LEAD_CON_CITA",
    agente_etapa: "SIN_ETAPA",
    agente_etapa_actualizada_at: new Date().toISOString(),
    modificado_por: "Agente IA",
    fecha_modificacion: ahoraRegional,
  });
  const lugar = [txt(sede?.nombre), txt(sede?.direccion), txt(sede?.ciudad)].filter(Boolean).join(", ");
  await enviar(db, apiKey, oferta, crm,
    `¡Listo, ${txt(paciente.first_name) || "tu"} valoración quedó confirmada! 💗\n\n📅 ${fechaHumana(fecha, hora, zona)}\n👩‍⚕️ Te atiende ${profesional}${lugar ? `\n📍 ${lugar}` : ""}\n\nSi necesitas cambiar el horario, escríbenos por aquí.`,
    `${clave}-confirmacion`);
  return { estado: "RESERVADA", cita_id: cita.id };
  });
}