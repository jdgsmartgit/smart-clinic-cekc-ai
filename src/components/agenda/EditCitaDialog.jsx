import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";

export default function EditCitaDialog({ cita, open, onClose }) {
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
    mutationFn: (data) => base44.functions.invoke("guardarCitaAgenda", { action: "actualizar", cita_id: cita.id, cambios: data }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["citas"] }); onClose(); toast.success("Cita actualizada"); }
  });

  const deleteMutation = useMutation({
    mutationFn: () => base44.functions.invoke("guardarCitaAgenda", { action: "eliminar", cita_id: cita.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["citas"] });
      queryClient.invalidateQueries({ queryKey: ["citas-patient"] });
      queryClient.invalidateQueries({ queryKey: ["citas_paciente_edit"] });
      onClose();
      toast.success("Cita eliminada");
    },
    onError: (err) => {
      const message = err?.response?.data?.error || err?.data?.error || err?.message || "No fue posible eliminar la cita.";
      toast.error(message);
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
            <Label>Servicio</Label>
            <Input value={form.servicio || ""} disabled className="mt-1 rounded-xl bg-slate-50" />
          </div>
          <div>
            <Label>Número de Sesión</Label>
            <Input value={form.numero_sesion || ""} disabled className="mt-1 rounded-xl bg-slate-50" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Fecha *</Label><Input required type="date" value={form.fecha || ""} onChange={e => setForm(p=>({...p, fecha: e.target.value}))} className="mt-1 rounded-xl" /></div>
            <div><Label>Hora *</Label><Input required type="time" value={form.hora || ""} onChange={e => setForm(p=>({...p, hora: e.target.value}))} className="mt-1 rounded-xl" /></div>
            <div><Label>Duración (min)</Label><Input type="number" value={form.duracion || ""} onChange={e => setForm(p=>({...p, duracion: e.target.value}))} className="mt-1 rounded-xl" /></div>
            <div><Label>Estado</Label>
              <Select value={form.estado || "Pendiente"} onValueChange={v => setForm(p=>({...p, estado: v}))}>
                <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>{["Pendiente","Confirmada","Completada","Cancelada"].map(s=><SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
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
          <div className="flex justify-between pt-1">
            <Button type="button" variant="outline" onClick={() => { if (window.confirm("¿Confirmas que deseas eliminar esta cita? Esta acción no se puede deshacer.")) deleteMutation.mutate(); }} disabled={deleteMutation.isPending || updateMutation.isPending} className="rounded-xl text-red-600 border-red-200 hover:bg-red-50">
              {deleteMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4 mr-1" />} Eliminar
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={onClose} className="rounded-xl">Cancelar</Button>
              <Button type="submit" disabled={updateMutation.isPending || deleteMutation.isPending} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                {updateMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null} Guardar
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}