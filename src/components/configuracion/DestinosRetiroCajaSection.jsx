import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTenant } from "@/lib/TenantContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Plus, Pencil, Power } from "lucide-react";

export default function DestinosRetiroCajaSection() {
  const { usuarioTenant } = useTenant();
  const qc = useQueryClient();
  const canManage = ["admin_tenant", "superadmin"].includes(usuarioTenant?.rol);
  const [editing, setEditing] = useState(null);
  const [nombre, setNombre] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const query = useQuery({
    queryKey: ["destinos_retiro_tenant"],
    queryFn: async () => {
      const r = await base44.functions.invoke("gestionarCaja", { action: "listar_destinos_retiro" });
      const d = r?.data ?? r;
      if (!d?.success) throw new Error(d?.error || "No se pudieron cargar los destinos.");
      return d.destinos || [];
    }
  });
  const save = useMutation({
    mutationFn: async () => {
      const r = await base44.functions.invoke("gestionarCaja", {
        action: "guardar_destino_retiro", destino_id: editing?.id || "",
        nombre: nombre.trim(), descripcion: descripcion.trim()
      });
      const d = r?.data ?? r;
      if (!d?.success) throw new Error(d?.error || "No se pudo guardar el destino.");
      return d;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["destinos_retiro_tenant"] }); qc.invalidateQueries({ queryKey: ["retiros_caja"] }); setEditing(null); setNombre(""); setDescripcion(""); toast.success("Destino guardado."); },
    onError: e => toast.error(e.message)
  });
  const toggle = useMutation({
    mutationFn: async ({ id, activo }) => {
      const r = await base44.functions.invoke("gestionarCaja", { action: "cambiar_estado_destino_retiro", destino_id: id, activo });
      const d = r?.data ?? r;
      if (!d?.success) throw new Error(d?.error || "No se pudo actualizar el destino.");
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["destinos_retiro_tenant"] }); qc.invalidateQueries({ queryKey: ["retiros_caja"] }); toast.success("Estado actualizado."); },
    onError: e => toast.error(e.message)
  });
  const start = item => { setEditing(item || { id: null }); setNombre(item?.nombre || ""); setDescripcion(item?.descripcion || ""); };
  if (!canManage) return <div className="rounded-xl border p-4 text-sm text-slate-500">Solo admin_tenant y superadmin pueden administrar este catálogo.</div>;
  return <div className="space-y-4">
    <div><h2 className="text-lg font-semibold text-slate-800">Destinos de retiros de caja</h2><p className="text-sm text-slate-500">Catálogo privado de este tenant. Los retiros históricos conservan el nombre utilizado al registrarse.</p></div>
    <div className="flex justify-end"><Button onClick={() => start(null)} className="bg-teal-600 text-white"><Plus className="mr-2 h-4 w-4"/>Nuevo destino</Button></div>
    {editing && <div className="rounded-xl border bg-slate-50 p-4 space-y-3">
      <label className="block text-sm">Nombre<Input maxLength={80} value={nombre} onChange={e=>setNombre(e.target.value)} placeholder="Ej. Fondo de caja menor"/></label>
      <label className="block text-sm">Descripción (opcional)<Textarea value={descripcion} onChange={e=>setDescripcion(e.target.value)} maxLength={300}/></label>
      <div className="flex justify-end gap-2"><Button variant="outline" onClick={()=>setEditing(null)}>Cancelar</Button><Button disabled={save.isPending || nombre.trim().length<2} onClick={()=>save.mutate()} className="bg-teal-600 text-white">{save.isPending?"Guardando...":"Guardar"}</Button></div>
    </div>}
    {query.isLoading && <p className="text-sm text-slate-500">Cargando destinos...</p>}
    {(query.data || []).map(item=><div key={item.id} className="flex items-center justify-between gap-3 rounded-xl border p-3">
      <div className="min-w-0"><p className="font-medium text-slate-800">{item.nombre}</p>{item.descripcion && <p className="text-xs text-slate-500">{item.descripcion}</p>}<p className="text-xs mt-1">{item.activo?<span className="text-green-700">Activo</span>:<span className="text-slate-400">Inactivo</span>}</p></div>
      <div className="flex gap-1"><Button size="icon" variant="ghost" onClick={()=>start(item)} aria-label="Editar"><Pencil className="h-4 w-4"/></Button><Button size="icon" variant="ghost" onClick={()=>toggle.mutate({id:item.id,activo:!item.activo})} aria-label={item.activo?"Desactivar":"Activar"}><Power className="h-4 w-4"/></Button></div>
    </div>)}
    {!query.isLoading && !(query.data || []).length && <p className="text-sm text-slate-500">No hay destinos configurados. Crea el primero para habilitar el registro de retiros.</p>}
  </div>;
}