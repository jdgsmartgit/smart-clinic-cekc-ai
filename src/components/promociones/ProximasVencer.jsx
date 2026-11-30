import { AlarmClock } from "lucide-react";
import { fmtFecha } from "@/utils/formatDate";

export default function ProximasVencer({ promociones = [], cfg }) {
  if (!promociones.length) return null;
  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-2">
      <div className="flex items-center gap-2 text-amber-800 text-sm font-semibold">
        <AlarmClock className="w-4 h-4" /> Próximas a vencer (72 h)
      </div>
      <ul className="space-y-1">
        {promociones.map((p) => (
          <li key={p.id} className="text-xs text-amber-900 flex flex-wrap justify-between gap-2">
            <span className="font-medium">{p.codigo_promocion} · {p.nombre}</span>
            <span>Termina {fmtFecha(p.fecha_fin, cfg)} {p.hora_fin}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}