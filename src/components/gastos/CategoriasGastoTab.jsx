import { useState } from "react";
import { useTenant } from "@/lib/TenantContext";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Plus, Pencil, Trash2, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";

const empty = { nombre: "", descripcion: "", color: "#7EB8B6", activa: true };

export default function CategoriasGastoTab() {
  const qc = useQueryClient();
  const { tenant, empresa, sede } = useTenant();
  const tenantId = tenant?.id;
  const tenantScope = { tenant_id: tenant?.id || null, empresa_id: empresa?.id || null, sede_id: sede?.id || null };
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);

  const { data: categorias = [] } = useQuery({ queryKey: ["categorias_gasto", tenantId], enabled: !!tenantId, queryFn: () => base44.entities.CategoriaGasto.filter({ tenant_id: tenantId }) });

  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));
  const openNew = () => { setForm(empty); setEditing(null); setShowForm(true); };
  const openEdit = (c) => { setForm(c); setEditing(c.id); setShowForm(true); };

  const saveMutation = useMutation({
    mutationFn: () => { if (!tenantId) throw new Error("No se pudo validar el tenant activo."); return editing ? base44.entities.CategoriaGasto.update(editing, { ...form, ...tenantScope }) : base44.entities.CategoriaGasto.create({ ...form, ...tenantScope }); },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["categorias_gasto"] }); toast.success("Guardado"); setShowForm(false); },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => { if (!tenantId) throw new Error("No se pudo validar el tenant activo."); const rows = await base44.entities.CategoriaGasto.filter({ id, tenant_id: tenantId }); if (!rows?.[0]) throw new Error("Categoría fuera del tenant activo o no encontrada."); return base44.entities.CategoriaGasto.delete(id); },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["categorias_gasto"] }),
  });

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-bold text-slate-800">Categorías de Gasto</h2>
        <Button onClick={openNew} className="rounded-xl bg-teal-500 hover:bg-teal-600 text-white gap-2">
          <Plus className="w-4 h-4" /> Nueva Categoría
        </Button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm divide-y divide-slate-50">
        {categorias.length === 0 && <p className="text-center text-slate-400 py-10">Sin categorías. Crea la primera.</p>}
        {categorias.map(c => (
          <div key={c.id} className="flex items-center justify-between px-5 py-3 hover:bg-slate-50">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ backgroundColor: (c.color || "#6B7280") + "22" }}>
                <Tag className="w-4 h-4" style={{ color: c.color || "#6B7280" }} />
              </div>
              <div>
                <p className="font-medium text-slate-800">{c.nombre}</p>
                {c.descripcion && <p className="text-xs text-slate-400">{c.descripcion}</p>}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button onClick={() => openEdit(c)} className="p-2 hover:bg-slate-100 rounded-xl"><Pencil className="w-3.5 h-3.5 text-slate-400" /></button>
              <button onClick={() => deleteMutation.mutate(c.id)} className="p-2 hover:bg-red-50 rounded-xl"><Trash2 className="w-3.5 h-3.5 text-red-400" /></button>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>{editing ? "Editar Categoría" : "Nueva Categoría"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label className="text-xs">Nombre *</Label><Input value={form.nombre} onChange={e => set("nombre", e.target.value)} className="rounded-xl" /></div>
            <div><Label className="text-xs">Descripción</Label><Input value={form.descripcion} onChange={e => set("descripcion", e.target.value)} className="rounded-xl" /></div>
            <div><Label className="text-xs">Color</Label><input type="color" value={form.color || "#7EB8B6"} onChange={e => set("color", e.target.value)} className="h-9 w-full rounded-xl border border-input cursor-pointer" /></div>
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