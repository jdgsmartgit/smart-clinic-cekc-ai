import { useState, useEffect, useRef, useCallback } from "react";
import { Plus, ChevronLeft, ChevronRight, User, UsersRound, CalendarOff, PanelRightOpen, PanelRightClose } from "lucide-react";
import { useTenant } from "@/lib/TenantContext";
import { useRegional } from "@/lib/RegionalContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";
import NuevaCitaForm from "../components/agenda/NuevaCitaForm";
import EditCitaForm from "../components/agenda/EditCitaForm";
import BloqueosDisponibilidad from "../components/agenda/BloqueosDisponibilidad";

// Semana calendario: domingo es siempre el primer día (0 = domingo en JavaScript).
const DAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

const MESES_CORTOS_ES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

function formatDdMmmAa(d, config) {
  const day = String(d.getDate()).padStart(2, "0");
  let month = "";
  try {
    const raw = new Intl.DateTimeFormat(config?.idioma || "es-CO", {
      month: "short",
      timeZone: config?.zona_horaria || "America/Bogota"
    }).format(d);
    const cleaned = raw.replace(".", "").trim();
    month = cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : MESES_CORTOS_ES[d.getMonth()];
  } catch (_) {
    month = MESES_CORTOS_ES[d.getMonth()] || "";
  }
  const year = String(d.getFullYear()).slice(-2);
  return `${day} ${month} ${year}`;
}

// ── Selector de fecha compacto ────────────────────────────────────────────
function DateInput({ currentDate, onDateChange, label }) {
  const inputRef = useRef(null);
  const { config } = useRegional();

  const abrirCalendario = () => {
    const input = inputRef.current;
    if (!input) return;
    if (typeof input.showPicker === "function") input.showPicker();else
    input.click();
  };

  const fechaMovil = `${String(currentDate.getDate()).padStart(2, "0")}/${String(currentDate.getMonth() + 1).padStart(2, "0")}`;
  const fechaTabletPc = formatDdMmmAa(currentDate, config);

  return (
    <div className="relative">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={abrirCalendario}
        title={`Seleccionar fecha · ${label}`}
        aria-label={`Seleccionar fecha. Fecha actual: ${label}`}
        className="rounded-xl h-8 px-2 sm:px-3 text-xs font-semibold tabular-nums">
        <span className="sm:hidden">{fechaMovil}</span>
        <span className="hidden sm:inline">{fechaTabletPc}</span>
      </Button>
      <input
        ref={inputRef}
        type="date"
        value={toDateStr(currentDate)}
        onChange={(e) => {
          if (!e.target.value) return;
          const [year, month, day] = e.target.value.split("-").map(Number);
          onDateChange(new Date(year, month - 1, day));
        }}
        aria-label="Seleccionar fecha de agenda"
        tabIndex={-1}
        className="pointer-events-none absolute h-px w-px opacity-0" />
      
    </div>);

}
const MONTHS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const HOURS_WEEK = Array.from({ length: 12 }, (_, i) => i + 8); // 8am–7pm (vistas mes/semana)

const STATUS_COLORS = {
  Confirmada: "bg-green-100 text-green-700 border-green-200",
  Pendiente: "bg-yellow-100 text-yellow-700 border-yellow-200",
  Cancelada: "bg-red-100 text-red-700 border-red-200",
  Completada: "bg-blue-100 text-blue-700 border-blue-200"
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
  return Array.from({ length: 7 }, (_, i) => {const dd = new Date(d);dd.setDate(d.getDate() + i);return dd;});
}

function fechaBloqueo(value) {return String(value || "").slice(0, 10);}
function horaBloqueo(value) {return String(value || "").slice(11, 16);}
function bloqueosEnFecha(bloqueos, fecha) {
  return (bloqueos || []).filter((b) => b.estado === "ACTIVO" && fechaBloqueo(b.fecha_inicio) <= fecha && fechaBloqueo(b.fecha_fin) >= fecha);
}
const MOTIVO_BLOQUEO_LABEL = { PERMISO: "Permiso", INCAPACIDAD: "Incapacidad", VACACIONES: "Vacaciones", AUSENCIA: "Ausencia", CAPACITACION: "Capacitación", OTRO: "Bloqueo" };

function getMonthDates(base) {
  const year = base.getFullYear(),month = base.getMonth();
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  const startOffset = first.getDay();
  const dates = [];
  for (let i = 0; i < startOffset; i++) {
    const d = new Date(first);d.setDate(d.getDate() - (startOffset - i));dates.push({ date: d, outside: true });
  }
  for (let i = 1; i <= last.getDate(); i++) dates.push({ date: new Date(year, month, i), outside: false });
  while (dates.length % 7 !== 0) {
    const d = new Date(dates[dates.length - 1].date);d.setDate(d.getDate() + 1);dates.push({ date: d, outside: true });
  }
  return dates;
}

// ── Cita Card (vistas mes/semana) ─────────────────────────────────────────
function CitaCard({ cita, onEdit, compact }) {
  const handleDragStart = (e) => {
    e.dataTransfer.setData("citaId", cita.id);
    e.dataTransfer.effectAllowed = "move";
  };
  return (
    <div
      draggable
      onDragStart={handleDragStart}
      onClick={(e) => {e.stopPropagation();onEdit(cita);}}
      className={`rounded-lg px-2 py-1 text-xs border cursor-grab active:cursor-grabbing select-none ${STATUS_COLORS[cita.estado] || "bg-slate-100 text-slate-700 border-slate-200"}`}>
      
      <div className="font-semibold truncate">{cita.hora && !compact ? `${cita.hora} ` : ""}{cita.paciente_nombre}</div>
      {!compact && <div className="truncate opacity-75">{cita.servicio}{cita.numero_sesion ? ` · S${cita.numero_sesion}` : ""}</div>}
      {!compact && cita.profesional && <div className="truncate opacity-60">{cita.profesional}</div>}
    </div>);

}

// ── Drop Cell (vistas mes/semana) ─────────────────────────────────────────
function DropCell({ dateStr, hora, onDrop, children, className, style, disabled = false }) {
  const [over, setOver] = useState(false);
  return (
    <div
      className={`${className} ${over ? "ring-1 ring-inset ring-slate-400" : ""} transition-colors`}
      style={style}
      onDragOver={(e) => {if (disabled) return;e.preventDefault();setOver(true);}}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {e.preventDefault();setOver(false);if (disabled) return;const id = e.dataTransfer.getData("citaId");if (id) onDrop(id, dateStr, hora);}}>
      
      {children}
    </div>);

}

// ── Vista Mes ──────────────────────────────────────────────────────────────
function VistaMes({ base, citas, onEdit, onDrop, excepciones = [], bloqueos = [] }) {
  const dates = getMonthDates(base);
  const today = toDateStr(new Date());
  return (
    <div className="h-full flex flex-col">
      <div className="grid grid-cols-7 shrink-0 border-b border-slate-100 sticky top-0 z-10 bg-white">
        {DAYS.map((d) => <div key={d} className="text-center py-2 text-xs font-semibold text-slate-500">{d}</div>)}
      </div>
      <div className="grid grid-cols-7 flex-1 min-h-0" style={{ gridTemplateRows: `repeat(${dates.length / 7}, minmax(0, 1fr))` }}> 
        {dates.map(({ date, outside }, i) => {
          const ds = toDateStr(date);
          const dayCitas = citas.filter((c) => c.fecha === ds);
          const isToday = ds === today;
          const excepcion = excepciones.find((e) => e.fecha === ds);
          const bloqueosDia = bloqueosEnFecha(bloqueos, ds);
          const cerrado = excepcion?.tipo === "CERRADO";
          return (
            <DropCell key={i} dateStr={ds} hora={null} onDrop={onDrop} disabled={cerrado}
            className={`min-h-0 overflow-hidden p-1 border-r border-b border-slate-50 ${outside ? "bg-slate-50/50" : ""} ${isToday ? "bg-teal-50/40" : ""} ${cerrado ? "bg-rose-50/80 cursor-not-allowed" : excepcion ? "bg-amber-50/60" : ""}`}>
              <div className={`text-xs font-bold mb-1 w-6 h-6 flex items-center justify-center rounded-full ${isToday ? "bg-teal-500 text-white" : outside ? "text-slate-300" : "text-slate-600"}`}>
                {date.getDate()}
              </div>
              {excepcion && <div className={`text-[9px] font-bold mb-1 ${cerrado ? "text-rose-700" : "text-amber-700"}`}>{cerrado ? "CERRADO" : "HORARIO ESPECIAL"}</div>}
              {excepcion?.motivo && <div className="text-[9px] text-slate-500 truncate mb-1">{excepcion.motivo}</div>}
              {bloqueosDia.slice(0, 2).map((b) => <div key={b.id} title={`${b.colaborador_nombre} · ${MOTIVO_BLOQUEO_LABEL[b.motivo] || b.motivo}`} className="text-[9px] rounded px-1 py-0.5 mb-0.5 bg-orange-100 text-orange-800 truncate">◷ {b.colaborador_nombre.split(" ")[0]} · {MOTIVO_BLOQUEO_LABEL[b.motivo] || "Bloqueo"}</div>)}
              {bloqueosDia.length > 2 && <div className="text-[9px] text-orange-700">+{bloqueosDia.length - 2} bloqueos</div>}
              <div className="space-y-0.5">
                {dayCitas.slice(0, 3).map((c) => <CitaCard key={c.id} cita={c} onEdit={onEdit} compact />)}
                {dayCitas.length > 3 && <div className="text-xs text-slate-400 pl-1">+{dayCitas.length - 3} más</div>}
              </div>
            </DropCell>);

        })}
      </div>
    </div>);

}

// ── Vista Semana ───────────────────────────────────────────────────────────
function VistaSemana({ base, citas, onEdit, onDrop, excepciones = [], bloqueos = [] }) {
  const week = getWeekDates(base);
  const today = toDateStr(new Date());
  return (
    <div className="h-full overflow-x-auto lg:overflow-y-auto">
      <div className="grid min-w-[700px]" style={{ gridTemplateColumns: "40px repeat(7, minmax(0, 1fr))" }}>
        <div className="border-b border-slate-100 sticky top-0 z-10 bg-white" />
        {week.map((d, i) => {
          const ds = toDateStr(d);
          const isToday = ds === today;
          const excepcion = excepciones.find((e) => e.fecha === ds);
          const bloqueosDia = bloqueosEnFecha(bloqueos, ds);
          const cerrado = excepcion?.tipo === "CERRADO";
          return (
            <div key={i} className={`text-center border-b sticky top-0 bg-teal-50 z-10 border-slate-100 py-0 ${cerrado ? "bg-rose-100" : excepcion ? "bg-amber-50" : isToday ? "" : "bg-white"}`}>
              <div className="text-xs text-slate-500">{DAYS[d.getDay()]}</div>
              <div className={`text-lg font-bold ${isToday ? "text-teal-600" : "text-slate-800"}`}>{d.getDate()}</div>
              {excepcion && <div className={`text-[9px] font-bold ${cerrado ? "text-rose-700" : "text-amber-700"}`}>{cerrado ? "CERRADO" : "ESPECIAL"}</div>}
              {bloqueosDia.length > 0 && <div className="text-[9px] font-semibold text-orange-700">{bloqueosDia.length} bloqueo(s)</div>}
            </div>);

        })}
        {HOURS_WEEK.map((h) =>
        <>
            <div key={`h${h}`} className="text-right pr-1 py-1 text-[11px] text-slate-400 border-b border-slate-50">
              {h}:00
            </div>
            {week.map((d, di) => {
            const ds = toDateStr(d);
            const horaStr = `${String(h).padStart(2, "0")}:00`;
            const slotCitas = citas.filter((c) => c.fecha === ds && c.hora?.startsWith(String(h).padStart(2, "0")));
            return (
              <DropCell key={`${h}-${di}`} dateStr={ds} hora={horaStr} onDrop={onDrop} disabled={excepciones.some((e) => e.fecha === ds && e.tipo === "CERRADO")}
              className={`p-1 border-b border-r border-slate-50 min-h-[32px] space-y-0.5 ${excepciones.some((e) => e.fecha === ds && e.tipo === "CERRADO") ? "bg-rose-50/70 cursor-not-allowed" : excepciones.some((e) => e.fecha === ds) ? "bg-amber-50/40" : ""}`}>
                  {slotCitas.map((c) => <CitaCard key={c.id} cita={c} onEdit={onEdit} />)}
                </DropCell>);

          })}
          </>
        )}
      </div>
    </div>);

}

// ── Paleta de colores por profesional ────────────────────────────────────
const PROF_COLORS = [
{ dot: "#a3c4bc", headerBg: "#f0f7f5", headerText: "#3d6e65", laneBg: "#f7fbfa", cardBg: "#e8f4f1", cardBorder: "#bdddd6", cardText: "#2e5e57" },
{ dot: "#b5a8d4", headerBg: "#f4f2f9", headerText: "#5a4e82", laneBg: "#f9f8fc", cardBg: "#ede9f6", cardBorder: "#c9bfe8", cardText: "#3f3561" },
{ dot: "#e0a8a8", headerBg: "#fdf3f3", headerText: "#8a4a4a", laneBg: "#fef8f8", cardBg: "#f9e8e8", cardBorder: "#e8c0c0", cardText: "#6b3535" },
{ dot: "#d4bf9a", headerBg: "#fdf8ef", headerText: "#7a6030", laneBg: "#fefcf7", cardBg: "#f6ecd8", cardBorder: "#e0ceaa", cardText: "#5c4820" },
{ dot: "#a8c4e0", headerBg: "#f0f5fb", headerText: "#3a5c7a", laneBg: "#f7fafd", cardBg: "#ddedf7", cardBorder: "#b8d3e8", cardText: "#2b4a60" },
{ dot: "#aad4b8", headerBg: "#f0f8f3", headerText: "#3a6b4e", laneBg: "#f7fbf8", cardBg: "#d8f0e2", cardBorder: "#aadac0", cardText: "#285438" },
{ dot: "#d4a8c8", headerBg: "#faf2f7", headerText: "#7a4068", laneBg: "#fdf8fb", cardBg: "#f6e0ef", cardBorder: "#e0bcd5", cardText: "#602e52" },
{ dot: "#b8c8d8", headerBg: "#f2f5f8", headerText: "#4a5e70", laneBg: "#f8fafc", cardBg: "#dde8f2", cardBorder: "#b8cede", cardText: "#354858" }];


// ── Constantes del grid de tiempo (vista día) ────────────────────────────
const HOUR_PX = 36; // escala compacta para mostrar la jornada completa en escritorio
const DAY_START = 7; // primera hora (7am)
const DAY_END = 21; // última hora exclusive (9pm)
const TOTAL_HOURS = DAY_END - DAY_START;
const GRID_HEIGHT = TOTAL_HOURS * HOUR_PX;
const SNAP_MIN = 5; // snap en minutos

function parseHora(hora) {
  if (!hora) return DAY_START * 60;
  const [h, m] = hora.split(":").map(Number);
  return h * 60 + (m || 0);
}

function minsToTop(totalMins) {
  return (totalMins - DAY_START * 60) / 60 * HOUR_PX;
}

function snapMins(mins) {
  return Math.round(mins / SNAP_MIN) * SNAP_MIN;
}

function minsToHora(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

// ── Tarjeta de cita con posicionamiento absoluto, drag HTML5 y resize ────
function CitaDayCard({ cita, col, onEdit, onSave, gridRef, onDragStart, overlapCol = 0, overlapTotal = 1 }) {
  const duracion = Math.max(5, parseInt(cita.duracion) || 30);
  const startMins = parseHora(cita.hora);
  const topPx = minsToTop(startMins);
  const heightPx = Math.max(duracion / 60 * HOUR_PX, 16);

  const [resizeGhost, setResizeGhost] = useState(null); // solo para resize
  const [isDragging, setIsDragging] = useState(false);

  const displayH = resizeGhost?.height ?? heightPx;
  const displayDurMins = resizeGhost ?
  Math.max(5, snapMins(resizeGhost.height / HOUR_PX * 60)) :
  duracion;
  const isShort = displayH < 34;

  // ── DRAG HTML5 para mover la cita (cross-column o mismo-column) ───────
  const handleDragStart = useCallback((e) => {
    if (e.target.dataset.resizeHandle) {e.preventDefault();return;}
    e.dataTransfer.setData("citaDayId", cita.id);
    e.dataTransfer.effectAllowed = "move";
    // offset Y dentro de la tarjeta para posicionar correctamente al soltar
    const rect = e.currentTarget.getBoundingClientRect();
    const offsetY = e.clientY - rect.top;
    e.dataTransfer.setData("offsetY", String(offsetY));
    setIsDragging(true);
    if (onDragStart) onDragStart(cita.id);
  }, [cita.id, onDragStart]);

  const handleDragEnd = useCallback(() => {
    setIsDragging(false);
  }, []);

  // ── RESIZE para ajustar duración ──────────────────────────────────────
  const handleResizeMouseDown = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    const startY = e.clientY;
    const startDur = duracion;

    const onMove = (ev) => {
      const deltaY = ev.clientY - startY;
      const deltaMins = deltaY / HOUR_PX * 60;
      const newDur = Math.max(5, snapMins(startDur + deltaMins));
      const maxDur = DAY_END * 60 - startMins;
      setResizeGhost({ height: Math.max(Math.min(newDur, maxDur) / 60 * HOUR_PX, 16) });
    };

    const onUp = (ev) => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      const deltaY = ev.clientY - startY;
      const deltaMins = deltaY / HOUR_PX * 60;
      const newDur = Math.max(5, snapMins(startDur + deltaMins));
      setResizeGhost(null);
      if (newDur !== startDur) onSave(cita.id, { duracion: String(newDur) });
    };

    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  }, [cita.id, duracion, startMins, onSave]);

  return (
    <div
      draggable
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onClick={(e) => {e.stopPropagation();if (!isDragging) onEdit(cita);}}
      style={{
        position: "absolute",
        top: topPx + 1,
        left: `calc(${overlapCol / overlapTotal * 100}% + 4px)`,
        right: `calc(${(overlapTotal - overlapCol - 1) / overlapTotal * 100}% + 4px)`,
        height: Math.max(displayH - 2, 12),
        backgroundColor: col.cardBg,
        borderColor: col.cardBorder,
        color: col.cardText,
        zIndex: resizeGhost ? 30 : 10,
        cursor: "grab",
        userSelect: "none",
        opacity: isDragging ? 0.4 : 1,
        borderLeftWidth: 3,
        borderLeftStyle: "solid",
        borderRadius: 8,
        overflow: "hidden",
        borderTopWidth: 1,
        borderRightWidth: 1,
        borderBottomWidth: 1,
        borderTopStyle: "solid",
        borderRightStyle: "solid",
        borderBottomStyle: "solid"
      }}
      className={`px-2 py-0.5 text-xs select-none transition-shadow ${resizeGhost ? "shadow-xl ring-2 ring-teal-400/40" : "hover:shadow-md hover:brightness-95"}`}>
      
      {isShort ?
      <div style={{ fontSize: 10, fontWeight: 600, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", lineHeight: 1.2, paddingTop: 2 }}>
          {cita.hora} · {cita.paciente_nombre}
        </div> :

      <>
          <div style={{ fontSize: 11, fontWeight: 700, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", lineHeight: 1.3 }}>
            {cita.hora} · {cita.paciente_nombre}
          </div>
          {displayH > 34 &&
        <div style={{ fontSize: 10, opacity: 0.75, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", lineHeight: 1.2 }}>
              {cita.servicio}{cita.numero_sesion ? ` · S${cita.numero_sesion}` : ""}
            </div>
        }
          {displayH > 52 &&
        <div style={{ fontSize: 10, opacity: 0.6, lineHeight: 1.2 }}>
              {displayDurMins} min · {cita.estado}
            </div>
        }
        </>
      }

      {/* Handle de resize */}
      <div
        data-resize-handle="1"
        onMouseDown={handleResizeMouseDown}
        onClick={(e) => e.stopPropagation()}
        title="Arrastra para ajustar duración"
        style={{
          position: "absolute", bottom: 0, left: 0, right: 0, height: 10,
          cursor: "ns-resize", display: "flex", alignItems: "center", justifyContent: "center"
        }}>
        
        <div data-resize-handle="1" style={{ width: 28, height: 3, borderRadius: 9999, background: "currentColor", opacity: 0.25 }} />
      </div>
    </div>);

}

// ── Algoritmo de detección de solapamientos ──────────────────────────────
function computeOverlapLayout(citas) {
  // Ordenar por hora de inicio
  const sorted = [...citas].map((c) => {
    const start = parseHora(c.hora);
    const dur = Math.max(5, parseInt(c.duracion) || 30);
    return { c, start, end: start + dur };
  }).sort((a, b) => a.start - b.start);

  // Asignar columna interna a cada cita
  const columns = []; // cada columna es el end del último evento
  const layout = sorted.map((item) => {
    let col = 0;
    while (columns[col] !== undefined && columns[col] > item.start) col++;
    columns[col] = item.end;
    return { ...item, col };
  });

  // Para cada cita, calcular cuántas columnas ocupa su grupo de solapamiento
  // (máximo col index en el grupo que comparte el mismo intervalo)
  const result = layout.map((item) => {
    const maxCols = layout.reduce((max, other) => {
      // si se solapan, considerar el máximo de columnas del grupo
      if (other.start < item.end && other.end > item.start) return Math.max(max, other.col + 1);
      return max;
    }, 1);
    return { id: item.c.id, col: item.col, totalCols: maxCols };
  });

  return result;
}

// ── Columna de un profesional (grid absoluto) ────────────────────────────
function ColumnaProf({ nombre, colaboradorId, idx, dayCitas, onEdit, onSave, onDrop, dropDisabled = false, fecha, bloqueos = [] }) {
  const col = PROF_COLORS[idx % PROF_COLORS.length];
  const gridRef = useRef(null);
  const profCitas = dayCitas.filter((c) => (c.profesional || "__sin_asignar__") === nombre);
  const hourLabels = Array.from({ length: TOTAL_HOURS + 1 }, (_, i) => i);
  const [dropOver, setDropOver] = useState(false);

  const overlapLayout = computeOverlapLayout(profCitas);
  const layoutMap = Object.fromEntries(overlapLayout.map((l) => [l.id, l]));

  const handleDragOver = (e) => {if (dropDisabled) return;e.preventDefault();setDropOver(true);};
  const handleDragLeave = () => setDropOver(false);
  const handleDrop = (e) => {
    e.preventDefault();
    if (dropDisabled) return;
    setDropOver(false);
    const citaId = e.dataTransfer.getData("citaDayId");
    if (!citaId || !gridRef.current) return;
    const rect = gridRef.current.getBoundingClientRect();
    const offsetY = parseFloat(e.dataTransfer.getData("offsetY") || "0");
    const rawMins = (e.clientY - rect.top - offsetY) / HOUR_PX * 60 + DAY_START * 60;
    const snappedMins = Math.max(DAY_START * 60, Math.min(DAY_END * 60 - 5, snapMins(rawMins)));
    onDrop(citaId, nombre, minsToHora(snappedMins));
  };

  return (
    <div
      ref={gridRef}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      aria-disabled={dropDisabled}
      style={{
        position: "relative",
        height: GRID_HEIGHT,
        backgroundColor: dropOver ? col.cardBg : col.laneBg,
        flex: 1,
        minWidth: 180,
        borderRight: "1px solid #e2e8f0",
        outline: dropOver ? `2px dashed ${col.cardBorder}` : "none",
        outlineOffset: -2,
        transition: "background-color 0.15s"
      }}>
      
      {/* Líneas de hora (sólidas) */}
      {hourLabels.map((i) =>
      <div key={i} style={{ position: "absolute", top: i * HOUR_PX, left: 0, right: 0, borderTop: i === 0 ? "none" : "1px solid rgba(0,0,0,0.07)", pointerEvents: "none" }} />
      )}
      {/* Líneas de media hora (punteadas) */}
      {Array.from({ length: TOTAL_HOURS }, (_, i) =>
      <div key={`hh${i}`} style={{ position: "absolute", top: i * HOUR_PX + HOUR_PX / 2, left: 0, right: 0, borderTop: "1px dashed rgba(0,0,0,0.05)", pointerEvents: "none" }} />
      )}

      {/* Bloqueos de disponibilidad del colaborador */}
      {bloqueosEnFecha(bloqueos, fecha).filter((b) => colaboradorId && b.colaborador_id === colaboradorId || b.colaborador_nombre === nombre).map((b) => {
        const inicioFecha = fechaBloqueo(b.fecha_inicio);
        const finFecha = fechaBloqueo(b.fecha_fin);
        const inicio = inicioFecha < fecha ? DAY_START * 60 : parseHora(horaBloqueo(b.fecha_inicio));
        const fin = finFecha > fecha ? DAY_END * 60 : parseHora(horaBloqueo(b.fecha_fin));
        const top = minsToTop(Math.max(DAY_START * 60, inicio));
        const bottom = minsToTop(Math.min(DAY_END * 60, fin));
        if (bottom <= top) return null;
        return <div key={b.id} title={`${b.colaborador_nombre} · ${MOTIVO_BLOQUEO_LABEL[b.motivo] || b.motivo}`} style={{ position: "absolute", top, left: 2, right: 2, height: bottom - top, zIndex: 5, pointerEvents: "none", background: "repeating-linear-gradient(135deg, rgba(234, 88, 12, 0.12), rgba(234, 88, 12, 0.12) 6px, rgba(234, 88, 12, 0.20) 6px, rgba(234, 88, 12, 0.20) 12px)", border: "1px solid rgba(194, 65, 12, 0.35)", borderRadius: 6, overflow: "hidden", padding: "3px 6px", color: "#9a3412", fontSize: 10, fontWeight: 600 }}>{MOTIVO_BLOQUEO_LABEL[b.motivo] || "Bloqueo"} · {b.observaciones || b.colaborador_nombre}</div>;
      })}
      {/* Citas absolutas */}
      {profCitas.map((c) => {
        const l = layoutMap[c.id] || { col: 0, totalCols: 1 };
        return (
          <CitaDayCard
            key={c.id}
            cita={c}
            col={col}
            onEdit={onEdit}
            onSave={onSave}
            gridRef={gridRef}
            overlapCol={l.col}
            overlapTotal={l.totalCols} />);


      })}
    </div>);

}

// ── Vista Día (grid de tiempo continuo, tipo Google Calendar) ────────────
function VistaDia({ base, citas, bloqueos = [], onEdit, onSaveCita, profesionalesVisibles, allProfesionales, excepcion }) {
  const ds = toDateStr(base);
  const dayCitas = citas.filter((c) => c.fecha === ds);
  const columnas = profesionalesVisibles.length > 0 ? profesionalesVisibles : allProfesionales.slice(0, 1);
  // Drop cross-column: reasigna profesional y hora
  const handleCrossColumnDrop = useCallback((citaId, nuevoProfesional, nuevaHora) => {
    const prof = nuevoProfesional === "__sin_asignar__" ? "" : nuevoProfesional;
    onSaveCita(citaId, { profesional: prof, hora: nuevaHora });
  }, [onSaveCita]);

  const now = new Date();
  const isToday = toDateStr(now) === ds;
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const nowTop = minsToTop(nowMins);
  const showNowLine = isToday && nowMins >= DAY_START * 60 && nowMins < DAY_END * 60;

  const hourLabels = Array.from({ length: TOTAL_HOURS }, (_, i) => DAY_START + i);

  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      {excepcion && <div className={`mx-3 mt-3 rounded-lg border px-4 py-3 text-sm ${excepcion.tipo === "CERRADO" ? "border-rose-200 bg-rose-50 text-rose-800" : "border-amber-200 bg-amber-50 text-amber-800"}`}><strong>{excepcion.tipo === "CERRADO" ? "AGENDA BLOQUEADA · SEDE CERRADA" : `HORARIO ESPECIAL · ${excepcion.apertura || ""}–${excepcion.cierre || ""}`}</strong>{excepcion.motivo ? ` · ${excepcion.motivo}` : ""}</div>}
      <div className="overflow-x-auto overflow-y-auto lg:overflow-y-hidden" style={{ maxHeight: "calc(100dvh - 190px)" }}> 
        <div style={{ minWidth: 40 + columnas.length * 180 }}>

          {/* Header profesionales */}
          <div style={{ display: "flex", position: "sticky", top: 0, zIndex: 20, borderBottom: "1px solid #e2e8f0", boxShadow: "0 1px 3px rgba(0,0,0,0.06)", background: "white" }}>
            <div style={{ width: 40, flexShrink: 0 }} />
            {columnas.map(({ nombre, idx }) => {
              const col = PROF_COLORS[idx % PROF_COLORS.length];
              return (
                <div
                  key={nombre}
                  style={{ backgroundColor: col.headerBg, color: col.headerText, flex: 1, minWidth: 180, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "10px 12px", borderRight: "1px solid #f1f5f9" }}>
                  
                  <span style={{ width: 10, height: 10, borderRadius: "50%", backgroundColor: col.dot, flexShrink: 0 }} />
                  <span style={{ fontWeight: 600, fontSize: 13, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>
                    {nombre === "__sin_asignar__" ? "Sin asignar" : nombre}
                  </span>
                </div>);

            })}
          </div>

          {/* Grid principal */}
          <div style={{ display: "flex", position: "relative" }}>

            {/* Eje de horas */}
            <div style={{ width: 40, flexShrink: 0, position: "relative", height: GRID_HEIGHT, borderRight: "1px solid #f1f5f9" }}>
              {hourLabels.map((h, i) =>
              <div key={h} style={{ position: "absolute", top: i * HOUR_PX - 7, right: 3, fontSize: 10, color: "#94a3b8", fontWeight: 600, lineHeight: 1, userSelect: "none" }}>
                  {String(h).padStart(2, "0")}:00
                </div>
              )}
            </div>

            {/* Columnas de profesionales */}
            <div style={{ display: "flex", flex: 1, position: "relative" }}>
              {columnas.map(({ nombre, idx }) =>
              <ColumnaProf
                key={nombre}
                nombre={nombre}
                colaboradorId={columnas.find((p) => p.nombre === nombre)?.id}
                idx={idx}
                dayCitas={dayCitas}
                onEdit={onEdit}
                onSave={onSaveCita}
                onDrop={handleCrossColumnDrop}
                dropDisabled={excepcion?.tipo === "CERRADO"}
                fecha={ds}
                bloqueos={bloqueos} />

              )}

              {/* Línea de hora actual */}
              {showNowLine &&
              <div style={{ position: "absolute", top: nowTop, left: 0, right: 0, zIndex: 25, pointerEvents: "none", display: "flex", alignItems: "center" }}>
                  <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#ef4444", marginLeft: -4, flexShrink: 0 }} />
                  <div style={{ flex: 1, height: 1.5, background: "#ef4444", opacity: 0.8 }} />
                </div>
              }
            </div>
          </div>
        </div>
      </div>
    </div>);

}

// ── MAIN ─────────────────────────────────────────────────────────────────
export default function Agenda() {
  const queryClient = useQueryClient();
  const { filtroSede, loading: tenantLoading, empresa, tenant, sede, usuarioTenant } = useTenant();
  const filtro = filtroSede();
  const tenantId = tenant?.id || usuarioTenant?.tenant_id || filtro.tenant_id || "";
  const empresaId = empresa?.id || usuarioTenant?.empresa_id || filtro.empresa_id || "";
  const sedeId = usuarioTenant?.sede_id || sede?.id || filtro.sede_id || "";
  const [currentDate, setCurrentDate] = useState(new Date());
  const [view, setView] = useState("semana");
  const [showNueva, setShowNueva] = useState(false);
  const [showBloqueos, setShowBloqueos] = useState(false);
  const [editCita, setEditCita] = useState(null);
  const [filtroProfesional, setFiltroProfesional] = useState("todos");
  const [profSeleccionadas, setProfSeleccionadas] = useState(null);
  const [showProfPicker, setShowProfPicker] = useState(false);
  const [showTodayPanel, setShowTodayPanel] = useState(true);

  const { data: citas = [] } = useQuery({
    queryKey: ["citas", JSON.stringify(filtro)],
    queryFn: async () => {
      // El RLS ya garantiza que solo se ven citas del tenant actual.
      // Siempre traemos todas las citas del tenant para no perder citas
      // antiguas que no tengan sede_id asignado.
      if (filtro.empresa_id) {
        // Filtrar por empresa; citas sin sede_id también son visibles
        return base44.entities.Cita.filter({ empresa_id: filtro.empresa_id }, "-fecha");
      }
      return base44.entities.Cita.list("-fecha");
    },
    enabled: !tenantLoading
  });

  const { data: bloqueosAgenda = [] } = useQuery({
    queryKey: ["bloqueos_disponibilidad", tenantId, empresaId, sedeId],
    enabled: Boolean(tenantId && empresaId && sedeId) && !tenantLoading,
    queryFn: () => base44.entities.BloqueoDisponibilidad.filter({ tenant_id: tenantId, empresa_id: empresaId, sede_id: sedeId, estado: "ACTIVO" }, "fecha_inicio", 200)
  });

  const { data: horarioAgenda = null } = useQuery({
    queryKey: ["agenda_horario_excepciones", tenantId, empresaId, sedeId],
    enabled: Boolean(tenantId && empresaId && sedeId) && !tenantLoading,
    queryFn: async () => {
      const rows = await base44.entities.HorarioAtencion.filter({ tenant_id: tenantId, empresa_id: empresaId, sede_id: sedeId, activo: true }, null, 10);
      const list = rows.items ?? rows;
      return list[0] || null;
    }
  });
  const excepcionesAgenda = horarioAgenda?.excepciones || [];

  const { data: empleados = [] } = useQuery({
    queryKey: ["empleados", filtro.empresa_id],
    queryFn: () => filtro.empresa_id ?
    base44.entities.Empleado.filter({ empresa_id: filtro.empresa_id, estado: "Activo" }) :
    base44.entities.Empleado.filter({ estado: "Activo" }),
    enabled: !tenantLoading
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.functions.invoke("guardarCitaAgenda", { action: "actualizar", cita_id: id, cambios: data }),
    onSuccess: () => {queryClient.invalidateQueries({ queryKey: ["citas"] });toast.success("Cita actualizada");},
    onError: (err) => toast.error(err?.message || "No fue posible actualizar la cita.")
  });

  const handleDrop = (citaId, newFecha, newHora) => {
    const excepcion = excepcionesAgenda.find((e) => e.fecha === newFecha);
    if (excepcion?.tipo === "CERRADO") {toast.error(`Agenda bloqueada: ${excepcion.motivo || "sede cerrada"}.`);return;}
    const updates = { fecha: newFecha };
    if (newHora) updates.hora = newHora;
    updateMutation.mutate({ id: citaId, data: updates });
  };

  const handleSaveCita = useCallback((id, data) => {
    updateMutation.mutate({ id, data });
  }, [updateMutation]);

  const citasFiltradas = filtroProfesional === "todos" ?
  citas :
  citas.filter((c) => c.profesional === filtroProfesional);

  const navigate = (dir) => {
    const d = new Date(currentDate);
    if (view === "mes") d.setMonth(d.getMonth() + dir);else
    if (view === "semana") d.setDate(d.getDate() + dir * 7);else
    d.setDate(d.getDate() + dir);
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
      if (e.altKey && e.key === "n") {e.preventDefault();setShowNueva(true);}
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
    const t = setTimeout(() => document.addEventListener("mousedown", handler), 100);
    return () => {clearTimeout(t);document.removeEventListener("mousedown", handler);};
  }, [showProfPicker]);

  const todasProfesionales = empleados.map((e, idx) => ({
    id: e.id,
    nombre: `${e.nombre} ${e.apellido}`,
    idx
  }));

  const profVisibles = profSeleccionadas === null ?
  todasProfesionales :
  todasProfesionales.filter((p) => profSeleccionadas.has(p.nombre));

  const toggleProf = (nombre) => {
    setProfSeleccionadas((prev) => {
      const next = new Set(prev === null ? todasProfesionales.map((p) => p.nombre) : prev);
      if (next.has(nombre)) {next.delete(nombre);} else {next.add(nombre);}
      return next;
    });
  };

  const todayCitas = citas.filter((c) => c.fecha === toDateStr(new Date()));

  return (
    <div className="flex flex-col gap-3 px-0 pt-0 pb-24 lg:px-4 lg:pt-1 lg:pb-2 w-full lg:max-w-none lg:mx-auto">
      {/* Header */}
      <div className="hidden lg:flex items-center justify-between">
        <div><h1 className="text-2xl font-bold text-slate-800 hidden">Agenda</h1><p className="text-slate-500 text-sm mt-1 hidden">Gestión de citas y horarios</p></div>
      </div>

      {/* Calendar + panel lateral de citas de hoy */}
      <div className="flex flex-row items-stretch gap-2 lg:h-[calc(100dvh-76px)] lg:min-h-0">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden flex-1 min-w-0 flex flex-col h-[calc(100dvh-190px)] lg:h-full">
        {/* Toolbar */}
        <div className="sticky top-0 z-30 bg-white border-b border-slate-100 shadow-sm">
          <div className="flex flex-nowrap items-center gap-1 sm:gap-3 px-2 sm:px-5 py-2 sm:py-3">
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              <Button variant="ghost" size="icon" onClick={() => navigate(-1)} className="h-8 w-8 opacity-90 rounded-[10px]"><ChevronLeft className="w-4 h-4" /></Button>
              <DateInput currentDate={currentDate} onDateChange={setCurrentDate} label={titleLabel()} />
              <Button variant="ghost" size="icon" onClick={() => navigate(1)} className="h-8 w-8 rounded-none text-xs"><ChevronRight className="w-4 h-4" /></Button>
            </div>
            <Button variant="outline" size="sm" onClick={() => setCurrentDate(new Date())} className="rounded-xl text-xs px-2 sm:px-4 shrink-0">Hoy</Button>

            <div className="flex items-center gap-0.5 sm:gap-1 ml-auto bg-slate-100 rounded-xl p-1 shrink-0">
              {["mes", "semana", "dia"].map((v) =>
              <button key={v} onClick={() => setView(v)}
              className={`px-2 sm:px-3 py-1.5 text-xs rounded-lg font-medium transition-colors ${view === v ? "bg-white shadow text-teal-700" : "text-slate-500 hover:text-slate-700"}`}>
                  {v === "semana" ? "Sem" : v.charAt(0).toUpperCase() + v.slice(1)}
                </button>
              )}
            </div>

            <div className="hidden lg:flex items-center gap-2 shrink-0">
              {view !== "dia" ?
              <Select value={filtroProfesional} onValueChange={setFiltroProfesional}>
                  <SelectTrigger className="w-9 h-8 rounded-xl border-slate-200 px-2" aria-label="Filtrar por profesional" title="Filtrar por profesional">
                    <UsersRound className="w-4 h-4 shrink-0" />
                    <SelectValue placeholder="Profesional" className="sr-only" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todas las profesionales</SelectItem>
                    {empleados.map((e) =>
                  <SelectItem key={e.id} value={`${e.nombre} ${e.apellido}`}>{e.nombre} {e.apellido}</SelectItem>
                  )}
                  </SelectContent>
                </Select> :

              <div className="relative" data-prof-picker>
                  <Button variant="outline" size="icon" onClick={() => setShowProfPicker((v) => !v)} className="rounded-xl h-8 w-9" aria-label="Filtrar profesionales" title={profSeleccionadas === null || profSeleccionadas.size === todasProfesionales.length ? "Todas las profesionales" : `${profSeleccionadas.size} profesionales seleccionadas`}>
                    <UsersRound className="w-4 h-4" />
                  </Button>
                  {showProfPicker &&
                <div data-prof-picker className="absolute right-0 top-full mt-1 z-50 bg-white border border-slate-200 rounded-xl shadow-lg p-2 min-w-[220px]">
                      <button className="w-full text-left px-3 py-1.5 text-xs text-slate-500 hover:bg-slate-50 rounded-lg mb-1" onClick={() => {setProfSeleccionadas(null);setShowProfPicker(false);}}>Seleccionar todas</button>
                      <div className="border-t border-slate-100 pt-1 space-y-0.5">
                        {todasProfesionales.map(({ nombre, idx }) => {
                      const col = PROF_COLORS[idx % PROF_COLORS.length];
                      const checked = profSeleccionadas === null || profSeleccionadas.has(nombre);
                      return (
                        <label key={nombre} className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg cursor-pointer hover:bg-slate-50 select-none">
                              <Checkbox checked={checked} onCheckedChange={() => toggleProf(nombre)} className="w-4 h-4" />
                              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: col.dot }} />
                              <span className="text-xs text-slate-700 truncate">{nombre}</span>
                            </label>);

                    })}
                      </div>
                    </div>
                }
                </div>
              }
              <Button variant="outline" size="icon" onClick={() => setShowBloqueos(true)} className="rounded-xl h-8 w-9" title="Bloqueos de disponibilidad" aria-label="Bloqueos de disponibilidad">
                <CalendarOff className="w-4 h-4" />
              </Button>
              <Button size="icon" onClick={() => setShowNueva(true)} className="bg-gradient-to-r from-teal-500 to-teal-600 text-white rounded-xl h-8 w-9" title="Nueva cita (Alt+N)" aria-label="Nueva cita">
                <Plus className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>

        {/* Calendar View */}
        <div className={`flex-1 min-h-0 ${view === "dia" ? "lg:overflow-hidden" : "overflow-x-auto overflow-y-auto lg:overflow-hidden"}`}>
          {view === "mes" && <VistaMes base={currentDate} citas={citasFiltradas} onEdit={setEditCita} onDrop={handleDrop} excepciones={excepcionesAgenda} bloqueos={bloqueosAgenda} />}
          {view === "semana" && <VistaSemana base={currentDate} citas={citasFiltradas} onEdit={setEditCita} onDrop={handleDrop} excepciones={excepcionesAgenda} bloqueos={bloqueosAgenda} />}
          {view === "dia" &&
          <VistaDia
            base={currentDate}
            citas={citas}
            bloqueos={bloqueosAgenda}
            onEdit={setEditCita}
            onSaveCita={handleSaveCita}
            profesionalesVisibles={profVisibles}
            allProfesionales={todasProfesionales}
            excepcion={excepcionesAgenda.find((e) => e.fecha === toDateStr(currentDate))} />

          }
        </div>
      </div>

      <aside className={`hidden lg:flex shrink-0 flex-col bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden transition-[width] duration-200 ${showTodayPanel ? "w-[340px]" : "w-11"}`}>
        <div className="flex items-center justify-between gap-2 p-2 border-b border-slate-100 min-h-12">
          {showTodayPanel && <h3 className="font-semibold text-slate-800 text-sm whitespace-nowrap">Citas de hoy <span className="text-slate-400 font-normal">({todayCitas.length})</span></h3>}
          <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 ml-auto" onClick={() => setShowTodayPanel(v => !v)} title={showTodayPanel ? "Contraer citas de hoy" : "Expandir citas de hoy"} aria-label={showTodayPanel ? "Contraer citas de hoy" : "Expandir citas de hoy"}>
            {showTodayPanel ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
          </Button>
        </div>
        {showTodayPanel && <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-2">
          {todayCitas.length === 0 && <p className="text-xs text-slate-400 text-center py-6">No hay citas para hoy</p>}
          {[...todayCitas].sort((a, b) => (a.hora || "").localeCompare(b.hora || "")).map(c =>
            <div key={c.id} onClick={() => setEditCita(c)} className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 cursor-pointer hover:bg-teal-50 transition-colors">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-full bg-teal-100 flex items-center justify-center shrink-0"><User className="w-4 h-4 text-teal-600" /></div>
                <div className="min-w-0"><p className="font-medium text-slate-800 text-xs truncate">{c.paciente_nombre}</p><p className="text-[10px] text-slate-500 truncate">{c.servicio}{c.numero_sesion ? ` · Sesión #${c.numero_sesion}` : ""} · {c.hora} · {c.duracion} min{c.profesional ? ` · ${c.profesional}` : ""}</p></div>
              </div>
              <Badge className={`text-[10px] shrink-0 ${STATUS_COLORS[c.estado] || ""}`}>{c.estado}</Badge>
            </div>
          )}
        </div>}
      </aside>
      </div>

      {/* Menu inferior · solo movil y tablet */}
      <div
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur border-t border-slate-100 px-3 py-2 flex items-center gap-2"
        style={{ paddingBottom: "calc(0.5rem + env(safe-area-inset-bottom))", boxShadow: "0 -2px 10px rgba(0,0,0,0.06)" }}>

        <Button variant="outline" onClick={() => setShowBloqueos(true)} className="flex-1 rounded-xl h-10 gap-2 text-xs font-medium">
          <CalendarOff className="w-4 h-4" />
          Bloqueos
        </Button>
        <Button onClick={() => setShowNueva(true)} className="flex-1 rounded-xl h-10 gap-2 text-xs font-medium bg-gradient-to-r from-teal-500 to-teal-600 text-white">
          <Plus className="w-4 h-4" />
          Nueva cita
        </Button>

        {view !== "dia" ?
        <Select value={filtroProfesional} onValueChange={setFiltroProfesional}>
            <SelectTrigger className="w-11 h-10 rounded-xl border-slate-200 px-2 justify-center" aria-label="Filtrar por profesional" title="Filtrar por profesional">
              <UsersRound className="w-4 h-4 shrink-0" />
              <SelectValue placeholder="Profesional" className="sr-only" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todas las profesionales</SelectItem>
              {empleados.map((e) =>
            <SelectItem key={e.id} value={`${e.nombre} ${e.apellido}`}>{e.nombre} {e.apellido}</SelectItem>
            )}
            </SelectContent>
          </Select> :

        <div className="relative" data-prof-picker>
            <Button variant="outline" size="icon" onClick={() => setShowProfPicker((v) => !v)} className="rounded-xl h-10 w-11" aria-label="Filtrar profesionales" title={profSeleccionadas === null || profSeleccionadas.size === todasProfesionales.length ? "Todas las profesionales" : `${profSeleccionadas.size} profesionales seleccionadas`}>
              <UsersRound className="w-4 h-4" />
            </Button>
            {showProfPicker &&
          <div data-prof-picker className="absolute right-0 bottom-full mb-2 z-50 bg-white border border-slate-200 rounded-xl shadow-lg p-2 min-w-[220px]">
                <button className="w-full text-left px-3 py-1.5 text-xs text-slate-500 hover:bg-slate-50 rounded-lg mb-1"
            onClick={() => {setProfSeleccionadas(null);setShowProfPicker(false);}}>
                  Seleccionar todas
                </button>
                <div className="border-t border-slate-100 pt-1 space-y-0.5">
                  {todasProfesionales.map(({ nombre, idx }) => {
                const col = PROF_COLORS[idx % PROF_COLORS.length];
                const checked = profSeleccionadas === null || profSeleccionadas.has(nombre);
                return (
                  <label key={nombre} className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg cursor-pointer hover:bg-slate-50 select-none">
                        <Checkbox checked={checked} onCheckedChange={() => toggleProf(nombre)} className="w-4 h-4" />
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: col.dot }} />
                        <span className="text-xs text-slate-700 truncate">{nombre}</span>
                      </label>);

              })}
                </div>
              </div>
          }
          </div>
        }
      </div>

      <NuevaCitaForm open={showNueva} onClose={() => {setShowNueva(false);queryClient.invalidateQueries({ queryKey: ["citas"] });}} />
      <BloqueosDisponibilidad open={showBloqueos} onClose={() => setShowBloqueos(false)} empleados={empleados} />
      <EditCitaForm cita={editCita} open={!!editCita} onClose={() => setEditCita(null)} />
    </div>);

}