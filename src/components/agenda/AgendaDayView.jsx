const HOURS = Array.from({ length: 13 }, (_, i) => i + 7); // 7am - 7pm
const STATUS_COLORS = {
  Confirmada: "bg-green-100 border-green-300 text-green-800",
  Pendiente: "bg-yellow-100 border-yellow-300 text-yellow-800",
  Cancelada: "bg-red-100 border-red-300 text-red-800",
  Completada: "bg-blue-100 border-blue-300 text-blue-800",
};

import { fmtFecha } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";

export default function AgendaDayView({ currentDate, citas, onClickCita }) {
  const { config: regionalConfig } = useRegional();
  const dateKey = currentDate.toISOString().split("T")[0];
  const dayCitas = citas.filter(c => c.fecha === dateKey);

  const citasForHour = (hour) =>
    dayCitas.filter(c => c.hora && parseInt(c.hora.split(":")[0]) === hour);

  const fmt = (d) => fmtFecha(d.toISOString().split("T")[0], regionalConfig);

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-100">
        <h3 className="font-semibold text-slate-700 capitalize">{fmt(currentDate)}</h3>
        <p className="text-sm text-slate-400">{dayCitas.length} cita(s)</p>
      </div>
      <div className="divide-y divide-slate-50">
        {HOURS.map(hour => {
          const hCitas = citasForHour(hour);
          const isNow = new Date().getHours() === hour && currentDate.toDateString() === new Date().toDateString();
          return (
            <div key={hour} className={`flex gap-4 px-6 py-3 min-h-[64px] ${isNow ? "bg-teal-50/40" : ""}`}>
              <div className={`text-xs font-semibold w-12 shrink-0 mt-0.5 ${isNow ? "text-teal-600" : "text-slate-400"}`}>
                {hour.toString().padStart(2, "0")}:00
              </div>
              <div className="flex-1 flex flex-wrap gap-2">
                {hCitas.map(c => (
                  <div
                    key={c.id}
                    onClick={() => onClickCita(c)}
                    className={`rounded-xl px-3 py-2 text-sm cursor-pointer border flex-1 min-w-[180px] max-w-sm hover:shadow-md transition-shadow ${STATUS_COLORS[c.estado] || "bg-slate-100 border-slate-200 text-slate-700"}`}
                  >
                    <div className="font-semibold">{c.hora} · {c.paciente_nombre}</div>
                    <div className="text-xs opacity-75 mt-0.5">{c.servicio}{c.numero_sesion ? ` · Sesión #${c.numero_sesion}` : ""}</div>
                    {c.profesional && <div className="text-xs opacity-60 mt-0.5">{c.profesional}</div>}
                    <div className="text-xs opacity-60">{c.duracion} min · {c.estado}</div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}