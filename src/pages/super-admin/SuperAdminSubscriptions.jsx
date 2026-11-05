import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "sonner";
import { CreditCard, Search, Pencil, Trash2, Plus, X } from "lucide-react";
import Pagination from "@/components/super-admin/Pagination";

const suscEstadoColor = {
  Activa: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Pendiente: "bg-blue-50 text-blue-700 border-blue-200",
  Suspendida: "bg-amber-50 text-amber-700 border-amber-200",
  Expirada: "bg-red-50 text-red-700 border-red-200",
  Cancelada: "bg-slate-100 text-slate-500 border-slate-200",
};

export default function SuperAdminSubscriptions() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null);
  const [pagina, setPagina] = useState(1);
  const PAGE_SIZE = 10;

  const { data: tenants = [] } = useQuery({ queryKey: ["sa_tenants"], queryFn: () => base44.entities.Tenant.list("-created_date", 200) });
  const { data: suscripciones = [] } = useQuery({ queryKey: ["sa_suscripciones"], queryFn: () => base44.entities.Suscripcion.list("-created_date", 200) });
  const { data: planes = [] } = useQuery({ queryKey: ["sa_planes"], queryFn: () => base44.entities.Plan.list("-created_date", 50) });

  const saveSub = useMutation({
    mutationFn: d => d.id ? base44.entities.Suscripcion.update(d.id, d) : base44.entities.Suscripcion.create(d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["sa_suscripciones"] }); setEditing(null); toast.success("Suscripcion guardada"); }
  });
  const cancelSub = useMutation({
    mutationFn: id => base44.entities.Suscripcion.update(id, {
      estado: "Cancelada",
      estado_comercial: "cancelled",
      estado_acceso: "blocked",
      cancelled_at: new Date().toISOString(),
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["sa_suscripciones"] }); toast.success("Suscripción cancelada; se conserva el historial"); },
    onError: e => toast.error(e.message || "No fue posible cancelar la suscripción"),
  });

  const filtered = suscripciones.filter(s => {
    if (!search) return true;
    const t = tenants.find(tt => tt.id === s.tenant_id);
    const p = planes.find(pp => pp.id === s.plan_id);
    return (t?.nombre_clinica || "").toLowerCase().includes(search.toLowerCase()) || (p?.nombre || "").toLowerCase().includes(search.toLowerCase());
  });

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const paginated = filtered.slice((pagina - 1) * PAGE_SIZE, pagina * PAGE_SIZE);

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Suscripciones</h1>
          <p className="text-slate-500 text-sm mt-1">{suscripciones.length} suscripciones</p>
        </div>
        <Button onClick={() => setEditing({ tenantId: "", plan_id: "", fecha_inicio: "", estado: "Activa" })} className="bg-indigo-500 hover:bg-indigo-600 text-white gap-2"><Plus className="w-4 h-4" /> Nueva</Button>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <Input placeholder="Buscar por clinica o plan..." value={search} onChange={e => { setSearch(e.target.value); setPagina(1); }}
          className="pl-10 bg-white border-slate-200 text-slate-700 placeholder:text-slate-400 rounded-xl" />
      </div>

      <Card className="bg-white border-slate-200 shadow-sm overflow-hidden">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50">
                  {["Clinica", "Plan", "Estado", "Inicio", "Fin", ""].map(h => (
                    <th key={h} className="text-left text-xs text-slate-500 font-medium px-4 py-3">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {paginated.map(s => {
                  const t = tenants.find(tt => tt.id === s.tenant_id);
                  const p = planes.find(pp => pp.id === s.plan_id);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3 text-sm text-slate-800">{t?.nombre_clinica || "Sin tenant"}</td>
                      <td className="px-4 py-3"><span className="text-sm text-indigo-600">{p?.nombre || "Sin plan"}</span>{p && <span className="text-xs text-slate-400 ml-1">${p.precio_mensual}/mes</span>}</td>
                      <td className="px-4 py-3"><Badge className={`text-xs border ${suscEstadoColor[s.estado] || ""}`}>{s.estado}</Badge></td>
                      <td className="px-4 py-3 text-sm text-slate-500">{s.fecha_inicio || "-"}</td>
                      <td className="px-4 py-3 text-sm text-slate-500">{s.fecha_fin || "-"}</td>
                      <td className="px-4 py-3">
                        <div className="flex gap-1">
                          <button onClick={() => setEditing({ ...s, tenantId: s.tenant_id })} className="p-1.5 hover:bg-slate-100 rounded-lg"><Pencil className="w-3.5 h-3.5 text-slate-400" /></button>
                          {s.estado !== "Cancelada" && s.estado_comercial !== "cancelled" && (
                            <button onClick={() => { if (confirm("¿Cancelar esta suscripción? El historial se conservará.")) cancelSub.mutate(s.id); }} className="p-1.5 hover:bg-amber-50 rounded-lg" title="Cancelar suscripción"><X className="w-3.5 h-3.5 text-amber-600" /></button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && <tr><td colSpan={6} className="text-center text-slate-400 py-12">Sin suscripciones</td></tr>}
              </tbody>
            </table>
          </div>
          <Pagination currentPage={pagina} totalPages={totalPages} onPageChange={setPagina} totalItems={filtered.length} pageSize={PAGE_SIZE} />
        </CardContent>
      </Card>

      {editing !== null && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-slate-800">{editing.id ? "Editar Suscripcion" : "Nueva Suscripcion"}</h3>
              <button onClick={() => setEditing(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="space-y-3">
              <div><label className="text-xs text-slate-500">Tenant *</label>
                <select value={editing.tenantId || ""} onChange={e => setEditing(p => ({ ...p, tenantId: e.target.value }))} disabled={!!editing.id}
                  className="mt-1 w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-700">
                  <option value="">Seleccionar...</option>
                  {tenants.map(t => <option key={t.id} value={t.id}>{t.nombre_clinica}</option>)}
                </select></div>
              <div><label className="text-xs text-slate-500">Plan *</label>
                <select value={editing.plan_id || ""} onChange={e => setEditing(p => ({ ...p, plan_id: e.target.value }))}
                  className="mt-1 w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-700">
                  <option value="">Seleccionar...</option>
                  {planes.filter(p => p.estado === "Activo").map(p => <option key={p.id} value={p.id}>{p.nombre} (${p.precio_mensual}/mes)</option>)}
                </select></div>
              <div><label className="text-xs text-slate-500">Fecha inicio *</label><Input type="date" value={editing.fecha_inicio || ""} onChange={e => setEditing(p => ({ ...p, fecha_inicio: e.target.value }))} className="mt-1 bg-white border-slate-200 text-slate-800 rounded-xl" /></div>
              <div><label className="text-xs text-slate-500">Fecha fin</label><Input type="date" value={editing.fecha_fin || ""} onChange={e => setEditing(p => ({ ...p, fecha_fin: e.target.value }))} className="mt-1 bg-white border-slate-200 text-slate-800 rounded-xl" /></div>
              <div><label className="text-xs text-slate-500">Estado</label>
                <select value={editing.estado || "Activa"} onChange={e => setEditing(p => ({ ...p, estado: e.target.value }))}
                  className="mt-1 w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-700">
                  {["Activa", "Suspendida", "Expirada", "Pendiente", "Cancelada"].map(o => <option key={o}>{o}</option>)}
                </select></div>
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" onClick={() => setEditing(null)} className="flex-1">Cancelar</Button>
              <Button onClick={() => {
                const p = planes.find(pp => pp.id === editing.plan_id);
                const estadoMap = { Activa: "active", Pendiente: "pending_activation", Suspendida: "past_due", Expirada: "expired", Cancelada: "cancelled" };
                const accesoMap = { Activa: "active", Pendiente: "restricted", Suspendida: "blocked", Expirada: "blocked", Cancelada: "blocked" };
                const payload = { ...editing, tenantId: undefined, tenant_id: editing.tenantId, plan_nombre: p?.nombre || "", plan_code: p?.codigo || "", estado_comercial: estadoMap[editing.estado || "Activa"], estado_acceso: accesoMap[editing.estado || "Activa"], origen: editing.origen || "admin_created", ciclo_facturacion: editing.ciclo_facturacion || "mensual" };
                saveSub.mutate(payload);
              }}
                disabled={saveSub.isPending || !editing.tenantId || !editing.plan_id || !editing.fecha_inicio} className="flex-1 bg-indigo-500 hover:bg-indigo-600 text-white">{saveSub.isPending ? "Guardando..." : "Guardar"}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}