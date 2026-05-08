import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Search, User, Loader2, Info, Calendar, Clock } from "lucide-react";
import { toast } from "sonner";

const emptyForm = { fecha: "", hora: "", duracion: "", profesional: "", estado: "Pendiente", notas: "" };

import { fmtFechaHora } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";

export default function NuevaCitaForm({ open, onClose }) {
  const { config: regionalConfig } = useRegional();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [showList, setShowList] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [selectedPaciente, setSelectedPaciente] = useState(null);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [form, setForm] = useState(emptyForm);

  // Servicios para obtener duracion_minutos por defecto
  const { data: servicios = [] } = useQuery({
    queryKey: ["servicios"],
    queryFn: () => base44.entities.Servicio.list()
  });

  // All patients
  const { data: empleados = [] } = useQuery({
    queryKey: ["empleados"],
    queryFn: () => base44.entities.Empleado.filter({ estado: "Activo" })
  });

  const { data: pacientes = [] } = useQuery({
    queryKey: ["pacientes"],
    queryFn: () => base44.entities.Patient.list("first_name")
  });

  // Treatment plans for selected patient
  const { data: tratamientos = [], isLoading: loadingTrat } = useQuery({
    queryKey: ["tratamientos_paciente", selectedPaciente?.id],
    queryFn: () => base44.entities.TreatmentPlan.filter({ patient_id: selectedPaciente.id }),
    enabled: !!selectedPaciente
  });

  // Citas ya agendadas para este paciente + plan → calcular próxima sesión
  const { data: citasPlan = [], isLoading: loadingCitas } = useQuery({
    queryKey: ["citas_plan", selectedPaciente?.id, selectedPlan?.id],
    queryFn: () => base44.entities.Cita.filter({ paciente_id: selectedPaciente.id, treatment_plan_id: selectedPlan.id }),
    enabled: !!selectedPaciente && !!selectedPlan
  });

  const proximaSesion = useMemo(() => {
    if (!selectedPlan) return null;
    // Count citas that are not Cancelada
    const activas = citasPlan.filter(c => c.estado !== "Cancelada");
    return activas.length + 1;
  }, [citasPlan, selectedPlan]);

  const filteredPacientes = useMemo(() => {
    if (!search.trim()) return pacientes;
    const s = search.toLowerCase();
    return pacientes.filter(p =>
      `${p.first_name} ${p.last_name}`.toLowerCase().includes(s) ||
      p.document_number?.includes(s)
    );
  }, [pacientes, search]);

  const [citaCreada, setCitaCreada] = useState(null);

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.Cita.create(data),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["citas"] });
      setCitaCreada(data);
      toast.success("Cita agendada correctamente");
    }
  });

  const handleSelectPaciente = (p) => {
    setSelectedPaciente(p);
    setSelectedPlan(null);
    setShowList(false);
    setSearch(`${p.first_name} ${p.last_name}`);
  };

  const VALORACIONES = [
    { id: "valoracion_corporal", treatment_name: "Valoración Corporal", treatment_type: "Corporal", total_sessions: 1, completed_sessions: 0, _esValoracion: true },
    { id: "valoracion_facial", treatment_name: "Valoración Facial", treatment_type: "Facial", total_sessions: 1, completed_sessions: 0, _esValoracion: true },
  ];

  const handleSelectPlan = (planId) => {
    const valoracion = VALORACIONES.find(v => v.id === planId);
    if (valoracion) {
      setSelectedPlan(valoracion);
      // Valoraciones: buscar duración del servicio por nombre
      const srv = servicios.find(s => s.nombre === valoracion.treatment_name);
      setForm(p => ({ ...p, duracion: srv?.duracion_minutos ? String(srv.duracion_minutos) : "60" }));
      return;
    }
    const plan = tratamientos.find(t => t.id === planId);
    setSelectedPlan(plan || null);
    if (plan) {
      // Buscar el servicio por nombre del tratamiento para obtener la duración
      const srv = servicios.find(s => s.nombre === plan.treatment_name);
      setForm(p => ({ ...p, duracion: srv?.duracion_minutos ? String(srv.duracion_minutos) : "60" }));
    }
  };

  const handleClose = () => {
    setSearch("");
    setShowList(false);
    setSelectedPaciente(null);
    setSelectedPlan(null);
    setForm(emptyForm);
    setCitaCreada(null);
    onClose();
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!selectedPaciente) { toast.error("Selecciona un paciente"); return; }
    if (!selectedPlan) { toast.error("Selecciona un servicio/tratamiento"); return; }
    const esValoracion = !!selectedPlan._esValoracion;
    if (!esValoracion) {
      const duplicada = citasPlan.find(c => c.estado !== "Cancelada" && c.numero_sesion === proximaSesion);
      if (duplicada) { toast.error(`La sesión #${proximaSesion} ya está registrada para este tratamiento.`); return; }
    }
    createMutation.mutate({
      paciente_id: selectedPaciente.id,
      paciente_nombre: `${selectedPaciente.first_name} ${selectedPaciente.last_name}`,
      servicio: selectedPlan.treatment_name,
      ...(!esValoracion && { treatment_plan_id: selectedPlan.id, numero_sesion: proximaSesion }),
      fecha: form.fecha,
      hora: form.hora,
      duracion: form.duracion,
      profesional: form.profesional,
      estado: form.estado,
      notas: form.notas,
    });
  };

  return (
    <Dialog open={open} onOpenChange={o => !o && handleClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Nueva Cita</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 mt-2">

          {/* Paciente selector */}
          <div>
            <Label>Paciente *</Label>
            <div className="relative mt-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={e => { setSearch(e.target.value); setShowList(true); setSelectedPaciente(null); setSelectedPlan(null); setHighlightedIndex(-1); }}
                onFocus={() => setShowList(true)}
                onKeyDown={e => {
                  if (!showList || filteredPacientes.length === 0) return;
                  if (e.key === "ArrowDown") { e.preventDefault(); setHighlightedIndex(i => Math.min(i + 1, filteredPacientes.length - 1)); }
                  else if (e.key === "ArrowUp") { e.preventDefault(); setHighlightedIndex(i => Math.max(i - 1, 0)); }
                  else if (e.key === "Enter") { e.preventDefault(); if (highlightedIndex >= 0) handleSelectPaciente(filteredPacientes[highlightedIndex]); }
                  else if (e.key === "Escape") { setShowList(false); }
                }}
                className="pl-9 rounded-xl"
                placeholder="Buscar paciente por nombre o documento..."
                autoComplete="off"
              />
              {showList && filteredPacientes.length > 0 && (
                <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-52 overflow-y-auto">
                  {filteredPacientes.map((p, idx) => (
                    <button
                      key={p.id}
                      type="button"
                      onMouseDown={() => handleSelectPaciente(p)}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors ${highlightedIndex === idx ? "bg-teal-50" : "hover:bg-teal-50"}`}
                    >
                      <div className="w-8 h-8 rounded-full bg-teal-100 flex items-center justify-center shrink-0">
                        <User className="w-4 h-4 text-teal-600" />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-slate-800">{p.first_name} {p.last_name}</p>
                        <p className="text-xs text-slate-400">{p.document_type} {p.document_number}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
            {selectedPaciente && (
              <div className="mt-2 flex items-center gap-2 px-3 py-1.5 bg-teal-50 rounded-lg">
                <User className="w-3.5 h-3.5 text-teal-600" />
                <span className="text-sm text-teal-700 font-medium">{selectedPaciente.first_name} {selectedPaciente.last_name}</span>
                <button type="button" onClick={() => { setSelectedPaciente(null); setSelectedPlan(null); setSearch(""); }} className="ml-auto text-xs text-slate-400 hover:text-red-500">✕</button>
              </div>
            )}
          </div>

          {/* Servicio / Tratamiento */}
          <div>
            <Label>Servicio / Tratamiento *</Label>
            {!selectedPaciente ? (
              <p className="mt-1 text-xs text-slate-400 italic">Selecciona primero un paciente</p>
            ) : loadingTrat ? (
              <div className="flex items-center gap-2 mt-1 text-sm text-slate-500"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Cargando tratamientos...</div>
            ) : (
              <>{tratamientos.length === 0 && (
                <div className="mt-1 mb-2 flex items-center gap-2 p-2.5 bg-amber-50 rounded-xl">
                  <Info className="w-4 h-4 text-amber-500 shrink-0" />
                  <p className="text-xs text-amber-700">Sin tratamientos activos. Puedes agendar una valoración.</p>
                </div>
              )}
              <Select value={selectedPlan?.id || ""} onValueChange={handleSelectPlan}>
                <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar servicio..." /></SelectTrigger>
                <SelectContent>
                  <div className="px-2 py-1.5 text-xs font-semibold text-slate-400">Valoraciones</div>
                  <SelectItem value="valoracion_corporal">
                    <span className="font-medium">Valoración Corporal</span>
                    <span className="text-slate-400 ml-2 text-xs">· Valoración</span>
                  </SelectItem>
                  <SelectItem value="valoracion_facial">
                    <span className="font-medium">Valoración Facial</span>
                    <span className="text-slate-400 ml-2 text-xs">· Valoración</span>
                  </SelectItem>
                  {tratamientos.length > 0 && (
                    <>
                      <div className="px-2 py-1.5 text-xs font-semibold text-slate-400 border-t mt-1 pt-2">Tratamientos del paciente</div>
                      {tratamientos.map(t => (
                        <SelectItem key={t.id} value={t.id}>
                          <span className="font-medium">{t.treatment_name}</span>
                          <span className="text-slate-400 ml-2 text-xs">· {t.treatment_type} · {t.completed_sessions || 0}/{t.total_sessions || "?"} sesiones</span>
                        </SelectItem>
                      ))}
                    </>
                  )}
                </SelectContent>
              </Select>
            </>)}
          </div>

          {/* Número de sesión automático */}
          {selectedPlan && !selectedPlan._esValoracion && (
            <div>
              <Label>Número de Sesión</Label>
              {loadingCitas ? (
                <div className="flex items-center gap-2 mt-1 text-sm text-slate-500"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Calculando sesión...</div>
              ) : (
                <div className="mt-1 flex items-center gap-3 p-3 bg-gradient-to-r from-teal-50 to-teal-100 border border-teal-200 rounded-xl">
                  <span className="text-2xl font-bold text-teal-700">{proximaSesion}</span>
                  <div>
                    <p className="text-sm font-medium text-teal-800">Sesión #{proximaSesion}</p>
                    <p className="text-xs text-teal-600">{proximaSesion - 1} sesiones previas agendadas{selectedPlan.total_sessions ? ` · ${selectedPlan.total_sessions} totales en el plan` : ""}</p>
                  </div>
                  <Badge className="ml-auto bg-teal-200 text-teal-800 text-xs">Automático</Badge>
                </div>
              )}
            </div>
          )}

          {/* Fecha y hora */}
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Fecha *</Label><Input required type="date" value={form.fecha} onChange={e => setForm(p=>({...p, fecha: e.target.value}))} className="mt-1 rounded-xl" /></div>
            <div><Label>Hora *</Label><Input required type="time" value={form.hora} onChange={e => setForm(p=>({...p, hora: e.target.value}))} className="mt-1 rounded-xl" /></div>
            <div>
              <Label>Duración (min)</Label>
              <Input
                type="number"
                min="1"
                value={form.duracion}
                onChange={e => setForm(p=>({...p, duracion: e.target.value}))}
                placeholder={selectedPlan ? "Del servicio" : "60"}
                className="mt-1 rounded-xl"
              />
              {selectedPlan && form.duracion && (
                <p className="text-xs text-slate-400 mt-0.5">Valor del servicio · editable</p>
              )}
            </div>
            <div><Label>Estado</Label>
              <Select value={form.estado} onValueChange={v => setForm(p=>({...p, estado: v}))}>
                <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>{["Pendiente","Confirmada","Completada","Cancelada"].map(s=><SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label>Profesional</Label>
            <Select value={form.profesional} onValueChange={v => setForm(p=>({...p, profesional: v}))}>
              <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar profesional..." /></SelectTrigger>
              <SelectContent>
                {empleados.map(e => (
                  <SelectItem key={e.id} value={`${e.nombre} ${e.apellido}`}>
                    {e.nombre} {e.apellido}{e.especialidad ? ` · ${e.especialidad}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div><Label>Notas</Label><Input value={form.notas} onChange={e => setForm(p=>({...p, notas: e.target.value}))} className="mt-1 rounded-xl" placeholder="Observaciones..." /></div>

          {citaCreada && (
            <div className="border-t border-slate-100 pt-4 mt-2">
              <h4 className="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-teal-600" />
                Información de Auditoría
              </h4>
              <div className="grid grid-cols-2 gap-3 bg-slate-50 rounded-xl p-3">
                <div className="space-y-0.5">
                  <p className="text-xs text-slate-400">Creado por</p>
                  <p className="text-xs font-medium text-slate-700">{citaCreada.created_by || "—"}</p>
                </div>
                <div className="space-y-0.5">
                  <p className="text-xs text-slate-400">Fecha creación</p>
                  <p className="text-xs font-medium text-slate-700 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {citaCreada.created_date ? fmtFechaHora(citaCreada.created_date, regionalConfig) : "—"}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={handleClose} className="rounded-xl">Cancelar</Button>
            <Button type="submit" disabled={createMutation.isPending || !selectedPaciente || !selectedPlan || loadingCitas} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
              {createMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Guardar Cita
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}