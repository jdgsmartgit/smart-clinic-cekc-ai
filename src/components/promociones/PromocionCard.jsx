import { CalendarClock, Copy, History, Pause, Pencil, Play, Tag, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fmtFecha, fmtMonto } from "@/utils/formatDate";
import { etiquetaDescuento } from "@/lib/promociones";
import EstadoPromocionBadge from "./EstadoPromocionBadge";

export default function PromocionCard({ promo, cfg, puedeGestionar, onEditar, onDuplicar, onPausar, onReanudar, onCancelar, onPublicar, onHistorial }) {
  const estado = promo.estado_efectivo || promo.estado;
  const monto = (v) => fmtMonto(v, cfg);
  const cerrada = ["CANCELADA", "VENCIDA"].includes(estado);
  return (
    <article className="rounded-2xl border border-sage-200 bg-white p-4 space-y-3 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-mono text-sage-600">{promo.codigo_promocion}</p>
          <h3 className="font-semibold text-slate-800 truncate">{promo.nombre}</h3>
        </div>
        <EstadoPromocionBadge estado={estado} />
      </div>

      <div className="grid sm:grid-cols-2 gap-2 text-xs text-slate-600">
        <div className="flex items-center gap-2">
          <Tag className="w-3.5 h-3.5 text-sage-600 shrink-0" />
          <span>{etiquetaDescuento(promo, monto)}</span>
        </div>
        <div className="flex items-center gap-2">
          <CalendarClock className="w-3.5 h-3.5 text-sage-600 shrink-0" />
          <span>
            {fmtFecha(promo.fecha_inicio, cfg)} {promo.hora_inicio} → {fmtFecha(promo.fecha_fin, cfg)} {promo.hora_fin}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 text-[10px]">
        <span className="rounded-full bg-sage-100 text-sage-700 px-2 py-0.5">{promo.tipo_aplicacion}</span>
        {(promo.canales_aplicables || []).map((c) => (
          <span key={c} className="rounded-full bg-slate-100 text-slate-600 px-2 py-0.5">{c}</span>
        ))}
        <span className="rounded-full bg-slate-100 text-slate-600 px-2 py-0.5">Prioridad {promo.prioridad ?? 10}</span>
        {promo.acumulable && <span className="rounded-full bg-teal-50 text-teal-700 px-2 py-0.5">Acumulable</span>}
        {promo.ventas_asociadas > 0 && (
          <span className="rounded-full bg-violet-50 text-violet-700 px-2 py-0.5">{promo.ventas_asociadas} línea(s) vendida(s) · {monto(promo.descuento_otorgado)} en descuentos</span>
        )}
      </div>

      <div className="flex flex-wrap gap-2 pt-1">
        <Button size="sm" variant="outline" className="rounded-lg h-8 gap-1.5 text-xs" onClick={() => onHistorial(promo)}>
          <History className="w-3.5 h-3.5" /> Historial
        </Button>
        {puedeGestionar && (
          <>
            <Button size="sm" variant="outline" className="rounded-lg h-8 gap-1.5 text-xs" onClick={() => onDuplicar(promo)}>
              <Copy className="w-3.5 h-3.5" /> Duplicar
            </Button>
            {!cerrada && (
              <Button size="sm" variant="outline" className="rounded-lg h-8 gap-1.5 text-xs" onClick={() => onEditar(promo)}>
                <Pencil className="w-3.5 h-3.5" /> Editar
              </Button>
            )}
            {promo.estado === "BORRADOR" && (
              <Button size="sm" variant="outline" className="rounded-lg h-8 gap-1.5 text-xs text-emerald-700" onClick={() => onPublicar(promo)}>
                <Play className="w-3.5 h-3.5" /> Programar
              </Button>
            )}
            {estado === "PAUSADA" ? (
              <Button size="sm" variant="outline" className="rounded-lg h-8 gap-1.5 text-xs" onClick={() => onReanudar(promo)}>
                <Play className="w-3.5 h-3.5" /> Reanudar
              </Button>
            ) : !cerrada && estado !== "BORRADOR" ? (
              <Button size="sm" variant="outline" className="rounded-lg h-8 gap-1.5 text-xs" onClick={() => onPausar(promo)}>
                <Pause className="w-3.5 h-3.5" /> Pausar
              </Button>
            ) : null}
            {!cerrada && (
              <Button size="sm" variant="outline" className="rounded-lg h-8 gap-1.5 text-xs text-rose-600 hover:text-rose-700" onClick={() => onCancelar(promo)}>
                <XCircle className="w-3.5 h-3.5" /> Cancelar
              </Button>
            )}
          </>
        )}
      </div>
    </article>
  );
}