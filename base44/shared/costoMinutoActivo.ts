export const VERSION_CALCULO_COSTO_MINUTO = 1;

const numero = (valor) => typeof valor === "number" && Number.isFinite(valor) ? valor : null;

export function calcularCostoMinutoActivo(datos) {
  const faltantes = [];
  const vidaUtil = numero(datos.vida_util_años);
  const dias = numero(datos.dias_operativos_mes);
  const horas = numero(datos.horas_disponibles_dia);
  const utilizacion = numero(datos.factor_utilizacion);
  const costos = ["valor_adquisicion", "costo_instalacion", "costo_adecuacion", "otros_costos_iniciales", "mantenimiento_acumulado", "otros_costos_propiedad"];
  const faltanCostos = costos.filter((campo) => numero(datos[campo]) === null);
  if (faltanCostos.length) faltantes.push(...faltanCostos);
  if (!(vidaUtil > 0)) faltantes.push("vida_util_años");
  if (!(dias > 0)) faltantes.push("dias_operativos_mes");
  if (!(horas > 0)) faltantes.push("horas_disponibles_dia");
  if (!(utilizacion > 0 && utilizacion <= 100)) faltantes.push("factor_utilizacion");
  if (faltanCostos.length) return { tco: null, minutos_productivos_vida_util: null, costo_minuto: null, faltantes, residualExcedeCostos: false };
  const costosAntesResidual = numero(datos.valor_adquisicion) + numero(datos.costo_instalacion) + numero(datos.costo_adecuacion) + numero(datos.otros_costos_iniciales) + numero(datos.mantenimiento_acumulado) + numero(datos.otros_costos_propiedad);
  // Valor residual económico persistido; 0 cuando no hay uno definido. El valor en libros actual nunca se usa aquí.
  const residualEconomico = numero(datos.valor_residual) ?? 0;
  const residualExcedeCostos = residualEconomico > costosAntesResidual;
  const tco = Math.max(0, costosAntesResidual - residualEconomico);
  if (faltantes.length) return { tco, minutos_productivos_vida_util: null, costo_minuto: null, faltantes, residualExcedeCostos };
  const minutos = vidaUtil * 12 * dias * horas * 60 * (utilizacion / 100);
  return { tco, minutos_productivos_vida_util: minutos, costo_minuto: minutos > 0 ? tco / minutos : null, faltantes: [], residualExcedeCostos };
}

export function fechaHoraRegional(configuracion) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: configuracion?.zona_horaria || "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date()).replace("T", " ").slice(0, 16);
}