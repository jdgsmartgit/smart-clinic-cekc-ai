/**
 * Utilidades de formateo de fechas, horas y montos.
 * Leen la configuración regional guardada en BD via RegionalContext.
 * Para usar en componentes React, importa useRegional y usa fmtFechaHoraCtx, etc.
 * Para usar fuera de React (sin contexto), las funciones base leen de localStorage como fallback.
 */

const LOCAL_KEY = "smartclinic_config_regional";

const MESES_CORTOS = ["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
const MESES_CORTOS_CAP = ["Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Sep","Oct","Nov","Dic"];

function getConfig() {
  try {
    const stored = localStorage.getItem(LOCAL_KEY);
    if (stored) return JSON.parse(stored);
  } catch (_) {}
  return {
    formato_fecha: "DD/MM/YYYY",
    separador_decimal: ",",
    separador_miles: ".",
    formato_hora: "12h",
    moneda: "COP",
    simbolo_moneda: "$",
  };
}

/**
 * Formatea una fecha "YYYY-MM-DD" o ISO usando la configuración regional.
 * cfg: objeto con formato_fecha (opcional, usa localStorage si omite)
 */
export function fmtFecha(valor, cfg) {
  if (!valor) return "—";
  const c = cfg || getConfig();
  const datePart = valor.includes("T") ? valor.slice(0, 10) : valor.slice(0, 10);
  const [y, m, d] = datePart.split("-");
  if (!y || !m || !d) return valor;

  switch (c.formato_fecha) {
    case "MM/DD/YYYY": return `${m}/${d}/${y}`;
    case "YYYY-MM-DD": return `${y}-${m}-${d}`;
    case "DD-MM-YYYY": return `${d}-${m}-${y}`;
    case "DD MMM YYYY": return `${d} ${MESES_CORTOS_CAP[parseInt(m, 10) - 1]} ${y}`;
    default: return `${d}/${m}/${y}`; // DD/MM/YYYY
  }
}

/**
 * Formatea una cadena "YYYY-MM-DD HH:MM" o ISO timestamp usando la configuración regional.
 * cfg: objeto con formato_fecha y formato_hora (opcional, usa localStorage si omite)
 */
export function fmtFechaHora(valor, cfg) {
  if (!valor) return "—";
  const c = cfg || getConfig();

  let str = valor;
  if (str.includes("T")) {
    str = str.slice(0, 16).replace("T", " ");
  }

  const [datePart, timePart] = str.split(" ");
  if (!datePart) return valor;

  const fechaFmt = fmtFecha(datePart, c);

  if (!timePart || timePart === "00:00") return fechaFmt;

  const [hh, mm] = timePart.split(":");
  const h = parseInt(hh, 10);

  let horaFmt;
  if (c.formato_hora === "24h") {
    horaFmt = `${String(h).padStart(2, "0")}:${mm}`;
  } else {
    const ampm = h >= 12 ? "pm" : "am";
    const h12 = h % 12 || 12;
    horaFmt = `${h12}:${mm} ${ampm}`;
  }

  return `${fechaFmt} · ${horaFmt}`;
}

/**
 * Formatea un número como moneda usando la configuración regional.
 * cfg: objeto con simbolo_moneda, separador_decimal, separador_miles (opcional)
 */
export function fmtMonto(valor, cfg) {
  if (valor === null || valor === undefined) return "—";
  const c = cfg || getConfig();
  const num = parseFloat(valor) || 0;

  // Formato con 2 decimales usando separadores configurados
  const [entero, decimal] = num.toFixed(2).split(".");
  const enteroFmt = entero.replace(/\B(?=(\d{3})+(?!\d))/g, c.separador_miles);
  const simbolo = c.simbolo_moneda || "$";

  return `${simbolo} ${enteroFmt}${c.separador_decimal}${decimal}`;
}

/**
 * Formatea un número (sin símbolo de moneda) usando separadores regionales.
 */
export function fmtNumero(valor, decimales = 0, cfg) {
  if (valor === null || valor === undefined) return "—";
  const c = cfg || getConfig();
  const num = parseFloat(valor) || 0;
  const [entero, decimal] = num.toFixed(decimales).split(".");
  const enteroFmt = entero.replace(/\B(?=(\d{3})+(?!\d))/g, c.separador_miles);
  if (decimales === 0) return enteroFmt;
  return `${enteroFmt}${c.separador_decimal}${decimal}`;
}