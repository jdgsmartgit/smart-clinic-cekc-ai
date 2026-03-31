import { useState } from "react";
import { Calendar, Clock, Plus, ChevronLeft, ChevronRight, User, CheckCircle, XCircle, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";

const HOURS = Array.from({ length: 12 }, (_, i) => i + 8); // 8am - 7pm
const DAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const MONTHS = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];

const STATUS_COLORS = {
  Confirmada: "bg-green-100 text-green-700",
  Pendiente: "bg-yellow-100 text-yellow-700",
  Cancelada: "bg-red-100 text-red-700",
  Completada: "bg-blue-100 text-blue-700",
};

function getWeekDates(baseDate) {
  const d = new Date(baseDate);
  const day = d.getDay();
  const start = new Date(d);
  start.setDate(d.getDate() - day);
  return Array.from({ length: 7 }, (_, i) => {
    const dd = new Date(start);
    dd.setDate(start.getDate() + i);
    return dd;
  });
}

export default function Agenda() {
  const queryClient = useQueryClient();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [view, setView] = useState("semana");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ paciente_nombre: "", servicio: "", fecha: "", hora: "", duracion: "60", profesional: "", estado: "Pendiente", notas: "" });

  const { data: citas = [] } = useQuery({
    queryKey: ["citas"],
    queryFn: () => base44.entities.Cita?.list("-fecha") ?? []
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.Cita.create(data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["citas"] }); setShowForm(false); toast.success("Cita agendada"); }
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Cita.update(id, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["citas"] }); toast.success("Cita actualizada"); }
  });

  const weekDates = getWeekDates(currentDate);
  const prevWeek = () => { const d = new Date(currentDate); d.setDate(d.getDate() - 7); setCurrentDate(d); };
  const nextWeek = () => { const d = new Date(currentDate); d.setDate(d.getDate() + 7); setCurrentDate(d); };

  const citasDelDia = (date) => citas.filter(c => c.fecha === date.toISOString().split("T")[0]);

  const handleSubmit = (e) => {
    e.preventDefault();
    createMutation.mutate(form);
  };

  const todayCitas = citas.filter(c => {
    const today = new Date().toISOString().split("T")[0];
    return c.fecha === today;
  });

  return (
    <div className="p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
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
          { label: "Confirmadas", value: citas.filter(c => c.estado === "Confirmada").length, color: "text-green-600", bg: "bg-green-50" },
          { label: "Pendientes", value: citas.filter(c => c.estado === "Pendiente").length, color: "text-yellow-600", bg: "bg-yellow-50" },
          { label: "Este mes", value: citas.filter(c => c.fecha?.startsWith(new Date().toISOString().slice(0,7))).length, color: "text-blue-600", bg: "bg-blue-50" },
        ].map(s => (
          <div key={s.label} className={`${s.bg} rounded-2xl p-4 border border-white`}>
            <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
            <p className="text-sm text-slate-600 mt-1">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Calendar Nav */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <Button variant="outline" size="icon" onClick={prevWeek} className="rounded-xl h-8 w-8"><ChevronLeft className="w-4 h-4" /></Button>
            <span className="font-semibold text-slate-700">
              {weekDates[0].getDate()} {MONTHS[weekDates[0].getMonth()]} — {weekDates[6].getDate()} {MONTHS[weekDates[6].getMonth()]} {weekDates[6].getFullYear()}
            </span>
            <Button variant="outline" size="icon" onClick={nextWeek} className="rounded-xl h-8 w-8"><ChevronRight className="w-4 h-4" /></Button>
          </div>
          <Button variant="outline" size="sm" onClick={() => setCurrentDate(new Date())} className="rounded-xl text-xs">Hoy</Button>
        </div>

        {/* Week grid */}
        <div className="grid grid-cols-7 border-b border-slate-100">
          {weekDates.map((d, i) => {
            const isToday = d.toDateString() === new Date().toDateString();
            return (
              <div key={i} className={`text-center py-3 text-sm font-medium ${isToday ? "bg-teal-50 text-teal-700" : "text-slate-500"}`}>
                <div>{DAYS[d.getDay()]}</div>
                <div className={`mt-1 text-lg font-bold ${isToday ? "text-teal-600" : "text-slate-800"}`}>{d.getDate()}</div>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-7 min-h-[300px]">
          {weekDates.map((d, i) => {
            const dayCitas = citasDelDia(d);
            const isToday = d.toDateString() === new Date().toDateString();
            return (
              <div key={i} className={`p-2 border-r border-slate-50 space-y-1 ${isToday ? "bg-teal-50/30" : ""}`}>
                {dayCitas.map(c => (
                  <div key={c.id} className={`rounded-lg p-2 text-xs cursor-pointer ${STATUS_COLORS[c.estado] || "bg-slate-100 text-slate-700"}`}>
                    <div className="font-semibold truncate">{c.hora} {c.paciente_nombre}</div>
                    <div className="truncate opacity-75">{c.servicio}</div>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>

      {/* Today's list */}
      {todayCitas.length > 0 && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
          <h3 className="font-semibold text-slate-800 mb-4">Citas de Hoy</h3>
          <div className="space-y-3">
            {todayCitas.sort((a,b) => (a.hora||"").localeCompare(b.hora||"")).map(c => (
              <div key={c.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-teal-100 flex items-center justify-center"><User className="w-5 h-5 text-teal-600" /></div>
                  <div>
                    <p className="font-medium text-slate-800">{c.paciente_nombre}</p>
                    <p className="text-sm text-slate-500">{c.servicio} • {c.hora} • {c.duracion} min</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge className={`text-xs ${STATUS_COLORS[c.estado]}`}>{c.estado}</Badge>
                  <Select value={c.estado} onValueChange={v => updateMutation.mutate({ id: c.id, data: { estado: v } })}>
                    <SelectTrigger className="h-7 w-32 text-xs rounded-lg"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {["Pendiente","Confirmada","Completada","Cancelada"].map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Form Dialog */}
      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Nueva Cita</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 mt-2">
            <div><Label>Paciente *</Label><Input required value={form.paciente_nombre} onChange={e => setForm(p=>({...p, paciente_nombre: e.target.value}))} className="mt-1 rounded-xl" placeholder="Nombre del paciente" /></div>
            <div><Label>Servicio</Label><Input value={form.servicio} onChange={e => setForm(p=>({...p, servicio: e.target.value}))} className="mt-1 rounded-xl" placeholder="Ej: Reducción de medidas" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Fecha *</Label><Input required type="date" value={form.fecha} onChange={e => setForm(p=>({...p, fecha: e.target.value}))} className="mt-1 rounded-xl" /></div>
              <div><Label>Hora *</Label><Input required type="time" value={form.hora} onChange={e => setForm(p=>({...p, hora: e.target.value}))} className="mt-1 rounded-xl" /></div>
              <div><Label>Duración (min)</Label><Input type="number" value={form.duracion} onChange={e => setForm(p=>({...p, duracion: e.target.value}))} className="mt-1 rounded-xl" /></div>
              <div><Label>Estado</Label>
                <Select value={form.estado} onValueChange={v => setForm(p=>({...p, estado: v}))}>
                  <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent>{["Pendiente","Confirmada","Completada","Cancelada"].map(s=><SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div><Label>Profesional</Label><Input value={form.profesional} onChange={e => setForm(p=>({...p, profesional: e.target.value}))} className="mt-1 rounded-xl" placeholder="Nombre del profesional" /></div>
            <div><Label>Notas</Label><Input value={form.notas} onChange={e => setForm(p=>({...p, notas: e.target.value}))} className="mt-1 rounded-xl" placeholder="Observaciones..." /></div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowForm(false)} className="rounded-xl">Cancelar</Button>
              <Button type="submit" disabled={createMutation.isPending} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">Guardar Cita</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}