/**
 * Costeo estándar de Servicios: persistencia del cálculo existente.
 *
 * El motor de cálculo NO vive aquí. La fuente única de verdad es el cálculo que
 * ya usa la página de Servicios: la suma de ComponenteSesion.costo_total de todas
 * las sesiones del servicio (SesionServicio) más los productos del servicio, que
 * la app guarda como componentes en la sesión virtual "prod_<servicio_id>".
 *
 * Este módulo reutiliza ese mismo resultado (mismas consultas, misma sumatoria,
 * sin redondeos ni unidades nuevas) y lo persiste en los campos de Servicio
 * creados en el PROMPT 039.
 *
 * Las categorías de componentes se leen tal cual del campo tipo_componente, que
 * proviene del catálogo configurable (CategoriaComponente): aquí no existe
 * ninguna categoría hardcodeada.
 */
import { base44 } from "@/api/base44Client";

// Versión del modelo de persistencia del costeo. No cambia en cada cálculo.
export const VERSION_COSTEO = 1;

// Sesión virtual donde la app guarda los productos de un servicio.
export const sesionProductosId = (servicioId) => `prod_${servicioId}`;

// Sumatoria del cálculo existente: Σ ComponenteSesion.costo_total.
export function sumarCostoComponentes(componentes = []) {
  return componentes.reduce((s, c) => s + (c.costo_total || 0), 0);
}

// Resumen del costo del servicio: resultado del cálculo existente y subtotales
// por categoría configurable (tal como los muestra la página de Servicios).
export function resumirCostosServicio({ componentes = [], productos = [] }) {
  const costoSesiones = sumarCostoComponentes(componentes);
  const costoProductos = sumarCostoComponentes(productos);
  const totalesPorCategoria = componentes.reduce((acc, c) => {
    const categoria = c.tipo_componente || "Sin categoría";
    acc[categoria] = (acc[categoria] || 0) + (c.costo_total || 0);
    return acc;
  }, {});
  return {
    costoSesiones,
    costoProductos,
    costoTotal: costoSesiones + costoProductos,
    totalesPorCategoria,
  };
}

// Traduce el resultado del motor existente a los campos de Servicio.
// Nunca asume 0: solo un total > 0 es un costo calculado válido. El costo manual
// es exclusivamente respaldo y jamás se suma al calculado.
export function resolverCostoEstandar({ totalCalculado, costoManual }) {
  const calculado = typeof totalCalculado === "number" && totalCalculado > 0 ? totalCalculado : null;
  const manual = typeof costoManual === "number" && costoManual > 0 ? costoManual : null;
  return {
    total_costo_servicio: calculado,
    costo_directo_venta: calculado !== null ? calculado : manual,
    tipo_costeo: calculado !== null ? "CALCULADO" : manual !== null ? "MANUAL" : "NO_CONFIGURADO",
    version_costeo: VERSION_COSTEO,
  };
}

// Fecha y hora regional (Configuración > Config. Regional → zona horaria),
// en el formato de auditoría de la app: YYYY-MM-DD HH:MM.
export function fechaHoraRegional(cfg) {
  const zona = cfg?.zona_horaria || "America/Bogota";
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: zona,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date()).replace("T", " ").slice(0, 16);
}

// Persiste el resultado del cálculo existente. Idempotente: si nada cambió en los
// campos de costeo no escribe. total_costo_servicio_m nunca se envía, por lo que
// el costo manual se preserva intacto.
export async function persistirCostoEstandar({ servicio, costoTotal, autor, cfg }) {
  const valores = resolverCostoEstandar({
    totalCalculado: costoTotal,
    costoManual: servicio.total_costo_servicio_m,
  });

  const igual = (a, b) => (a ?? null) === (b ?? null);
  const sinCambios = ["total_costo_servicio", "costo_directo_venta", "tipo_costeo", "version_costeo"]
    .every((campo) => igual(servicio[campo], valores[campo]));
  if (sinCambios) return false;

  await base44.entities.Servicio.update(servicio.id, {
    ...valores,
    modificado_por: autor || "Sistema",
    fecha_modificacion: fechaHoraRegional(cfg),
  });
  return true;
}