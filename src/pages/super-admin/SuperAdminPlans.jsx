import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "sonner";
import { Layers, Plus, Pencil, Trash2, X } from "lucide-react";

export default function SuperAdminPlans() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(null);

  const { data: planes = [] } = useQuery({ queryKey: ["sa_planes"], queryFn: () => base44.entities.Plan.list("-created_date", 50) });
  const { data: suscripciones = [] } = useQuery({ queryKey: ["sa_suscripciones"], queryFn: () => base44.entities.Suscripcion.list("-created_date", 200) });

  const savePlan = useMutation({
    mutationFn: d => d.id ? base44.entities.Plan.update(d.id, d) : base44.entities.Plan.create(d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["sa_planes"] }); setEditing(null); toast.success("Plan guardado"); }
  });
  const retirePlan = useMutation({
    mutationFn: id => base44.entities.Plan.update(id, { estado: "Inactivo", estado_catalogo: "retired" }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["sa_planes"] }); toast.success("Plan retirado; se conserva para el historial"); },
    onError: e => toast.error(e.message || "No fue posible retirar el plan"),
  });

  const getClinicCount = (planId) => suscripciones.filter(s => s.plan_id === planId).length;

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Planes</h1>
          <p className="text-slate-500 text-sm mt-1">Gestiona los planes de suscripcion</p>
        </div>
        <Button onClick={() => setEditing({ nombre: "", descripcion: "", precio_mensual: 0, estado: "Activo", limites: { max_usuarios: 5, max_sedes: 1, max_pacientes: 500, max_citas_mes: 200, max_empleados: 10 } })}
          className="bg-indigo-500 hover:bg-indigo-600 text-white gap-2"><Plus className="w-4 h-4" /> Nuevo Plan</Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {planes.map(p => (
          <Card key={p.id} className="bg-white border-slate-200 hover:border-indigo-200 transition-colors shadow-sm">
            <CardContent className="p-5">
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center">
                    <Layers className="w-5 h-5 text-indigo-500" />
                  </div>
                  <div>
                    <p className="font-semibold text-slate-800">{p.nombre}</p>
                    <p className="text-xs text-slate-400">{p.descripcion || "Sin descripcion"}</p>
                  </div>
                </div>
                <Badge className={p.estado === "Activo" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-slate-100 text-slate-500 border-slate-200"}>{p.estado}</Badge>
              </div>
              <p className="text-2xl font-bold text-slate-800 mb-3">${p.precio_mensual}<span className="text-sm text-slate-400 font-normal">/mes</span></p>
              {p.limites && (
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {Object.entries(p.limites).map(([k, v]) => (
                    <span key={k} className="text-xs bg-slate-50 text-slate-500 px-2 py-1 rounded-lg">{v} {k.replace("max_", "").replace(/_/g, " ")}</span>
                  ))}
                </div>
              )}
              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <span className="text-xs text-slate-400">{getClinicCount(p.id)} clinicas</span>
                <div className="flex gap-1">
                  <button onClick={() => setEditing(p)} className="p-1.5 hover:bg-slate-50 rounded-lg"><Pencil className="w-3.5 h-3.5 text-slate-400" /></button>
                  {p.estado !== "Inactivo" && p.estado_catalogo !== "retired" && <button onClick={() => { if (confirm("¿Retirar este plan? Las suscripciones históricas se conservarán.")) retirePlan.mutate(p.id); }} className="p-1.5 hover:bg-amber-50 rounded-lg" title="Retirar plan"><X className="w-3.5 h-3.5 text-amber-600" /></button>}
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
        {planes.length === 0 && (
          <div className="col-span-full text-center text-slate-400 py-12">
            <Layers className="w-10 h-10 mx-auto mb-2 opacity-30" /><p>Sin planes configurados</p>
          </div>
        )}
      </div>

      {editing !== null && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 space-y-4 max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-slate-800">{editing.id ? "Editar Plan" : "Nuevo Plan"}</h3>
              <button onClick={() => setEditing(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="space-y-3">
              <div><label className="text-xs text-slate-500">Nombre *</label><Input value={editing.nombre || ""} onChange={e => setEditing(p => ({ ...p, nombre: e.target.value }))} className="mt-1 bg-white border-slate-200 text-slate-800 rounded-xl" /></div>
              <div><label className="text-xs text-slate-500">Descripcion</label><Input value={editing.descripcion || ""} onChange={e => setEditing(p => ({ ...p, descripcion: e.target.value }))} className="mt-1 bg-white border-slate-200 text-slate-800 rounded-xl" /></div>
              <div><label className="text-xs text-slate-500">Precio mensual (USD) *</label><Input type="number" value={editing.precio_mensual || 0} onChange={e => setEditing(p => ({ ...p, precio_mensual: Number(e.target.value) }))} className="mt-1 bg-white border-slate-200 text-slate-800 rounded-xl" /></div>
              <div><label className="text-xs text-slate-500">Estado</label>
                <select value={editing.estado || "Activo"} onChange={e => setEditing(p => ({ ...p, estado: e.target.value }))}
                  className="mt-1 w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-700">
                  {["Activo", "Inactivo"].map(o => <option key={o}>{o}</option>)}
                </select></div>
              <div className="border-t border-slate-100 pt-3">
                <label className="text-xs text-slate-500 font-semibold">Limites del plan</label>
                <div className="grid grid-cols-2 gap-2 mt-2">
                  {["max_usuarios", "max_sedes", "max_pacientes", "max_citas_mes", "max_empleados"].map(k => (
                    <div key={k}>
                      <label className="text-xs text-slate-400">{k.replace("max_", "").replace("_", " ")}</label>
                      <Input type="number" value={(editing.limites || {})[k] || 0} onChange={e => setEditing(p => ({ ...p, limites: { ...p.limites, [k]: Number(e.target.value) } }))}
                        className="mt-0.5 bg-white border-slate-200 text-slate-800 rounded-xl h-9 text-sm" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" onClick={() => setEditing(null)} className="flex-1">Cancelar</Button>
              <Button onClick={() => savePlan.mutate({ ...editing, precio_mensual: Number(editing.precio_mensual) || 0, estado_catalogo: editing.estado === "Activo" ? "active" : "retired", version_catalogo: editing.version_catalogo || 1 })}
                disabled={savePlan.isPending || !editing.nombre} className="flex-1 bg-indigo-500 hover:bg-indigo-600 text-white">{savePlan.isPending ? "Guardando..." : "Guardar"}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}