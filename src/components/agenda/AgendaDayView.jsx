import { fmtFecha } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";
import { useRef } from "react";

const HOURS = Array.from({ length: 14 }, (_, i) => i + 7); // 7am - 8pm
const SLOT_HEIGHT = 20; // px por cada sub-franja de 15 min
const SLOTS_PER_HOUR = 4;  // 4 × 15min = 60min
const HOUR_HEIGHT = SLOT_HEIGHT * SLOTS_PER_HOUR; // 80px por hora

const STATUS_COLORS = {
  Confirmada: "bg-green-100 border-green-400 text-green-800",
  Pendiente: "bg-yellow-100 border-yellow-400 text-yellow-800",
  Cancelada: "bg-red-100 border-red-400 text-red-800",
  Completada: "bg-blue-100 border-blue-400 text-blue-800",
  Inasistencia: "bg-slate-100 border-slate-400 text-slate-600",
  Reprogramada: "bg-purple-100 border-purple-400 text-purple-800",
};

function parseMinutes(hora) {
  if (!hora) return 0;
  const [h, m] = hora.split(":").map(Number);
  return h * 60 + (m || 0);
}

function getDuracion(cita) {
  // Si la cita tiene duración definida, usarla; si no, default 30 min
  const d = parseInt(cita.duracion);
  return d && d > 0 ? d : 30;
}

export default function AgendaDayView({ currentDate, citas, onClickCita }) {
  const { config: regionalConfig } = useRegional();
  const dateKey = currentDate.toISOString().split("T")[0];
  const dayCitas = citas.filter(c => c.fecha === dateKey && c.hora);
  const gridStart = HOURS[0] * 60; // minutos desde medianoche al inicio del grid
  const totalMinutes = HOURS.length * 60;
  const gridHeight = HOURS.length * HOUR_HEIGHT;
  const fmt = (d) => fmtFecha(d.toISOString().split("T")[0], regionalConfig);

  const nowMinutes = new Date().getHours() * 60 + new Date().getMinutes();
  const isToday = currentDate.toDateString() === new Date().toDateString();
  const nowTop = ((nowMinutes - gridStart) / totalMinutes) * gridHeight;
  const showNowLine = isToday && nowMinutes >= gridStart && nowMinutes <= gridStart + totalMinutes;

  // Detectar solapamientos: agrupar citas que se superponen en el tiempo
  const sorted = [...dayCitas].sort((a, b) => parseMinutes(a.hora) - parseMinutes(b.hora));

  // Asignar columnas a citas que se solapan
  const columns = [];
  const citaColumns = new Map();

  for (const cita of sorted) {
    const start = parseMinutes(cita.hora);
    const end = start + getDuracion(cita);
    let col = 0;
    while (columns[col] && columns[col] > start) col++;
    columns[col] = end;
    citaColumns.set(cita.id, col);
  }

  // Calcular cuántas columnas compiten en cada cita
  const citaMaxCols = new Map();
  for (const cita of sorted) {
    const start = parseMinutes(cita.hora);
    const end = start + getDuracion(cita);
    let maxCol = citaColumns.get(cita.id);
    for (const other of sorted) {
      if (other.id === cita.id) continue;
      const os = parseMinutes(other.hora);
      const oe = os + getDuracion(other);
      if (os < end && oe > start) {
        const oc = citaColumns.get(other.id);
        if (oc > maxCol) maxCol = oc;
      }
    }
    citaMaxCols.set(cita.id, maxCol + 1);
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-100">
        <h3 className="font-semibold text-slate-700 capitalize">{fmt(currentDate)}</h3>
        <p className="text-sm text-slate-400">{dayCitas.length} cita(s)</p>
      </div>

      <div className="overflow-y-auto" style={{ maxHeight: "calc(100vh - 220px)" }}>
        <div className="flex">
          {/* Columna de horas */}
          <div className="shrink-0 w-14 border-r border-slate-100 relative" style={{ height: gridHeight }}>
            {HOURS.map(hour => (
              <div
                key={hour}
                className="absolute left-0 right-0 flex items-start justify-end pr-2"
                style={{ top: (hour - HOURS[0]) * HOUR_HEIGHT, height: HOUR_HEIGHT }}
              >
                <span className="text-[10px] font-semibold text-slate-400 leading-none pt-0.5">
                  {hour.toString().padStart(2, "0")}:00
                </span>
              </div>
            ))}
          </div>

          {/* Área principal del grid */}
          <div className="flex-1 relative" style={{ height: gridHeight }}>
            {/* Líneas horizontales por hora */}
            {HOURS.map((hour, idx) => (
              <div
                key={hour}
                className="absolute left-0 right-0 border-t border-slate-100"
                style={{ top: idx * HOUR_HEIGHT }}
              />
            ))}

            {/* Sub-franjas de 15 minutos */}
            {HOURS.map((hour, idx) => (
              [1, 2, 3].map(q => (
                <div
                  key={`${hour}-${q}`}
                  className="absolute left-0 right-0 border-t border-dashed border-slate-50"
                  style={{ top: idx * HOUR_HEIGHT + q * SLOT_HEIGHT }}
                />
              ))
            ))}

            {/* Línea de hora actual */}
            {showNowLine && (
              <div
                className="absolute left-0 right-0 z-10 pointer-events-none"
                style={{ top: nowTop }}
              >
                <div className="flex items-center gap-0">
                  <div className="w-2 h-2 rounded-full bg-red-500 -ml-1 shrink-0" />
                  <div className="flex-1 h-[1.5px] bg-red-400" />
                </div>
              </div>
            )}

            {/* Citas posicionadas absolutamente */}
            {sorted.map(cita => {
              const startMin = parseMinutes(cita.hora);
              const duracion = getDuracion(cita);
              const topPx = ((startMin - gridStart) / 60) * HOUR_HEIGHT;
              const heightPx = Math.max((duracion / 60) * HOUR_HEIGHT, SLOT_HEIGHT);
              const col = citaColumns.get(cita.id) || 0;
              const totalCols = citaMaxCols.get(cita.id) || 1;
              const colWidth = 100 / totalCols;
              const isShort = heightPx < 40;

              return (
                <div
                  key={cita.id}
                  onClick={() => onClickCita(cita)}
                  title={`${cita.hora} · ${cita.paciente_nombre} · ${duracion} min`}
                  className={`absolute rounded-lg border-l-4 px-2 py-1 cursor-pointer hover:shadow-md hover:z-20 transition-all overflow-hidden ${STATUS_COLORS[cita.estado] || "bg-slate-100 border-slate-400 text-slate-700"}`}
                  style={{
                    top: topPx + 1,
                    height: heightPx - 2,
                    left: `calc(${col * colWidth}% + 4px)`,
                    width: `calc(${colWidth}% - 8px)`,
                    zIndex: 5,
                  }}
                >
                  {isShort ? (
                    <div className="text-[10px] font-semibold truncate leading-none">
                      {cita.hora} · {cita.paciente_nombre}
                    </div>
                  ) : (
                    <>
                      <div className="text-xs font-bold truncate leading-tight">
                        {cita.hora} · {cita.paciente_nombre}
                      </div>
                      <div className="text-[10px] opacity-75 truncate leading-tight mt-0.5">
                        {cita.servicio}{cita.numero_sesion ? ` · #${cita.numero_sesion}` : ""}
                      </div>
                      {!isShort && heightPx >= 56 && cita.profesional && (
                        <div className="text-[10px] opacity-60 truncate leading-tight">
                          {cita.profesional}
                        </div>
                      )}
                      {heightPx >= 56 && (
                        <div className="text-[10px] opacity-60 leading-tight">
                          {duracion} min · {cita.estado}
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}