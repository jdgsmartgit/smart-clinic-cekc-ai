// Lenguaje, etapas y captación de datos del agente conversacional del CRM Inbox.
const texto = (valor) => String(valor ?? "").trim();

export function normalizarTexto(valor) {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/* ------------------------- Etapa guardada ------------------------ */

export const PREGUNTA_FRANJA = "¿Qué franja se ajusta mejor a tu disponibilidad: mañana, tarde o noche?";
export const FRANJA_CODIGO = { "mañana": "MANANA", "tarde": "TARDE", "noche": "NOCHE" };
const ETAPA_VIGENCIA_MS = 24 * 60 * 60 * 1000;

// La etapa se guarda en la conversación CRM; vence a las 24 horas (instante UTC).
export function etapaAgenteVigente(seguimiento) {
  const etapa = texto(seguimiento?.agente_etapa);
  if (!etapa || etapa === "SIN_ETAPA") return "";
  const actualizada = Date.parse(seguimiento?.agente_etapa_actualizada_at || "");
  return Number.isFinite(actualizada) && Date.now() - actualizada <= ETAPA_VIGENCIA_MS ? etapa : "";
}

export function invitaAValoracion(mensaje) {
  const consulta = normalizarTexto(mensaje);
  return consulta.includes("disponibilidad para tu valoracion") || consulta.includes("disponibilidad para una valoracion");
}

export function esAfirmacion(mensaje) {
  const consulta = normalizarTexto(mensaje).replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  if (!consulta || consulta.split(" ").length > 6) return false;
  if (/\b(no|nunca|tampoco|despues|luego|que|cuanto|como|donde|cuando|precio|valor|incluye)\b/.test(consulta)) return false;
  return /^(si+|sip|sisas|claro|dale|listo|de una|ok|okay|vale|bueno|perfecto|por favor|me gustaria|hagale|obvio|de acuerdo|super)\b/.test(consulta);
}

function detectarFranjaSolicitada(mensaje) {
  const consulta = normalizarTexto(mensaje);
  if (consulta.includes("franja_noche") || /\bnoche\b/.test(consulta)) return "noche";
  if (consulta.includes("franja_tarde")) return "tarde";
  if (/\bmas tarde\b/.test(consulta)) return "";
  if (/\btarde\b/.test(consulta)) return "tarde";
  return consulta.includes("franja_manana") || /\bmanana\b/.test(consulta) ? "mañana" : "";
}

// La franja solo se acepta cuando el agente la está esperando: por etapa guardada
// o, en conversaciones anteriores al estado guardado, porque acaba de preguntarla.
export function detectarRespuestaFranjaValoracion(mensajes, mensajeActual, esperandoFranja) {
  const franja = detectarFranjaSolicitada(mensajeActual);
  if (!franja) return "";
  if (esperandoFranja) return franja;
  const preguntaPendiente = (mensajes || []).slice(-3, -1).some((item) =>
    normalizarTexto(item?.texto || "").includes("que franja se ajusta mejor a tu disponibilidad")
  );
  return preguntaPendiente ? franja : "";
}

/* ----------------------- Captación de datos ---------------------- */

export function detectarIntencionValoracion(mensaje) {
  const consulta = normalizarTexto(mensaje);
  const mencionaValoracion = consulta.includes("valoracion") || consulta.includes("evaluacion");
  const expresaInteres = ["quiero", "quisiera", "deseo", "interesado", "interesada", "realizarme", "hacerme", "solicitar", "agendar", "consultar", "programar", "disponibilidad", "cita", "gratuita", "gratis"].some((termino) => consulta.includes(termino));
  return mencionaValoracion && expresaInteres;
}

export function detectarCaptacionLeadActiva(mensajes) {
  // La etapa se reconoce por el contenido exacto del formulario ya emitido,
  // sin depender de que el normalizador haya marcado propio=true.
  return (mensajes || []).some((item) => {
    if (!item?.texto) return false;
    const consulta = normalizarTexto(item.texto);
    return consulta.includes("tipo de documento")
      && consulta.includes("numero de identificacion")
      && consulta.includes("nombres y apellidos completos")
      && consulta.includes("correo electronico")
      && consulta.includes("registrar tu valoracion");
  });
}

const PALABRAS_NO_NOMBRE = /\b(que|como|cuanto|cuando|donde|hola|gracias|quiero|incluye|precio|valor|cita|valoracion|buenas|buenos|cedula|celular|correo|documento|numero|tipo|nombre|nombres|apellidos|pasaporte|telefono|whatsapp)\b/;

// Acepta los datos con o sin etiquetas. El nombre sin etiqueta solo se toma cuando
// el mismo mensaje trae un dato inequívoco (correo, celular o identificación).
export function extraerDatosLeadDesdeMensaje(mensaje) {
  const textoMensaje = String(mensaje || "");
  const buscar = (patron, origen = textoMensaje) => origen.match(patron)?.[1]?.trim() || "";
  const patronEmail = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
  const email = (textoMensaje.match(patronEmail)?.[0] || "").toLowerCase();
  const sinEmail = textoMensaje.replace(new RegExp(patronEmail.source, "ig"), " ");

  const telefonoCrudo = buscar(/(?:celular|tel[eé]fono|whatsapp)\s*:?\s*(\+?\d[\d\s().-]{5,}\d)/i, sinEmail)
    || sinEmail.match(/(?<!\d)(?:\+?57[\s-]?)?3\d{2}[\s.-]?\d{3}[\s.-]?\d{4}(?!\d)/)?.[0] || "";
  const sinTelefono = telefonoCrudo ? sinEmail.replace(telefonoCrudo, " ") : sinEmail;

  const documentNumber = (buscar(/n[uú]mero\s+de\s+identificaci[oó]n\s*:\s*([A-Za-z0-9.-]+)/i, sinTelefono)
    || (sinTelefono.match(/(?<!\d)\d[\d.]{3,13}\d(?!\d)/g) || []).map((n) => n.replace(/\./g, "")).find((n) => n.length >= 5 && n.length <= 12)
    || "").replace(/[.\s-]/g, "");

  const documentType = (buscar(/tipo\s+de\s+documento\s*:\s*(CC|CE|TI|PA|RC)\b/i)
    || buscar(/\b(cc|ce|ti|pa|rc)\.?\s*:?\s*[\d.]{5,}/i)
    || buscar(/\b(CC|CE|TI|PA|RC)\b/)
    || (/c[eé]dula\s+de\s+extranjer[ií]a/i.test(textoMensaje) ? "CE"
      : /tarjeta\s+de\s+identidad/i.test(textoMensaje) ? "TI"
      : /pasaporte/i.test(textoMensaje) ? "PA"
      : /registro\s+civil/i.test(textoMensaje) ? "RC"
      : /c[eé]dula|\bc\.c\b/i.test(textoMensaje) ? "CC" : "")).toUpperCase();

  let fullName = buscar(/nombres?(?:\s+y\s+apellidos)?(?:\s+completos?)?\s*:\s*([^\n\r,;]+)/i);
  if (!fullName && (email || telefonoCrudo || documentNumber)) {
    fullName = sinTelefono
      .replace(/\d[\d.\s-]*\d|\d/g, "\n")
      .split(/[\n\r,;:•*|-]+/)
      .map((parte) => parte.replace(/^\s*(?:me llamo|mi nombre es|soy)\s+/i, "").trim())
      .find((parte) => /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+(?:\s+[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+){1,5}$/.test(parte)
        && !PALABRAS_NO_NOMBRE.test(normalizarTexto(parte))) || "";
  }
  return {
    document_type: documentType,
    document_number: documentNumber,
    full_name: fullName.replace(/\s+/g, " ").trim(),
    phone: telefonoCrudo.replace(/[^\d+]/g, ""),
    email,
  };
}

// Reúne los datos que el contacto ha compartido en sus mensajes recientes, sin
// guardarlos fuera del historial: el último valor de cada campo prevalece.
export function acumularDatosLead(mensajes, limite = 10) {
  const acumulado = { document_type: "", document_number: "", full_name: "", phone: "", email: "" };
  const cantidad = Math.max(1, Number(limite) || 10);
  for (const item of (mensajes || []).slice(-cantidad)) {
    if (!item?.texto || item.propio || normalizarTexto(item.texto).includes("en un solo mensaje")) continue;
    const datos = extraerDatosLeadDesdeMensaje(item.texto);
    for (const campo of Object.keys(acumulado)) if (datos[campo]) acumulado[campo] = datos[campo];
  }
  return acumulado;
}

export function faltantesLead(datos) {
  const etiquetas = {
    document_type: "tipo de documento (CC, CE, TI, PA o RC)",
    document_number: "número de identificación",
    full_name: "nombres y apellidos completos",
    phone: "número de celular",
    email: "correo electrónico",
  };
  return Object.entries(etiquetas).filter(([campo]) => !texto(datos?.[campo])).map(([, etiqueta]) => etiqueta);
}

/* --------------------- Preguntas comerciales --------------------- */

export function normalizarPreguntaComercial(mensaje) {
  return normalizarTexto(mensaje)
    .replace(/[¿?¡!.,;:¡!¿"']/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    // Abreviaturas y errores frecuentes en mensajería instantánea.
    .replace(/\bq\b/g, "que")
    .replace(/\bke\b/g, "que")
    .replace(/\bk\b/g, "que")
    .replace(/\bxfa\b/g, "por favor")
    .replace(/\binkl\s*uye\b/g, "incluye")
    .replace(/\binkluy?e\b/g, "incluye")
    .replace(/\binkluye\b/g, "incluye")
    .replace(/\binklulle\b/g, "incluye")
    .replace(/\binclulle\b/g, "incluye")
    .replace(/\bincluee?\b/g, "incluye")
    .replace(/\btr ae\b/g, "trae");
}

export function preguntaPorInclusiones(mensaje) {
  const consulta = normalizarPreguntaComercial(mensaje);
  return /\b(que (incluye|contiene|trae|tiene|viene)|que me incluye|que trae|que lleva|incluye|contenido|componentes|tecnicas|aparatologia|aparatos|equipos|productos|insumos|kit|bioseguridad)\b/.test(consulta)
    || /\b(incluye|contiene|trae|lleva)\b/.test(consulta);
}

export function claveIntencionComercial(mensaje) {
  const consulta = normalizarPreguntaComercial(mensaje);
  if (/\b(productos?|insumos?)\b/.test(consulta)) return "PRODUCTOS";
  if (/\b(aparatologia|aparatos|equipos?|maquinas?)\b/.test(consulta)) return "APARATOLOGIA";
  if (/\b(tecnicas?|procedimientos?)\b/.test(consulta)) return "TECNICAS";
  if (/\b(kit|bioseguridad|proteccion|desechables?)\b/.test(consulta)) return "BIOSEGURIDAD";
  if (preguntaPorInclusiones(mensaje)) return "INCLUSIONES";
  return "";
}

export function contarPreguntasSimilaresRecientes(mensajes, mensaje) {
  const clave = claveIntencionComercial(mensaje);
  if (!clave) return 1;
  const lista = Array.isArray(mensajes) ? mensajes : [];
  const recientes = lista.slice(-16);
  const ahora = Date.now();
  return recientes.filter((item) => {
    if (!item || item.propio || !texto(item.texto) || claveIntencionComercial(item.texto) !== clave) return false;
    const fecha = Date.parse(item.fecha || "");
    return !Number.isFinite(fecha) || ahora - fecha <= 10 * 60 * 1000;
  }).length || 1;
}

export function respuestaDeterministaIncluye(fichaNotion, mensaje, servicio) {
  if (!preguntaPorInclusiones(mensaje)) return null;
  if (!servicio) {
    return {
      responder: true,
      respuesta: "¡Claro! ¿De cuál tratamiento o plan te gustaría saber lo que incluye? Así te compartimos la información exacta.",
      motivo: "La pregunta solicita inclusiones, pero el historial no identifica un plan único; se pide aclaración en lugar de omitir la respuesta.",
    };
  }
  if (!fichaNotion || fichaNotion.estado !== "ENCONTRADO" || !texto(fichaNotion.incluye)) {
    return {
      responder: true,
      respuesta: "Quiero confirmarte las inclusiones exactas de ese plan en nuestro Maestro de Servicios. Permítenos verificar la ficha para darte la información correcta.",
      motivo: "No se pudo verificar la propiedad Incluye de la ficha exacta; se responde con una aclaración transparente, sin inventar componentes.",
    };
  }
  const nombre = texto(fichaNotion.nombre || servicio.nombre);
  const items = texto(fichaNotion.incluye)
    .split(/\n|<br\s*\/?\s*>|;|\r/g)
    .map((item) => item.replace(/^\s*[•*\-]+\s*/, "").trim())
    .filter(Boolean);
  if (!items.length) {
    return {
      responder: false,
      respuesta: "",
      motivo: "La ficha exacta del Maestro no tiene inclusiones legibles; se evita inventar componentes.",
    };
  }
  return {
    responder: true,
    tipo_respuesta: "INCLUYE_SERVICIO",
    respuesta: `¡Claro! 💗 El plan ${nombre} incluye:\n${items.map((item) => `• ${item}`).join("\n")}`,
    motivo: "Respuesta determinística construida exclusivamente con la propiedad Incluye de la ficha exacta del Maestro de servicios CEKC; activa el mensaje posterior de valoración y ubicación.",
  };
}

/* ---------------------- Horario conversacional ------------------- */

export function formatearHoraConversacional(hora) {
  const coincidencia = String(hora || "").match(/^(\d{1,2}):(\d{2})$/);
  if (!coincidencia) return texto(hora);
  const horas = Number(coincidencia[1]);
  const minutos = coincidencia[2];
  if (horas === 12 && minutos === "00") return "12:00 m.";
  const sufijo = horas < 12 ? "a. m." : "p. m.";
  const hora12 = horas % 12 || 12;
  return `${hora12}:${minutos} ${sufijo}`;
}

function formatearFechaConversacional(fechaEtiqueta, fechaISO, zonaHoraria = "America/Bogota") {
  const [anio, mes, dia] = String(fechaISO || "").split("-").map(Number);
  if (!anio || !mes || !dia) return texto(fechaEtiqueta) || texto(fechaISO);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia, 12));
  const diaSemana = new Intl.DateTimeFormat("es-CO", { weekday: "long", timeZone: zonaHoraria }).format(fecha);
  const fechaHumana = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "long", timeZone: zonaHoraria }).format(fecha);
  return `${diaSemana} ${fechaHumana}`;
}

export function respuestaDirectaHorario(agenda, mensaje) {
  const consulta = normalizarTexto(mensaje);
  const preguntaHorario = /\b(horario|horarios|abierta|abierto|cerrada|cerrado|abren|atienden|atencion)\b/.test(consulta);
  const pideCitas = /\b(cita|citas|disponibilidad|disponible|agendar|reservar)\b/.test(consulta);
  if (!preguntaHorario || pideCitas) return null;

  const d = agenda?.diagnostico || {};
  const fecha = formatearFechaConversacional(d.fecha_dia_semana, d.fecha);
  if (d.estado_jornada === "ABIERTO" && d.apertura && d.cierre) {
    const apertura = formatearHoraConversacional(d.apertura);
    const cierre = formatearHoraConversacional(d.cierre);
    const horario = d.pausa_inicio && d.pausa_fin
      ? `de ${apertura} a ${formatearHoraConversacional(d.pausa_inicio)} y de ${formatearHoraConversacional(d.pausa_fin)} a ${cierre}`
      : `de ${apertura} a ${cierre}`;
    return {
      responder: true,
      respuesta: `¡Claro! Este ${fecha} nuestra sede atenderá ${horario} ¿Qué tratamiento te interesa? Con gusto te ayudamos a consultar la disponibilidad de citas.`,
      motivo: `La jornada oficial de ${d.fecha} está verificada como abierta; se responde con el horario registrado en formato conversacional.`,
    };
  }
  if (d.estado_jornada === "CERRADO") {
    return {
      responder: true,
      respuesta: `La sede estará cerrada ${fecha}${d.motivo_cierre ? ` por ${d.motivo_cierre}` : ""}, por lo que no habrá atención ese día. ¿Qué otra fecha te gustaría consultar?`,
      motivo: `La jornada oficial de ${d.fecha} está registrada como cerrada.`,
    };
  }
  if (d.estado_jornada === "SIN_HORARIO_CONFIGURADO") {
    return {
      responder: true,
      respuesta: `La sede existe, pero no tiene un horario de atención activo configurado para ${fecha}. No puedo confirmar si estará abierta ese día.`,
      motivo: "La sede no tiene un horario activo registrado; no se debe inferir su jornada.",
    };
  }
  return null;
}