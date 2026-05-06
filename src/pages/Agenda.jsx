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

// Colores para profesionales (bg header, bg cita, border, text)
const PROF_COLORS = [
  { header: "bg-teal-500",   lane: "bg-teal-50/30",   card: "bg-teal-100 border-teal-300 text-teal-800",   dot: "bg-teal-500" },
  { header: "bg-violet-500", lane: "bg-violet-50/30", card: "bg-violet-100 border-violet-300 text-violet-800", dot: "bg-violet-500" },
  { header: "bg-rose-500",   lane: "bg-rose-50/30",   card: "bg-rose-100 border-rose-300 text-rose-800",   dot: "bg-rose-500" },
  { header: "bg-amber-500",  lane: "bg-amber-50/30",  card: "bg-amber-100 border-amber-300 text-amber-800",  dot: "bg-amber-500" },
  { header: "bg-blue-500",   lane: "bg-blue-50/30",   card: "bg-blue-100 border-blue-300 text-blue-800",   dot: "bg-blue-500" },
  { header: "bg-emerald-500",lane: "bg-emerald-50/30",card: "bg-emerald-100 border-emerald-300 text-emerald-800",dot: "bg-emerald-500" },
  { header: "bg-pink-500",   lane: "bg-pink-50/30",   card: "bg-pink-100 border-pink-300 text-pink-800",   dot: "bg-pink-500" },
  { header: "bg-indigo-500", lane: "bg-indigo-50/30", card: "bg-indigo-100 border-indigo-300 text-indigo-800", dot: "bg-indigo-500" },
];

function getProfColor(idx) { return PROF_COLORS[idx % PROF_COLORS.length]; }

const LANE_W = 120; // ancho fijo por carril de profesional (px)
const ROW_H = 64;   // altura fija de cada franja horaria (px)

// Borde separador sutil entre carriles — usa el color del header pero muy opaco
const LANE_BORDERS = [
  "border-r-2 border-teal-200",
  "border-r-2 border-violet-200",
  "border-r-2 border-rose-200",
  "border-r-2 border-amber-200",
  "border-r-2 border-blue-200",
  "border-r-2 border-emerald-200",
  "border-r-2 border-pink-200",
  "border-r-2 border-indigo-200",
];

// ── Vista Semana ───────────────────────────────────────────────────────────
function VistaSemana({ base, citas, onEdit, onDrop, empleados }) {
  const week = getWeekDates(base);
  const today = toDateStr(new Date());

  const profNames = empleados.length > 0
    ? empleados.map(e => `${e.nombre} ${e.apellido}`)
    : [...new Set(citas.map(c => c.profesional).filter(Boolean))];
  const profList = profNames.length > 0 ? profNames : ["Sin asignar"];

  const totalW = 64 + week.length * profList.length * LANE_W;

  return (
    <div className="overflow-x-auto">
      <div style={{ minWidth: `${Math.max(700, totalW)}px` }}>
        {/* ── Sticky header ─────────────────────────────────────────────── */}
        <div className="sticky top-0 z-20 bg-white shadow-sm">
          {/* Fila: días */}
          <div className="flex border-b border-slate-200">
            <div className="shrink-0 border-r border-slate-200 bg-white" style={{ width: 64 }} />
            {week.map((d, di) => {
              const ds = toDateStr(d);
              const isToday = ds === today;
              return (
                <div key={di}
                  className={`text-center py-2 border-r border-slate-200 ${isToday ? "bg-teal-50" : "bg-white"}`}
                  style={{ width: profList.length * LANE_W }}>
                  <div className="text-xs text-slate-500">{DAYS[d.getDay()]}</div>
                  <div className={`text-base font-bold ${isToday ? "text-teal-600" : "text-slate-800"}`}>{d.getDate()}</div>
                </div>
              );
            })}
          </div>
          {/* Fila: profesionales */}
          <div className="flex border-b border-slate-200">
            <div className="shrink-0 border-r border-slate-200 bg-white" style={{ width: 64 }} />
            {week.map((d, di) => {
              const ds = toDateStr(d);
              const isToday = ds === today;
              return profList.map((prof, pi) => {
                const color = getProfColor(pi);
                const borderClass = LANE_BORDERS[pi % LANE_BORDERS.length];
                return (
                  <div key={`${di}-${pi}`}
                    className={`flex items-center justify-center py-1.5 px-1 ${borderClass} ${isToday ? "bg-teal-50/30" : "bg-white"}`}
                    style={{ width: LANE_W, minWidth: LANE_W }}>
                    <div className={`w-full rounded-md px-1 py-0.5 text-center ${color.header} text-white text-xs font-semibold truncate`} title={prof}>
                      {prof.split(" ")[0]}
                    </div>
                  </div>
                );
              });
            })}
          </div>
        </div>

        {/* ── Filas de horas ────────────────────────────────────────────── */}
        {HOURS.map(h => (
          <div key={h} className="flex border-b border-slate-100" style={{ height: ROW_H }}>
            {/* Columna hora */}
            <div className="shrink-0 text-right pr-2 text-xs text-slate-400 border-r border-slate-200 flex items-start pt-1.5" style={{ width: 64 }}>
              {h}:00
            </div>
            {/* Carriles */}
            {week.map((d, di) => {
              const ds = toDateStr(d);
              const horaStr = `${String(h).padStart(2,"0")}:00`;
              return profList.map((prof, pi) => {
                const color = getProfColor(pi);
                const borderClass = LANE_BORDERS[pi % LANE_BORDERS.length];
                const slotCitas = citas.filter(c =>
                  c.fecha === ds &&
                  c.hora?.startsWith(String(h).padStart(2,"0")) &&
                  (prof === "Sin asignar" ? !c.profesional : c.profesional === prof)
                );
                return (
                  <DropCell
                    key={`${h}-${di}-${pi}`}
                    dateStr={ds} hora={horaStr} onDrop={onDrop}
                    className={`relative overflow-hidden p-0.5 ${borderClass} ${color.lane}`}
                    style={{ width: LANE_W, minWidth: LANE_W, height: ROW_H }}>
                    {slotCitas.length > 0 && (
                      <div
                        onClick={(e) => { e.stopPropagation(); onEdit(slotCitas[0]); }}
                        draggable
                        onDragStart={e => { e.dataTransfer.setData("citaId", slotCitas[0].id); }}
                        className={`absolute inset-0.5 rounded-md border cursor-pointer overflow-hidden ${color.card} hover:brightness-95 transition-all`}
                      >
                        <div className="p-1 h-full flex flex-col justify-start overflow-hidden">
                          <div className="font-semibold text-xs truncate leading-tight">{slotCitas[0].hora} {slotCitas[0].paciente_nombre}</div>
                          <div className="text-xs opacity-75 truncate leading-tight">{slotCitas[0].servicio}</div>
                          {slotCitas.length > 1 && (
                            <div className="text-[10px] opacity-60 mt-auto">+{slotCitas.length - 1} más</div>
                          )}
                        </div>
                      </div>
                    )}
                  </DropCell>
                );
              });
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

const DAY_LANE_W = 180; // carril más ancho en vista día

// ── Vista Día ──────────────────────────────────────────────────────────────
function VistaDia({ base, citas, onEdit, onDrop, empleados }) {
  const ds = toDateStr(base);
  const dayCitas = citas.filter(c => c.fecha === ds);

  const profNames = empleados.length > 0
    ? empleados.map(e => `${e.nombre} ${e.apellido}`)
    : [...new Set(citas.map(c => c.profesional).filter(Boolean))];
  const profList = profNames.length > 0 ? profNames : ["Sin asignar"];

  return (
    <div className="overflow-x-auto">
      <div style={{ minWidth: `${Math.max(400, 64 + profList.length * DAY_LANE_W)}px` }}>
        {/* ── Sticky header ─────────────────────────────────────────────── */}
        <div className="sticky top-0 z-20 bg-white shadow-sm">
          {/* Fila fecha */}
          <div className="flex border-b border-slate-200">
            <div className="shrink-0 border-r border-slate-200 bg-white" style={{ width: 64 }} />
            <div className="flex-1 text-center py-2 bg-teal-50">
              <span className="font-bold text-teal-700">{DAYS[base.getDay()]} {base.getDate()} de {MONTHS[base.getMonth()]} {base.getFullYear()}</span>
              <span className="ml-2 text-sm text-teal-500">{dayCitas.length} cita(s)</span>
            </div>
          </div>
          {/* Fila profesionales */}
          <div className="flex border-b border-slate-200">
            <div className="shrink-0 border-r border-slate-200 bg-white" style={{ width: 64 }} />
            {profList.map((prof, pi) => {
              const color = getProfColor(pi);
              const borderClass = LANE_BORDERS[pi % LANE_BORDERS.length];
              return (
                <div key={pi}
                  className={`flex items-center justify-center py-1.5 px-2 ${borderClass} bg-white`}
                  style={{ width: DAY_LANE_W, minWidth: DAY_LANE_W }}>
                  <div className={`w-full rounded-md px-2 py-1 text-center ${color.header} text-white text-xs font-semibold truncate`} title={prof}>
                    {prof}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── Filas de horas ────────────────────────────────────────────── */}
        {HOURS.map(h => {
          const horaStr = `${String(h).padStart(2,"0")}:00`;
          return (
            <div key={h} className="flex border-b border-slate-100" style={{ height: ROW_H }}>
              <div className="shrink-0 text-right pr-2 text-xs text-slate-400 border-r border-slate-200 flex items-start pt-1.5" style={{ width: 64 }}>
                {h}:00
              </div>
              {profList.map((prof, pi) => {
                const color = getProfColor(pi);
                const borderClass = LANE_BORDERS[pi % LANE_BORDERS.length];
                const slotCitas = dayCitas.filter(c =>
                  c.hora?.startsWith(String(h).padStart(2,"0")) &&
                  (prof === "Sin asignar" ? !c.profesional : c.profesional === prof)
                );
                return (
                  <DropCell
                    key={pi} dateStr={ds} hora={horaStr} onDrop={onDrop}
                    className={`relative overflow-hidden ${borderClass} ${color.lane}`}
                    style={{ width: DAY_LANE_W, minWidth: DAY_LANE_W, height: ROW_H }}>
                    {slotCitas.length > 0 && (
                      <div
                        onClick={(e) => { e.stopPropagation(); onEdit(slotCitas[0]); }}
                        draggable
                        onDragStart={e => { e.dataTransfer.setData("citaId", slotCitas[0].id); }}
                        className={`absolute inset-0.5 rounded-lg border cursor-pointer overflow-hidden ${color.card} hover:brightness-95 transition-all`}
                      >
                        <div className="p-2 h-full flex flex-col justify-start overflow-hidden">
                          <div className="font-semibold text-xs truncate leading-tight">{slotCitas[0].hora} · {slotCitas[0].paciente_nombre}</div>
                          <div className="text-xs opacity-75 truncate leading-tight">{slotCitas[0].servicio}{slotCitas[0].numero_sesion ? ` · S${slotCitas[0].numero_sesion}` : ""}</div>
                          {slotCitas[0].duracion && <div className="text-xs opacity-60 truncate">{slotCitas[0].duracion} min · {slotCitas[0].estado}</div>}
                          {slotCitas.length > 1 && <div className="text-[10px] opacity-60 mt-auto">+{slotCitas.length - 1} más</div>}
                        </div>
                      </div>
                    )}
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
          {view === "semana" && <VistaSemana base={currentDate} citas={citasFiltradas} onEdit={setEditCita} onDrop={handleDrop} empleados={empleados} />}
          {view === "dia" && <VistaDia base={currentDate} citas={citasFiltradas} onEdit={setEditCita} onDrop={handleDrop} empleados={empleados} />}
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