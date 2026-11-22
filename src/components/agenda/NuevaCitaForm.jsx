import { useState, useMemo, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Search, User, Loader2, Info, Calendar, Clock } from "lucide-react";
import { toast } from "sonner";

const emptyForm = { fecha: "", hora: "", duracion: "60", profesional: "", estado: "Pendiente", notas: "", numero_sesion: "" };

import { fmtFechaHora } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";
import { useTenant } from "@/lib/TenantContext";

export default function NuevaCitaForm({ open, onClose }) {
  const { config: regionalConfig } = useRegional();
  const { scopeData } = useTenant();
  const queryClient = useQueryClient();
  const tenantId = scopeData()?.tenant_id;
  const [search, setSearch] = useState("");
  const [showList, setShowList] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [selectedPaciente, setSelectedPaciente] = useState(null);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [verTodos, setVerTodos] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [submitError, setSubmitError] = useState("");
  const { data: sesionesServicio = [] } = useQuery({
    queryKey: ["sesiones_servicio_agenda", selectedPlan?.id],
    queryFn: () => base44.entities.SesionServicio.filter({ servicio_id: selectedPlan.id }),
    enabled: !!selectedPlan?._esServicio
  });
  useEffect(() => {
    if (!selectedPlan?._esServicio) return;
    const numero = Number(form.numero_sesion);
    const sesion = sesionesServicio.find(s => Number(s.numero_sesion) === numero);
    const duracionSesion = Number(sesion?.duracion_minutos);
    const duracionGeneral = Number(selectedPlan.duracion_minutos);
    const efectiva = Number.isFinite(duracionSesion) && duracionSesion > 0 ? duracionSesion : duracionGeneral;
    setForm(p => ({ ...p, duracion: Number.isFinite(efectiva) && efectiva > 0 ? String(efectiva) : "" }));
  }, [selectedPlan, sesionesServicio, form.numero_sesion]);

  // Timestamp auditoría Colombia
  const nowTs = () => {
    const now = new Date();
    const bog = new Date(now.toLocaleString("en-US", { timeZone: "America/Bogota" }));
    const p = n => String(n).padStart(2, "0");
    return `${bog.getFullYear()}-${p(bog.getMonth()+1)}-${p(bog.getDate())} ${p(bog.getHours())}:${p(bog.getMinutes())}`;
  };

  const { filtroSede } = useTenant();
  const filtro = filtroSede();

  // All patients
  const { data: empleados = [] } = useQuery({
    queryKey: ["empleados", filtro.empresa_id],
    queryFn: () => filtro.empresa_id
      ? base44.entities.Empleado.filter({ empresa_id: filtro.empresa_id, estado: "Activo" })
      : base44.entities.Empleado.filter({ estado: "Activo" })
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

  // Catálogo de servicios disponibles para venta (solo al activar "ver todos")
  const { data: serviciosCatalogo = [] } = useQuery({
    queryKey: ["servicios_catalogo", tenantId],
    queryFn: () => base44.entities.Servicio.filter({ tenant_id: tenantId }, "nombre", 500),
    enabled: !!tenantId && verTodos
  });
  const { data: configServiciosRows = [] } = useQuery({
    queryKey: ["configuracion_servicios", tenantId],
    queryFn: () => base44.entities.ConfiguracionServicios.filter({ tenant_id: tenantId }, "-fecha_modificacion", 1),
    enabled: !!tenantId
  });
  const configServicios = configServiciosRows[0] || { mostrar_invasivos: false, disponibilidad_comercial_activa: true };
  const serviciosElegibles = serviciosCatalogo.filter(s => configServicios.disponibilidad_comercial_activa !== false && s.disponible_comercialmente !== false && s.is_invasive !== true && (s.estado_comercial || (s.activo === false ? "INACTIVO" : "ACTIVO")) === "ACTIVO");

  // Evolución por Sesión es la fuente de verdad del progreso.
  const { data: sesionesPaciente = [], isLoading: loadingSesiones } = useQuery({
    queryKey: ["sesiones_paciente", selectedPaciente?.id],
    queryFn: () => base44.entities.SessionEvolution.filter({ patient_id: selectedPaciente.id }),
    enabled: !!selectedPaciente
  });

  const { data: todasCitasPaciente = [] } = useQuery({
    queryKey: ["citas_paciente", selectedPaciente?.id],
    queryFn: () => base44.entities.Cita.filter({ paciente_id: selectedPaciente.id }),
    enabled: !!selectedPaciente
  });

  const sesionesXPlan = useMemo(() => sesionesPaciente.reduce((map, session) => {
    map[session.treatment_plan_id] = (map[session.treatment_plan_id] || 0) + 1;
    return map;
  }, {}), [sesionesPaciente]);

  const totalSesionesPlan = selectedPlan?.total_sessions || 0;
  const tomadasPlan = useMemo(() => {
    if (!selectedPlan) return 0;
    return sesionesPaciente.filter(s => s.treatment_plan_id === selectedPlan.id).length;
  }, [sesionesPaciente, selectedPlan]);

  const esPlanCompletado = useMemo(() => {
    if (!selectedPlan || selectedPlan._esValoracion || selectedPlan._esServicio) return false;
    if (selectedPlan.status === "Completado") return true;
    if (totalSesionesPlan > 0 && tomadasPlan >= totalSesionesPlan) return true;
    return false;
  }, [selectedPlan, totalSesionesPlan, tomadasPlan]);

  const sugerenciaSesion = useMemo(() => {
    if (!selectedPlan || selectedPlan._esValoracion || selectedPlan._esServicio || esPlanCompletado) {
      return { numero: null, pendiente: false };
    }
    const tomadas = sesionesPaciente.filter(s => s.treatment_plan_id === selectedPlan.id);
    const numerosTomados = new Set(tomadas.map(s => s.session_number));
    const pendientes = todasCitasPaciente
      .filter(c => c.treatment_plan_id === selectedPlan.id && ['Inasistencia', 'Reprogramada'].includes(c.estado) && !c.cita_realizada && c.numero_sesion && !numerosTomados.has(c.numero_sesion))
      .map(c => c.numero_sesion)
      .sort((a, b) => a - b);
    const siguiente = pendientes[0] || Math.max(0, ...tomadas.map(s => s.session_number || 0)) + 1;
    if (totalSesionesPlan > 0 && siguiente > totalSesionesPlan) {
      return { numero: null, pendiente: false };
    }
    return { numero: siguiente, pendiente: pendientes.length > 0 };
  }, [sesionesPaciente, todasCitasPaciente, selectedPlan, esPlanCompletado, totalSesionesPlan]);

  const proximaSesion = sugerenciaSesion.numero;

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
    mutationFn: (data) => base44.functions.invoke("guardarCitaAgenda", { action: "crear", cita: data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["citas"] });
      toast.success("Cita agendada correctamente");
      handleClose();
    },
    onError: (err) => {
      const message = err?.response?.data?.error || err?.data?.error || err?.message || "No fue posible guardar la cita.";
      setSubmitError(message);
      toast.error(message);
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

  const handleToggleVerTodos = (valor) => {
    setVerTodos(valor);
    if (!valor && selectedPlan?._esServicio) setSelectedPlan(null);
  };

  const handleSelectPlan = (planId) => {
    const valoracion = VALORACIONES.find(v => v.id === planId);
    if (valoracion) { setSelectedPlan(valoracion); setForm(p => ({ ...p, numero_sesion: "" })); return; }
    const servicio = serviciosCatalogo.find(s => s.id === planId && (s.estado_comercial || (s.activo === false ? "INACTIVO" : "ACTIVO")) === "ACTIVO");
    if (servicio) { setSelectedPlan({ ...servicio, treatment_name: servicio.nombre, _esServicio: true }); setForm(p => ({ ...p, numero_sesion: "", duracion: servicio.duracion_minutos > 0 ? String(servicio.duracion_minutos) : "" })); return; }
    const plan = tratamientos.find(t => t.id === planId);
    if (!plan) return;
    // Bloquear planes finalizados
    const tomadas = sesionesXPlan[plan.id] || 0;
    const total = plan.total_sessions || 0;
    const completadoPorEstado = plan.status === "Completado";
    if ((total > 0 && tomadas >= total) || completadoPorEstado) {
      toast.warning("Este tratamiento ya está finalizado (todas las sesiones completadas)");
      return;
    }
    setSelectedPlan(plan);
    setForm(p => ({ ...p, numero_sesion: "" }));
  };

  const handleClose = () => {
    setSearch("");
    setShowList(false);
    setSelectedPaciente(null);
    setSelectedPlan(null);
    setVerTodos(false);
    setForm(emptyForm);
    setSubmitError("");
    setCitaCreada(null);
    onClose();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError("");
    if (!selectedPaciente) { toast.error("Selecciona un paciente"); return; }
    if (!selectedPlan) { toast.error("Selecciona un servicio/tratamiento"); return; }
    if (!form.fecha) { toast.error("Selecciona una fecha"); return; }
    if (!form.hora) { toast.error("Selecciona una hora"); return; }
    if (selectedPlan?._esServicio && !(Number(form.duracion) > 0)) { toast.error("El servicio no tiene duración efectiva configurada. Completa su duración antes de agendar."); return; }
    const esValoracion = !!selectedPlan._esValoracion;
    const esServicio = !!selectedPlan._esServicio;
    if (!esValoracion && !esServicio && esPlanCompletado) {
      toast.error("No se puede agendar citas para un tratamiento que ya está completado.");
      return;
    }
    const user = await base44.auth.me().catch(() => null);
    createMutation.mutate({
      paciente_id: selectedPaciente.id,
      paciente_nombre: `${selectedPaciente.first_name} ${selectedPaciente.last_name}`,
      servicio: selectedPlan.treatment_name,
      ...(!esValoracion && !esServicio && { treatment_plan_id: selectedPlan.id, numero_sesion: parseInt(form.numero_sesion || proximaSesion) }),
      ...(esServicio && form.numero_sesion ? { numero_sesion: Number(form.numero_sesion) } : {}),
      fecha: form.fecha,
      hora: form.hora,
      duracion: form.duracion,
      profesional: form.profesional,
      estado: form.estado,
      notas: form.notas,
      ...scopeData(),
      creado_por: user?.email || user?.full_name || "",
      fecha_creacion: nowTs(),
    });
  };

  return (
    <Dialog open={open} onOpenChange={o => !o && handleClose()}>
      <DialogContent className="max-w-2xl w-[calc(100%-2rem)] max-h-[94vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6 pb-2 shrink-0 border-b border-slate-100">
          <DialogTitle>Nueva Cita</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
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
              <>{tratamientos.length === 0 && !verTodos && (
                <div className="mt-1 mb-2 flex items-center gap-2 p-2.5 bg-amber-50 rounded-xl">
                  <Info className="w-4 h-4 text-amber-500 shrink-0" />
                  <p className="text-xs text-amber-700">Sin tratamientos vigentes. Puedes agendar una valoración o activar "Ver todos los tratamientos".</p>
                </div>
              )}
              <div className="flex items-center justify-between gap-3 p-3 mb-2 bg-slate-50 border border-slate-200 rounded-xl">
                <div className="min-w-0">
                  <Label htmlFor="ver_todos" className="cursor-pointer font-medium text-slate-700">Ver todos los tratamientos</Label>
                  <p className="text-xs text-slate-400 mt-0.5">Permite agendar un servicio disponible para venta aunque no esté facturado.</p>
                </div>
                <Switch id="ver_todos" checked={verTodos} onCheckedChange={handleToggleVerTodos} />
              </div>
              <Select value={selectedPlan?.id || ""} onValueChange={handleSelectPlan}>
                <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar servicio..." /></SelectTrigger>
                <SelectContent>
                  {tratamientos.length > 0 && (
                    <>
                      <div className="px-2 py-1.5 text-xs font-semibold text-slate-400">Tratamientos vigentes</div>
                      {[...tratamientos]
                        .sort((a, b) => {
                          // Activos primero, finalizados al final
                          const aFin = ((sesionesXPlan[a.id] || 0) >= (a.total_sessions || 0) && a.total_sessions > 0) || a.status === "Completado";
                          const bFin = ((sesionesXPlan[b.id] || 0) >= (b.total_sessions || 0) && b.total_sessions > 0) || b.status === "Completado";
                          if (aFin !== bFin) return aFin ? 1 : -1;
                          return (a.created_date || "").localeCompare(b.created_date || "");
                        })
                        .map(t => {
                          const tomadas = sesionesXPlan[t.id] || 0;
                          const total = t.total_sessions || 0;
                          const finalizado = (total > 0 && tomadas >= total) || t.status === "Completado";
                          const fechaInicio = t.start_date || t.created_date
                            ? new Date(t.start_date || t.created_date).toLocaleDateString("es-CO", { day: "2-digit", month: "short", year: "numeric" })
                            : null;
                          return (
                            <SelectItem key={t.id} value={t.id} disabled={finalizado}
                              className={finalizado ? "opacity-50 cursor-not-allowed" : ""}>
                              <div className="flex flex-col gap-0.5">
                                <div className="flex items-center gap-2">
                                  <span className="font-medium">{t.treatment_name}</span>
                                  {finalizado && <span className="text-[10px] font-bold bg-slate-200 text-slate-500 rounded px-1 py-0.5">FINALIZADO</span>}
                                </div>
                                <span className="text-slate-400 text-xs">
                                  {t.treatment_type}
                                  {" · "}
                                  <span className={finalizado ? "text-emerald-600 font-semibold" : "text-teal-600 font-semibold"}>
                                    {tomadas}/{total || "?"} sesiones
                                  </span>
                                  {fechaInicio && ` · Inicio: ${fechaInicio}`}
                                </span>
                              </div>
                            </SelectItem>
                          );
                        })
                      }
                    </>
                  )}
                  {verTodos && serviciosCatalogo.filter(s => (s.estado_comercial || (s.activo === false ? "INACTIVO" : "ACTIVO")) === "ACTIVO").length > 0 && (
                    <>
                      <div className="px-2 py-1.5 text-xs font-semibold text-slate-400 border-t mt-1 pt-2">Servicios disponibles para venta</div>
                      {[...serviciosCatalogo.filter(s => (s.estado_comercial || (s.activo === false ? "INACTIVO" : "ACTIVO")) === "ACTIVO")]
                        .sort((a, b) => (a.nombre || "").localeCompare(b.nombre || "", "es", { sensitivity: "base" }))
                        .map(s => (
                          <SelectItem key={s.id} value={s.id}>
                            <div className="flex flex-col gap-0.5">
                              <span className="font-medium">{s.nombre}</span>
                              <span className="text-slate-400 text-xs">
                                {s.tipo_servicio}
                                {" · "}
                                <span className="text-amber-600 font-semibold">Sin facturar</span>
                              </span>
                            </div>
                          </SelectItem>
                        ))}
                    </>
                  )}
                  <div className="px-2 py-1.5 text-xs font-semibold text-slate-400 border-t mt-1 pt-2">Valoraciones</div>
                  <SelectItem value="valoracion_corporal">
                    <span className="font-medium">Valoración Corporal</span>
                    <span className="text-slate-400 ml-2 text-xs">· Valoración</span>
                  </SelectItem>
                  <SelectItem value="valoracion_facial">
                    <span className="font-medium">Valoración Facial</span>
                    <span className="text-slate-400 ml-2 text-xs">· Valoración</span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </>)}
          </div>

          {selectedPlan?._esServicio && sesionesServicio.length > 0 && (
            <div>
              <Label>Sesión del servicio</Label>
              <Select value={form.numero_sesion || ""} onValueChange={value => setForm(p => ({ ...p, numero_sesion: value }))}>
                <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar sesión (opcional)" /></SelectTrigger>
                <SelectContent>{[...sesionesServicio].sort((a,b) => Number(a.numero_sesion) - Number(b.numero_sesion)).map(s => <SelectItem key={s.id} value={String(s.numero_sesion)}>Sesión {s.numero_sesion}{s.duracion_minutos > 0 ? ` · ${s.duracion_minutos} min` : " · usa duración general"}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}

          {/* Número de sesión automático */}
          {selectedPlan && !selectedPlan._esValoracion && !selectedPlan._esServicio && (
            <div>
              <Label>Número de Sesión</Label>
              {loadingSesiones ? (
                <div className="flex items-center gap-2 mt-1 text-sm text-slate-500"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Calculando sesión...</div>
              ) : esPlanCompletado ? (
                <div className="mt-1 flex items-center gap-3 p-3 bg-slate-100 border border-slate-200 rounded-xl">
                  <Input
                    type="number"
                    disabled
                    value=""
                    placeholder="—"
                    className="w-20 bg-slate-200/60 text-center font-bold text-slate-500 cursor-not-allowed"
                  />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-slate-700">Tratamiento finalizado</p>
                    <p className="text-xs text-slate-500">
                      Se han completado todas las sesiones ({tomadasPlan}/{totalSesionesPlan}). No es posible agendar nuevas sesiones.
                    </p>
                  </div>
                  <Badge className="ml-auto bg-emerald-100 text-emerald-800 text-xs">Completado</Badge>
                </div>
              ) : (
                <div className="mt-1 flex items-center gap-3 p-3 bg-gradient-to-r from-teal-50 to-teal-100 border border-teal-200 rounded-xl">
                  <Input
                    type="number"
                    min="1"
                    max={totalSesionesPlan || undefined}
                    value={form.numero_sesion || proximaSesion || ""}
                    onChange={e => setForm(p => ({ ...p, numero_sesion: e.target.value }))}
                    className="w-20 bg-white text-center font-bold text-teal-700"
                  />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-teal-800">Sesión #{form.numero_sesion || proximaSesion || "—"}</p>
                    <p className="text-xs text-teal-600">{sugerenciaSesion.pendiente ? "Sesión pendiente sugerida; puedes confirmarla o ajustarla." : "Sugerida según las evoluciones registradas."}</p>
                  </div>
                  {proximaSesion && (
                    <Badge className="ml-auto bg-teal-200 text-teal-800 text-xs">{sugerenciaSesion.pendiente ? "Pendiente" : "Sugerida"}</Badge>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Fecha y hora */}
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Fecha *</Label><Input required type="date" value={form.fecha} onChange={e => setForm(p=>({...p, fecha: e.target.value}))} className="mt-1 rounded-xl" /></div>
            <div><Label>Hora *</Label><Input required type="time" value={form.hora} onChange={e => setForm(p=>({...p, hora: e.target.value}))} className="mt-1 rounded-xl" /></div>
            <div><Label>Duración (min)</Label><Input type="number" value={form.duracion} disabled={!!selectedPlan?._esServicio} onChange={e => setForm(p=>({...p, duracion: e.target.value}))} className="mt-1 rounded-xl" />{selectedPlan?._esServicio && <p className="text-xs text-slate-500 mt-1">Calculada desde la sesión o la duración general del servicio.</p>}</div>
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

          </div>
          <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 shrink-0 space-y-3">
            {submitError && (
              <div role="alert" aria-live="assertive" className="rounded-xl border-2 border-red-300 bg-red-50 px-4 py-3 text-base font-semibold text-red-800 shadow-sm">
                {submitError}
              </div>
            )}
            <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={handleClose} className="rounded-xl">Cancelar</Button>
            <Button type="submit" disabled={createMutation.isPending || !selectedPaciente || !selectedPlan || esPlanCompletado || (loadingSesiones && !selectedPlan?._esValoracion && !selectedPlan?._esServicio)} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
              {createMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Guardar Cita
            </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}