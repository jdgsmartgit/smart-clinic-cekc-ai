import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { invocarPromociones } from "@/lib/promocionesApi";
import { fmtFechaHora } from "@/utils/formatDate";

const corto = (v) => (v === null || v === undefined || v === "" ? "—" : typeof v === "object" ? JSON.stringify(v).slice(0, 80) : String(v).slice(0, 80));

export default function HistorialPromocionDialog({ promo, tenantId, cfg, onCerrar }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["historial_promocion", promo?.id],
    queryFn: () => invocarPromociones("historial", { tenantId, id: promo.id }),
    enabled: !!promo,
  });
  return (
    <Dialog open={!!promo} onOpenChange={(o) => !o && onCerrar()}>
      <DialogContent className="max-w-xl max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle className="text-sage-600">Historial · {promo?.codigo_promocion}</DialogTitle></DialogHeader>
        {isLoading && <Loader2 className="w-5 h-5 animate-spin text-slate-400 mx-auto" />}
        {error && <p className="text-xs text-red-600">{error.message}</p>}
        <ul className="space-y-3">
          {(data?.historial || []).map((h) => {
            let cambios = [];
            try { cambios = JSON.parse(h.cambios || "[]"); } catch { cambios = []; }
            return (
              <li key={h.id} className="rounded-xl border border-slate-200 p-3 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-800">{h.accion} · v{h.version}</span>
                  <span className="text-slate-500">{fmtFechaHora(h.fecha_creacion, cfg)} · {h.realizado_por}</span>
                </div>
                {h.motivo_cambio && <p className="text-xs text-slate-600">Motivo: {h.motivo_cambio}</p>}
                {h.con_ventas_asociadas && <p className="text-[11px] text-violet-700">Cambio de condiciones con ventas asociadas (ventas históricas intactas).</p>}
                {cambios.map((c, i) => (
                  <p key={i} className="text-[11px] text-slate-500">{c.campo}: {corto(c.antes)} → {corto(c.despues)}</p>
                ))}
              </li>
            );
          })}
          {data && !data.historial?.length && <li className="text-xs text-slate-400 text-center">Sin movimientos registrados.</li>}
        </ul>
      </DialogContent>
    </Dialog>
  );
}