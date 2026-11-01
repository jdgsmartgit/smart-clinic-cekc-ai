import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTenant } from "@/lib/TenantContext";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { CalendarOff, Loader2, XCircle } from "lucide-react";

const MOTIVOS = [
  ["PERMISO", "Permiso"], ["INCAPACIDAD", "Incapacidad"], ["VACACIONES", "Vacaciones"],
  ["AUSENCIA", "Ausencia"], ["CAPACITACION", "Capacitación"], ["OTRO", "Otro"]
];

const toLocalValue = (value) => value ? value.replace(" ", "T") : "";
const toStoredValue = (value) => value ? value.replace("T", " ") : "";

export default function BloqueosDisponibilidad({ open, onClose, empleados = [] }) {
  const { tenant, empresa, sede, usuarioTenant } = useTenant();
  const queryClient = useQueryClient();
  const scope = {
    tenant_id: tenant?.id || usuarioTenant?.tenant_id,
    empresa_id: empresa?.id || usuarioTenant?.empresa_id,
    sede_id: sede?.id || usuarioTenant?.sede_id
  };
  const [form, setForm] = useState({ colaborador_id: "", fecha_inicio: "", fecha_fin: "", motivo: "PERMISO", observaciones: "" });
  const colaborador = useMemo(() => empleados.find(e => e.id === form.colaborador_id), [empleados, form.colaborador_id]);
  const { data: bloqueos = [], isLoading } = useQuery({
    queryKey: ["bloqueos_disponibilidad", scope.tenant_id, scope.empresa_id, scope.sede_id],
    enabled: open && Boolean(scope.tenant_id && scope.empresa_id && scope.sede_id),
    queryFn: () => base44.entities.BloqueoDisponibilidad.filter({ ...scope, estado: "ACTIVO" }, "fecha_inicio", 200)
  });
  const createMutation = useMutation({
    mutationFn: async () => {
      if (!colaborador) throw new Error("Selecciona un colaborador.");
      if (!form.fecha_inicio || !form.fecha_fin || new Date(form.fecha_inicio) >= new Date(form.fecha_fin)) throw new Error("El rango de fechas y horas no es válido.");
      const inicioBloque = new Date(form.fecha_inicio).getTime();
      const finBloque = new Date(form.fecha_fin).getTime();
      const citas = await base44.entities.Cita.filter(scope);
      const nombre = `${colaborador.nombre} ${colaborador.apellido}`.trim().toLowerCase();
      const cruces = (citas || []).filter(c => {
        if (String(c.profesional || "").trim().toLowerCase() !== nombre || ["Cancelada", "Reprogramada", "Inasistencia"].includes(c.estado)) return false;
        const inicioCita = new Date(`${c.fecha}T${c.hora}:00`).getTime();
        const duracion = Number(c.duracion);
        const finCita = inicioCita + (Number.isFinite(duracion) && duracion > 0 ? duracion : 60) * 60000;
        return Number.isFinite(inicioCita) && inicioCita < finBloque && finCita > inicioBloque;
      });
      if (cruces.length) throw new Error(`Hay ${cruces.length} cita(s) de este colaborador dentro del rango. Reprograma o resuelve esas citas antes de registrar el bloqueo.`);
      const now = new Date().toISOString();
      return base44.entities.BloqueoDisponibilidad.create({
        ...scope,
        colaborador_id: colaborador.id,
        colaborador_nombre: `${colaborador.nombre} ${colaborador.apellido}`.trim(),
        fecha_inicio: toStoredValue(form.fecha_inicio),
        fecha_fin: toStoredValue(form.fecha_fin),
        motivo: form.motivo,
        observaciones: form.observaciones.trim(),
        estado: "ACTIVO",
        creado_por: usuarioTenant?.email || usuarioTenant?.nombre || "Sistema",
        fecha_creacion: now
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["bloqueos_disponibilidad"] });
      setForm({ colaborador_id: "", fecha_inicio: "", fecha_fin: "", motivo: "PERMISO", observaciones: "" });
      toast.success("Bloqueo de disponibilidad registrado.");
    },
    onError: (error) => toast.error(error?.message || "No fue posible registrar el bloqueo.")
  });
  const cancelMutation = useMutation({
    mutationFn: (id) => base44.entities.BloqueoDisponibilidad.update(id, { estado: "CANCELADO", modificado_por: usuarioTenant?.email || usuarioTenant?.nombre || "Sistema", fecha_modificacion: new Date().toISOString() }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["bloqueos_disponibilidad"] });
      toast.success("Bloqueo cancelado.");
    },
    onError: () => toast.error("No fue posible cancelar el bloqueo.")
  });

  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle className="flex items-center gap-2"><CalendarOff className="w-5 h-5" /> Bloqueos de disponibilidad</DialogTitle></DialogHeader>
        <form className="grid grid-cols-1 sm:grid-cols-2 gap-3" onSubmit={(e) => { e.preventDefault(); createMutation.mutate(); }}>
          <div className="sm:col-span-2">
            <Label>Colaborador *</Label>
            <Select value={form.colaborador_id} onValueChange={(value) => setForm(p => ({ ...p, colaborador_id: value }))}>
              <SelectTrigger className="mt-1"><SelectValue placeholder="Seleccionar colaborador" /></SelectTrigger>
              <SelectContent>{empleados.map(e => <SelectItem key={e.id} value={e.id}>{e.nombre} {e.apellido}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div><Label>Inicio *</Label><Input className="mt-1" type="datetime-local" value={form.fecha_inicio} onChange={e => setForm(p => ({ ...p, fecha_inicio: e.target.value }))} required /></div>
          <div><Label>Fin *</Label><Input className="mt-1" type="datetime-local" value={form.fecha_fin} onChange={e => setForm(p => ({ ...p, fecha_fin: e.target.value }))} required /></div>
          <div className="sm:col-span-2">
            <Label>Motivo *</Label>
            <Select value={form.motivo} onValueChange={value => setForm(p => ({ ...p, motivo: value }))}>
              <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>{MOTIVOS.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="sm:col-span-2"><Label>Observaciones</Label><Textarea className="mt-1" value={form.observaciones} onChange={e => setForm(p => ({ ...p, observaciones: e.target.value }))} rows={2} placeholder="Detalle administrativo opcional" /></div>
          <div className="sm:col-span-2 flex justify-end"><Button type="submit" disabled={createMutation.isPending || !scope.sede_id}>{createMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Registrar bloqueo</Button></div>
        </form>
        <div className="border-t pt-4">
          <h3 className="font-semibold text-sm mb-2">Bloqueos activos</h3>
          {isLoading ? <p className="text-sm text-slate-500">Cargando...</p> : bloqueos.length === 0 ? <p className="text-sm text-slate-500">No hay bloqueos activos.</p> : (
            <div className="space-y-2">
              {bloqueos.map(item => (
                <div key={item.id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                  <div className="min-w-0">
                    <p className="font-medium text-sm">{item.colaborador_nombre} · {MOTIVOS.find(([v]) => v === item.motivo)?.[1] || item.motivo}</p>
                    <p className="text-xs text-slate-500">{item.fecha_inicio} → {item.fecha_fin}</p>
                    {item.observaciones && <p className="text-xs text-slate-500 mt-1">{item.observaciones}</p>}
                  </div>
                  <Button type="button" variant="ghost" size="icon" title="Cancelar bloqueo" disabled={cancelMutation.isPending} onClick={() => cancelMutation.mutate(item.id)}><XCircle className="w-4 h-4 text-slate-500" /></Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
