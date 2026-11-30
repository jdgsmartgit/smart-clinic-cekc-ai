import { ESTADOS_PROMOCION } from "@/lib/promociones";

export default function EstadoPromocionBadge({ estado }) {
  const cfg = ESTADOS_PROMOCION[estado] || ESTADOS_PROMOCION.BORRADOR;
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}