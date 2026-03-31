import { useState } from "react";
import { FileText, Plus, Pencil, Trash2, Eye, Copy, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";

const TIPOS = ["Consentimiento","Anamnesis","Evaluación","Encuesta satisfacción","Otro"];
const empty = { nombre: "", tipo: "", descripcion: "", activo: true };

export default function Formularios() {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(empty);

  const { data: formularios = [], isLoading } = useQuery({
    queryKey: ["formularios"],
    queryFn: () => base44.entities.Formulario.list("-created_date")
  });

  const saveMutation = useMutation({
    mutationFn: (d) => editId ? base44.entities.Formulario.update(editId, d) : base44.entities.Formulario.create(d),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["formularios"] }); setShowForm(false); setEditId(null); setForm(empty); toast.success("Guardado"); }
  });
  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.Formulario.delete(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["formularios"] }); toast.success("Eliminado"); }
  });

  const openEdit = (f) => { setEditId(f.id); setForm({ nombre: f.nombre||"", tipo: f.tipo||"", descripcion: f.descripcion||"", activo: f.activo ?? true }); setShowForm(true); };

  const TIPO_COLORS = { "Consentimiento": "bg-blue-100 text-blue-700", "Anamnesis": "bg-green-100 text-green-700", "Evaluación": "bg-purple-100 text-purple-700", "Encuesta satisfacción": "bg-yellow-100 text-yellow-700", "Otro": "bg-slate-100 text-slate-600" };

  return (
    <div className="p-6 lg:p-8 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div><h1 className="text-2xl font-bold text-slate-800">Formularios</h1><p className="text-slate-500 text-sm mt-1">Plantillas de documentos clínicos</p></div>
        <Button onClick={() => { setEditId(null); setForm(empty); setShowForm(true); }} className="bg-gradient-to-r from-teal-500 to-teal-600 text-white rounded-xl"><Plus className="w-4 h-4 mr-2" /> Nuevo Formulario</Button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {TIPOS.slice(0,4).map(tipo => (
          <div key={tipo} className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
            <p className="text-2xl font-bold text-slate-800">{formularios.filter(f=>f.tipo===tipo).length}</p>
            <p className="text-xs text-slate-500 mt-1">{tipo}</p>
          </div>
        ))}
      </div>

      {isLoading ? <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-teal-500" /></div>
      : formularios.length === 0 ? (
        <div className="text-center py-20 text-slate-400"><FileText className="w-14 h-14 mx-auto mb-3 text-slate-200" /><p className="font-medium">No hay formularios</p><p className="text-sm mt-1">Crea el primer formulario con el botón de arriba</p></div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {formularios.map(f => (
            <div key={f.id} className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-slate-50 flex items-center justify-center"><FileText className="w-5 h-5 text-slate-400" /></div>
                  <div>
                    <p className="font-semibold text-slate-800">{f.nombre}</p>
                    <Badge className={`text-xs mt-1 ${TIPO_COLORS[f.tipo]||"bg-slate-100 text-slate-600"}`}>{f.tipo}</Badge>
                  </div>
                </div>
                <Badge className={`text-xs ${f.activo ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-500"}`}>{f.activo ? "Activo" : "Inactivo"}</Badge>
              </div>
              {f.descripcion && <p className="text-sm text-slate-500 mt-3 line-clamp-2">{f.descripcion}</p>}
              <div className="flex gap-2 mt-4">
                <button onClick={() => openEdit(f)} className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-teal-600 px-2 py-1 rounded-lg hover:bg-teal-50"><Pencil className="w-3.5 h-3.5" /> Editar</button>
                <button onClick={() => { saveMutation.mutate({ nombre: f.nombre + " (copia)", tipo: f.tipo, descripcion: f.descripcion, activo: false }); }} className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-blue-600 px-2 py-1 rounded-lg hover:bg-blue-50"><Copy className="w-3.5 h-3.5" /> Duplicar</button>
                <button onClick={() => deleteMutation.mutate(f.id)} className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-red-500 px-2 py-1 rounded-lg hover:bg-red-50 ml-auto"><Trash2 className="w-3.5 h-3.5" /> Eliminar</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={showForm} onOpenChange={o => { if(!o){ setShowForm(false); setEditId(null); setForm(empty); } else setShowForm(true); }}>
        <DialogContent><DialogHeader><DialogTitle>{editId ? "Editar Formulario" : "Nuevo Formulario"}</DialogTitle></DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); saveMutation.mutate(form); }} className="space-y-4 mt-2">
            <div><Label>Nombre *</Label><Input required value={form.nombre} onChange={e => setForm(p=>({...p, nombre: e.target.value}))} className="mt-1 rounded-xl" placeholder="Ej: Consentimiento informado general" /></div>
            <div><Label>Tipo</Label>
              <Select value={form.tipo} onValueChange={v => setForm(p=>({...p, tipo: v}))}>
                <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar tipo" /></SelectTrigger>
                <SelectContent>{TIPOS.map(t=><SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>Descripción</Label><Textarea value={form.descripcion} onChange={e => setForm(p=>({...p, descripcion: e.target.value}))} className="mt-1 rounded-xl" rows={3} placeholder="Describe el propósito del formulario..." /></div>
            <div className="flex items-center gap-2">
              <input type="checkbox" id="activo" checked={form.activo} onChange={e => setForm(p=>({...p, activo: e.target.checked}))} className="rounded" />
              <Label htmlFor="activo">Formulario activo</Label>
            </div>
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setShowForm(false)} className="rounded-xl">Cancelar</Button><Button type="submit" disabled={saveMutation.isPending} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">Guardar</Button></div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}