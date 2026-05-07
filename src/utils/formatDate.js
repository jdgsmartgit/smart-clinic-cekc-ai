const MESES = ["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];

/**
 * Formatea una cadena "YYYY-MM-DD HH:MM" o "YYYY-MM-DD" o ISO timestamp
 * Retorna: "DD mmm AAAA · H:MM am/pm"  (si tiene hora)
 *          "DD mmm AAAA"               (si solo fecha)
 */
export function fmtFechaHora(valor) {
  if (!valor) return "—";

  // Normalizar: si es ISO (con T), convertir a cadena local sin offset
  let str = valor;
  if (str.includes("T")) {
    // Es un ISO timestamp: extraer partes ignorando timezone para mostrar tal cual
    str = str.slice(0, 16).replace("T", " ");
  }

  const [datePart, timePart] = str.split(" ");
  if (!datePart) return valor;

  const [y, m, d] = datePart.split("-");
  if (!y || !m || !d) return valor;

  const fechaFmt = `${d} ${MESES[parseInt(m, 10) - 1]} ${y}`;

  if (!timePart || timePart === "00:00") return fechaFmt;

  const [hh, mm] = timePart.split(":");
  const h = parseInt(hh, 10);
  const ampm = h >= 12 ? "pm" : "am";
  const h12 = h % 12 || 12;

  return `${fechaFmt} · ${h12}:${mm} ${ampm}`;
}

/**
 * Formatea solo la parte de fecha "YYYY-MM-DD" → "DD mmm AAAA"
 */
export function fmtFecha(valor) {
  if (!valor) return "—";
  const datePart = valor.includes("T") ? valor.slice(0, 10) : valor.slice(0, 10);
  const [y, m, d] = datePart.split("-");
  if (!y || !m || !d) return valor;
  return `${d} ${MESES[parseInt(m, 10) - 1]} ${y}`;
}