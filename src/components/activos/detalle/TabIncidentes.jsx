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
import { Plus, AlertTriangle, Loader2, Calendar, User } from "lucide-react";
import { toast } from "sonner";

const TIPOS = ["Falla técnica", "Accidente", "Avería", "Error de operación", "Novedad general", "Otro"];
const SEVERIDADES = ["Baja", "Media", "Alta", "Crítica"];
const ESTADOS_INC = ["Abierto", "En gestión", "Resuelto", "Cerrado"];

const SEV_COLORS = {
  "Baja": "bg-slate-100 text-slate-500",
  "Media": "bg-amber-100 text-amber-700",
  "Alta": "bg-orange-100 text-orange-700",
  "Crítica": "bg-red-100 text-red-700"
};
const EST_COLORS = {
  "Abierto": "bg-red-100 text-red-600",
  "En gestión": "bg-amber-100 text-amber-700",
  "Resuelto": "bg-emerald-100 text-emerald-700",
  "Cerrado": "bg-slate-100 text-slate-500"
};

const emptyForm = {
  fecha: "", tipo: "Novedad general", severidad: "Media", titulo: "",
  descripcion: "", accion_tomada: "", responsable_nombre: "", estado: "Abierto", fecha_resolucion: ""
};

export default function TabIncidentes({ activoId, activoNombre }) {
  const queryClient = useQueryClient();
  const { scopeData } = useTenant();
  const { config } = useRegional();
  const [showDrawer, setShowDrawer] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [iForm, setIForm] = useState(emptyForm);

  const { data: incidentes = [], isLoading } = useQuery({
    queryKey: ["incidentes_activo", activoId],
    queryFn: () => base44.entities.IncidenteActivo.filter({ activo_id: activoId }),
    enabled: !!activoId,
  });

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      const user = await base44.auth.me();
      const now = new Date().toLocaleString("es-CO", { timeZone: config.zona_horaria || "America/Bogota" }).slice(0, 16);
      const payload = { ...data, ...scopeData(), activo_id: activoId, activo_nombre: activoNombre, modificado_por: user?.full_name || user?.email, fecha_modificacion: now };
      if (editItem) return base44.entities.IncidenteActivo.update(editItem.id, payload);
      return base44.entities.IncidenteActivo.create({ ...payload, creado_por: user?.full_name || user?.email, fecha_creacion: now });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["incidentes_activo", activoId] });
      setShowDrawer(false); setEditItem(null); setIForm(emptyForm);
      toast.success("Incidente registrado");
    },
    onError: () => toast.error("Error al guardar")
  });

  const openEdit = (i) => { setEditItem(i); setIForm({ ...i }); setShowDrawer(true); };

  if (!activoId) return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-12 text-center">
      <AlertTriangle className="w-10 h-10 text-slate-200 mx-auto mb-3" />
      <p className="text-slate-400 text-sm">Guarda el activo primero.</p>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="flex items-center justify-between p-5 border-b border-slate-100">
          <div>
            <h3 className="font-semibold text-slate-700 text-sm">Registro de incidentes</h3>
            <p className="text-xs text-slate-400 mt-0.5">{incidentes.filter(i => i.estado === "Abierto").length} abiertos de {incidentes.length} total</p>
          </div>
          <Button onClick={() => { setEditItem(null); setIForm(emptyForm); setShowDrawer(true); }} size="sm" className="bg-orange-500 hover:bg-orange-600 text-white rounded-xl gap-1.5">
            <Plus className="w-3.5 h-3.5" /> Registrar
          </Button>
        </div>

        {isLoading
          ? <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin" /></div>
          : incidentes.length === 0
            ? (
              <div className="py-14 text-center">
                <AlertTriangle className="w-10 h-10 text-slate-200 mx-auto mb-3" />
                <p className="text-slate-400 text-sm">Sin incidentes registrados</p>
              </div>
            )
            : (
              <div className="relative px-5 py-4">
                {/* Timeline */}
                <div className="absolute left-8 top-8 bottom-4 w-px bg-slate-100" />
                <div className="space-y-4">
                  {incidentes.map(inc => (
                    <div key={inc.id} onClick={() => openEdit(inc)} className="relative flex gap-4 cursor-pointer group">
                      <div className={`w-6 h-6 rounded-full flex items-center justify-center z-10 shrink-0 mt-0.5 ${SEV_COLORS[inc.severidad] || "bg-slate-100"}`}>
                        <AlertTriangle className="w-3 h-3" />
                      </div>
                      <div className="flex-1 bg-slate-50 group-hover:bg-white border border-slate-100 group-hover:border-slate-200 rounded-xl p-4 transition-all">
                        <div className="flex items-start justify-between gap-2 flex-wrap">
                          <p className="text-sm font-medium text-slate-700">{inc.titulo}</p>
                          <div className="flex gap-1.5 flex-wrap">
                            <Badge className={`text-xs ${SEV_COLORS[inc.severidad]}`}>{inc.severidad}</Badge>
                            <Badge className={`text-xs ${EST_COLORS[inc.estado]}`}>{inc.estado}</Badge>
                          </div>
                        </div>
                        {inc.descripcion && <p className="text-xs text-slate-500 mt-1.5 line-clamp-2">{inc.descripcion}</p>}
                        <div className="flex items-center gap-3 mt-2 flex-wrap">
                          {inc.fecha && <span className="text-xs text-slate-400 flex items-center gap-1"><Calendar className="w-3 h-3" />{inc.fecha}</span>}
                          {inc.responsable_nombre && <span className="text-xs text-slate-400 flex items-center gap-1"><User className="w-3 h-3" />{inc.responsable_nombre}</span>}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )
        }
      </div>

      {/* Drawer */}
      <Sheet open={showDrawer} onOpenChange={setShowDrawer}>
        <SheetContent side="right" className="w-full sm:max-w-lg overflow-y-auto">
          <SheetHeader><SheetTitle>{editItem ? "Editar incidente" : "Registrar incidente"}</SheetTitle></SheetHeader>
          <div className="mt-6 space-y-4">
            <div>
              <Label className="text-xs font-medium text-slate-600">Título *</Label>
              <Input value={iForm.titulo} onChange={e => setIForm(p => ({ ...p, titulo: e.target.value }))} className="mt-1.5 rounded-xl h-10" placeholder="Breve descripción del incidente" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-xs font-medium text-slate-600">Fecha *</Label>
                <Input type="date" value={iForm.fecha} onChange={e => setIForm(p => ({ ...p, fecha: e.target.value }))} className="mt-1.5 rounded-xl h-10" />
              </div>
              <div>
                <Label className="text-xs font-medium text-slate-600">Tipo</Label>
                <Select value={iForm.tipo} onValueChange={v => setIForm(p => ({ ...p, tipo: v }))}>
                  <SelectTrigger className="mt-1.5 rounded-xl h-10"><SelectValue /></SelectTrigger>
                  <SelectContent>{TIPOS.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-xs font-medium text-slate-600">Severidad</Label>
                <Select value={iForm.severidad} onValueChange={v => setIForm(p => ({ ...p, severidad: v }))}>
                  <SelectTrigger className="mt-1.5 rounded-xl h-10"><SelectValue /></SelectTrigger>
                  <SelectContent>{SEVERIDADES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs font-medium text-slate-600">Estado</Label>
                <Select value={iForm.estado} onValueChange={v => setIForm(p => ({ ...p, estado: v }))}>
                  <SelectTrigger className="mt-1.5 rounded-xl h-10"><SelectValue /></SelectTrigger>
                  <SelectContent>{ESTADOS_INC.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label className="text-xs font-medium text-slate-600">Descripción</Label>
              <Textarea value={iForm.descripcion} onChange={e => setIForm(p => ({ ...p, descripcion: e.target.value }))} className="mt-1.5 rounded-xl resize-none" rows={3} />
            </div>
            <div>
              <Label className="text-xs font-medium text-slate-600">Acción tomada</Label>
              <Textarea value={iForm.accion_tomada} onChange={e => setIForm(p => ({ ...p, accion_tomada: e.target.value }))} className="mt-1.5 rounded-xl resize-none" rows={2} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-xs font-medium text-slate-600">Responsable</Label>
                <Input value={iForm.responsable_nombre} onChange={e => setIForm(p => ({ ...p, responsable_nombre: e.target.value }))} className="mt-1.5 rounded-xl h-10" />
              </div>
              <div>
                <Label className="text-xs font-medium text-slate-600">Fecha resolución</Label>
                <Input type="date" value={iForm.fecha_resolucion} onChange={e => setIForm(p => ({ ...p, fecha_resolucion: e.target.value }))} className="mt-1.5 rounded-xl h-10" />
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" onClick={() => setShowDrawer(false)} className="flex-1 rounded-xl">Cancelar</Button>
              <Button onClick={() => saveMutation.mutate(iForm)} disabled={saveMutation.isPending || !iForm.titulo || !iForm.fecha} className="flex-1 bg-orange-500 hover:bg-orange-600 text-white rounded-xl">
                {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Guardar"}
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}