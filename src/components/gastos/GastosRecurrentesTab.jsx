import { useState } from "react";
import { useTenant } from "@/lib/TenantContext";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Plus, Pencil, Trash2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { fmtMonto } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";

const FREQ_COLORS = { Semanal: "bg-blue-100 text-blue-700", Quincenal: "bg-purple-100 text-purple-700", Mensual: "bg-teal-100 text-teal-700", Anual: "bg-orange-100 text-orange-700" };
const empty = { nombre: "", categoria: "", proveedor_id: "", proveedor_nombre: "", valor: "", frecuencia: "Mensual", metodo_pago: "Efectivo", dia_ejecucion: 1, observaciones: "", activo: true };

export default function GastosRecurrentesTab() {
  const { config: regionalConfig } = useRegional();
  const fmt = (n) => fmtMonto(n || 0, regionalConfig);
  const qc = useQueryClient();
  const { tenant, empresa, sede } = useTenant();
  const tenantId = tenant?.id;
  const tenantScope = { tenant_id: tenantId, empresa_id: empresa?.id || null, sede_id: sede?.id || null };
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);

  const filtro = { tenant_id: tenant?.id || null, empresa_id: empresa?.id || null, sede_id: sede?.id || null };
  const filtroActivo = tenantId ? { tenant_id: tenantId } : null;
  const { data: recurrentes = [] } = useQuery({ queryKey: ["gastos_recurrentes", filtroActivo], enabled: !!tenantId, queryFn: () => base44.entities.GastoRecurrente.filter(filtroActivo) });
  const { data: categorias = [] } = useQuery({ queryKey: ["categorias_gasto", tenantId], enabled: !!tenantId, queryFn: () => base44.entities.CategoriaGasto.filter({ tenant_id: tenantId }) });
  const { data: proveedores = [] } = useQuery({ queryKey: ["proveedores", tenantId], enabled: !!tenantId, queryFn: () => base44.entities.Proveedor.filter({ tenant_id: tenantId }) });
  const { data: gastosCount = [] } = useQuery({ queryKey: ["gastos_count"], queryFn: () => base44.entities.Gasto.list() });

  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));
  const openNew = () => { setForm(empty); setEditing(null); setShowForm(true); };
  const openEdit = (r) => { setForm(r); setEditing(r.id); setShowForm(true); };

  const saveMutation = useMutation({
    mutationFn: () => {
      if (!form.categoria) throw new Error("Categoría requerida");
      if (!form.valor || +form.valor <= 0) throw new Error("Valor debe ser mayor a 0");
      if (!tenantId) throw new Error("No se pudo validar el tenant activo.");
      const data = { ...form, valor: +form.valor, ...tenantScope };
      return editing ? base44.entities.GastoRecurrente.update(editing, data) : base44.entities.GastoRecurrente.create(data);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["gastos_recurrentes"] }); toast.success("Guardado"); setShowForm(false); },
    onError: (err) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.GastoRecurrente.delete(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["gastos_recurrentes"] }),
  });

  const ejecutarMutation = useMutation({
    mutationFn: async (r) => {
      const numero = `GAS-${String((gastosCount.length || 0) + 1).padStart(5, "0")}`;
      await base44.entities.Gasto.create({
        numero, fecha: new Date().toISOString().split("T")[0],
        categoria: r.categoria, proveedor_id: r.proveedor_id, proveedor_nombre: r.proveedor_nombre,
        descripcion: r.nombre, valor: r.valor, metodo_pago: r.metodo_pago,
        estado: "Pagado", origen: "Recurrente", recurrente_id: r.id, ...tenantScope,
      });
      await base44.entities.GastoRecurrente.update(r.id, { ultima_ejecucion: new Date().toISOString().split("T")[0] });
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["gastos", "gastos_recurrentes", "gastos_count"] }); toast.success("Gasto recurrente ejecutado"); },
  });

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-bold text-slate-800">Gastos Recurrentes</h2>
        <Button onClick={openNew} className="rounded-xl bg-teal-500 hover:bg-teal-600 text-white gap-2">
          <Plus className="w-4 h-4" /> Nuevo Recurrente
        </Button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm divide-y divide-slate-50">
        {recurrentes.length === 0 && <p className="text-center text-slate-400 py-12">Sin gastos recurrentes configurados</p>}
        {recurrentes.map(r => (
          <div key={r.id} className="flex items-center justify-between px-5 py-4 hover:bg-slate-50">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-teal-50 flex items-center justify-center">
                <RefreshCw className="w-5 h-5 text-teal-500" />
              </div>
              <div>
                <p className="font-semibold text-slate-800">{r.nombre}</p>
                <p className="text-xs text-slate-500">{r.categoria}{r.proveedor_nombre ? ` · ${r.proveedor_nombre}` : ""}{r.ultima_ejecucion ? ` · Última: ${r.ultima_ejecucion}` : ""}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge className={FREQ_COLORS[r.frecuencia] || ""}>{r.frecuencia}</Badge>
              <span className="font-bold text-slate-800 text-sm">{fmt(r.valor)}</span>
              <Button size="sm" variant="outline" onClick={() => ejecutarMutation.mutate(r)} className="rounded-xl text-xs h-7">Ejecutar</Button>
              <button onClick={() => openEdit(r)} className="p-2 hover:bg-slate-100 rounded-xl"><Pencil className="w-3.5 h-3.5 text-slate-400" /></button>
              <button onClick={() => deleteMutation.mutate(r.id)} className="p-2 hover:bg-red-50 rounded-xl"><Trash2 className="w-3.5 h-3.5 text-red-400" /></button>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{editing ? "Editar Recurrente" : "Nuevo Gasto Recurrente"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label className="text-xs">Nombre *</Label><Input value={form.nombre} onChange={e => set("nombre", e.target.value)} className="rounded-xl" /></div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">Categoría *</Label>
                <Select value={form.categoria} onValueChange={v => set("categoria", v)}>
                  <SelectTrigger className="rounded-xl"><SelectValue placeholder="Categoría" /></SelectTrigger>
                  <SelectContent>{categorias.map(c => <SelectItem key={c.id} value={c.nombre}>{c.nombre}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Frecuencia *</Label>
                <Select value={form.frecuencia} onValueChange={v => set("frecuencia", v)}>
                  <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent>{["Semanal","Quincenal","Mensual","Anual"].map(f => <SelectItem key={f} value={f}>{f}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><Label className="text-xs">Valor *</Label><Input type="number" min={1} value={form.valor} onChange={e => set("valor", e.target.value)} className="rounded-xl" /></div>
              <div>
                <Label className="text-xs">Método de Pago</Label>
                <Select value={form.metodo_pago} onValueChange={v => set("metodo_pago", v)}>
                  <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent>{["Efectivo","Transferencia","Tarjeta","Cheque","Otro"].map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label className="text-xs">Proveedor</Label>
              <Select value={form.proveedor_id} onValueChange={v => { const p = proveedores.find(x => x.id === v); set("proveedor_id", v); set("proveedor_nombre", p?.nombre || ""); }}>
                <SelectTrigger className="rounded-xl"><SelectValue placeholder="Sin proveedor" /></SelectTrigger>
                <SelectContent><SelectItem value={null}>Sin proveedor</SelectItem>{proveedores.map(p => <SelectItem key={p.id} value={p.id}>{p.nombre}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setShowForm(false)} className="flex-1 rounded-xl">Cancelar</Button>
              <Button onClick={() => saveMutation.mutate()} className="flex-1 rounded-xl bg-teal-500 text-white">Guardar</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}