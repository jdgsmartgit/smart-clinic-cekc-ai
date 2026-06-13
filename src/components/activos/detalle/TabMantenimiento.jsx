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
import { Plus, Wrench, CheckCircle2, AlertTriangle, Loader2, Calendar, User, DollarSign } from "lucide-react";
import { toast } from "sonner";

const TIPOS = ["Preventivo", "Correctivo", "Calibración", "Verificación", "Otro"];
const RESULTADOS = ["Satisfactorio", "Con observaciones", "Requiere seguimiento", "Fuera de servicio"];

const RESULT_COLORS = {
  "Satisfactorio": "bg-emerald-100 text-emerald-700",
  "Con observaciones": "bg-amber-100 text-amber-700",
  "Requiere seguimiento": "bg-orange-100 text-orange-700",
  "Fuera de servicio": "bg-red-100 text-red-700",
};

const emptyMant = {
  fecha: "", tipo: "Preventivo", descripcion: "", tecnico_nombre: "",
  empresa_tecnico: "", resultado: "Satisfactorio", costo: "", proxima_fecha: "",
  observaciones: "", evidencia_url: "", evidencia_nombre: ""
};

export default function TabMantenimiento({ activoId, activoNombre, form, onChange }) {
  const queryClient = useQueryClient();
  const { scopeData } = useTenant();
  const { config } = useRegional();
  const [showDrawer, setShowDrawer] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [mForm, setMForm] = useState(emptyMant);

  const { data: mantenimientos = [], isLoading } = useQuery({
    queryKey: ["mantenimientos_activo", activoId],
    queryFn: () => base44.entities.MantenimientoActivo.filter({ activo_id: activoId }),
    enabled: !!activoId,
  });

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      const user = await base44.auth.me();
      const now = new Date().toLocaleString("es-CO", { timeZone: config.zona_horaria || "America/Bogota" }).slice(0, 16);
      const scope = scopeData();
      const payload = {
        ...data, ...scope,
        activo_id: activoId, activo_nombre: activoNombre,
        costo: Number(data.costo) || undefined,
        modificado_por: user?.full_name || user?.email,
        fecha_modificacion: now,
      };
      if (editItem) return base44.entities.MantenimientoActivo.update(editItem.id, payload);
      payload.creado_por = user?.full_name || user?.email;
      payload.fecha_creacion = now;
      return base44.entities.MantenimientoActivo.create(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mantenimientos_activo", activoId] });
      setShowDrawer(false); setEditItem(null); setMForm(emptyMant);
      toast.success("Mantenimiento registrado");
    },
    onError: () => toast.error("Error al guardar")
  });

  const openNew = () => { setEditItem(null); setMForm(emptyMant); setShowDrawer(true); };
  const openEdit = (m) => { setEditItem(m); setMForm({ ...m, costo: m.costo || "" }); setShowDrawer(true); };

  const costoTotal = mantenimientos.reduce((s, m) => s + (Number(m.costo) || 0), 0);

  if (!activoId) {
    return (
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-12 text-center">
        <Wrench className="w-10 h-10 text-slate-200 mx-auto mb-3" />
        <p className="text-slate-400 text-sm">Guarda el activo primero para registrar mantenimientos.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {[
          { label: "Total registros", value: mantenimientos.length, icon: Wrench, color: "text-teal-500", bg: "bg-teal-50" },
          { label: "Costo acumulado", value: `$${costoTotal.toLocaleString("es-CO")}`, icon: DollarSign, color: "text-amber-500", bg: "bg-amber-50" },
          { label: "Último resultado", value: mantenimientos[0]?.resultado || "—", icon: CheckCircle2, color: "text-emerald-500", bg: "bg-emerald-50" },
        ].map(s => (
          <div key={s.label} className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 flex items-center gap-3">
            <div className={`w-9 h-9 rounded-xl ${s.bg} flex items-center justify-center`}>
              <s.icon className={`w-4 h-4 ${s.color}`} />
            </div>
            <div>
              <p className="font-semibold text-slate-800 text-sm">{s.value}</p>
              <p className="text-xs text-slate-400">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Timeline */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="flex items-center justify-between p-5 border-b border-slate-100">
          <h3 className="font-semibold text-slate-700 text-sm">Historial de mantenimientos</h3>
          <Button onClick={openNew} size="sm" className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl gap-1.5">
            <Plus className="w-3.5 h-3.5" /> Registrar
          </Button>
        </div>

        {isLoading
          ? <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-teal-400" /></div>
          : mantenimientos.length === 0
            ? (
              <div className="py-14 text-center">
                <Wrench className="w-10 h-10 text-slate-200 mx-auto mb-3" />
                <p className="text-slate-400 text-sm">No hay mantenimientos registrados</p>
                <Button onClick={openNew} variant="outline" size="sm" className="mt-3 rounded-xl gap-1.5">
                  <Plus className="w-3.5 h-3.5" /> Registrar primero
                </Button>
              </div>
            )
            : (
              <div className="divide-y divide-slate-50">
                {mantenimientos.map((m) => (
                  <div key={m.id} onClick={() => openEdit(m)} className="p-5 hover:bg-slate-50/70 cursor-pointer transition-colors">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <span className="text-sm font-medium text-slate-700">{m.tipo}</span>
                          <Badge className={`text-xs ${RESULT_COLORS[m.resultado] || "bg-slate-100 text-slate-500"}`}>{m.resultado}</Badge>
                        </div>
                        {m.descripcion && <p className="text-xs text-slate-500 line-clamp-2 mt-1">{m.descripcion}</p>}
                        <div className="flex items-center gap-4 mt-2 flex-wrap">
                          {m.fecha && <span className="text-xs text-slate-400 flex items-center gap-1"><Calendar className="w-3 h-3" />{m.fecha}</span>}
                          {m.tecnico_nombre && <span className="text-xs text-slate-400 flex items-center gap-1"><User className="w-3 h-3" />{m.tecnico_nombre}</span>}
                          {m.costo && <span className="text-xs text-slate-400">${Number(m.costo).toLocaleString("es-CO")}</span>}
                        </div>
                      </div>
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
          <SheetHeader>
            <SheetTitle>{editItem ? "Editar mantenimiento" : "Registrar mantenimiento"}</SheetTitle>
          </SheetHeader>
          <div className="mt-6 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-xs font-medium text-slate-600">Fecha *</Label>
                <Input type="date" value={mForm.fecha} onChange={e => setMForm(p => ({ ...p, fecha: e.target.value }))} className="mt-1.5 rounded-xl h-10" />
              </div>
              <div>
                <Label className="text-xs font-medium text-slate-600">Tipo</Label>
                <Select value={mForm.tipo} onValueChange={v => setMForm(p => ({ ...p, tipo: v }))}>
                  <SelectTrigger className="mt-1.5 rounded-xl h-10"><SelectValue /></SelectTrigger>
                  <SelectContent>{TIPOS.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label className="text-xs font-medium text-slate-600">Descripción</Label>
              <Textarea value={mForm.descripcion} onChange={e => setMForm(p => ({ ...p, descripcion: e.target.value }))} className="mt-1.5 rounded-xl resize-none" rows={3} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-xs font-medium text-slate-600">Técnico</Label>
                <Input value={mForm.tecnico_nombre} onChange={e => setMForm(p => ({ ...p, tecnico_nombre: e.target.value }))} className="mt-1.5 rounded-xl h-10" />
              </div>
              <div>
                <Label className="text-xs font-medium text-slate-600">Empresa técnico</Label>
                <Input value={mForm.empresa_tecnico} onChange={e => setMForm(p => ({ ...p, empresa_tecnico: e.target.value }))} className="mt-1.5 rounded-xl h-10" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-xs font-medium text-slate-600">Resultado</Label>
                <Select value={mForm.resultado} onValueChange={v => setMForm(p => ({ ...p, resultado: v }))}>
                  <SelectTrigger className="mt-1.5 rounded-xl h-10"><SelectValue /></SelectTrigger>
                  <SelectContent>{RESULTADOS.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs font-medium text-slate-600">Costo ($)</Label>
                <Input type="number" value={mForm.costo} onChange={e => setMForm(p => ({ ...p, costo: e.target.value }))} className="mt-1.5 rounded-xl h-10" />
              </div>
            </div>
            <div>
              <Label className="text-xs font-medium text-slate-600">Próxima fecha mantenimiento</Label>
              <Input type="date" value={mForm.proxima_fecha} onChange={e => setMForm(p => ({ ...p, proxima_fecha: e.target.value }))} className="mt-1.5 rounded-xl h-10" />
            </div>
            <div>
              <Label className="text-xs font-medium text-slate-600">Observaciones</Label>
              <Textarea value={mForm.observaciones} onChange={e => setMForm(p => ({ ...p, observaciones: e.target.value }))} className="mt-1.5 rounded-xl resize-none" rows={2} />
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" onClick={() => setShowDrawer(false)} className="flex-1 rounded-xl">Cancelar</Button>
              <Button
                onClick={() => saveMutation.mutate(mForm)}
                disabled={saveMutation.isPending || !mForm.fecha}
                className="flex-1 bg-teal-500 hover:bg-teal-600 text-white rounded-xl"
              >
                {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Guardar"}
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}