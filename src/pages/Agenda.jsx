import { useState, useEffect } from "react";
import { Plus, ChevronLeft, ChevronRight, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";
import NuevaCitaForm from "../components/agenda/NuevaCitaForm";
import EditCitaForm from "../components/agenda/EditCitaForm";

const DAYS = ["Dom","Lun","Mar","Mié","Jue","Vie","Sáb"];
const MONTHS = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
const HOURS = Array.from({ length: 12 }, (_, i) => i + 8); // 8am–7pm

const STATUS_COLORS = {
  Confirmada: "bg-green-100 text-green-700 border-green-200",
  Pendiente: "bg-yellow-100 text-yellow-700 border-yellow-200",
  Cancelada: "bg-red-100 text-red-700 border-red-200",
  Completada: "bg-blue-100 text-blue-700 border-blue-200",
};

function toDateStr(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getWeekDates(base) {
  const d = new Date(base);
  d.setDate(d.getDate() - d.getDay());
  return Array.from({ length: 7 }, (_, i) => { const dd = new Date(d); dd.setDate(d.getDate() + i); return dd; });
}

function getMonthDates(base) {
  const year = base.getFullYear(), month = base.getMonth();
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  const startOffset = first.getDay();
  const dates = [];
  for (let i = 0; i < startOffset; i++) {
    const d = new Date(first); d.setDate(d.getDate() - (startOffset - i)); dates.push({ date: d, outside: true });
  }
  for (let i = 1; i <= last.getDate(); i++) dates.push({ date: new Date(year, month, i), outside: false });
  while (dates.length % 7 !== 0) {
    const d = new Date(dates[dates.length-1].date); d.setDate(d.getDate()+1); dates.push({ date: d, outside: true });
  }
  return dates;
}

// ── Cita Card (draggable) ──────────────────────────────────────────────────
function CitaCard({ cita, onEdit, compact }) {
  const handleDragStart = (e) => {
    e.dataTransfer.setData("citaId", cita.id);
    e.dataTransfer.effectAllowed = "move";
  };
  return (
    <div
      draggable
      onDragStart={handleDragStart}
      onClick={(e) => { e.stopPropagation(); onEdit(cita); }}
      className={`rounded-lg px-2 py-1 text-xs border cursor-grab active:cursor-grabbing select-none ${STATUS_COLORS[cita.estado] || "bg-slate-100 text-slate-700 border-slate-200"}`}
    >
      <div className="font-semibold truncate">{cita.hora && !compact ? `${cita.hora} ` : ""}{cita.paciente_nombre}</div>
      {!compact && <div className="truncate opacity-75">{cita.servicio}{cita.numero_sesion ? ` · S${cita.numero_sesion}` : ""}</div>}
      {!compact && cita.profesional && <div className="truncate opacity-60">{cita.profesional}</div>}
    </div>
  );
}

// ── Drop Cell ─────────────────────────────────────────────────────────────
function DropCell({ dateStr, hora, onDrop, children, className }) {
  const [over, setOver] = useState(false);
  return (
    <div
      className={`${className} ${over ? "bg-teal-50 ring-1 ring-teal-300" : ""} transition-colors`}
      onDragOver={e => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={e => { e.preventDefault(); setOver(false); const id = e.dataTransfer.getData("citaId"); if (id) onDrop(id, dateStr, hora); }}
    >
      {children}
    </div>
  );
}

// ── Vista Mes ──────────────────────────────────────────────────────────────
function VistaMes({ base, citas, onEdit, onDrop }) {
  const dates = getMonthDates(base);
  const today = toDateStr(new Date());
  return (
    <div>
      <div className="grid grid-cols-7 border-b border-slate-100 sticky top-0 z-10 bg-white">
        {DAYS.map(d => <div key={d} className="text-center py-2 text-xs font-semibold text-slate-500">{d}</div>)}
      </div>
      <div className="grid grid-cols-7">
        {dates.map(({ date, outside }, i) => {
          const ds = toDateStr(date);
          const dayCitas = citas.filter(c => c.fecha === ds);
          const isToday = ds === today;
          return (
            <DropCell key={i} dateStr={ds} hora={null} onDrop={onDrop}
              className={`min-h-[90px] p-1 border-r border-b border-slate-50 ${outside ? "bg-slate-50/50" : ""} ${isToday ? "bg-teal-50/40" : ""}`}>
              <div className={`text-xs font-bold mb-1 w-6 h-6 flex items-center justify-center rounded-full ${isToday ? "bg-teal-500 text-white" : outside ? "text-slate-300" : "text-slate-600"}`}>
                {date.getDate()}
              </div>
              <div className="space-y-0.5">
                {dayCitas.slice(0,3).map(c => <CitaCard key={c.id} cita={c} onEdit={onEdit} compact />)}
                {dayCitas.length > 3 && <div className="text-xs text-slate-400 pl-1">+{dayCitas.length - 3} más</div>}
              </div>
            </DropCell>
          );
        })}
      </div>
    </div>
  );
}

// ── Vista Semana ───────────────────────────────────────────────────────────
function VistaSemana({ base, citas, onEdit, onDrop }) {
  const week = getWeekDates(base);
  const today = toDateStr(new Date());
  return (
    <div className="overflow-x-auto">
      <div className="grid grid-cols-8 min-w-[700px]">
        {/* Header */}
        <div className="border-b border-slate-100 sticky top-0 z-10 bg-white" />
        {week.map((d, i) => {
          const ds = toDateStr(d);
          const isToday = ds === today;
          return (
            <div key={i} className={`text-center py-3 border-b border-slate-100 sticky top-0 z-10 ${isToday ? "bg-teal-50" : "bg-white"}`}>
              <div className="text-xs text-slate-500">{DAYS[d.getDay()]}</div>
              <div className={`text-lg font-bold ${isToday ? "text-teal-600" : "text-slate-800"}`}>{d.getDate()}</div>
            </div>
          );
        })}
        {/* Hour rows */}
        {HOURS.map(h => (
          <>
            <div key={`h${h}`} className="text-right pr-2 py-2 text-xs text-slate-400 border-b border-slate-50">
              {h}:00
            </div>
            {week.map((d, di) => {
              const ds = toDateStr(d);
              const horaStr = `${String(h).padStart(2,"0")}:00`;
              const slotCitas = citas.filter(c => c.fecha === ds && c.hora?.startsWith(String(h).padStart(2,"0")));
              return (
                <DropCell key={`${h}-${di}`} dateStr={ds} hora={horaStr} onDrop={onDrop}
                  className="p-1 border-b border-r border-slate-50 min-h-[48px] space-y-0.5">
                  {slotCitas.map(c => <CitaCard key={c.id} cita={c} onEdit={onEdit} />)}
                </DropCell>
              );
            })}
          </>
        ))}
      </div>
    </div>
  );
}

// Colores para profesionales en vista día
const PROF_COLORS = [
  { bg: "bg-teal-500",   light: "bg-teal-50",   border: "border-teal-200",   text: "text-teal-700",   cardBg: "bg-teal-100",   cardBorder: "border-teal-300",   cardText: "text-teal-800"   },
  { bg: "bg-violet-500", light: "bg-violet-50",  border: "border-violet-200", text: "text-violet-700", cardBg: "bg-violet-100", cardBorder: "border-violet-300", cardText: "text-violet-800" },
  { bg: "bg-rose-500",   light: "bg-rose-50",    border: "border-rose-200",   text: "text-rose-700",   cardBg: "bg-rose-100",   cardBorder: "border-rose-300",   cardText: "text-rose-800"   },
  { bg: "bg-amber-500",  light: "bg-amber-50",   border: "border-amber-200",  text: "text-amber-700",  cardBg: "bg-amber-100",  cardBorder: "border-amber-300",  cardText: "text-amber-800"  },
  { bg: "bg-blue-500",   light: "bg-blue-50",    border: "border-blue-200",   text: "text-blue-700",   cardBg: "bg-blue-100",   cardBorder: "border-blue-300",   cardText: "text-blue-800"   },
  { bg: "bg-emerald-500",light: "bg-emerald-50", border: "border-emerald-200",text: "text-emerald-700",cardBg: "bg-emerald-100",cardBorder: "border-emerald-300",cardText: "text-emerald-800"},
  { bg: "bg-pink-500",   light: "bg-pink-50",    border: "border-pink-200",   text: "text-pink-700",   cardBg: "bg-pink-100",   cardBorder: "border-pink-300",   cardText: "text-pink-800"   },
  { bg: "bg-indigo-500", light: "bg-indigo-50",  border: "border-indigo-200", text: "text-indigo-700", cardBg: "bg-indigo-100", cardBorder: "border-indigo-300", cardText: "text-indigo-800" },
];

// ── Vista Día ──────────────────────────────────────────────────────────────
function VistaDia({ base, citas, onEdit, onDrop }) {
  const ds = toDateStr(base);
  const dayCitas = citas.filter(c => c.fecha === ds);

  // Obtener profesionales únicas con citas ese día + las sin profesional
  const profesionalesSet = [...new Set(dayCitas.map(c => c.profesional || "__sin_asignar__"))];
  const profesionales = profesionalesSet.length > 0 ? profesionalesSet : ["__sin_asignar__"];

  const colorFor = (idx) => PROF_COLORS[idx % PROF_COLORS.length];

  const TIME_COL_W = "w-16";

  return (
    <div className="overflow-x-auto">
      <div style={{ minWidth: `${64 + profesionales.length * 180}px` }}>
        {/* Encabezado fijo con carriles por profesional */}
        <div className="flex sticky top-0 z-20 bg-white border-b-2 border-slate-200 shadow-sm">
          {/* Espacio para la columna de horas */}
          <div className={`${TIME_COL_W} shrink-0 bg-white border-r border-slate-100`} />
          {profesionales.map((prof, idx) => {
            const col = colorFor(idx);
            return (
              <div
                key={prof}
                className={`flex-1 min-w-[180px] flex items-center justify-center gap-2 py-3 px-2 ${col.light} border-r border-slate-100`}
              >
                <span className={`w-2.5 h-2.5 rounded-full ${col.bg} shrink-0`} />
                <span className={`font-semibold text-sm truncate ${col.text}`}>
                  {prof === "__sin_asignar__" ? "Sin asignar" : prof}
                </span>
              </div>
            );
          })}
        </div>

        {/* Filas por hora */}
        {HOURS.map(h => {
          const horaStr = `${String(h).padStart(2,"0")}:00`;
          const isNow = new Date().getHours() === h && toDateStr(new Date()) === ds;
          return (
            <div key={h} className={`flex border-b border-slate-100 min-h-[60px] ${isNow ? "bg-teal-50/30" : ""}`}>
              <div className={`${TIME_COL_W} shrink-0 text-xs pt-2 px-3 border-r border-slate-100 ${isNow ? "text-teal-600 font-semibold" : "text-slate-400"}`}>
                {horaStr}
              </div>
              {profesionales.map((prof, idx) => {
                const col = colorFor(idx);
                const slotCitas = dayCitas.filter(c =>
                  c.hora?.startsWith(String(h).padStart(2,"0")) &&
                  (c.profesional || "__sin_asignar__") === prof
                );
                return (
                  <DropCell
                    key={prof}
                    dateStr={ds}
                    hora={horaStr}
                    onDrop={(id, d, hr) => onDrop(id, d, hr)}
                    className={`flex-1 min-w-[180px] p-1.5 border-r border-slate-100 space-y-1 ${col.light}/30`}
                  >
                    {slotCitas.map(c => (
                      <div
                        key={c.id}
                        draggable
                        onDragStart={e => { e.dataTransfer.setData("citaId", c.id); e.dataTransfer.effectAllowed = "move"; }}
                        onClick={e => { e.stopPropagation(); onEdit(c); }}
                        className={`rounded-lg px-2 py-1.5 text-xs border cursor-grab active:cursor-grabbing select-none ${col.cardBg} ${col.cardBorder} ${col.cardText}`}
                      >
                        <div className="font-semibold truncate">{c.hora} · {c.paciente_nombre}</div>
                        <div className="truncate opacity-75">{c.servicio}{c.numero_sesion ? ` · S${c.numero_sesion}` : ""}</div>
                        {c.duracion && <div className="opacity-60">{c.duracion} min</div>}
                      </div>
                    ))}
                  </DropCell>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── MAIN ────────────────────────────────────────────────────────────────────
export default function Agenda() {
  const queryClient = useQueryClient();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [view, setView] = useState("semana");
  const [showNueva, setShowNueva] = useState(false);
  const [editCita, setEditCita] = useState(null);
  const [filtroProfesional, setFiltroProfesional] = useState("todos");

  const { data: citas = [] } = useQuery({
    queryKey: ["citas"],
    queryFn: () => base44.entities.Cita.list("-fecha")
  });

  const { data: empleados = [] } = useQuery({
    queryKey: ["empleados"],
    queryFn: () => base44.entities.Empleado.filter({ estado: "Activo" })
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Cita.update(id, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["citas"] }); toast.success("Cita movida"); }
  });

  const citasFiltradas = filtroProfesional === "todos"
    ? citas
    : citas.filter(c => c.profesional === filtroProfesional);

  const handleDrop = (citaId, newFecha, newHora) => {
    const updates = { fecha: newFecha };
    if (newHora) updates.hora = newHora;
    updateMutation.mutate({ id: citaId, data: updates });
  };

  // Navigation
  const navigate = (dir) => {
    const d = new Date(currentDate);
    if (view === "mes") d.setMonth(d.getMonth() + dir);
    else if (view === "semana") d.setDate(d.getDate() + dir * 7);
    else d.setDate(d.getDate() + dir);
    setCurrentDate(d);
  };

  const titleLabel = () => {
    if (view === "mes") return `${MONTHS[currentDate.getMonth()]} ${currentDate.getFullYear()}`;
    if (view === "semana") {
      const w = getWeekDates(currentDate);
      return `${w[0].getDate()} ${MONTHS[w[0].getMonth()]} — ${w[6].getDate()} ${MONTHS[w[6].getMonth()]} ${w[6].getFullYear()}`;
    }
    return `${DAYS[currentDate.getDay()]} ${currentDate.getDate()} de ${MONTHS[currentDate.getMonth()]} ${currentDate.getFullYear()}`;
  };

  useEffect(() => {
    const handler = (e) => {
      if (e.altKey && e.key === "n") {
        e.preventDefault();
        setShowNueva(true);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const todayCitas = citas.filter(c => c.fecha === toDateStr(new Date()));

  return (
    <div className="p-4 md:p-6 lg:p-8 max-w-7xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div><h1 className="text-2xl font-bold text-slate-800">Agenda</h1><p className="text-slate-500 text-sm mt-1">Gestión de citas y horarios</p></div>
        <Button onClick={() => setShowNueva(true)} className="bg-gradient-to-r from-teal-500 to-teal-600 text-white rounded-xl" title="Nueva Cita (Alt+N)"><Plus className="w-4 h-4 mr-2" /> Nueva Cita <span className="ml-1 text-xs opacity-60 hidden sm:inline">Alt+N</span></Button>
      </div>


      {/* Calendar Panel */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-3 px-5 py-4 border-b border-slate-100">
          {/* Nav */}
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" onClick={() => navigate(-1)} className="rounded-xl h-8 w-8"><ChevronLeft className="w-4 h-4" /></Button>
            <span className="font-semibold text-slate-700 text-sm min-w-[200px] text-center">{titleLabel()}</span>
            <Button variant="outline" size="icon" onClick={() => navigate(1)} className="rounded-xl h-8 w-8"><ChevronRight className="w-4 h-4" /></Button>
          </div>
          <Button variant="outline" size="sm" onClick={() => setCurrentDate(new Date())} className="rounded-xl text-xs">Hoy</Button>

          {/* View switcher */}
          <div className="flex items-center gap-1 ml-auto bg-slate-100 rounded-xl p-1">
            {["mes","semana","dia"].map(v => (
              <button key={v} onClick={() => setView(v)}
                className={`px-3 py-1.5 text-xs rounded-lg font-medium transition-colors ${view === v ? "bg-white shadow text-teal-700" : "text-slate-500 hover:text-slate-700"}`}>
                {v.charAt(0).toUpperCase() + v.slice(1)}
              </button>
            ))}
          </div>

          {/* Filtro profesional */}
          <Select value={filtroProfesional} onValueChange={setFiltroProfesional}>
            <SelectTrigger className="w-44 h-8 text-xs rounded-xl border-slate-200"><SelectValue placeholder="Profesional" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todas las profesionales</SelectItem>
              {empleados.map(e => (
                <SelectItem key={e.id} value={`${e.nombre} ${e.apellido}`}>{e.nombre} {e.apellido}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Calendar View */}
        <div className="overflow-auto max-h-[600px] relative">
          {view === "mes" && <VistaMes base={currentDate} citas={citasFiltradas} onEdit={setEditCita} onDrop={handleDrop} />}
          {view === "semana" && <VistaSemana base={currentDate} citas={citasFiltradas} onEdit={setEditCita} onDrop={handleDrop} />}
          {view === "dia" && <VistaDia base={currentDate} citas={citasFiltradas} onEdit={setEditCita} onDrop={handleDrop} />}
        </div>
      </div>

      {/* Citas de hoy */}
      {todayCitas.length > 0 && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
          <h3 className="font-semibold text-slate-800 mb-3">Citas de Hoy</h3>
          <div className="space-y-2">
            {todayCitas.sort((a,b) => (a.hora||"").localeCompare(b.hora||"")).map(c => (
              <div key={c.id} onClick={() => setEditCita(c)} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 cursor-pointer hover:bg-teal-50 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-teal-100 flex items-center justify-center"><User className="w-4 h-4 text-teal-600" /></div>
                  <div>
                    <p className="font-medium text-slate-800 text-sm">{c.paciente_nombre}</p>
                    <p className="text-xs text-slate-500">{c.servicio}{c.numero_sesion ? ` · Sesión #${c.numero_sesion}` : ""} · {c.hora} · {c.duracion} min{c.profesional ? ` · ${c.profesional}` : ""}</p>
                  </div>
                </div>
                <Badge className={`text-xs ${STATUS_COLORS[c.estado]}`}>{c.estado}</Badge>
              </div>
            ))}
          </div>
        </div>
      )}

      <NuevaCitaForm open={showNueva} onClose={() => { setShowNueva(false); queryClient.invalidateQueries({ queryKey: ["citas"] }); }} />
      <EditCitaForm cita={editCita} open={!!editCita} onClose={() => setEditCita(null)} />
    </div>
  );
}