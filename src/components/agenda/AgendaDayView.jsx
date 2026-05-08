import { fmtFecha } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";

const START_HOUR = 7;
const END_HOUR = 20;
const TOTAL_HOURS = END_HOUR - START_HOUR; // 13
const HOUR_HEIGHT = 80; // px por hora — 60 min = HOUR_HEIGHT px
const EVENT_MARGIN = 2; // px de margen visual entre tarjeta y cuadrícula

const STATUS_COLORS = {
  Confirmada:   "bg-green-100 border-green-300 text-green-800",
  Pendiente:    "bg-yellow-100 border-yellow-300 text-yellow-800",
  Cancelada:    "bg-red-100 border-red-300 text-red-800",
  Completada:   "bg-blue-100 border-blue-300 text-blue-800",
  Inasistencia: "bg-red-50 border-red-200 text-red-700",
  Reprogramada: "bg-purple-100 border-purple-300 text-purple-800",
};

/** Convierte "HH:MM" → número decimal de horas (ej. "08:30" → 8.5) */
function parseHora(hora) {
  if (!hora) return null;
  const [h, m] = hora.split(":").map(Number);
  if (isNaN(h)) return null;
  return h + (isNaN(m) ? 0 : m) / 60;
}

/**
 * Resuelve solapamientos usando tiempo real (inicio + duración en horas).
 * Devuelve cada cita con colLeft (0..1) y colWidth (0..1).
 */
function resolveOverlaps(citas) {
  if (!citas.length) return [];

  // Ordenar por hora de inicio
  const sorted = [...citas].sort((a, b) => a.inicio - b.inicio);

  const groups = [];
  let group = [sorted[0]];

  for (let i = 1; i < sorted.length; i++) {
    const c = sorted[i];
    // Fin más tardío del grupo actual (en horas decimales)
    const maxEnd = Math.max(...group.map(g => g.inicio + g.durHoras));
    if (c.inicio < maxEnd) {
      group.push(c);
    } else {
      groups.push(group);
      group = [c];
    }
  }
  groups.push(group);

  const result = [];
  for (const g of groups) {
    const n = g.length;
    g.forEach((c, idx) => {
      result.push({ ...c, colLeft: idx / n, colWidth: 1 / n });
    });
  }
  return result;
}

export default function AgendaDayView({ currentDate, citas, onClickCita }) {
  const { config: regionalConfig } = useRegional();
  const dateKey = currentDate.toISOString().split("T")[0];
  const dayCitas = citas.filter(c => c.fecha === dateKey);
  const fmt = (d) => fmtFecha(d.toISOString().split("T")[0], regionalConfig);

  const now = new Date();
  const isToday = currentDate.toDateString() === now.toDateString();
  const nowDecimal = now.getHours() + now.getMinutes() / 60;
  const nowTop =
    isToday && nowDecimal >= START_HOUR && nowDecimal <= END_HOUR
      ? (nowDecimal - START_HOUR) * HOUR_HEIGHT
      : null;

  const HOURS = Array.from({ length: TOTAL_HOURS }, (_, i) => i + START_HOUR);
  const totalHeight = TOTAL_HOURS * HOUR_HEIGHT;

  // Construir array de citas con métricas de tiempo reales
  const citasConPos = dayCitas
    .map(c => {
      const inicio = parseHora(c.hora);
      if (inicio === null || inicio < START_HOUR || inicio >= END_HOUR) return null;

      const durMin = Math.max(parseInt(c.duracion) || 60, 1);
      const durHoras = durMin / 60;

      // Recortar si la cita se pasa del límite del calendario
      const finReal = inicio + durHoras;
      const finVisible = Math.min(finReal, END_HOUR);
      const durHorasVisible = finVisible - inicio;

      // Posición y altura en píxeles (sin margen — se aplica en el render)
      const top = (inicio - START_HOUR) * HOUR_HEIGHT;
      const height = durHorasVisible * HOUR_HEIGHT;

      return { ...c, inicio, durHoras, top, height };
    })
    .filter(Boolean);

  const withColumns = resolveOverlaps(citasConPos);

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-100">
        <h3 className="font-semibold text-slate-700 capitalize">{fmt(currentDate)}</h3>
        <p className="text-sm text-slate-400">{dayCitas.length} cita(s)</p>
      </div>

      <div className="overflow-y-auto max-h-[75vh]">
        <div className="flex">
          {/* Columna de horas */}
          <div className="w-16 shrink-0 relative select-none" style={{ height: totalHeight }}>
            {HOURS.map(hour => (
              <div
                key={hour}
                className="absolute w-full flex items-start justify-end pr-3"
                style={{ top: (hour - START_HOUR) * HOUR_HEIGHT, height: HOUR_HEIGHT }}
              >
                <span
                  className={`text-xs font-semibold leading-none pt-1 ${
                    isToday && now.getHours() === hour ? "text-teal-600" : "text-slate-400"
                  }`}
                >
                  {String(hour).padStart(2, "0")}:00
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
                style={{ top: (hour - START_HOUR) * HOUR_HEIGHT }}
              />
            ))}

            {/* Línea "ahora" */}
            {nowTop !== null && (
              <div
                className="absolute left-0 right-0 flex items-center z-10 pointer-events-none"
                style={{ top: nowTop }}
              >
                <div className="w-2.5 h-2.5 rounded-full bg-teal-500 -ml-1.5 shrink-0" />
                <div className="flex-1 border-t-2 border-teal-400" />
              </div>
            )}

            {/* Tarjetas de citas */}
            {withColumns.map(c => {
              // Margen aplicado una sola vez aquí, no en la lógica de cálculo
              const cardTop    = c.top + EVENT_MARGIN;
              const cardHeight = Math.max(c.height - EVENT_MARGIN * 2, 20);
              const leftPct    = `${c.colLeft * 100}%`;
              const widthPct   = `${c.colWidth * 100}%`;

              return (
                <div
                  key={c.id}
                  onClick={() => onClickCita(c)}
                  className={`absolute rounded-xl px-2 py-1 text-sm cursor-pointer border hover:shadow-md transition-shadow overflow-hidden ${
                    STATUS_COLORS[c.estado] || "bg-slate-100 border-slate-200 text-slate-700"
                  }`}
                  style={{ top: cardTop, height: cardHeight, left: leftPct, width: widthPct }}
                >
                  <div className="font-semibold text-xs leading-tight truncate">
                    {c.hora} · {c.paciente_nombre}
                  </div>
                  {cardHeight > 36 && (
                    <div className="text-xs opacity-75 truncate leading-tight mt-0.5">
                      {c.servicio}{c.numero_sesion ? ` · S${c.numero_sesion}` : ""}
                    </div>
                  )}
                  {cardHeight > 52 && c.profesional && (
                    <div className="text-xs opacity-60 truncate leading-tight">
                      {c.profesional}
                    </div>
                  )}
                  {cardHeight > 68 && (
                    <div className="text-xs opacity-60 leading-tight">
                      {parseInt(c.duracion) || 60} min · {c.estado}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Margen derecho */}
          <div className="w-4 shrink-0" />
        </div>
      </div>
    </div>
  );
}