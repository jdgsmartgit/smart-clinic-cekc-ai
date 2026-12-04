import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { fmtFechaHora } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";
import { useTenant } from "@/lib/TenantContext";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Loader2, Trash2 } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { filtrarServiciosElegibles, evaluarElegibilidadServicio } from "@/lib/elegibilidadServicio";

const VALORACIONES = [
  { id: "valoracion_corporal", nombre: "Valoración Corporal" },
  { id: "valoracion_facial", nombre: "Valoración Facial" },
];

export default function EditCitaForm({ cita, open, onClose }) {
  const { config: regionalConfig } = useRegional();
  const { scopeData } = useTenant();
  const queryClient = useQueryClient();
  const tenantId = scopeData()?.tenant_id;
  const [form, setForm] = useState({});
  const [verTodos, setVerTodos] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const nowTs = () => {
    const now = new Date();
    const bog = new Date(now.toLocaleString("en-US", { timeZone: "America/Bogota" }));
    const p = n => String(n).padStart(2, "0");
    return `${bog.getFullYear()}-${p(bog.getMonth()+1)}-${p(bog.getDate())} ${p(bog.getHours())}:${p(bog.getMinutes())}`;
  };

  useEffect(() => {
    if (cita) setForm({ ...cita });
    setSubmitError("");
  }, [cita]);

  const { data: empleados = [] } = useQuery({
    queryKey: ["empleados"],
    queryFn: () => base44.entities.Empleado.filter({ estado: "Activo" })
  });

  // Planes de tratamiento del paciente para poder cambiar el tratamiento de la cita
  const { data: planesPaciente = [] } = useQuery({
    queryKey: ["planes_cita_edit", cita?.paciente_id],
    queryFn: () => base44.entities.TreatmentPlan.filter({ patient_id: cita.paciente_id }),
    enabled: !!cita?.paciente_id
  });

  // Catálogo de servicios disponibles para venta (solo al activar "ver todos")
  const { data: serviciosCatalogo = [] } = useQuery({
    queryKey: ["servicios_catalogo", tenantId],
    queryFn: () => base44.entities.Servicio.filter({ tenant_id: tenantId }, "nombre", 500),
    enabled: !!tenantId && open && (!form.treatment_plan_id || verTodos)
  });
  const { data: configServiciosRows = [] } = useQuery({
    queryKey: ["configuracion_servicios", tenantId],
    queryFn: () => base44.entities.ConfiguracionServicios.filter({ tenant_id: tenantId }, "-fecha_modificacion", 1),
    enabled: !!tenantId
  });
  const configServicios = configServiciosRows[0] || { disponibilidad_comercial_activa: true };
  const serviciosElegibles = filtrarServiciosElegibles(serviciosCatalogo, configServicios, "AGENDA");
  const servicioSeleccionado = useMemo(
    () => serviciosCatalogo.find(s => s.nombre === form.servicio && !form.treatment_plan_id) || null,
    [serviciosCatalogo, form.servicio, form.treatment_plan_id]
  );
  const { data: sesionesServicioEdit = [] } = useQuery({
    queryKey: ["sesiones_servicio_edit", servicioSeleccionado?.id],
    queryFn: () => base44.entities.SesionServicio.filter({ servicio_id: servicioSeleccionado.id }),
    enabled: !!servicioSeleccionado?.id
  });
  useEffect(() => {
    if (!servicioSeleccionado) return;
    const numero = Number(form.numero_sesion);
    const sesion = sesionesServicioEdit.find(s => Number(s.numero_sesion) === numero);
    const duracionSesion = Number(sesion?.duracion_minutos);
    const duracionGeneral = Number(servicioSeleccionado.duracion_minutos);
    const efectiva = Number.isFinite(duracionSesion) && duracionSesion > 0 ? duracionSesion : duracionGeneral;
    setForm(p => ({ ...p, duracion: Number.isFinite(efectiva) && efectiva > 0 ? String(efectiva) : "" }));
  }, [servicioSeleccionado, sesionesServicioEdit, form.numero_sesion]);

  // Evolución por Sesión es la fuente de verdad del progreso del tratamiento.
  const { data: sesionesPlan = [], isLoading: loadingProgreso } = useQuery({
    queryKey: ["sesiones_plan_edit", form.treatment_plan_id, cita?.paciente_id],
    queryFn: () => base44.entities.SessionEvolution.filter({ treatment_plan_id: form.treatment_plan_id, patient_id: cita.paciente_id }),
    enabled: !!cita?.paciente_id && !!form.treatment_plan_id
  });

  const { data: todasCitasPaciente = [] } = useQuery({
    queryKey: ["citas_paciente_edit", cita?.paciente_id],
    queryFn: () => base44.entities.Cita.filter({ paciente_id: cita.paciente_id }),
    enabled: !!cita?.paciente_id
  });

  const plan = useMemo(() => planesPaciente.find(p => p.id === form.treatment_plan_id) || null, [planesPaciente, form.treatment_plan_id]);

  const sesionesEfectivas = useMemo(() => form.treatment_plan_id ? sesionesPlan.length : null, [sesionesPlan, form.treatment_plan_id]);

  const totalSesionesPlan = plan?.total_sessions || 0;
  const esTratamientoCompletado = useMemo(() => {
    if (!plan) return false;
    if (plan.status === "Completado") return true;
    if (totalSesionesPlan > 0 && (sesionesEfectivas || 0) >= totalSesionesPlan) return true;
    return false;
  }, [plan, totalSesionesPlan, sesionesEfectivas]);

  // Cálculo de la próxima sesión sugerida para este plan
  const sugerenciaSesion = useMemo(() => {
    if (!form.treatment_plan_id || !plan) return null;
    // Si el tratamiento ya está completado, no hay más citas ni sugerencia
    if (esTratamientoCompletado) return null;

    const tomadas = sesionesPlan.filter(s => s.treatment_plan_id === form.treatment_plan_id);
    const numerosTomados = new Set(tomadas.map(s => s.session_number));
    const pendientes = todasCitasPaciente
      .filter(c => c.id !== cita?.id && c.treatment_plan_id === form.treatment_plan_id && ['Inasistencia', 'Reprogramada'].includes(c.estado) && !c.cita_realizada && c.numero_sesion && !numerosTomados.has(c.numero_sesion))
      .map(c => c.numero_sesion)
      .sort((a, b) => a - b);
    
    const maxTomada = Math.max(0, ...tomadas.map(s => s.session_number || 0));
    const siguiente = pendientes[0] || (maxTomada + 1);
    if (totalSesionesPlan > 0 && siguiente > totalSesionesPlan) return null;
    return siguiente;
  }, [sesionesPlan, todasCitasPaciente, form.treatment_plan_id, plan, cita?.id, esTratamientoCompletado, totalSesionesPlan]);

  const valorSeleccionado = useMemo(() => {
    if (form.treatment_plan_id) return form.treatment_plan_id;
    const valoracion = VALORACIONES.find(v => v.nombre === form.servicio);
    if (valoracion) return valoracion.id;
    const servicio = serviciosCatalogo.find(s => s.nombre === form.servicio);
    return servicio?.id || "";
  }, [form.treatment_plan_id, form.servicio, serviciosCatalogo]);

  const handleToggleVerTodos = (valor) => {
    setVerTodos(valor);
    if (!valor && serviciosCatalogo.some(s => s.nombre === form.servicio)) {
      setForm(p => ({ ...p, servicio: "", treatment_plan_id: null, numero_sesion: "" }));
    }
  };

  const handleSelectTratamiento = (id) => {
    const valoracion = VALORACIONES.find(v => v.id === id);
    if (valoracion) { setForm(p => ({ ...p, servicio: valoracion.nombre, treatment_plan_id: null, numero_sesion: "" })); return; }
    const servicio = serviciosCatalogo.find(s => s.id === id && evaluarElegibilidadServicio(s, configServicios, "AGENDA").elegible);
    if (servicio) { setForm(p => ({ ...p, servicio: servicio.nombre, treatment_plan_id: null, numero_sesion: "", duracion: servicio.duracion_minutos > 0 ? String(servicio.duracion_minutos) : "" })); return; }
    const planSel = planesPaciente.find(p => p.id === id);
    if (planSel) {
      // Si el plan a seleccionar no es el plan original de esta cita y ya está finalizado, bloquear
      const tomadas = todasCitasPaciente ? sesionesPlan.filter(s => s.treatment_plan_id === planSel.id).length : 0;
      const total = planSel.total_sessions || 0;
      const esCompletado = (total > 0 && tomadas >= total) || planSel.status === "Completado";
      if (esCompletado && cita?.treatment_plan_id !== planSel.id) {
        toast.warning("Este tratamiento ya está completado y finalizado.");
        return;
      }
      setForm(p => ({
        ...p,
        servicio: planSel.treatment_name,
        treatment_plan_id: planSel.id,
        // Si cambia de tratamiento, limpiar número para que tome la sugerencia del nuevo plan
        numero_sesion: p.treatment_plan_id === planSel.id ? p.numero_sesion : ""
      }));
    }
  };

  const updateMutation = useMutation({
    mutationFn: async (data) => {
      const updated = await base44.functions.invoke("guardarCitaAgenda", { action: "actualizar", cita_id: cita.id, cambios: data });
      if (['Inasistencia', 'Reprogramada'].includes(data.estado) && data.cita_realizada && data.treatment_plan_id && data.numero_sesion) {
        await base44.functions.invoke("sincronizarSesionCita", { action: "citaRealizada", cita_id: cita.id });
      }
      return updated;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["citas"] });
      queryClient.invalidateQueries({ queryKey: ["sessions"] });
      queryClient.invalidateQueries({ queryKey: ["sesiones_plan_edit"] });
      queryClient.invalidateQueries({ queryKey: ["treatments"] });
      toast.success("Cita actualizada");
      onClose();
    },
    onError: (err) => {
      const message = err?.response?.data?.error || err?.data?.error || err?.message || "No fue posible actualizar la cita.";
      setSubmitError(message);
      toast.error(message);
    }
  });

  const deleteMutation = useMutation({
    mutationFn: () => base44.functions.invoke("guardarCitaAgenda", { action: "eliminar", cita_id: cita.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["citas"] });
      queryClient.invalidateQueries({ queryKey: ["citas-patient"] });
      queryClient.invalidateQueries({ queryKey: ["citas_paciente_edit"] });
      toast.success("Cita eliminada");
      onClose();
    },
    onError: (err) => {
      const message = err?.response?.data?.error || err?.data?.error || err?.message || "No fue posible eliminar la cita.";
      setSubmitError(message);
      toast.error(message);
    }
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError("");
    const user = await base44.auth.me().catch(() => null);
    const numSesionFinal = form.treatment_plan_id
      ? (form.numero_sesion !== undefined && form.numero_sesion !== ""
          ? parseInt(form.numero_sesion)
          : (esTratamientoCompletado ? null : (sugerenciaSesion || null)))
      : (servicioSeleccionado && form.numero_sesion !== "" && form.numero_sesion != null ? Number(form.numero_sesion) : null);
    if (servicioSeleccionado && !(Number(form.duracion) > 0)) {
      toast.error("El servicio no tiene duración efectiva configurada. Completa su duración antes de guardar.");
      return;
    }

    updateMutation.mutate({
      ...form,
      numero_sesion: numSesionFinal,
      ...scopeData(),
      modificado_por: user?.email || user?.full_name || "",
      fecha_modificacion: nowTs(),
    });
  };

  if (!cita) return null;

  return (
    <Dialog open={open} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-2xl w-[calc(100%-2rem)] max-h-[94vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6 pb-2 shrink-0 border-b border-slate-100">
          <DialogTitle>Editar Cita</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          <div>
            <Label>Paciente</Label>
            <Input value={form.paciente_nombre || ""} disabled className="mt-1 rounded-xl bg-slate-50" />
          </div>
          <div>
            <Label>Servicio / Tratamiento</Label>
            <div className="flex items-center justify-between gap-3 p-3 mt-1 mb-2 bg-slate-50 border border-slate-200 rounded-xl">
              <div className="min-w-0">
                <Label htmlFor="ver_todos_edit" className="cursor-pointer font-medium text-slate-700">Ver todos los tratamientos</Label>
                <p className="text-xs text-slate-400 mt-0.5">Permite seleccionar un servicio disponible para venta aunque no esté facturado.</p>
              </div>
              <Switch id="ver_todos_edit" checked={verTodos} onCheckedChange={handleToggleVerTodos} />
            </div>
            <Select value={valorSeleccionado} onValueChange={handleSelectTratamiento}>
              <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar servicio..." /></SelectTrigger>
              <SelectContent>
                {planesPaciente.length > 0 && (
                  <>
                    <div className="px-2 py-1.5 text-xs font-semibold text-slate-400">Tratamientos vigentes</div>
                    {[...planesPaciente]
                      .sort((a, b) => (a.treatment_name || "").localeCompare(b.treatment_name || "", "es", { sensitivity: "base" }))
                      .map(t => {
                        const esCompletado = t.status === "Completado" || (t.total_sessions > 0 && (t.completed_sessions || 0) >= t.total_sessions);
                        const disabled = esCompletado && cita?.treatment_plan_id !== t.id;
                        return (
                          <SelectItem key={t.id} value={t.id} disabled={disabled} className={disabled ? "opacity-50 cursor-not-allowed" : ""}>
                            <div className="flex flex-col gap-0.5">
                              <div className="flex items-center gap-2">
                                <span className="font-medium">{t.treatment_name}</span>
                                {esCompletado && <span className="text-[10px] font-bold bg-slate-200 text-slate-600 rounded px-1 py-0.5">FINALIZADO</span>}
                              </div>
                              <span className="text-slate-400 text-xs">{t.treatment_type}{t.status ? ` · ${t.status}` : ""}</span>
                            </div>
                          </SelectItem>
                        );
                      })}
                  </>
                )}
                {verTodos && (serviciosCatalogo.some(s => s.estado_comercial === "ACTIVO") || serviciosCatalogo.some(s => s.nombre === form.servicio)) && (
                  <>
                    <div className="px-2 py-1.5 text-xs font-semibold text-slate-400 border-t mt-1 pt-2">Servicios disponibles para venta</div>
                    {servicioSeleccionado && servicioSeleccionado.estado_comercial !== "ACTIVO" && (
                      <SelectItem value={servicioSeleccionado.id} disabled>{servicioSeleccionado.nombre} · No disponible (cita existente)</SelectItem>
                    )}
                    {[...serviciosElegibles]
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
                {VALORACIONES.map(v => (
                  <SelectItem key={v.id} value={v.id}>{v.nombre}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {servicioSeleccionado && sesionesServicioEdit.length > 0 && (
            <div>
              <Label>Sesión del servicio</Label>
              <Select value={form.numero_sesion == null || form.numero_sesion === "" ? "" : String(form.numero_sesion)} onValueChange={value => setForm(p => ({ ...p, numero_sesion: Number(value) }))}>
                <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar sesión (opcional)" /></SelectTrigger>
                <SelectContent>{[...sesionesServicioEdit].sort((a,b) => Number(a.numero_sesion) - Number(b.numero_sesion)).map(s => <SelectItem key={s.id} value={String(s.numero_sesion)}>Sesión {s.numero_sesion}{s.duracion_minutos > 0 ? ` · ${s.duracion_minutos} min` : " · usa duración general"}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}
          {form.treatment_plan_id && (
            <div>
              <div className="flex items-center justify-between">
                <Label>Número de Sesión</Label>
                {!esTratamientoCompletado && sugerenciaSesion && Number(form.numero_sesion) !== sugerenciaSesion && (
                  <button
                    type="button"
                    onClick={() => setForm(p => ({ ...p, numero_sesion: sugerenciaSesion }))}
                    className="text-xs text-teal-600 hover:text-teal-700 font-medium underline"
                  >
                    Usar siguiente sugerida (#{sugerenciaSesion})
                  </button>
                )}
              </div>
              {esTratamientoCompletado ? (
                <div className="mt-1 flex items-center gap-3 p-3 bg-slate-100 border border-slate-200 rounded-xl">
                  <Input
                    type="number"
                    disabled
                    value={form.numero_sesion || ""}
                    className="w-20 bg-slate-200/60 text-center font-bold text-slate-500 cursor-not-allowed"
                  />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-slate-700">
                      {form.numero_sesion ? `Sesión #${form.numero_sesion}` : "Tratamiento completado"}
                    </p>
                    <p className="text-xs text-slate-500">
                      Este tratamiento ya ha completado todas sus sesiones programadas ({sesionesEfectivas || totalSesionesPlan}/{totalSesionesPlan}). No se admiten nuevas sesiones.
                    </p>
                  </div>
                  <Badge className="ml-auto bg-emerald-100 text-emerald-800 text-xs">
                    Completado
                  </Badge>
                </div>
              ) : (
                <div className="mt-1 flex items-center gap-3 p-3 bg-gradient-to-r from-teal-50 to-teal-100 border border-teal-200 rounded-xl">
                  <Input
                    type="number"
                    min="1"
                    value={form.numero_sesion ?? sugerenciaSesion ?? ""}
                    onChange={e => setForm(p => ({ ...p, numero_sesion: e.target.value ? parseInt(e.target.value) : "" }))}
                    className="w-20 bg-white text-center font-bold text-teal-700"
                  />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-teal-800">
                      Sesión #{form.numero_sesion ?? sugerenciaSesion ?? "—"}
                    </p>
                    <p className="text-xs text-teal-600">
                      {sugerenciaSesion
                        ? `Calculada a partir de las evoluciones registradas (${sesionesEfectivas || 0} tomadas).`
                        : "Sugerida según las evoluciones registradas."}
                    </p>
                  </div>
                  {sugerenciaSesion && (
                    <Badge className="ml-auto bg-teal-200 text-teal-800 text-xs">
                      {Number(form.numero_sesion) === sugerenciaSesion ? "Sugerida" : `Siguiente: #${sugerenciaSesion}`}
                    </Badge>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Progreso del plan de tratamiento */}
          {form.treatment_plan_id && plan && sesionesEfectivas !== null && (
            <div>
              <Label>Progreso del Tratamiento</Label>
              {loadingProgreso ? (
                <div className="flex items-center gap-2 mt-1 text-sm text-slate-500"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Calculando...</div>
              ) : (() => {
                const total = plan.total_sessions || 0;
                const tomadas = sesionesEfectivas;
                const finalizado = total > 0 && tomadas >= total;
                const pct = total > 0 ? Math.min(100, Math.round((tomadas / total) * 100)) : 0;
                return (
                  <div className={`mt-1 p-3 rounded-xl border ${finalizado ? "bg-emerald-50 border-emerald-200" : "bg-teal-50 border-teal-200"}`}>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium text-slate-700">{plan.treatment_name}</span>
                      {finalizado
                        ? <Badge className="bg-emerald-100 text-emerald-700 text-xs">FINALIZADO</Badge>
                        : <Badge className="bg-teal-100 text-teal-700 text-xs">{tomadas}/{total} sesiones</Badge>
                      }
                    </div>
                    <div className="w-full bg-slate-200 rounded-full h-2">
                      <div
                        className={`h-2 rounded-full transition-all ${finalizado ? "bg-emerald-500" : "bg-teal-500"}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      {tomadas} sesiones realizadas · {Math.max(0, total - tomadas)} restantes ({pct}%)
                    </p>
                  </div>
                );
              })()}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Fecha *</Label><Input required type="date" value={form.fecha || ""} onChange={e => setForm(p=>({...p, fecha: e.target.value}))} className="mt-1 rounded-xl" /></div>
            <div><Label>Hora *</Label><Input required type="time" value={form.hora || ""} onChange={e => setForm(p=>({...p, hora: e.target.value}))} className="mt-1 rounded-xl" /></div>
            <div><Label>Duración (min)</Label><Input type="number" value={form.duracion || ""} disabled={!!servicioSeleccionado} onChange={e => setForm(p=>({...p, duracion: e.target.value}))} className="mt-1 rounded-xl" />{servicioSeleccionado && <p className="text-xs text-slate-500 mt-1">Calculada desde la sesión o la duración general del servicio.</p>}</div>
            <div><Label>Estado</Label>
              <Select value={form.estado || "Pendiente"} onValueChange={v => setForm(p=>({...p, estado: v}))}>
                <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>{["Pendiente","Confirmada","Completada","Cancelada","Inasistencia","Reprogramada"].map(s=><SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label>Profesional</Label>
            <Select value={form.profesional || ""} onValueChange={v => setForm(p=>({...p, profesional: v}))}>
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
          <div><Label>Notas</Label><Input value={form.notas || ""} onChange={e => setForm(p=>({...p, notas: e.target.value}))} className="mt-1 rounded-xl" placeholder="Observaciones..." /></div>

          {/* Cita realizada */}
          {(() => {
            const estadosEspeciales = ["Inasistencia", "Reprogramada"];
            const habilitado = estadosEspeciales.includes(form.estado);
            return (
              <div className={`flex items-center gap-3 p-3 rounded-xl border ${habilitado ? "bg-blue-50 border-blue-200" : "bg-slate-50 border-slate-100 opacity-50"}`}>
                <Checkbox
                  id="cita_realizada"
                  checked={!!form.cita_realizada}
                  onCheckedChange={v => habilitado && setForm(p => ({ ...p, cita_realizada: v }))}
                  disabled={!habilitado}
                />
                <div>
                  <Label htmlFor="cita_realizada" className={`cursor-pointer font-medium ${habilitado ? "text-blue-800" : "text-slate-500"}`}>
                    Cita realizada
                  </Label>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {habilitado
                      ? "Marcar para crear su evolución y contar la sesión en el plan de tratamiento"
                      : "Solo disponible cuando el estado es Inasistencia o Reprogramada"}
                  </p>
                </div>
              </div>
            );
          })()}

          {/* Auditoría - Campos personalizados */}
          <div className="border-t border-slate-100 pt-4 mt-2">
            <h4 className="text-sm font-semibold text-slate-700 mb-3">Información de Auditoría</h4>
            <div className="grid grid-cols-2 gap-3 bg-slate-50 rounded-xl p-3">
              <div className="space-y-0.5">
                <p className="text-xs text-slate-400">Creado por</p>
                <p className="text-xs font-medium text-slate-700">{cita.creado_por || "—"}</p>
              </div>
              <div className="space-y-0.5">
                <p className="text-xs text-slate-400">Fecha creación</p>
                <p className="text-xs font-medium text-slate-700">{cita.fecha_creacion || "—"}</p>
              </div>
              <div className="space-y-0.5">
                <p className="text-xs text-slate-400">Modificado por</p>
                <p className="text-xs font-medium text-slate-700">{cita.modificado_por || "—"}</p>
              </div>
              <div className="space-y-0.5">
                <p className="text-xs text-slate-400">Fecha modificación</p>
                <p className="text-xs font-medium text-slate-700">{cita.fecha_modificacion || "—"}</p>
              </div>
            </div>
          </div>

          </div>
          <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 shrink-0 space-y-3">
            {submitError && (
              <div role="alert" aria-live="assertive" className="rounded-xl border-2 border-red-300 bg-red-50 px-4 py-3 text-base font-semibold text-red-800 shadow-sm">
                {submitError}
              </div>
            )}
            <div className="flex justify-between gap-2">
            <Button type="button" variant="destructive" size="sm" onClick={() => { if (window.confirm("¿Confirmas que deseas eliminar esta cita? Esta acción no se puede deshacer.")) deleteMutation.mutate(); }} disabled={deleteMutation.isPending || updateMutation.isPending} className="rounded-xl" aria-label="Eliminar cita" title="Eliminar cita">
              {deleteMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={onClose} className="rounded-xl">Cancelar</Button>
              <Button type="submit" disabled={updateMutation.isPending || deleteMutation.isPending || !form.servicio} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                {updateMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                Guardar Cambios
              </Button>
            </div>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}