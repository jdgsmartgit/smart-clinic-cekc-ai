import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTenant } from "@/lib/TenantContext";
import { useRegional } from "@/lib/RegionalContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Plus, Sparkles, CheckCircle2, XCircle, Loader2, Calendar, User } from "lucide-react";
import { toast } from "sonner";

const TIPOS_DESINF = [
  "Limpieza básica", "Desinfección de bajo nivel",
  "Desinfección de nivel medio", "Desinfección de alto nivel", "Esterilización"
];

const emptyForm = {
  fecha: "", hora: "", protocolo: "", tipo_desinfeccion: "Desinfección de bajo nivel",
  producto_usado: "", concentracion: "", tiempo_contacto_min: "",
  responsable_nombre: "", observaciones: "", conforme: true
};

export default function TabLimpieza({ activoId, activoNombre, form, onChange }) {
  const queryClient = useQueryClient();
  const { scopeData } = useTenant();
  const { config } = useRegional();
  const [showDrawer, setShowDrawer] = useState(false);
  const [lForm, setLForm] = useState(emptyForm);

  const { data: limpiezas = [], isLoading } = useQuery({
    queryKey: ["limpiezas_activo", activoId],
    queryFn: () => base44.entities.LimpiezaActivo.filter({ activo_id: activoId }),
    enabled: !!activoId,
  });

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      const user = await base44.auth.me();
      const now = new Date().toLocaleString("es-CO", { timeZone: config.zona_horaria || "America/Bogota" }).slice(0, 16);
      return base44.entities.LimpiezaActivo.create({
        ...data, ...scopeData(),
        activo_id: activoId, activo_nombre: activoNombre,
        tiempo_contacto_min: Number(data.tiempo_contacto_min) || undefined,
        creado_por: user?.full_name || user?.email,
        fecha_creacion: now, modificado_por: user?.full_name || user?.email, fecha_modificacion: now,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["limpiezas_activo", activoId] });
      setShowDrawer(false); setLForm(emptyForm);
      toast.success("Limpieza registrada");
    },
    onError: () => toast.error("Error al guardar")
  });

  if (!activoId) return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-12 text-center">
      <Sparkles className="w-10 h-10 text-slate-200 mx-auto mb-3" />
      <p className="text-slate-400 text-sm">Guarda el activo primero.</p>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Config limpieza */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
        <div className="flex items-center gap-2 mb-5">
          <div className="w-1 h-5 bg-cyan-400 rounded-full" />
          <h3 className="font-semibold text-slate-700 text-sm">Configuración de limpieza</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <Label className="text-xs font-medium text-slate-600">Protocolo aplicado</Label>
            <Input value={form.protocolo_limpieza} onChange={e => onChange({ protocolo_limpieza: e.target.value })} className="mt-1.5 rounded-xl h-10" placeholder="Ej: Protocolo SDS Bogotá" />
          </div>
          <div>
            <Label className="text-xs font-medium text-slate-600">Frecuencia de limpieza</Label>
            <Input value={form.frecuencia_limpieza} onChange={e => onChange({ frecuencia_limpieza: e.target.value })} className="mt-1.5 rounded-xl h-10" placeholder="Ej: Después de cada paciente" />
          </div>
        </div>
      </div>

      {/* Bitácora */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="flex items-center justify-between p-5 border-b border-slate-100">
          <div>
            <h3 className="font-semibold text-slate-700 text-sm">Bitácora de limpieza</h3>
            <p className="text-xs text-slate-400 mt-0.5">{limpiezas.length} registros</p>
          </div>
          <Button onClick={() => setShowDrawer(true)} size="sm" className="bg-cyan-500 hover:bg-cyan-600 text-white rounded-xl gap-1.5">
            <Plus className="w-3.5 h-3.5" /> Registrar
          </Button>
        </div>

        {isLoading
          ? <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-cyan-400" /></div>
          : limpiezas.length === 0
            ? (
              <div className="py-14 text-center">
                <Sparkles className="w-10 h-10 text-slate-200 mx-auto mb-3" />
                <p className="text-slate-400 text-sm">No hay registros de limpieza</p>
              </div>
            )
            : (
              <div className="divide-y divide-slate-50">
                {limpiezas.map(l => (
                  <div key={l.id} className="p-5 flex items-start gap-4">
                    <div className={`mt-1 w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${l.conforme ? "bg-emerald-100" : "bg-red-100"}`}>
                      {l.conforme
                        ? <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        : <XCircle className="w-4 h-4 text-red-500" />
                      }
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span className="text-sm font-medium text-slate-700">{l.tipo_desinfeccion}</span>
                        <Badge className={`text-xs ${l.conforme ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-600"}`}>
                          {l.conforme ? "Conforme" : "No conforme"}
                        </Badge>
                      </div>
                      {l.producto_usado && <p className="text-xs text-slate-500 mt-0.5">Producto: <strong>{l.producto_usado}</strong>{l.concentracion ? ` - ${l.concentracion}` : ""}</p>}
                      <div className="flex items-center gap-4 mt-1.5 flex-wrap">
                        {l.fecha && <span className="text-xs text-slate-400 flex items-center gap-1"><Calendar className="w-3 h-3" />{l.fecha}{l.hora ? ` ${l.hora}` : ""}</span>}
                        {l.responsable_nombre && <span className="text-xs text-slate-400 flex items-center gap-1"><User className="w-3 h-3" />{l.responsable_nombre}</span>}
                      </div>
                      {l.observaciones && <p className="text-xs text-slate-400 mt-1 italic">{l.observaciones}</p>}
                    </div>
                  </div>
                ))}
              </div>
            )
        }
      </div>

      {/* Drawer */}
      <Sheet open={showDrawer} onOpenChange={setShowDrawer}>
        <SheetContent side="right" className="w-full sm:max-w-lg overflow-y-auto">
          <SheetHeader><SheetTitle>Registrar limpieza</SheetTitle></SheetHeader>
          <div className="mt-6 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-xs font-medium text-slate-600">Fecha *</Label>
                <Input type="date" value={lForm.fecha} onChange={e => setLForm(p => ({ ...p, fecha: e.target.value }))} className="mt-1.5 rounded-xl h-10" />
              </div>
              <div>
                <Label className="text-xs font-medium text-slate-600">Hora</Label>
                <Input type="time" value={lForm.hora} onChange={e => setLForm(p => ({ ...p, hora: e.target.value }))} className="mt-1.5 rounded-xl h-10" />
              </div>
            </div>
            <div>
              <Label className="text-xs font-medium text-slate-600">Tipo de desinfección</Label>
              <Select value={lForm.tipo_desinfeccion} onValueChange={v => setLForm(p => ({ ...p, tipo_desinfeccion: v }))}>
                <SelectTrigger className="mt-1.5 rounded-xl h-10"><SelectValue /></SelectTrigger>
                <SelectContent>{TIPOS_DESINF.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-xs font-medium text-slate-600">Producto usado</Label>
                <Input value={lForm.producto_usado} onChange={e => setLForm(p => ({ ...p, producto_usado: e.target.value }))} className="mt-1.5 rounded-xl h-10" />
              </div>
              <div>
                <Label className="text-xs font-medium text-slate-600">Concentración</Label>
                <Input value={lForm.concentracion} onChange={e => setLForm(p => ({ ...p, concentracion: e.target.value }))} className="mt-1.5 rounded-xl h-10" placeholder="Ej: 1:10" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-xs font-medium text-slate-600">Tiempo contacto (min)</Label>
                <Input type="number" value={lForm.tiempo_contacto_min} onChange={e => setLForm(p => ({ ...p, tiempo_contacto_min: e.target.value }))} className="mt-1.5 rounded-xl h-10" />
              </div>
              <div>
                <Label className="text-xs font-medium text-slate-600">Responsable</Label>
                <Input value={lForm.responsable_nombre} onChange={e => setLForm(p => ({ ...p, responsable_nombre: e.target.value }))} className="mt-1.5 rounded-xl h-10" />
              </div>
            </div>
            <div>
              <Label className="text-xs font-medium text-slate-600">Observaciones</Label>
              <Textarea value={lForm.observaciones} onChange={e => setLForm(p => ({ ...p, observaciones: e.target.value }))} className="mt-1.5 rounded-xl resize-none" rows={3} />
            </div>
            <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl">
              <input type="checkbox" checked={lForm.conforme} onChange={e => setLForm(p => ({ ...p, conforme: e.target.checked }))} className="w-4 h-4 accent-teal-500" id="conforme" />
              <Label htmlFor="conforme" className="text-sm text-slate-700 cursor-pointer">Proceso conforme al protocolo</Label>
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" onClick={() => setShowDrawer(false)} className="flex-1 rounded-xl">Cancelar</Button>
              <Button onClick={() => saveMutation.mutate(lForm)} disabled={saveMutation.isPending || !lForm.fecha} className="flex-1 bg-cyan-500 hover:bg-cyan-600 text-white rounded-xl">
                {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Guardar"}
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}