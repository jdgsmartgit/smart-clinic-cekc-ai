import { base44 } from "@/api/base44Client";
import { fechaHoraRegional } from "@/lib/costeoServicio";

const esNumero = (valor) => typeof valor === "number";

/**
 * Construye el snapshot histórico de una línea desde los valores ya persistidos
 * en Servicio. No consulta ni recalcula sesiones, componentes o categorías.
 */
export function construirSnapshotCosteoLinea({ linea, servicio, configRegional }) {
  if (linea.snapshot_costeo_generado || !servicio) return null;

  const tipo = servicio.tipo_costeo;
  if (tipo !== "CALCULADO" && tipo !== "MANUAL") return null;

  const costoDirecto = esNumero(servicio.costo_directo_venta)
    ? servicio.costo_directo_venta
    : null;
  if (costoDirecto === null) return null;

  return {
    costo_directo_unitario_snapshot: costoDirecto,
    tipo_costeo_snapshot: tipo,
    total_costo_servicio_snapshot: esNumero(servicio.total_costo_servicio)
      ? servicio.total_costo_servicio
      : null,
    total_costo_servicio_m_snapshot: esNumero(servicio.total_costo_servicio_m)
      ? servicio.total_costo_servicio_m
      : null,
    costo_insumos_snapshot: null,
    costo_productos_consumidos_snapshot: null,
    costo_mano_obra_directa_snapshot: null,
    costo_equipos_snapshot: null,
    costo_recursos_cabina_snapshot: null,
    costo_otro_directo_snapshot: null,
    costo_indirecto_asignado_snapshot: null,
    costo_completo_unitario_snapshot: null,
    version_costeo_snapshot: servicio.version_costeo ?? null,
    fecha_snapshot_costeo: fechaHoraRegional(configRegional),
    snapshot_costeo_generado: true,
  };
}

/** Persiste solo snapshots nuevos de líneas de servicio ya confirmadas. */
export async function generarSnapshotsCosteoOrden({ ordenId, configRegional }) {
  const lineas = await base44.entities.LineaOrden.filter({ orden_id: ordenId });
  const lineasServicio = lineas.filter((linea) =>
    !linea.snapshot_costeo_generado &&
    ["Servicio", "Sesión Individual"].includes(linea.tipo) &&
    linea.servicio_id
  );

  for (const linea of lineasServicio) {
    const servicio = await base44.entities.Servicio.get(linea.servicio_id);
    const snapshot = construirSnapshotCosteoLinea({ linea, servicio, configRegional });
    if (snapshot) await base44.entities.LineaOrden.update(linea.id, snapshot);
  }
}