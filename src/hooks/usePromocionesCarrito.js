import { useEffect } from "react";
import { useTenant } from "@/lib/TenantContext";
import { invocarPromociones } from "@/lib/promocionesApi";
import { esConsultable, estadoPromoLinea, lineaParaMotor } from "@/lib/promoPos";
import { toast } from "sonner";

// Mantiene sincronizados los descuentos promocionales del carrito con el motor del servidor.
// Descuentos manuales del cajero y promociones rechazadas por él se respetan y no se sobrescriben.
export function usePromocionesCarrito(items, setItems) {
  const { tenant, empresa, sede } = useTenant();
  const tenantId = tenant?.id;
  const firma = items
    .filter(esConsultable)
    .map((i) => `${i._id}|${i.id}|${i.cantidad}|${estadoPromoLinea(i)}|${i.promo_rechazada ? 1 : 0}|${i.promo_aplicada ? 1 : 0}`)
    .join(",");

  useEffect(() => {
    if (!tenantId || !firma) return;
    let cancelado = false;

    // El cajero cambió el descuento de una línea con promoción: se respeta su decisión.
    const sobrescritas = items.filter((i) => i.promo_aplicada && estadoPromoLinea(i) === "MANUAL").map((i) => i._id);
    if (sobrescritas.length) {
      setItems((prev) => prev.map((i) => (sobrescritas.includes(i._id) ? { ...i, promo_aplicada: null, promo_rechazada: true } : i)));
      return undefined;
    }

    const consultables = items.filter(esConsultable);
    invocarPromociones("precios", {
      tenantId, empresa_id: empresa?.id || "", sede_id: sede?.id || "", canal: "POS", lineas: consultables.map(lineaParaMotor),
    }).then((data) => {
      if (cancelado) return;
      const porId = new Map();
      consultables.forEach((item, i) => porId.set(item._id, { r: data.resultados?.[i], cantidad: item.cantidad }));
      setItems((prev) => prev.map((it) => {
        const entrada = porId.get(it._id);
        if (!entrada || !entrada.r?.ok || it.cantidad !== entrada.cantidad) return it;
        if (it.promo_rechazada || estadoPromoLinea(it) === "MANUAL") return it;
        const r = entrada.r;
        if (r.tiene_promocion) {
          const p = r.promocion_aplicada;
          if (it.promo_aplicada && Math.abs(it.promo_aplicada.descuento_total - r.descuento_total) < 0.5 && it.promo_aplicada.promocion_id === p.promocion_id) return it;
          return {
            ...it, descuento_tipo: "Monto fijo", descuento_valor: r.descuento_total,
            promo_aplicada: { promocion_id: p.promocion_id, codigo: p.codigo_promocion, nombre: p.nombre, descuento_total: r.descuento_total },
          };
        }
        if (it.promo_aplicada) return { ...it, descuento_tipo: "Sin descuento", descuento_valor: 0, promo_aplicada: null };
        return it;
      }));
    }).catch((e) => {
      if (!cancelado) toast.error(`No se pudieron validar las promociones: ${e.message}`);
    });
    return () => { cancelado = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firma, tenantId, empresa?.id, sede?.id]);
}