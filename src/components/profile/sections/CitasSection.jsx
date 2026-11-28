import React, { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { motion } from "framer-motion";
import { format, startOfWeek, endOfWeek, startOfMonth, endOfMonth, startOfYear, endOfYear,
  eachDayOfInterval, isSameDay, isSameMonth, isToday, addMonths, subMonths,
  addWeeks, subWeeks, addDays, subDays, addYears, subYears, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { Calendar, ChevronLeft, ChevronRight, Clock, User, List, CalendarDays, Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import EditCitaForm from "@/components/agenda/EditCitaForm";

const estadoColors = {
  Pendiente:  "bg-yellow-100 text-yellow-700 border-yellow-200",
  Confirmada: "bg-blue-100 text-blue-700 border-blue-200",
  Completada: "bg-green-100 text-green-700 border-green-200",
  Cancelada:  "bg-red-100 text-red-700 border-red-200",
};

function CitaCard({ cita, onEdit }) {
  const today = new Date();
  const citaDate = parseISO(cita.fecha);
  const isPast = citaDate < today && !isToday(citaDate);

  return (
    <button
      type="button"
      onClick={() => onEdit?.(cita)}
      title="Editar cita"
      className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer hover:shadow-md hover:border-slate-300 ${isPast ? "opacity-70" : ""} ${estadoColors[cita.estado] || "bg-slate-50 border-slate-200"}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-sm truncate">{cita.servicio || "Cita"}</p>
          <div className="flex items-center gap-2 mt-1 text-xs opacity-80 flex-wrap">
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3" />{cita.hora}
              {cita.duracion && <span>· {cita.duracion}</span>}
            </span>
            {cita.profesional && (
              <span className="flex items-center gap-1">
                <User className="w-3 h-3" />{cita.profesional}
              </span>
            )}
          </div>
          {cita.notas && <p className="text-xs mt-1 opacity-70 truncate">{cita.notas}</p>}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <Badge className={`text-xs ${estadoColors[cita.estado]}`}>{cita.estado}</Badge>
          <Pencil className="w-3.5 h-3.5 opacity-40" />
        </div>
      </div>
    </button>
  );
}

// ── Day View ──────────────────────────────────────────────────────────────────
function DayView({ currentDate, citas, onEdit }) {
  const dayCitas = citas.filter(c => isSameDay(parseISO(c.fecha), currentDate));
  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold text-slate-700 capitalize">
        {format(currentDate, "EEEE d 'de' MMMM yyyy", { locale: es })}
      </h3>
      {dayCitas.length === 0 ? (
        <p className="text-slate-400 text-sm py-6 text-center">Sin citas este día</p>
      ) : (
        <div className="space-y-2">
          {dayCitas.sort((a,b) => a.hora?.localeCompare(b.hora)).map(c => <CitaCard key={c.id} cita={c} onEdit={onEdit} />)}
        </div>
      )}
    </div>
  );
}

// ── Week View ─────────────────────────────────────────────────────────────────
function WeekView({ currentDate, citas, onEdit }) {
  const start = startOfWeek(currentDate, { locale: es, weekStartsOn: 1 });
  const end = endOfWeek(currentDate, { locale: es, weekStartsOn: 1 });
  const days = eachDayOfInterval({ start, end });

  return (
    <div className="grid grid-cols-7 gap-1">
      {days.map(day => {
        const dayCitas = citas.filter(c => isSameDay(parseISO(c.fecha), day));
        return (
          <div key={day.toISOString()} className={`min-h-[90px] rounded-xl p-1.5 border ${isToday(day) ? "border-teal-400 bg-teal-50/50" : "border-slate-100 bg-white"}`}>
            <p className={`text-xs font-semibold text-center mb-1 ${isToday(day) ? "text-teal-600" : "text-slate-500"}`}>
              <span className="hidden sm:block capitalize">{format(day, "EEE", { locale: es })}</span>
              <span className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs mx-auto ${isToday(day) ? "bg-teal-500 text-white" : "text-slate-700"}`}>
                {format(day, "d")}
              </span>
            </p>
            <div className="space-y-0.5">
              {dayCitas.slice(0, 3).map(c => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onEdit?.(c)}
                  title="Editar cita"
                  className={`w-full text-left text-xs px-1 py-0.5 rounded truncate border hover:shadow-sm cursor-pointer ${estadoColors[c.estado] || "bg-slate-100"}`}
                >
                  {c.hora} {c.servicio}
                </button>
              ))}
              {dayCitas.length > 3 && <p className="text-xs text-slate-400 text-center">+{dayCitas.length - 3}</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Month View ────────────────────────────────────────────────────────────────
function MonthView({ currentDate, citas, onEdit }) {
  const start = startOfMonth(currentDate);
  const end = endOfMonth(currentDate);
  const firstDay = startOfWeek(start, { weekStartsOn: 1 });
  const lastDay = endOfWeek(end, { weekStartsOn: 1 });
  const days = eachDayOfInterval({ start: firstDay, end: lastDay });
  const [selectedDay, setSelectedDay] = useState(null);

  const selectedDayCitas = selectedDay
    ? citas.filter(c => isSameDay(parseISO(c.fecha), selectedDay))
    : [];

  return (
    <div className="space-y-3">
      {/* Day headers */}
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-400 uppercase tracking-wide">
        {["Lun","Mar","Mié","Jue","Vie","Sáb","Dom"].map(d => <div key={d}>{d}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map(day => {
          const dayCitas = citas.filter(c => isSameDay(parseISO(c.fecha), day));
          const isSelected = selectedDay && isSameDay(day, selectedDay);
          return (
            <button
              key={day.toISOString()}
              onClick={() => setSelectedDay(isSelected ? null : day)}
              className={`min-h-[52px] p-1 rounded-xl border text-left transition-all ${
                !isSameMonth(day, currentDate) ? "opacity-30" : ""
              } ${isSelected ? "border-teal-400 bg-teal-50 shadow-sm" : isToday(day) ? "border-teal-300 bg-teal-50/40" : "border-slate-100 hover:border-slate-300 bg-white"}`}
            >
              <span className={`text-xs font-semibold block text-center mb-0.5 w-5 h-5 rounded-full flex items-center justify-center mx-auto ${isToday(day) ? "bg-teal-500 text-white" : "text-slate-700"}`}>
                {format(day, "d")}
              </span>
              <div className="space-y-0.5">
                {dayCitas.slice(0, 2).map(c => (
                  <div key={c.id} className={`text-[10px] px-1 rounded truncate border ${estadoColors[c.estado] || "bg-slate-100"}`}>
                    {c.hora}
                  </div>
                ))}
                {dayCitas.length > 2 && <p className="text-[10px] text-slate-400 text-center">+{dayCitas.length-2}</p>}
              </div>
            </button>
          );
        })}
      </div>
      {selectedDay && (
        <div className="mt-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
          <p className="text-sm font-semibold text-slate-700 mb-2 capitalize">
            {format(selectedDay, "EEEE d 'de' MMMM", { locale: es })}
          </p>
          {selectedDayCitas.length === 0 ? (
            <p className="text-slate-400 text-sm">Sin citas</p>
          ) : (
            <div className="space-y-2">
              {selectedDayCitas.sort((a,b) => a.hora?.localeCompare(b.hora)).map(c => <CitaCard key={c.id} cita={c} onEdit={onEdit} />)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Year View ─────────────────────────────────────────────────────────────────
function YearView({ currentDate, citas, onEdit }) {
  const [selectedMonth, setSelectedMonth] = useState(null);

  const months = Array.from({ length: 12 }, (_, i) => new Date(currentDate.getFullYear(), i, 1));

  const selectedMonthCitas = selectedMonth != null
    ? citas.filter(c => {
        const d = parseISO(c.fecha);
        return d.getMonth() === selectedMonth && d.getFullYear() === currentDate.getFullYear();
      }).sort((a,b) => a.fecha?.localeCompare(b.fecha))
    : [];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
        {months.map((m, idx) => {
          const monthCitas = citas.filter(c => {
            const d = parseISO(c.fecha);
            return d.getMonth() === idx && d.getFullYear() === currentDate.getFullYear();
          });
          const isSelected = selectedMonth === idx;
          return (
            <button
              key={idx}
              onClick={() => setSelectedMonth(isSelected ? null : idx)}
              className={`p-3 rounded-xl border text-center transition-all ${isSelected ? "border-teal-400 bg-teal-50 shadow-sm" : "border-slate-100 hover:border-slate-300 bg-white"} ${m.getMonth() === new Date().getMonth() && m.getFullYear() === new Date().getFullYear() ? "ring-1 ring-teal-300" : ""}`}
            >
              <p className="text-sm font-semibold text-slate-700 capitalize">{format(m, "MMM", { locale: es })}</p>
              {monthCitas.length > 0 ? (
                <p className="text-xs mt-1 text-teal-600 font-medium">{monthCitas.length} cita{monthCitas.length !== 1 ? "s" : ""}</p>
              ) : (
                <p className="text-xs mt-1 text-slate-300">—</p>
              )}
            </button>
          );
        })}
      </div>
      {selectedMonth != null && (
        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
          <p className="text-sm font-semibold text-slate-700 mb-2 capitalize">
            {format(new Date(currentDate.getFullYear(), selectedMonth, 1), "MMMM yyyy", { locale: es })}
          </p>
          {selectedMonthCitas.length === 0 ? (
            <p className="text-slate-400 text-sm">Sin citas</p>
          ) : (
            <div className="space-y-2">
              {selectedMonthCitas.map(c => (
                <div key={c.id} className="flex items-start gap-3">
                  <span className="text-xs text-slate-400 w-16 shrink-0 pt-0.5">{format(parseISO(c.fecha), "d MMM", { locale: es })}</span>
                  <div className="flex-1"><CitaCard cita={c} onEdit={onEdit} /></div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── List View ─────────────────────────────────────────────────────────────────
function ListView({ citas, onEdit }) {
  const today = new Date();
  const upcoming = citas.filter(c => parseISO(c.fecha) >= today).sort((a,b) => a.fecha?.localeCompare(b.fecha));
  const past = citas.filter(c => parseISO(c.fecha) < today && !isToday(parseISO(c.fecha))).sort((a,b) => b.fecha?.localeCompare(a.fecha));

  return (
    <div className="space-y-5">
      <div>
        <h4 className="text-sm font-semibold text-teal-700 mb-2">Próximas citas ({upcoming.length})</h4>
        {upcoming.length === 0 ? (
          <p className="text-slate-400 text-sm py-3 text-center">Sin citas próximas</p>
        ) : (
          <div className="space-y-2">
            {upcoming.map(c => (
              <div key={c.id} className="flex items-start gap-3">
                <div className="w-14 text-center shrink-0 pt-1">
                  <p className="text-xs text-slate-400">{format(parseISO(c.fecha), "MMM", { locale: es }).toUpperCase()}</p>
                  <p className="text-lg font-bold text-slate-800 leading-none">{format(parseISO(c.fecha), "d")}</p>
                  <p className="text-[10px] text-slate-400 leading-none mt-0.5">{format(parseISO(c.fecha), "yyyy")}</p>
                </div>
                <div className="flex-1"><CitaCard cita={c} onEdit={onEdit} /></div>
              </div>
            ))}
          </div>
        )}
      </div>
      {past.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold text-slate-500 mb-2">Citas pasadas ({past.length})</h4>
          <div className="space-y-2">
            {past.map(c => (
              <div key={c.id} className="flex items-start gap-3">
                <div className="w-14 text-center shrink-0 pt-1">
                  <p className="text-xs text-slate-400">{format(parseISO(c.fecha), "MMM", { locale: es }).toUpperCase()}</p>
                  <p className="text-lg font-bold text-slate-400 leading-none">{format(parseISO(c.fecha), "d")}</p>
                  <p className="text-[10px] text-slate-400 leading-none mt-0.5">{format(parseISO(c.fecha), "yyyy")}</p>
                </div>
                <div className="flex-1"><CitaCard cita={c} onEdit={onEdit} /></div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function CitasSection({ patientId }) {
  const [viewMode, setViewMode] = useState("month"); // day | week | month | year | list
  const [currentDate, setCurrentDate] = useState(new Date());
  const [citaEditando, setCitaEditando] = useState(null);
  const queryClient = useQueryClient();

  const { data: citas = [], isLoading } = useQuery({
    queryKey: ["citas-patient", patientId],
    queryFn: () => base44.entities.Cita.filter({ paciente_id: patientId }),
    enabled: !!patientId,
  });

  const navigate = (dir) => {
    if (viewMode === "day")   setCurrentDate(d => dir > 0 ? addDays(d, 1)   : subDays(d, 1));
    if (viewMode === "week")  setCurrentDate(d => dir > 0 ? addWeeks(d, 1)  : subWeeks(d, 1));
    if (viewMode === "month") setCurrentDate(d => dir > 0 ? addMonths(d, 1) : subMonths(d, 1));
    if (viewMode === "year")  setCurrentDate(d => dir > 0 ? addYears(d, 1)  : subYears(d, 1));
  };

  const titleLabel = useMemo(() => {
    if (viewMode === "day")   return format(currentDate, "EEEE d 'de' MMMM yyyy", { locale: es });
    if (viewMode === "week") {
      const s = startOfWeek(currentDate, { weekStartsOn: 1 });
      const e = endOfWeek(currentDate, { weekStartsOn: 1 });
      return `${format(s, "d MMM", { locale: es })} – ${format(e, "d MMM yyyy", { locale: es })}`;
    }
    if (viewMode === "month") return format(currentDate, "MMMM yyyy", { locale: es });
    if (viewMode === "year")  return format(currentDate, "yyyy");
    return "Lista";
  }, [viewMode, currentDate]);

  const viewButtons = [
    { id: "day",   label: "Día" },
    { id: "week",  label: "Semana" },
    { id: "month", label: "Mes" },
    { id: "year",  label: "Año" },
    { id: "list",  label: "Lista", icon: List },
  ];

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
      <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
          <h3 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
            <Calendar className="w-5 h-5 text-teal-600" />
            Citas del Paciente
            <span className="text-sm font-normal text-slate-400">({citas.length} total)</span>
          </h3>
        </div>

        {/* View Mode Tabs */}
        <div className="flex gap-1 bg-slate-100 p-1 rounded-xl mb-4 flex-wrap">
          {viewButtons.map(v => (
            <button
              key={v.id}
              onClick={() => setViewMode(v.id)}
              className={`flex-1 px-3 py-1.5 rounded-lg text-sm font-medium transition-all min-w-[50px] ${viewMode === v.id ? "bg-white text-teal-700 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}
            >
              {v.label}
            </button>
          ))}
        </div>

        {/* Calendar Navigation (hidden for list view) */}
        {viewMode !== "list" && (
          <div className="flex items-center justify-between mb-4">
            <Button variant="ghost" size="icon" onClick={() => navigate(-1)} className="rounded-xl h-8 w-8">
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <p className="text-sm font-semibold text-slate-700 capitalize">{titleLabel}</p>
            <Button variant="ghost" size="icon" onClick={() => navigate(1)} className="rounded-xl h-8 w-8">
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        )}

        {/* Content */}
        {isLoading ? (
          <div className="py-12 text-center">
            <div className="w-6 h-6 border-2 border-teal-500 border-t-transparent rounded-full animate-spin mx-auto" />
          </div>
        ) : (
          <>
            {viewMode === "day"   && <DayView   currentDate={currentDate} citas={citas} onEdit={setCitaEditando} />}
            {viewMode === "week"  && <WeekView  currentDate={currentDate} citas={citas} onEdit={setCitaEditando} />}
            {viewMode === "month" && <MonthView currentDate={currentDate} citas={citas} onEdit={setCitaEditando} />}
            {viewMode === "year"  && <YearView  currentDate={currentDate} citas={citas} onEdit={setCitaEditando} />}
            {viewMode === "list"  && <ListView  citas={citas} onEdit={setCitaEditando} />}
          </>
        )}
      </div>

      <EditCitaForm
        cita={citaEditando}
        open={!!citaEditando}
        onClose={() => {
          setCitaEditando(null);
          queryClient.invalidateQueries({ queryKey: ["citas-patient", patientId] });
        }}
      />
    </motion.div>
  );
}