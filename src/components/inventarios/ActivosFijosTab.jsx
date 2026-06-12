import { useState } from "react";
import { useTenant } from "@/lib/TenantContext";
import { fmtMonto } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";
import { Cpu, Plus, Pencil, Trash2, Search, Loader2, Eye } from "lucide-react";
import ImportExportButtons from "../ImportExportButtons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

const CATEGORIAS = ["Equipamiento estético","Mobiliario","Tecnología","Vehículo","Otro"];
const ESTADOS = ["Operativo","En mantenimiento","Fuera de servicio","Dado de baja"];
const STATE_COLORS = { "Operativo": "bg-green-100 text-green-700", "En mantenimiento": "bg-yellow-100 text-yellow-700", "Fuera de servicio": "bg-red-100 text-red-700", "Dado de baja": "bg-slate-100 text-slate-500" };
const empty = { nombre: "", categoria: "", marca: "", modelo: "", serial: "", fecha_adquisicion: "", valor_adquisicion: "", vida_util_años: "", estado: "Operativo", ubicacion: "", notas: "" };

export default function ActivosFijosTab() {
  const navigate = useNavigate();
  const { config: regionalConfig } = useRegional();
  const queryClient = useQueryClient();
  const { tenant, empresa, sede } = useTenant();
  const tenantScope = { tenant_id: tenant?.id || null, empresa_id: empresa?.id || null, sede_id: sede?.id || null };
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(empty);

  const { data: activos = [], isLoading } = useQuery({
    queryKey: ["activos"],
    queryFn: () => base44.entities.ActivoFijo.list("-created_date")
  });

  const saveMutation = useMutation({
    mutationFn: (d) => editId ? base44.entities.ActivoFijo.update(editId, d) : base44.entities.ActivoFijo.create({ ...d, ...tenantScope }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["activos"] }); setShowForm(false); setEditId(null); setForm(empty); toast.success("Guardado"); }
  });
  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.ActivoFijo.delete(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["activos"] }); toast.success("Eliminado"); }
  });

  const filtered = activos.filter(a => a.nombre?.toLowerCase().includes(search.toLowerCase()) || a.categoria?.toLowerCase().includes(search.toLowerCase()));
  const openEdit = (a) => { setEditId(a.id); setForm({ nombre: a.nombre||"", categoria: a.categoria||"", marca: a.marca||"", modelo: a.modelo||"", serial: a.serial||"", fecha_adquisicion: a.fecha_adquisicion||"", valor_adquisicion: a.valor_adquisicion||"", vida_util_años: a.vida_util_años||"", estado: a.estado||"Operativo", ubicacion: a.ubicacion||"", notas: a.notas||"" }); setShowForm(true); };

  const handleSubmit = (e) => {
    e.preventDefault();
    saveMutation.mutate({ ...form, valor_adquisicion: Number(form.valor_adquisicion)||undefined, vida_util_años: Number(form.vida_util_años)||undefined });
  };

  const valorTotal = activos.reduce((s, a) => s + (Number(a.valor_adquisicion)||0), 0);

  return (
    <div className="space-y-6 p-4">
      <div className="flex items-center justify-between">
        <div><h2 className="text-lg font-semibold text-slate-800">Activos Fijos</h2></div>
        <div className="flex items-center gap-2">
          <ImportExportButtons
            entityName="activos_fijos"
            columns={[
              { key: "nombre", label: "Nombre" },
              { key: "categoria", label: "Categoría" },
              { key: "marca", label: "Marca" },
              { key: "modelo", label: "Modelo" },
              { key: "serial", label: "Serial" },
              { key: "fecha_adquisicion", label: "Fecha Adquisición" },
              { key: "valor_adquisicion", label: "Valor Adquisición" },
              { key: "vida_util_años", label: "Vida Útil (años)" },
              { key: "estado", label: "Estado" },
              { key: "ubicacion", label: "Ubicación" },
            ]}
            data={activos}
            onImport={async (rows) => {
              for (const row of rows) {
                if (row.nombre) {
                  await base44.entities.ActivoFijo.create({ ...row, valor_adquisicion: row.valor_adquisicion ? Number(row.valor_adquisicion) : undefined, ...tenantScope });
                }
              }
              queryClient.invalidateQueries({ queryKey: ["activos"] });
            }}
          />
          <Button onClick={() => { setEditId(null); setForm(empty); setShowForm(true); }} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl gap-2 text-xs h-8"><Plus className="w-3.5 h-3.5" /> Agregar</Button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          { label: "Total activos", value: activos.length },
          { label: "Operativos", value: activos.filter(a=>a.estado==="Operativo").length },
          { label: "En mantenimiento", value: activos.filter(a=>a.estado==="En mantenimiento").length },
          { label: "Valor total", value: `$${(valorTotal/1000000).toFixed(1)}M` },
        ].map(s => (
          <div key={s.label} className="bg-white rounded-xl p-3 border border-slate-100 shadow-sm">
            <p className="font-bold text-xl text-slate-800">{s.value}</p>
            <p className="text-xs text-slate-500 mt-0.5">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <div className="relative"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar activo..." className="pl-9 rounded-xl h-8 text-sm" /></div>
        </div>
        {isLoading ? <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-teal-500" /></div>
        : filtered.length === 0 ? <div className="text-center py-16 text-slate-400"><Cpu className="w-12 h-12 mx-auto mb-3 text-slate-200" /><p>No hay activos registrados</p></div>
        : (
          <table className="w-full text-sm">
            <thead><tr className="text-xs text-slate-500 uppercase bg-slate-50 border-b border-slate-100">
              <th className="text-left py-3 px-4">Activo</th><th className="text-left py-3 px-4">Categoría</th>
              <th className="text-left py-3 px-4">Estado</th><th className="text-right py-3 px-4">Valor</th>
              <th className="text-left py-3 px-4">Ubicación</th><th className="py-3 px-4"></th>
            </tr></thead>
            <tbody>{filtered.map(a => (
              <tr key={a.id} className="border-b border-slate-50 hover:bg-slate-50">
                <td className="py-3 px-4"><p className="font-medium text-slate-800">{a.nombre}</p><p className="text-xs text-slate-400">{a.marca} {a.modelo}</p></td>
                <td className="py-3 px-4"><Badge className="text-xs bg-slate-100 text-slate-600">{a.categoria}</Badge></td>
                <td className="py-3 px-4"><Badge className={`text-xs ${STATE_COLORS[a.estado]||""}`}>{a.estado}</Badge></td>
                <td className="py-3 px-4 text-right text-slate-700">{a.valor_adquisicion ? fmtMonto(Number(a.valor_adquisicion), regionalConfig) : "-"}</td>
                <td className="py-3 px-4 text-slate-600 text-sm">{a.ubicacion||"-"}</td>
                <td className="py-3 px-4 text-right">
                  <div className="flex gap-1 justify-end">
                    <button onClick={() => navigate(`/ActivoHojaVida?id=${a.id}`)} title="Ver Hoja de Vida" className="p-1.5 hover:bg-teal-50 rounded-lg text-slate-400 hover:text-teal-600"><Eye className="w-4 h-4" /></button>
                    <button onClick={() => openEdit(a)} className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600"><Pencil className="w-4 h-4" /></button>
                    <button onClick={() => deleteMutation.mutate(a.id)} className="p-1.5 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-500"><Trash2 className="w-4 h-4" /></button>
                  </div>
                </td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>

      <Dialog open={showForm} onOpenChange={o => { if(!o){ setShowForm(false); setEditId(null); setForm(empty); } else setShowForm(true); }}>
        <DialogContent className="max-w-lg"><DialogHeader><DialogTitle>{editId ? "Editar Activo" : "Nuevo Activo Fijo"}</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 mt-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2"><Label className="text-xs">Nombre *</Label><Input required value={form.nombre} onChange={e => setForm(p=>({...p, nombre: e.target.value}))} className="mt-1 rounded-xl" /></div>
              <div><Label className="text-xs">Categoría</Label>
                <Select value={form.categoria} onValueChange={v => setForm(p=>({...p, categoria: v}))}>
                  <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                  <SelectContent>{CATEGORIAS.map(c=><SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div><Label className="text-xs">Estado</Label>
                <Select value={form.estado} onValueChange={v => setForm(p=>({...p, estado: v}))}>
                  <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent>{ESTADOS.map(s=><SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div><Label className="text-xs">Marca</Label><Input value={form.marca} onChange={e => setForm(p=>({...p, marca: e.target.value}))} className="mt-1 rounded-xl" /></div>
              <div><Label className="text-xs">Modelo</Label><Input value={form.modelo} onChange={e => setForm(p=>({...p, modelo: e.target.value}))} className="mt-1 rounded-xl" /></div>
              <div><Label className="text-xs">Serial</Label><Input value={form.serial} onChange={e => setForm(p=>({...p, serial: e.target.value}))} className="mt-1 rounded-xl" /></div>
              <div><Label className="text-xs">Fecha adquisición</Label><Input type="date" value={form.fecha_adquisicion} onChange={e => setForm(p=>({...p, fecha_adquisicion: e.target.value}))} className="mt-1 rounded-xl" /></div>
              <div><Label className="text-xs">Valor adquisición</Label><Input type="number" value={form.valor_adquisicion} onChange={e => setForm(p=>({...p, valor_adquisicion: e.target.value}))} className="mt-1 rounded-xl" /></div>
              <div><Label className="text-xs">Vida útil (años)</Label><Input type="number" value={form.vida_util_años} onChange={e => setForm(p=>({...p, vida_util_años: e.target.value}))} className="mt-1 rounded-xl" /></div>
              <div className="col-span-2"><Label className="text-xs">Ubicación</Label><Input value={form.ubicacion} onChange={e => setForm(p=>({...p, ubicacion: e.target.value}))} className="mt-1 rounded-xl" placeholder="Ej: Sala 1" /></div>
            </div>
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setShowForm(false)} className="rounded-xl">Cancelar</Button><Button type="submit" disabled={saveMutation.isPending} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">Guardar</Button></div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}