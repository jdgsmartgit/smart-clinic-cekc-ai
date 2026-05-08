import { useState, useEffect, useRef, useCallback } from "react";
import { Plus, ChevronLeft, ChevronRight, User, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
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
function DropCell({ dateStr, hora, onDrop, children, className, style }) {
  const [over, setOver] = useState(false);
  return (
    <div
      className={`${className} ${over ? "ring-1 ring-inset ring-slate-400" : ""} transition-colors`}
      style={style}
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

// Paleta suave y sutil para profesionales
const PROF_COLORS = [
  { dot: "#a3c4bc", headerBg: "#f0f7f5", headerText: "#3d6e65", laneBg: "#f7fbfa", cardBg: "#e8f4f1", cardBorder: "#bdddd6", cardText: "#2e5e57" },
  { dot: "#b5a8d4", headerBg: "#f4f2f9", headerText: "#5a4e82", laneBg: "#f9f8fc", cardBg: "#ede9f6", cardBorder: "#c9bfe8", cardText: "#3f3561" },
  { dot: "#e0a8a8", headerBg: "#fdf3f3", headerText: "#8a4a4a", laneBg: "#fef8f8", cardBg: "#f9e8e8", cardBorder: "#e8c0c0", cardText: "#6b3535" },
  { dot: "#d4bf9a", headerBg: "#fdf8ef", headerText: "#7a6030", laneBg: "#fefcf7", cardBg: "#f6ecd8", cardBorder: "#e0ceaa", cardText: "#5c4820" },
  { dot: "#a8c4e0", headerBg: "#f0f5fb", headerText: "#3a5c7a", laneBg: "#f7fafd", cardBg: "#ddedf7", cardBorder: "#b8d3e8", cardText: "#2b4a60" },
  { dot: "#aad4b8", headerBg: "#f0f8f3", headerText: "#3a6b4e", laneBg: "#f7fbf8", cardBg: "#d8f0e2", cardBorder: "#aadac0", cardText: "#285438" },
  { dot: "#d4a8c8", headerBg: "#faf2f7", headerText: "#7a4068", laneBg: "#fdf8fb", cardBg: "#f6e0ef", cardBorder: "#e0bcd5", cardText: "#602e52" },
  { dot: "#b8c8d8", headerBg: "#f2f5f8", headerText: "#4a5e70", laneBg: "#f8fafc", cardBg: "#dde8f2", cardBorder: "#b8cede", cardText: "#354858" },
];

// Altura por hora en la vista día (px)
const ROW_HEIGHT = 64;
const MIN_DURATION = 15;

function snapToSlot(minutes) {
  return Math.max(MIN_DURATION, Math.round(minutes / 15) * 15);
}

// ── Tarjeta de cita redimensionable ───────────────────────────────────────
function ResizableCitaCard({ cita, col, onEdit, onResizeEnd }) {
  const [resizingHeight, setResizingHeight] = useState(null);
  const resizeRef = useRef(null);

  const duracion = parseInt(cita.duracion) || 30;
  const displayHeight = resizingHeight !== null ? resizingHeight : (duracion / 60) * ROW_HEIGHT;

  const handleResizeMouseDown = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    const startY = e.clientY;
    const startDur = duracion;

    const onMove = (ev) => {
      const deltaY = ev.clientY - startY;
      const deltaMins = (deltaY / ROW_HEIGHT) * 60;
      const newDur = snapToSlot(startDur + deltaMins);
      setResizingHeight((newDur / 60) * ROW_HEIGHT);
    };

    const onUp = (ev) => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      const deltaY = ev.clientY - startY;
      const deltaMins = (deltaY / ROW_HEIGHT) * 60;
      const newDur = snapToSlot(startDur + deltaMins);
      setResizingHeight(null);
      if (newDur !== startDur) onResizeEnd(cita.id, newDur);
    };

    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  }, [cita.id, duracion, onResizeEnd]);

  const isResizing = resizingHeight !== null;
  const isShort = displayHeight < 40;

  return (
    <div
      ref={resizeRef}
      style={{
        backgroundColor: col.cardBg,
        borderColor: col.cardBorder,
        color: col.cardText,
        height: `${Math.max(displayHeight, 24)}px`,
        position: "relative",
        userSelect: isResizing ? "none" : "auto",
        cursor: isResizing ? "ns-resize" : "grab",
      }}
      className={`rounded-lg px-2 py-1 text-xs border select-none overflow-hidden transition-shadow ${isResizing ? "shadow-lg ring-2 ring-teal-400/50" : "hover:brightness-95"}`}
      draggable={!isResizing}
      onDragStart={e => { if (isResizing) { e.preventDefault(); return; } e.dataTransfer.setData("citaId", cita.id); e.dataTransfer.effectAllowed = "move"; }}
      onClick={e => { if (!isResizing) { e.stopPropagation(); onEdit(cita); } }}
    >
      {isShort ? (
        <div className="font-semibold truncate leading-none text-[10px]">{cita.hora} · {cita.paciente_nombre}</div>
      ) : (
        <>
          <div className="font-semibold truncate leading-tight">{cita.hora} · {cita.paciente_nombre}</div>
          <div className="truncate opacity-75 leading-tight">{cita.servicio}{cita.numero_sesion ? ` · S${cita.numero_sesion}` : ""}</div>
          {displayHeight >= 52 && (
            <div className="opacity-60 leading-tight">
              {isResizing ? `${snapToSlot((resizingHeight / ROW_HEIGHT) * 60)} min` : `${duracion} min · ${cita.estado}`}
            </div>
          )}
        </>
      )}
      {/* Handle de resize */}
      <div
        onMouseDown={handleResizeMouseDown}
        onClick={e => e.stopPropagation()}
        title="Arrastrar para cambiar duración"
        className="absolute bottom-0 left-0 right-0 h-3 flex items-center justify-center cursor-ns-resize group"
      >
        <div className="w-8 h-1 rounded-full bg-current opacity-20 group-hover:opacity-50 transition-opacity" />
      </div>
    </div>
  );
}

// ── Vista Día ──────────────────────────────────────────────────────────────
function VistaDia({ base, citas, onEdit, onDrop, profesionalesVisibles, allProfesionales, onResizeCita }) {
  const ds = toDateStr(base);
  const dayCitas = citas.filter(c => c.fecha === ds);

  // Profesionales a mostrar: las seleccionadas (con su índice global para color consistente)
  const columnas = profesionalesVisibles.length > 0 ? profesionalesVisibles : allProfesionales.slice(0, 1);

  return (
    <div className="flex flex-col h-full">
      {/* Contenedor con scroll solo vertical */}
      <div className="overflow-x-auto overflow-y-auto flex-1">
        <div style={{ minWidth: `${64 + columnas.length * 200}px` }}>
          {/* Encabezado sticky — nombre de profesionales */}
          <div className="flex sticky top-0 z-20 border-b border-slate-200 shadow-sm">
            <div className="w-16 shrink-0 bg-white border-r border-slate-100" />
            {columnas.map(({ nombre, idx }) => {
              const col = PROF_COLORS[idx % PROF_COLORS.length];
              return (
                <div
                  key={nombre}
                  style={{ backgroundColor: col.headerBg, color: col.headerText }}
                  className="flex-1 min-w-[200px] flex items-center justify-center gap-2 py-3 px-3 border-r border-slate-100"
                >
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: col.dot }} />
                  <span className="font-semibold text-sm truncate">
                    {nombre === "__sin_asignar__" ? "Sin asignar" : nombre}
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
              <div key={h} className={`flex border-b border-slate-100 min-h-[64px] ${isNow ? "bg-amber-50/40" : ""}`}>
                <div className={`w-16 shrink-0 text-xs pt-2.5 px-3 border-r border-slate-100 ${isNow ? "text-amber-600 font-semibold" : "text-slate-400"}`}>
                  {horaStr}
                </div>
                {columnas.map(({ nombre, idx }) => {
                  const col = PROF_COLORS[idx % PROF_COLORS.length];
                  const slotCitas = dayCitas.filter(c =>
                    c.hora?.startsWith(String(h).padStart(2,"0")) &&
                    (c.profesional || "__sin_asignar__") === nombre
                  );
                  return (
                    <DropCell
                      key={nombre}
                      dateStr={ds}
                      hora={horaStr}
                      onDrop={onDrop}
                      className="flex-1 min-w-[200px] p-1.5 border-r border-slate-100 space-y-1"
                      style={{ backgroundColor: col.laneBg }}
                    >
                      {slotCitas.map(c => (
                        <ResizableCitaCard
                          key={c.id}
                          cita={c}
                          col={col}
                          onEdit={onEdit}
                          onResizeEnd={onResizeCita}
                        />
                      ))}
                    </DropCell>
                  );
                })}
              </div>
            );
          })}
        </div>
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
  // Para vista día: set de nombres de profesionales seleccionadas (null = todas)
  const [profSeleccionadas, setProfSeleccionadas] = useState(null);
  const [showProfPicker, setShowProfPicker] = useState(false);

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

  const resizeMutation = useMutation({
    mutationFn: ({ id, duracion }) => base44.entities.Cita.update(id, { duracion: String(duracion) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["citas"] }); toast.success("Duración actualizada"); }
  });

  const handleResizeCita = useCallback((id, duracion) => {
    resizeMutation.mutate({ id, duracion });
  }, [resizeMutation]);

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
      if (e.altKey && e.key === "n") { e.preventDefault(); setShowNueva(true); }
      if (e.key === "Escape") setShowProfPicker(false);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  useEffect(() => {
    if (!showProfPicker) return;
    const handler = (e) => {
      if (!e.target.closest("[data-prof-picker]")) setShowProfPicker(false);
    };
    // pequeño delay para no cerrar inmediatamente al abrir
    const t = setTimeout(() => document.addEventListener("mousedown", handler), 100);
    return () => { clearTimeout(t); document.removeEventListener("mousedown", handler); };
  }, [showProfPicker]);

  // Lista de todas las profesionales con índice estable para color
  const todasProfesionales = empleados.map((e, idx) => ({
    nombre: `${e.nombre} ${e.apellido}`,
    idx
  }));

  // Profesionales visibles en vista día
  const profVisibles = profSeleccionadas === null
    ? todasProfesionales
    : todasProfesionales.filter(p => profSeleccionadas.has(p.nombre));

  const toggleProf = (nombre) => {
    setProfSeleccionadas(prev => {
      const next = new Set(prev === null ? todasProfesionales.map(p => p.nombre) : prev);
      if (next.has(nombre)) { next.delete(nombre); } else { next.add(nombre); }
      return next;
    });
  };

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
        {/* Toolbar — sticky */}
        <div className="sticky top-0 z-30 bg-white border-b border-slate-100 shadow-sm">
          <div className="flex flex-wrap items-center gap-3 px-5 py-3">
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

            {/* Filtro profesional (vistas mes/semana) */}
            {view !== "dia" && (
              <Select value={filtroProfesional} onValueChange={setFiltroProfesional}>
                <SelectTrigger className="w-44 h-8 text-xs rounded-xl border-slate-200"><SelectValue placeholder="Profesional" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todas las profesionales</SelectItem>
                  {empleados.map(e => (
                    <SelectItem key={e.id} value={`${e.nombre} ${e.apellido}`}>{e.nombre} {e.apellido}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            {/* Selector multi-profesional (solo vista día) */}
            {view === "dia" && (
              <div className="relative" data-prof-picker>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowProfPicker(v => !v)}
                  className="rounded-xl text-xs h-8 gap-1.5"
                >
                  <span className="flex gap-1 items-center">
                    {profSeleccionadas === null || profSeleccionadas.size === todasProfesionales.length
                      ? "Todas las profesionales"
                      : `${profSeleccionadas.size} profesional${profSeleccionadas.size !== 1 ? "es" : ""}`}
                  </span>
                  <ChevronRight className={`w-3 h-3 transition-transform ${showProfPicker ? "rotate-90" : ""}`} />
                </Button>
                {showProfPicker && (
                  <div data-prof-picker className="absolute right-0 top-full mt-1 z-50 bg-white border border-slate-200 rounded-xl shadow-lg p-2 min-w-[220px]">
                    <button
                      className="w-full text-left px-3 py-1.5 text-xs text-slate-500 hover:bg-slate-50 rounded-lg mb-1"
                      onClick={() => { setProfSeleccionadas(null); setShowProfPicker(false); }}
                    >
                      Seleccionar todas
                    </button>
                    <div className="border-t border-slate-100 pt-1 space-y-0.5">
                      {todasProfesionales.map(({ nombre, idx }) => {
                        const col = PROF_COLORS[idx % PROF_COLORS.length];
                        const checked = profSeleccionadas === null || profSeleccionadas.has(nombre);
                        return (
                          <label key={nombre} className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg cursor-pointer hover:bg-slate-50 select-none">
                            <Checkbox
                              checked={checked}
                              onCheckedChange={() => toggleProf(nombre)}
                              className="w-4 h-4"
                            />
                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: col.dot }} />
                            <span className="text-xs text-slate-700 truncate">{nombre}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Calendar View */}
        <div className="overflow-auto max-h-[620px]">
          {view === "mes" && <VistaMes base={currentDate} citas={citasFiltradas} onEdit={setEditCita} onDrop={handleDrop} />}
          {view === "semana" && <VistaSemana base={currentDate} citas={citasFiltradas} onEdit={setEditCita} onDrop={handleDrop} />}
          {view === "dia" && (
            <VistaDia
              base={currentDate}
              citas={citas}
              onEdit={setEditCita}
              onDrop={handleDrop}
              profesionalesVisibles={profVisibles}
              allProfesionales={todasProfesionales}
              onResizeCita={handleResizeCita}
            />
          )}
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