import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { fmtFechaHora } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Trash2 } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";

export default function EditCitaForm({ cita, open, onClose }) {
  const { config: regionalConfig } = useRegional();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({});

  useEffect(() => {
    if (cita) setForm({ ...cita });
  }, [cita]);

  const { data: empleados = [] } = useQuery({
    queryKey: ["empleados"],
    queryFn: () => base44.entities.Empleado.filter({ estado: "Activo" })
  });

  const updateMutation = useMutation({
    mutationFn: (data) => base44.entities.Cita.update(cita.id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["citas"] });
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

  const handleSubmit = (e) => {
    e.preventDefault();
    updateMutation.mutate(form);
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
            const estadosNoRealizados = ["Cancelada", "Inasistencia", "Reprogramada"];
            const habilitado = estadosNoRealizados.includes(form.estado);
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
                      ? "Marcar si la sesión fue efectivamente realizada (contará en el plan de tratamiento)"
                      : "Solo disponible cuando el estado es Cancelada, Inasistencia o Reprogramada"}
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
              <Button type="submit" disabled={updateMutation.isPending || updateMutation.isSuccess} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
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