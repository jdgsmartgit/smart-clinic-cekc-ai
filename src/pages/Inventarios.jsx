import { useState } from "react";
import { Package, Plus, Pencil, Trash2, AlertTriangle, Search, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";

const CATEGORIAS = ["Insumo","Producto cosméticos","Producto venta","Equipamiento menor","Otro"];
const empty = { nombre: "", categoria: "", stock_actual: "", stock_minimo: "", unidad: "", precio_compra: "", precio_venta: "", proveedor: "", codigo: "" };

export default function Inventarios() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(empty);

  const { data: items = [], isLoading } = useQuery({
    queryKey: ["inventario"],
    queryFn: () => base44.entities.Inventario.list("-created_date")
  });

  const saveMutation = useMutation({
    mutationFn: (d) => editId ? base44.entities.Inventario.update(editId, d) : base44.entities.Inventario.create(d),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["inventario"] }); setShowForm(false); setEditId(null); setForm(empty); toast.success(editId ? "Actualizado" : "Producto agregado"); }
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.Inventario.delete(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["inventario"] }); toast.success("Eliminado"); }
  });

  const filtered = items.filter(i => i.nombre?.toLowerCase().includes(search.toLowerCase()) || i.categoria?.toLowerCase().includes(search.toLowerCase()));
  const alertas = items.filter(i => i.stock_actual !== undefined && i.stock_minimo !== undefined && Number(i.stock_actual) <= Number(i.stock_minimo));

  const openEdit = (item) => { setEditId(item.id); setForm({ nombre: item.nombre||"", categoria: item.categoria||"", stock_actual: item.stock_actual||"", stock_minimo: item.stock_minimo||"", unidad: item.unidad||"", precio_compra: item.precio_compra||"", precio_venta: item.precio_venta||"", proveedor: item.proveedor||"", codigo: item.codigo||"" }); setShowForm(true); };

  const handleSubmit = (e) => {
    e.preventDefault();
    saveMutation.mutate({ ...form, stock_actual: Number(form.stock_actual), stock_minimo: Number(form.stock_minimo), precio_compra: Number(form.precio_compra)||undefined, precio_venta: Number(form.precio_venta)||undefined });
  };

  return (
    <div className="p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div><h1 className="text-2xl font-bold text-slate-800">Inventarios</h1><p className="text-slate-500 text-sm mt-1">Control de insumos y productos</p></div>
        <Button onClick={() => { setEditId(null); setForm(empty); setShowForm(true); }} className="bg-gradient-to-r from-teal-500 to-teal-600 text-white rounded-xl"><Plus className="w-4 h-4 mr-2" /> Agregar</Button>
      </div>

      {alertas.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-500 mt-0.5 shrink-0" />
          <div>
            <p className="font-medium text-amber-800">Stock bajo en {alertas.length} producto(s)</p>
            <p className="text-sm text-amber-600 mt-1">{alertas.map(a => a.nombre).join(", ")}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-3 md:grid-cols-4 gap-4">
        {[
          { label: "Total productos", value: items.length, color: "text-slate-700" },
          { label: "Stock bajo", value: alertas.length, color: "text-amber-600" },
          { label: "Categorías", value: [...new Set(items.map(i=>i.categoria))].length, color: "text-teal-600" },
        ].map(s => (
          <div key={s.label} className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
            <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
            <p className="text-sm text-slate-500 mt-1">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <div className="relative"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar producto..." className="pl-9 rounded-xl" /></div>
        </div>
        {isLoading ? <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-teal-500" /></div> : filtered.length === 0 ? (
          <div className="text-center py-16 text-slate-400"><Package className="w-12 h-12 mx-auto mb-3 text-slate-200" /><p>No hay productos</p></div>
        ) : (
          <table className="w-full">
            <thead><tr className="text-xs text-slate-500 uppercase bg-slate-50 border-b border-slate-100">
              <th className="text-left py-3 px-4">Producto</th><th className="text-left py-3 px-4">Categoría</th>
              <th className="text-right py-3 px-4">Stock</th><th className="text-right py-3 px-4">Mínimo</th>
              <th className="text-right py-3 px-4">P. Venta</th><th className="py-3 px-4"></th>
            </tr></thead>
            <tbody>{filtered.map(item => {
              const bajo = Number(item.stock_actual) <= Number(item.stock_minimo);
              return (
                <tr key={item.id} className="border-b border-slate-50 hover:bg-slate-50">
                  <td className="py-3 px-4"><p className="font-medium text-slate-800">{item.nombre}</p>{item.codigo && <p className="text-xs text-slate-400">{item.codigo}</p>}</td>
                  <td className="py-3 px-4"><Badge className="text-xs bg-slate-100 text-slate-600">{item.categoria}</Badge></td>
                  <td className="py-3 px-4 text-right"><span className={`font-semibold ${bajo ? "text-red-600" : "text-slate-800"}`}>{item.stock_actual}</span> <span className="text-slate-400 text-xs">{item.unidad}</span></td>
                  <td className="py-3 px-4 text-right text-slate-500 text-sm">{item.stock_minimo}</td>
                  <td className="py-3 px-4 text-right text-slate-700">{item.precio_venta ? `$${Number(item.precio_venta).toLocaleString("es-CO")}` : "-"}</td>
                  <td className="py-3 px-4 text-right">
                    <div className="flex gap-1 justify-end">
                      <button onClick={() => openEdit(item)} className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-teal-600"><Pencil className="w-4 h-4" /></button>
                      <button onClick={() => deleteMutation.mutate(item.id)} className="p-1.5 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-500"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </td>
                </tr>
              );
            })}</tbody>
          </table>
        )}
      </div>

      <Dialog open={showForm} onOpenChange={o => { if(!o){ setShowForm(false); setEditId(null); setForm(empty); } else setShowForm(true); }}>
        <DialogContent className="max-w-lg"><DialogHeader><DialogTitle>{editId ? "Editar Producto" : "Nuevo Producto"}</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 mt-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2"><Label>Nombre *</Label><Input required value={form.nombre} onChange={e => setForm(p=>({...p, nombre: e.target.value}))} className="mt-1 rounded-xl" /></div>
              <div><Label>Categoría</Label>
                <Select value={form.categoria} onValueChange={v => setForm(p=>({...p, categoria: v}))}>
                  <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                  <SelectContent>{CATEGORIAS.map(c=><SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div><Label>Unidad</Label><Input value={form.unidad} onChange={e => setForm(p=>({...p, unidad: e.target.value}))} className="mt-1 rounded-xl" placeholder="ml, unidad, caja..." /></div>
              <div><Label>Stock actual</Label><Input type="number" value={form.stock_actual} onChange={e => setForm(p=>({...p, stock_actual: e.target.value}))} className="mt-1 rounded-xl" /></div>
              <div><Label>Stock mínimo</Label><Input type="number" value={form.stock_minimo} onChange={e => setForm(p=>({...p, stock_minimo: e.target.value}))} className="mt-1 rounded-xl" /></div>
              <div><Label>Precio compra</Label><Input type="number" value={form.precio_compra} onChange={e => setForm(p=>({...p, precio_compra: e.target.value}))} className="mt-1 rounded-xl" /></div>
              <div><Label>Precio venta</Label><Input type="number" value={form.precio_venta} onChange={e => setForm(p=>({...p, precio_venta: e.target.value}))} className="mt-1 rounded-xl" /></div>
              <div><Label>Proveedor</Label><Input value={form.proveedor} onChange={e => setForm(p=>({...p, proveedor: e.target.value}))} className="mt-1 rounded-xl" /></div>
              <div><Label>Código</Label><Input value={form.codigo} onChange={e => setForm(p=>({...p, codigo: e.target.value}))} className="mt-1 rounded-xl" /></div>
            </div>
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setShowForm(false)} className="rounded-xl">Cancelar</Button><Button type="submit" disabled={saveMutation.isPending} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">Guardar</Button></div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}