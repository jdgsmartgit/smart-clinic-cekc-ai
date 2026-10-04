import { base44 } from "@/api/base44Client";
import { fechaHoraRegional } from "@/lib/costeoServicio";

const esNumero = (valor) => typeof valor === "number" && !isNaN(valor);

/**
 * Genera la clave de idempotencia determinística para una línea de orden.
 * Formato: tenant + linea_orden_id + tipo_transaccion
 */
export function generarIdempotencyKeyCostoVenta({ tenantId, lineaOrdenId }) {
  const tenantKey = tenantId || "global";
  return `${tenantKey}_${lineaOrdenId}_COSTO_VENTA`;
}

/**
 * Valida si una LineaOrden es elegible para generar TransaccionCostoVenta.
 * Reglas:
 * - Requiere snapshot_costeo_generado === true
 * - Requiere costo_directo_unitario_snapshot numérico (incluyendo 0 como válido)
 * - Rechaza si costo_directo_unitario_snapshot es null o undefined (no configurado)
 * - Requiere relación con el artículo correspondiente (servicio_id o producto_id)
 * - Líneas de producto sin snapshot soportado no son elegibles
 */
export function validarElegibilidadLineaCosto(linea) {
  if (!linea) {
    return { elegible: false, motivo: "Línea inexistente" };
  }
  if (!linea.snapshot_costeo_generado) {
    return { elegible: false, motivo: "Snapshot de costeo no generado (snapshot_costeo_generado = false)" };
  }
  if (!esNumero(linea.costo_directo_unitario_snapshot)) {
    return { elegible: false, motivo: "Costo directo unitario snapshot no configurado (es null)" };
  }
  if (!linea.servicio_id && !linea.producto_id) {
    return { elegible: false, motivo: "Línea sin artículo relacionado" };
  }
  return { elegible: true };
}

/**
 * Construye el payload de TransaccionCostoVenta a partir EXCLUSIVAMENTE del snapshot
 * de LineaOrden y los datos de la orden/factura. NO recalcula costos ni consulta servicios.
 */
export function construirPayloadTransaccionCosto({
  linea,
  ordenVenta,
  factura,
  cliente,
  autor,
  configRegional,
  scope,
}) {
  const validacion = validarElegibilidadLineaCosto(linea);
  if (!validacion.elegible) {
    return null;
  }

  const tenantId = linea.tenant_id || ordenVenta?.tenant_id || scope?.tenant_id || "global";
  const empresaId = linea.empresa_id || ordenVenta?.empresa_id || scope?.empresa_id || null;
  const sedeId = linea.sede_id || ordenVenta?.sede_id || scope?.sede_id || null;

  const cantidad = esNumero(linea.cantidad) && linea.cantidad > 0 ? linea.cantidad : 1;
  const costoUnitario = Number(linea.costo_directo_unitario_snapshot);
  const costoTotal = Number((costoUnitario * cantidad).toFixed(2));

  const ahoraRegional = fechaHoraRegional(configRegional);
  const fechaTransaccion = ahoraRegional.slice(0, 10); // YYYY-MM-DD
  const idempotencyKey = generarIdempotencyKeyCostoVenta({
    tenantId,
    lineaOrdenId: linea.id,
  });

  const clienteNombre = cliente
    ? `${cliente.first_name || ""} ${cliente.last_name || ""}`.trim()
    : ordenVenta?.cliente_nombre || "";

  return {
    tenant_id: tenantId,
    empresa_id: empresaId,
    sede_id: sedeId,
    orden_venta_id: ordenVenta?.id || linea.orden_id,
    factura_id: factura?.id || null,
    linea_orden_id: linea.id,
    servicio_id: linea.servicio_id || null,
    producto_id: linea.producto_id || null,
    cliente_id: cliente?.id || ordenVenta?.cliente_id || null,
    cliente_nombre: clienteNombre,
    fecha_transaccion: fechaTransaccion,
    costo_directo_unitario: costoUnitario,
    cantidad: cantidad,
    costo_directo_total: costoTotal,

    // Copiado literal desde el snapshot de LineaOrden (sin recalcular, preservando nulls)
    total_costo_servicio_snapshot: linea.total_costo_servicio_snapshot ?? null,
    total_costo_servicio_m_snapshot: linea.total_costo_servicio_m_snapshot ?? null,
    tipo_costeo_snapshot: linea.tipo_costeo_snapshot ?? null,
    costo_insumos_snapshot: linea.costo_insumos_snapshot ?? null,
    costo_productos_consumidos_snapshot: linea.costo_productos_consumidos_snapshot ?? null,
    costo_mano_obra_directa_snapshot: linea.costo_mano_obra_directa_snapshot ?? null,
    costo_equipos_snapshot: linea.costo_equipos_snapshot ?? null,
    costo_recursos_cabina_snapshot: linea.costo_recursos_cabina_snapshot ?? null,
    costo_otro_directo_snapshot: linea.costo_otro_directo_snapshot ?? null,
    costo_indirecto_asignado_snapshot: linea.costo_indirecto_asignado_snapshot ?? null,
    costo_completo_unitario_snapshot: linea.costo_completo_unitario_snapshot ?? null,
    version_costeo_snapshot: linea.version_costeo_snapshot ?? null,

    estado: "REGISTRADO",
    idempotency_key: idempotencyKey,

    creado_en: ahoraRegional,
    actualizado_en: ahoraRegional,
    creado_por: autor || "",
    fecha_creacion: ahoraRegional,
    modificado_por: autor || "",
    fecha_modificacion: ahoraRegional,
  };
}

/**
 * Registra TransaccionCostoVenta para todas las líneas de la orden confirmada.
 * Ejecuta únicamente después de validar que orden, factura y pagos existen.
 * Es idempotente: si ya existe una transacción REGISTRADO para la línea, la ignora.
 * Si existe ANULADO, reporta el estado y no la duplica automáticamente.
 */
export async function registrarCostosVentaOrden({
  ordenId,
  factura,
  cliente,
  autor,
  configRegional,
  scope,
}) {
  if (!ordenId || !factura?.id) {
    return {
      exito: false,
      creadas: [],
      ignoradas: [],
      motivo: "Orden o factura no proporcionada; no se generan costos de venta",
    };
  }

  const lineas = await base44.entities.LineaOrden.filter({ orden_id: ordenId });
  const ordenes = await base44.entities.OrdenVenta.filter({ id: ordenId });
  const ordenVenta = ordenes[0] || null;

  const creadas = [];
  const ignoradas = [];

  for (const linea of lineas) {
    const validacion = validarElegibilidadLineaCosto(linea);
    if (!validacion.elegible) {
      ignoradas.push({ lineaId: linea.id, motivo: validacion.motivo });
      continue;
    }

    const tenantId = linea.tenant_id || ordenVenta?.tenant_id || scope?.tenant_id || "global";
    const idempotencyKey = generarIdempotencyKeyCostoVenta({
      tenantId,
      lineaOrdenId: linea.id,
    });

    // 1. Buscar por idempotency_key
    const existentes = await base44.entities.TransaccionCostoVenta.filter({
      idempotency_key: idempotencyKey,
    });

    if (existentes && existentes.length > 0) {
      const existente = existentes[0];
      if (existente.estado === "REGISTRADO") {
        ignoradas.push({
          lineaId: linea.id,
          motivo: "Transacción de costo ya registrada previamente (idempotencia)",
          transaccionId: existente.id,
        });
        continue;
      }
      if (existente.estado === "ANULADO") {
        ignoradas.push({
          lineaId: linea.id,
          motivo: "Transacción existente está en estado ANULADO; no se duplica automáticamente",
          transaccionId: existente.id,
        });
        continue;
      }
    }

    // 2. Construir payload exclusivamente desde el snapshot de LineaOrden
    const payload = construirPayloadTransaccionCosto({
      linea,
      ordenVenta,
      factura,
      cliente,
      autor,
      configRegional,
      scope,
    });

    if (payload) {
      const nueva = await base44.entities.TransaccionCostoVenta.create(payload);
      creadas.push(nueva);
    }
  }

  return {
    exito: true,
    creadas,
    ignoradas,
  };
}