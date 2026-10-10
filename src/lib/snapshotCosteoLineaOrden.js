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

/** Snapshot de producto de inventario: costo promedio actual (precio_compra). */
export function construirSnapshotCosteoProducto({ linea, inventario, configRegional }) {
  if (linea.snapshot_costeo_generado || !inventario) return null;
  if (!esNumero(inventario.precio_compra) || inventario.precio_compra < 0) return null;
  return {
    costo_directo_unitario_snapshot: inventario.precio_compra,
    tipo_costeo_snapshot: "CALCULADO",
    total_costo_servicio_snapshot: null,
    total_costo_servicio_m_snapshot: null,
    costo_productos_consumidos_snapshot: inventario.precio_compra,
    costo_completo_unitario_snapshot: null,
    version_costeo_snapshot: null,
    fecha_snapshot_costeo: fechaHoraRegional(configRegional),
    snapshot_costeo_generado: true,
  };
}

const invId = (id) => String(id || "").replace(/^inv_/, "");

/**
 * Persiste snapshots nuevos de líneas de servicio y producto de inventario.
 * Devuelve las líneas que no pudieron costearse (resultado incompleto, sin lanzar).
 */
export async function generarSnapshotsCosteoOrden({ ordenId, configRegional }) {
  const incompletas = [];
  const lineas = await base44.entities.LineaOrden.filter({ orden_id: ordenId }, { limit: 5000 });
  const items = Array.isArray(lineas) ? lineas : lineas.items || [];

  for (const linea of items) {
    if (linea.snapshot_costeo_generado) continue;
    try {
      let snapshot = null;
      if (["Servicio", "Sesión Individual"].includes(linea.tipo) && linea.servicio_id) {
        const servicio = await base44.entities.Servicio.get(linea.servicio_id);
        snapshot = construirSnapshotCosteoLinea({ linea, servicio, configRegional });
      } else if (linea.tipo === "Producto" && linea.producto_id) {
        const inventario = await base44.entities.Inventario.get(invId(linea.producto_id));
        snapshot = construirSnapshotCosteoProducto({ linea, inventario, configRegional });
      }
      if (snapshot) await base44.entities.LineaOrden.update(linea.id, snapshot);
      else if (["Servicio", "Sesión Individual", "Producto"].includes(linea.tipo)) {
        incompletas.push({ lineaId: linea.id, nombre: linea.nombre, motivo: "Costo no configurado" });
      }
    } catch (e) {
      incompletas.push({ lineaId: linea.id, nombre: linea.nombre, motivo: "Error generando snapshot de costeo" });
    }
  }
  return incompletas;
}