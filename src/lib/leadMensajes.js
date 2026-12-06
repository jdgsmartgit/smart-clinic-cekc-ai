export function normalizarTexto(valor) {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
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