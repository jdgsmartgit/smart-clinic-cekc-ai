import { useState } from "react";
import { Plus, ChevronLeft, ChevronRight, User, Calendar, Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";
import NuevaCitaForm from "@/components/agenda/NuevaCitaForm";
import EditCitaDialog from "@/components/agenda/EditCitaDialog";
import AgendaWeekView from "@/components/agenda/AgendaWeekView";
import AgendaMonthView from "@/components/agenda/AgendaMonthView";
import AgendaDayView from "@/components/agenda/AgendaDayView";

const MONTHS = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
const STATUS_COLORS = {
  Confirmada: "bg-green-100 text-green-700",
  Pendiente: "bg-yellow-100 text-yellow-700",
  Cancelada: "bg-red-100 text-red-700",
  Completada: "bg-blue-100 text-blue-700",
};

function getWeekDates(base) {
  const d = new Date(base);
  const start = new Date(d);
  start.setDate(d.getDate() - d.getDay());
  return Array.from({ length: 7 }, (_, i) => {
    const dd = new Date(start);
    dd.setDate(start.getDate() + i);
    return dd;
  });
}

export default function Agenda() {
  const queryClient = useQueryClient();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [view, setView] = useState("semana"); // semana | mes | dia
  const [showForm, setShowForm] = useState(false);
  const [editCita, setEditCita] = useState(null);
  const [filterProfesional, setFilterProfesional] = useState("todos");

  const { data: citasRaw = [] } = useQuery({
    queryKey: ["citas"],
    queryFn: () => base44.entities.Cita.list("-fecha")
  });

  const { data: empleados = [] } = useQuery({
    queryKey: ["empleados"],
    queryFn: () => base44.entities.Empleado.filter({ estado: "Activo" })
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Cita.update(id, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["citas"] }); }
  });

  // Filtrar por profesional
  const citas = filterProfesional === "todos"
    ? citasRaw
    : citasRaw.filter(c => c.profesional === filterProfesional);

  // Profesionales únicos en citas + empleados activos
  const profesionales = [...new Set([
    ...empleados.map(e => `${e.nombre} ${e.apellido}`),
    ...citasRaw.filter(c => c.profesional).map(c => c.profesional)
  ])];

  const weekDates = getWeekDates(currentDate);

  const handleDragEnd = (result) => {
    if (!result.destination) return;
    const { draggableId, destination } = result;
    const newFecha = destination.droppableId;
    const cita = citasRaw.find(c => c.id === draggableId);
    if (!cita || cita.fecha === newFecha) return;
    updateMutation.mutate({ id: draggableId, data: { fecha: newFecha } });
    toast.success("Cita movida");
  };

  // Navegación
  const prev = () => {
    const d = new Date(currentDate);
    if (view === "mes") d.setMonth(d.getMonth() - 1);
    else if (view === "semana") d.setDate(d.getDate() - 7);
    else d.setDate(d.getDate() - 1);
    setCurrentDate(d);
  };
  const next = () => {
    const d = new Date(currentDate);
    if (view === "mes") d.setMonth(d.getMonth() + 1);
    else if (view === "semana") d.setDate(d.getDate() + 7);
    else d.setDate(d.getDate() + 1);
    setCurrentDate(d);
  };

  const navLabel = () => {
    if (view === "mes") return `${MONTHS[currentDate.getMonth()]} ${currentDate.getFullYear()}`;
    if (view === "semana") return `${weekDates[0].getDate()} ${MONTHS[weekDates[0].getMonth()]} — ${weekDates[6].getDate()} ${MONTHS[weekDates[6].getMonth()]} ${weekDates[6].getFullYear()}`;
    return currentDate.toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  };

  const todayCitas = citasRaw.filter(c => c.fecha === new Date().toISOString().split("T")[0]);

  return (
    <div className="p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Agenda</h1>
          <p className="text-slate-500 text-sm mt-1">Gestión de citas y horarios</p>
        </div>
        <Button onClick={() => setShowForm(true)} className="bg-gradient-to-r from-teal-500 to-teal-600 text-white rounded-xl">
          <Plus className="w-4 h-4 mr-2" /> Nueva Cita
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Hoy", value: todayCitas.length, color: "text-teal-600", bg: "bg-teal-50" },
          { label: "Confirmadas", value: citasRaw.filter(c => c.estado === "Confirmada").length, color: "text-green-600", bg: "bg-green-50" },
          { label: "Pendientes", value: citasRaw.filter(c => c.estado === "Pendiente").length, color: "text-yellow-600", bg: "bg-yellow-50" },
          { label: "Este mes", value: citasRaw.filter(c => c.fecha?.startsWith(new Date().toISOString().slice(0,7))).length, color: "text-blue-600", bg: "bg-blue-50" },
        ].map(s => (
          <div key={s.label} className={`${s.bg} rounded-2xl p-4 border border-white`}>
            <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
            <p className="text-sm text-slate-600 mt-1">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Toolbar: vista + profesional + navegación */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 px-4 py-3 flex flex-wrap items-center gap-3 justify-between">
        {/* Vista */}
        <div className="flex rounded-xl border border-slate-200 overflow-hidden">
          {["dia","semana","mes"].map(v => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={`px-4 py-1.5 text-sm font-medium capitalize transition-colors ${view === v ? "bg-teal-500 text-white" : "text-slate-600 hover:bg-slate-50"}`}
            >{v}</button>
          ))}
        </div>

        {/* Navegación */}
        <div className="flex items-center gap-2 flex-1 justify-center">
          <Button variant="outline" size="icon" onClick={prev} className="rounded-xl h-8 w-8"><ChevronLeft className="w-4 h-4" /></Button>
          <span className="font-semibold text-slate-700 text-sm capitalize min-w-[200px] text-center">{navLabel()}</span>
          <Button variant="outline" size="icon" onClick={next} className="rounded-xl h-8 w-8"><ChevronRight className="w-4 h-4" /></Button>
          <Button variant="outline" size="sm" onClick={() => setCurrentDate(new Date())} className="rounded-xl text-xs">Hoy</Button>
        </div>

        {/* Filtro profesional */}
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-slate-400" />
          <Select value={filterProfesional} onValueChange={setFilterProfesional}>
            <SelectTrigger className="rounded-xl w-48 h-9 text-sm"><SelectValue placeholder="Todas las profesionales" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todas las profesionales</SelectItem>
              {profesionales.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Vista calendario */}
      {view === "semana" && (
        <AgendaWeekView
          weekDates={weekDates}
          citas={citas}
          onDragEnd={handleDragEnd}
          onClickCita={setEditCita}
        />
      )}
      {view === "mes" && (
        <AgendaMonthView
          currentDate={currentDate}
          citas={citas}
          onDragEnd={handleDragEnd}
          onClickCita={setEditCita}
        />
      )}
      {view === "dia" && (
        <AgendaDayView
          currentDate={currentDate}
          citas={citas}
          onClickCita={setEditCita}
        />
      )}

      {/* Citas de hoy (solo en vista semana/mes) */}
      {view !== "dia" && todayCitas.length > 0 && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
          <h3 className="font-semibold text-slate-800 mb-4">Citas de Hoy</h3>
          <div className="space-y-3">
            {todayCitas.sort((a,b) => (a.hora||"").localeCompare(b.hora||"")).map(c => (
              <div key={c.id} onClick={() => setEditCita(c)} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 cursor-pointer hover:bg-slate-100 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-teal-100 flex items-center justify-center"><User className="w-5 h-5 text-teal-600" /></div>
                  <div>
                    <p className="font-medium text-slate-800">{c.paciente_nombre}</p>
                    <p className="text-sm text-slate-500">{c.servicio}{c.numero_sesion ? ` · Sesión #${c.numero_sesion}` : ""} · {c.hora} · {c.duracion} min</p>
                    {c.profesional && <p className="text-xs text-slate-400">{c.profesional}</p>}
                  </div>
                </div>
                <Badge className={`text-xs ${STATUS_COLORS[c.estado]}`}>{c.estado}</Badge>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modals */}
      <NuevaCitaForm open={showForm} onClose={() => setShowForm(false)} />
      <EditCitaDialog cita={editCita} open={!!editCita} onClose={() => setEditCita(null)} />
    </div>
  );
}