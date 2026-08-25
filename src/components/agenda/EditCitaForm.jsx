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
import { toast } from "sonner";

export default function EditCitaForm({ cita, open, onClose }) {
  const { config: regionalConfig } = useRegional();
  const { scopeData } = useTenant();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({});

  const nowTs = () => {
    const now = new Date();
    const bog = new Date(now.toLocaleString("en-US", { timeZone: "America/Bogota" }));
    const p = n => String(n).padStart(2, "0");
    return `${bog.getFullYear()}-${p(bog.getMonth()+1)}-${p(bog.getDate())} ${p(bog.getHours())}:${p(bog.getMinutes())}`;
  };

  useEffect(() => {
    if (cita) setForm({ ...cita });
  }, [cita]);

  const { data: empleados = [] } = useQuery({
    queryKey: ["empleados"],
    queryFn: () => base44.entities.Empleado.filter({ estado: "Activo" })
  });

  // Evolución por Sesión es la fuente de verdad del progreso del tratamiento.
  const { data: sesionesPlan = [], isLoading: loadingProgreso } = useQuery({
    queryKey: ["sesiones_plan_edit", cita?.treatment_plan_id],
    queryFn: () => base44.entities.SessionEvolution.filter({ treatment_plan_id: cita.treatment_plan_id, patient_id: cita.paciente_id }),
    enabled: !!cita?.paciente_id && !!cita?.treatment_plan_id
  });

  // Plan de tratamiento para saber total de sesiones
  const { data: planData } = useQuery({
    queryKey: ["plan_edit", cita?.treatment_plan_id],
    queryFn: () => base44.entities.TreatmentPlan.filter({ id: cita.treatment_plan_id }),
    enabled: !!cita?.treatment_plan_id
  });
  const plan = planData?.[0] || null;

  const sesionesEfectivas = useMemo(() => cita?.treatment_plan_id ? sesionesPlan.length : null, [sesionesPlan, cita?.treatment_plan_id]);

  const updateMutation = useMutation({
    mutationFn: async (data) => {
      const updated = await base44.entities.Cita.update(cita.id, data);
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
      toast.error("Error al actualizar la cita: " + (err?.message || JSON.stringify(err)));
    }
  });

  const deleteMutation = useMutation({
    mutationFn: () => base44.entities.Cita.delete(cita.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["citas"] });
      toast.success("Cita eliminada");
      onClose();
    }
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    const user = await base44.auth.me().catch(() => null);
    updateMutation.mutate({
      ...form,
      ...scopeData(),
      modificado_por: user?.email || user?.full_name || "",
      fecha_modificacion: nowTs(),
    });
  };

  if (!cita) return null;

  return (
    <Dialog open={open} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Editar Cita</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 mt-2">
          <div>
            <Label>Paciente</Label>
            <Input value={form.paciente_nombre || ""} disabled className="mt-1 rounded-xl bg-slate-50" />
          </div>
          <div>
            <Label>Servicio / Tratamiento</Label>
            <Input value={form.servicio || ""} disabled className="mt-1 rounded-xl bg-slate-50" />
          </div>
          <div>
            <Label>Número de Sesión</Label>
            <Input value={form.numero_sesion ? `Sesión #${form.numero_sesion}` : "—"} disabled className="mt-1 rounded-xl bg-slate-50" />
          </div>

          {/* Progreso del plan de tratamiento */}
          {cita?.treatment_plan_id && plan && sesionesEfectivas !== null && (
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
            <div><Label>Duración (min)</Label><Input type="number" value={form.duracion || ""} onChange={e => setForm(p=>({...p, duracion: e.target.value}))} className="mt-1 rounded-xl" /></div>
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

          <div className="flex justify-between gap-2 pt-1">
            <Button type="button" variant="destructive" size="sm" onClick={() => deleteMutation.mutate()} disabled={deleteMutation.isPending} className="rounded-xl">
              {deleteMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={onClose} className="rounded-xl">Cancelar</Button>
              <Button type="submit" disabled={updateMutation.isPending} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                {updateMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                Guardar Cambios
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}