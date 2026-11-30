import { toast } from "sonner";
import { invocarPromociones } from "@/lib/promocionesApi";

// Utilidades del POS para el motor de promociones. El descuento mostrado lo calcula el servidor;
// aquí solo se comparan resultados y se detectan descuentos manuales del cajero.

export const descLinea = (item) => {
  if (item.descuento_tipo === "Porcentaje") return (item.precio * item.cantidad) * (item.descuento_valor || 0) / 100;
  if (item.descuento_tipo === "Monto fijo") return item.descuento_valor || 0;
  return 0;
};

export const esConsultable = (item) =>
  ["Servicio", "Producto"].includes(item.tipo) && item.id && !String(item.id).startsWith("inv_");

// PROMO: descuento igual al del motor · MANUAL: descuento propio del cajero · LIBRE: sin descuento
export function estadoPromoLinea(item) {
  const desc = descLinea(item);
  if (item.promo_aplicada) return Math.abs(desc - item.promo_aplicada.descuento_total) < 0.5 ? "PROMO" : "MANUAL";
  return desc > 0 ? "MANUAL" : "LIBRE";
}

export const lineaParaMotor = (item) => ({
  tipo: item.tipo === "Servicio" ? "SERVICIO" : "PRODUCTO",
  id: item.id,
  cantidad: item.cantidad || 1,
  tiene_descuento_previo: estadoPromoLinea(item) === "MANUAL",
});

// Verificación autoritativa antes de guardar: el servidor recalcula y el frontend no puede imponer el precio.
export async function validarPreciosServidor({ tenantId, empresaId, sedeId, items }) {
  const consultables = items.filter(esConsultable);
  if (!consultables.length) return;
  const data = await invocarPromociones("precios", {
    tenantId, empresa_id: empresaId || "", sede_id: sedeId || "", canal: "POS", lineas: consultables.map(lineaParaMotor),
  });
  consultables.forEach((item, i) => {
    const r = data.resultados?.[i];
    if (!r?.ok) return;
    if (Number.isFinite(r.precio_base) && Math.abs(r.precio_base - item.precio) > 0.5) {
      throw new Error(`El precio de «${item.nombre}» cambió en el catálogo. Quita y vuelve a agregar el artículo.`);
    }
    if (item.promo_rechazada || estadoPromoLinea(item) === "MANUAL") return;
    if (Math.abs((r.descuento_total || 0) - descLinea(item)) > 0.5) {
      throw new Error(`Las promociones vigentes cambiaron para «${item.nombre}». Revisa el carrito y confirma de nuevo.`);
    }
  });
}

export async function registrarSnapshotVenta({ tenantId, ordenId }) {
  let ultimo = "";
  for (let intento = 0; intento < 3; intento++) {
    try {
      const r = await invocarPromociones("registrar_snapshot_venta", { tenantId, orden_id: ordenId });
      if (r?.success === true) {
        if (r.discrepancias?.length) toast.warning("Una promoción cambió durante la confirmación: revisa el descuento de la orden.");
        return r;
      }
      ultimo = r?.error || "Respuesta sin confirmación.";
    } catch (e) {
      ultimo = e.message;
    }
  }
  toast.error(`No se pudo registrar el historial de promociones de la venta: ${ultimo}`);
  return null;
}