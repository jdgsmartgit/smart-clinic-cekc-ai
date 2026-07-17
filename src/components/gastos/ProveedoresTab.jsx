import { useState } from "react";
import { useTenant } from "@/lib/TenantContext";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Plus, Pencil, Trash2, Building2, Search } from "lucide-react";
import ExportButton from "../compras/ExportButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

const empty = { nombre: "", nit: "", contacto: "", telefono: "", email: "", direccion: "", categoria: "", observaciones: "", activo: true };

export default function ProveedoresTab() {
  const qc = useQueryClient();
  const { tenant, empresa, sede, usuarioTenant, scopeData } = useTenant();
  // Marca temporal regional (America/Bogota, UTC-5) en formato YYYY-MM-DD HH:MM
  const nowLocal = () => {
    const d = new Date(Date.now() + (-5 * 60 * 60 * 1000));
    const p = n => String(n).padStart(2, "0");
    return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
  };
  const autor = usuarioTenant?.email || "";
  const [search, setSearch] = useState("");
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);

  const { data: proveedores = [] } = useQuery({ queryKey: ["proveedores"], queryFn: () => base44.entities.Proveedor.list() });

  const filtered = proveedores.filter(p => p.nombre?.toLowerCase().includes(search.toLowerCase()) || p.nit?.includes(search));

  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));

  const openNew = () => { setForm(empty); setEditing(null); setShowForm(true); };
  const openEdit = (p) => { setForm(p); setEditing(p.id); setShowForm(true); };

  const saveMutation = useMutation({
    mutationFn: () => editing
      ? base44.entities.Proveedor.update(editing, { ...form, ...scopeData(), modificado_por: autor, fecha_modificacion: nowLocal() })
      : base44.entities.Proveedor.create({ ...form, ...scopeData(), creado_por: autor, fecha_creacion: nowLocal() }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["proveedores"] }); toast.success(editing ? "Proveedor actualizado" : "Proveedor creado"); setShowForm(false); },
    onError: () => toast.error("Error al guardar"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.Proveedor.delete(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["proveedores"] }); toast.success("Proveedor eliminado"); },
  });

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar proveedor..." className="pl-9 rounded-xl" />
        </div>
        <ExportButton
          data={filtered}
          filename="proveedores"
          headers={[
            { key: "nombre", label: "Nombre" },
            { key: "nit", label: "NIT" },
            { key: "categoria", label: "Categoría" },
            { key: "telefono", label: "Teléfono" },
            { key: "email", label: "Email" },
            { key: "contacto", label: "Contacto" },
            { key: "direccion", label: "Dirección" },
            { key: "observaciones", label: "Observaciones" },
          ]}
        />
        <Button onClick={openNew} className="rounded-xl bg-teal-500 hover:bg-teal-600 text-white gap-2">
          <Plus className="w-4 h-4" /> Nuevo Proveedor
        </Button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm divide-y divide-slate-50">
        {filtered.length === 0 && <p className="text-center text-slate-400 py-12">No hay proveedores registrados</p>}
        {filtered.map(p => (
          <div key={p.id} className="flex items-center justify-between px-5 py-4 hover:bg-slate-50">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center">
                <Building2 className="w-5 h-5 text-blue-500" />
              </div>
              <div>
                <p className="font-semibold text-slate-800">{p.nombre}</p>
                <p className="text-xs text-slate-500">{p.nit && `NIT: ${p.nit} · `}{p.telefono || ""}{p.email ? ` · ${p.email}` : ""}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className={p.activo !== false ? "text-green-600 border-green-200" : "text-slate-400"}>{p.activo !== false ? "Activo" : "Inactivo"}</Badge>
              <button onClick={() => openEdit(p)} className="p-2 hover:bg-slate-100 rounded-xl"><Pencil className="w-4 h-4 text-slate-400" /></button>
              <button onClick={() => deleteMutation.mutate(p.id)} className="p-2 hover:bg-red-50 rounded-xl"><Trash2 className="w-4 h-4 text-red-400" /></button>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editing ? "Editar Proveedor" : "Nuevo Proveedor"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label className="text-xs">Nombre *</Label><Input value={form.nombre} onChange={e => set("nombre", e.target.value)} className="rounded-xl" /></div>
            <div className="grid grid-cols-2 gap-2">
              <div><Label className="text-xs">NIT</Label><Input value={form.nit} onChange={e => set("nit", e.target.value)} className="rounded-xl" /></div>
              <div><Label className="text-xs">Categoría</Label><Input value={form.categoria} onChange={e => set("categoria", e.target.value)} placeholder="Ej: Suministros" className="rounded-xl" /></div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><Label className="text-xs">Teléfono</Label><Input value={form.telefono} onChange={e => set("telefono", e.target.value)} className="rounded-xl" /></div>
              <div><Label className="text-xs">Email</Label><Input type="email" value={form.email} onChange={e => set("email", e.target.value)} className="rounded-xl" /></div>
            </div>
            <div><Label className="text-xs">Contacto</Label><Input value={form.contacto} onChange={e => set("contacto", e.target.value)} className="rounded-xl" /></div>
            <div><Label className="text-xs">Dirección</Label><Input value={form.direccion} onChange={e => set("direccion", e.target.value)} className="rounded-xl" /></div>
            <div><Label className="text-xs">Observaciones</Label><Textarea value={form.observaciones} onChange={e => set("observaciones", e.target.value)} className="rounded-xl resize-none" rows={2} /></div>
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