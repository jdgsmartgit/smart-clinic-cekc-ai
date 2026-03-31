import { useState } from "react";
import { Users, Plus, Pencil, Trash2, Search, Loader2, Phone, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";

const ROLES = ["Esteticista","Médico","Recepcionista","Administrador","Aux. enfermería","Otro"];
const ESTADOS = ["Activo","Inactivo","Vacaciones"];
const STATE_COLORS = { "Activo": "bg-green-100 text-green-700", "Inactivo": "bg-slate-100 text-slate-500", "Vacaciones": "bg-blue-100 text-blue-700" };
const empty = { nombre: "", apellido: "", rol: "", telefono: "", email: "", documento: "", fecha_ingreso: "", estado: "Activo", especialidad: "", horario: "" };

export default function Personal() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(empty);

  const { data: personal = [], isLoading } = useQuery({
    queryKey: ["personal"],
    queryFn: () => base44.entities.Empleado.list("-created_date")
  });

  const saveMutation = useMutation({
    mutationFn: (d) => editId ? base44.entities.Empleado.update(editId, d) : base44.entities.Empleado.create(d),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["personal"] }); setShowForm(false); setEditId(null); setForm(empty); toast.success("Guardado"); }
  });
  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.Empleado.delete(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["personal"] }); toast.success("Eliminado"); }
  });

  const filtered = personal.filter(p => `${p.nombre} ${p.apellido}`.toLowerCase().includes(search.toLowerCase()) || p.rol?.toLowerCase().includes(search.toLowerCase()));
  const openEdit = (e) => { setEditId(e.id); setForm({ nombre: e.nombre||"", apellido: e.apellido||"", rol: e.rol||"", telefono: e.telefono||"", email: e.email||"", documento: e.documento||"", fecha_ingreso: e.fecha_ingreso||"", estado: e.estado||"Activo", especialidad: e.especialidad||"", horario: e.horario||"" }); setShowForm(true); };

  return (
    <div className="p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div><h1 className="text-2xl font-bold text-slate-800">Personal</h1><p className="text-slate-500 text-sm mt-1">Gestión del equipo de trabajo</p></div>
        <Button onClick={() => { setEditId(null); setForm(empty); setShowForm(true); }} className="bg-gradient-to-r from-teal-500 to-teal-600 text-white rounded-xl"><Plus className="w-4 h-4 mr-2" /> Agregar</Button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Total", value: personal.length },
          { label: "Activos", value: personal.filter(p=>p.estado==="Activo").length },
          { label: "Roles", value: [...new Set(personal.map(p=>p.rol))].filter(Boolean).length },
          { label: "En vacaciones", value: personal.filter(p=>p.estado==="Vacaciones").length },
        ].map(s => (
          <div key={s.label} className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
            <p className="text-2xl font-bold text-slate-800">{s.value}</p>
            <p className="text-sm text-slate-500 mt-1">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <div className="relative"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar empleado..." className="pl-9 rounded-xl" /></div>
        </div>
        {isLoading ? <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-teal-500" /></div>
        : filtered.length === 0 ? <div className="text-center py-16 text-slate-400"><Users className="w-12 h-12 mx-auto mb-3 text-slate-200" /><p>No hay personal registrado</p></div>
        : (
          <div className="divide-y divide-slate-50">
            {filtered.map(emp => (
              <div key={emp.id} className="flex items-center justify-between p-4 hover:bg-slate-50">
                <div className="flex items-center gap-4">
                  <Avatar className="h-11 w-11">
                    <AvatarFallback className="bg-gradient-to-br from-rose-100 to-teal-100 text-slate-700 font-semibold">{(emp.nombre?.[0]||"")}{(emp.apellido?.[0]||"")}</AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="font-medium text-slate-800">{emp.nombre} {emp.apellido}</p>
                    <div className="flex items-center gap-3 mt-1">
                      <Badge className="text-xs bg-slate-100 text-slate-600">{emp.rol}</Badge>
                      {emp.especialidad && <span className="text-xs text-slate-400">{emp.especialidad}</span>}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="hidden md:flex flex-col items-end gap-1">
                    {emp.telefono && <span className="text-xs text-slate-500 flex items-center gap-1"><Phone className="w-3 h-3" />{emp.telefono}</span>}
                    {emp.email && <span className="text-xs text-slate-500 flex items-center gap-1"><Mail className="w-3 h-3" />{emp.email}</span>}
                  </div>
                  <Badge className={`text-xs ${STATE_COLORS[emp.estado]||""}`}>{emp.estado}</Badge>
                  <div className="flex gap-1">
                    <button onClick={() => openEdit(emp)} className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-teal-600"><Pencil className="w-4 h-4" /></button>
                    <button onClick={() => deleteMutation.mutate(emp.id)} className="p-1.5 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-500"><Trash2 className="w-4 h-4" /></button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Dialog open={showForm} onOpenChange={o => { if(!o){ setShowForm(false); setEditId(null); setForm(empty); } else setShowForm(true); }}>
        <DialogContent className="max-w-lg"><DialogHeader><DialogTitle>{editId ? "Editar Empleado" : "Nuevo Empleado"}</DialogTitle></DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); saveMutation.mutate(form); }} className="space-y-4 mt-2">
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Nombre *</Label><Input required value={form.nombre} onChange={e => setForm(p=>({...p, nombre: e.target.value}))} className="mt-1 rounded-xl" /></div>
              <div><Label>Apellido *</Label><Input required value={form.apellido} onChange={e => setForm(p=>({...p, apellido: e.target.value}))} className="mt-1 rounded-xl" /></div>
              <div><Label>Rol</Label>
                <Select value={form.rol} onValueChange={v => setForm(p=>({...p, rol: v}))}>
                  <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                  <SelectContent>{ROLES.map(r=><SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div><Label>Estado</Label>
                <Select value={form.estado} onValueChange={v => setForm(p=>({...p, estado: v}))}>
                  <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent>{ESTADOS.map(s=><SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div><Label>Teléfono</Label><Input value={form.telefono} onChange={e => setForm(p=>({...p, telefono: e.target.value}))} className="mt-1 rounded-xl" /></div>
              <div><Label>Email</Label><Input type="email" value={form.email} onChange={e => setForm(p=>({...p, email: e.target.value}))} className="mt-1 rounded-xl" /></div>
              <div><Label>Documento</Label><Input value={form.documento} onChange={e => setForm(p=>({...p, documento: e.target.value}))} className="mt-1 rounded-xl" /></div>
              <div><Label>Fecha ingreso</Label><Input type="date" value={form.fecha_ingreso} onChange={e => setForm(p=>({...p, fecha_ingreso: e.target.value}))} className="mt-1 rounded-xl" /></div>
              <div className="col-span-2"><Label>Especialidad</Label><Input value={form.especialidad} onChange={e => setForm(p=>({...p, especialidad: e.target.value}))} className="mt-1 rounded-xl" placeholder="Ej: Mesoterapia, Ultrasonido..." /></div>
              <div className="col-span-2"><Label>Horario</Label><Input value={form.horario} onChange={e => setForm(p=>({...p, horario: e.target.value}))} className="mt-1 rounded-xl" placeholder="Ej: Lun-Vie 8am-6pm" /></div>
            </div>
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setShowForm(false)} className="rounded-xl">Cancelar</Button><Button type="submit" disabled={saveMutation.isPending} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">Guardar</Button></div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}