import { base44 } from "@/api/base44Client";

const unwrap = (r) => r?.data ?? r;

// Cliente único del módulo Servicios. Todas las operaciones de la entidad
// Servicio pasan por la función backend, que deriva el alcance autorizado.
async function invocar(payload) {
  let response;
  try {
    response = await base44.functions.invoke("gestionarServicios", payload);
  } catch (error) {
    const body = error?.response?.data;
    throw new Error(body?.error || error?.message || "No fue posible completar la operación.");
  }
  const result = unwrap(response);
  if (!result?.success) {
    throw new Error(result?.error || "No fue posible completar la operación.");
  }
  return result;
}

export const listarServicios = (params = {}) => invocar({ action: "listar", ...params });

export const crearServicio = (data, { sede_id } = {}) =>
  invocar({ action: "crear", data, sede_id });

export const actualizarServicio = (id, data) => invocar({ action: "actualizar", id, data });

export const cambiarEstadoServicio = (id, estado_comercial) =>
  invocar({ action: "cambiar_estado", id, estado_comercial });

export const archivarServicio = (id) => invocar({ action: "archivar", id });

export const restaurarServicio = (id) => invocar({ action: "restaurar", id });

export const eliminarServicio = (id) => invocar({ action: "eliminar", id });

export const actualizarCostoManual = (id, total_costo_servicio_m) =>
  invocar({ action: "actualizar_costo_manual", id, total_costo_servicio_m });

export const recalcularCostoEstandar = (id) =>
  invocar({ action: "recalcular_costo_estandar", id });

export const importarServicios = (filas, dryRun = false, { sede_id } = {}) =>
  invocar({ action: "importar", filas, dry_run: dryRun === true, sede_id });