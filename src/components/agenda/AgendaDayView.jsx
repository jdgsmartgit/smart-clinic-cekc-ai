import { fmtFecha } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";

const HOURS = Array.from({ length: 13 }, (_, i) => i + 7); // 7am - 7pm
const HOUR_HEIGHT = 80; // px por hora

const STATUS_COLORS = {
  Confirmada: "bg-green-100 border-green-300 text-green-800",
  Pendiente: "bg-yellow-100 border-yellow-300 text-yellow-800",
  Cancelada: "bg-red-100 border-red-300 text-red-800",
  Completada: "bg-blue-100 border-blue-300 text-blue-800",
  Inasistencia: "bg-red-50 border-red-200 text-red-700",
  Reprogramada: "bg-purple-100 border-purple-300 text-purple-800",
};

function parseHora(hora) {
  if (!hora) return null;
  const [h, m] = hora.split(":").map(Number);
  return h + (m || 0) / 60;
}

export default function AgendaDayView({ currentDate, citas, onClickCita }) {
  const { config: regionalConfig } = useRegional();
  const dateKey = currentDate.toISOString().split("T")[0];
  const dayCitas = citas.filter(c => c.fecha === dateKey);
  const fmt = (d) => fmtFecha(d.toISOString().split("T")[0], regionalConfig);

  const now = new Date();
  const isToday = currentDate.toDateString() === now.toDateString();
  const nowDecimal = now.getHours() + now.getMinutes() / 60;
  const nowTop = isToday && nowDecimal >= 7 && nowDecimal <= 20
    ? (nowDecimal - 7) * HOUR_HEIGHT
    : null;

  // Calcular posición y altura de cada cita
  const citasConPos = dayCitas.map(c => {
    const inicio = parseHora(c.hora);
    const durMin = parseInt(c.duracion) || 60;
    const durHoras = durMin / 60;
    const top = inicio !== null ? (inicio - 7) * HOUR_HEIGHT : 0;
    const height = Math.max(durHoras * HOUR_HEIGHT, 36);
    return { ...c, top, height, inicio, durHoras };
  }).filter(c => c.inicio !== null && c.inicio >= 7 && c.inicio <= 20);

  // Detectar solapamientos para mostrar columnas
  const withColumns = resolveOverlaps(citasConPos);

  const totalHeight = HOURS.length * HOUR_HEIGHT;

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-100">
        <h3 className="font-semibold text-slate-700 capitalize">{fmt(currentDate)}</h3>
        <p className="text-sm text-slate-400">{dayCitas.length} cita(s)</p>
      </div>

      <div className="overflow-y-auto max-h-[75vh]">
        <div className="flex">
          {/* Columna horas */}
          <div className="w-16 shrink-0 relative" style={{ height: totalHeight }}>
            {HOURS.map(hour => (
              <div
                key={hour}
                className="absolute w-full flex items-start justify-end pr-3"
                style={{ top: (hour - 7) * HOUR_HEIGHT, height: HOUR_HEIGHT }}
              >
                <span className={`text-xs font-semibold mt-0 leading-none ${isToday && now.getHours() === hour ? "text-teal-600" : "text-slate-400"}`}>
                  {hour.toString().padStart(2, "0")}:00
                </span>
              </div>
            ))}
          </div>

          {/* Área de eventos */}
          <div className="flex-1 relative border-l border-slate-100" style={{ height: totalHeight }}>
            {/* Líneas de hora */}
            {HOURS.map(hour => (
              <div
                key={hour}
                className="absolute left-0 right-0 border-t border-slate-100"
                style={{ top: (hour - 7) * HOUR_HEIGHT }}
              />
            ))}

            {/* Línea de "ahora" */}
            {nowTop !== null && (
              <div
                className="absolute left-0 right-0 flex items-center z-10 pointer-events-none"
                style={{ top: nowTop }}
              >
                <div className="w-2.5 h-2.5 rounded-full bg-teal-500 -ml-1.5 shrink-0" />
                <div className="flex-1 border-t-2 border-teal-400" />
              </div>
            )}

            {/* Citas */}
            {withColumns.map(c => (
              <div
                key={c.id}
                onClick={() => onClickCita(c)}
                className={`absolute rounded-xl px-2 py-1.5 text-sm cursor-pointer border hover:shadow-md transition-shadow overflow-hidden ${STATUS_COLORS[c.estado] || "bg-slate-100 border-slate-200 text-slate-700"}`}
                style={{
                  top: c.top + 2,
                  height: c.height - 4,
                  left: `${c.colLeft * 100}%`,
                  width: `${c.colWidth * 100}%`,
                }}
              >
                <div className="font-semibold text-xs leading-tight truncate">{c.hora} · {c.paciente_nombre}</div>
                {c.height > 40 && (
                  <div className="text-xs opacity-75 truncate leading-tight mt-0.5">{c.servicio}{c.numero_sesion ? ` · S${c.numero_sesion}` : ""}</div>
                )}
                {c.height > 56 && c.profesional && (
                  <div className="text-xs opacity-60 truncate leading-tight">{c.profesional}</div>
                )}
                {c.height > 70 && (
                  <div className="text-xs opacity-60 leading-tight">{c.duracion} min · {c.estado}</div>
                )}
              </div>
            ))}
          </div>

          {/* Margen derecho */}
          <div className="w-4 shrink-0" />
        </div>
      </div>
    </div>
  );
}

// Resuelve solapamientos asignando columnas proporcionales
function resolveOverlaps(citas) {
  if (!citas.length) return [];

  // Ordenar por inicio
  const sorted = [...citas].sort((a, b) => a.top - b.top);

  // Agrupar citas que se solapan entre sí
  const groups = [];
  let currentGroup = [sorted[0]];

  for (let i = 1; i < sorted.length; i++) {
    const c = sorted[i];
    const maxEnd = Math.max(...currentGroup.map(g => g.top + g.height));
    if (c.top < maxEnd) {
      currentGroup.push(c);
    } else {
      groups.push(currentGroup);
      currentGroup = [c];
    }
  }
  groups.push(currentGroup);

  const result = [];
  for (const group of groups) {
    const n = group.length;
    group.forEach((c, idx) => {
      result.push({ ...c, colLeft: idx / n, colWidth: 1 / n });
    });
  }
  return result;
}