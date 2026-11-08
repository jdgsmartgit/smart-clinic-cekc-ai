import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "sonner";
import { Search, Plus, Pencil, ShieldCheck, ShieldOff, X } from "lucide-react";

const ROLES = ["admin_tenant", "admin_empresa", "admin_sede", "operador"];

export default function SuperAdminMemberships() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [tenantFilter, setTenantFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [editing, setEditing] = useState(null);

  const { data: tenants = [], isLoading: loadingTenants } = useQuery({
    queryKey: ["sa_tenants"],
    queryFn: () => base44.entities.Tenant.list("-created_date", 500),
  });
  const { data: memberships = [], isLoading: loadingMemberships } = useQuery({
    queryKey: ["sa_all_memberships"],
    queryFn: () => base44.entities.UsuarioTenant.list("-created_date", 1000),
  });

  const tenantById = useMemo(() => new Map(tenants.map(t => [t.id, t])), [tenants]);
  const filtered = useMemo(() => memberships.filter(m => {
    const tenant = tenantById.get(m.tenant_id);
    const q = search.trim().toLowerCase();
    const matchesSearch = !q || [m.nombre, m.email, tenant?.nombre_clinica].some(v => String(v || "").toLowerCase().includes(q));
    return matchesSearch && (!tenantFilter || m.tenant_id === tenantFilter) && (!roleFilter || m.rol === roleFilter);
  }), [memberships, tenantById, search, tenantFilter, roleFilter]);

  const invokeStructure = async ({ action, tenant_id, id, data }) => {
    const response = await base44.functions.invoke("gestionarEstructuraTenant", { action, tenant_id, id, data });
    const result = response?.data ?? response;
    if (!result?.ok) throw new Error(result?.error || "No fue posible completar la operación.");
    return result;
  };

  const saveMembership = useMutation({
    mutationFn: form => invokeStructure({
      action: form.id ? "actualizar_usuario" : "crear_usuario",
      tenant_id: form.tenant_id,
      id: form.id,
      data: {
        nombre: form.nombre,
        email: form.email,
        telefono: form.telefono || "",
        rol: form.rol || "operador",
        empresa_id: form.empresa_id || "",
        sede_id: form.sede_id || "",
      },
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["sa_all_memberships"] });
      qc.invalidateQueries({ queryKey: ["sa_all_usuarios"] });
      toast.success("Membresía guardada");
      setEditing(null);
    },
    onError: e => toast.error(e.message || "Error guardando membresía"),
  });

  const setMembershipActive = useMutation({
    mutationFn: ({ membership, active }) => invokeStructure({
      action: active ? "activar_usuario" : "desactivar_usuario",
      tenant_id: membership.tenant_id,
      id: membership.id,
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["sa_all_memberships"] });
      qc.invalidateQueries({ queryKey: ["sa_all_usuarios"] });
      toast.success("Estado de membresía actualizado");
    },
    onError: e => toast.error(e.message || "No fue posible actualizar la membresía"),
  });

  const loading = loadingTenants || loadingMemberships;

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Membresías</h1>
          <p className="mt-1 text-sm text-slate-500">Usuarios vinculados a cada tenant y sus niveles de acceso</p>
        </div>
        <Button onClick={() => setEditing({ nombre: "", email: "", telefono: "", rol: "operador", tenant_id: tenants[0]?.id || "" })} disabled={!tenants.length} className="gap-2 bg-indigo-500 text-white hover:bg-indigo-600">
          <Plus className="h-4 w-4" /> Nueva membresía
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Card className="border-slate-200 bg-white shadow-sm"><CardContent className="p-4"><p className="text-xs font-medium text-slate-500">Membresías</p><p className="mt-1 text-2xl font-bold text-slate-800">{memberships.length}</p></CardContent></Card>
        <Card className="border-slate-200 bg-white shadow-sm"><CardContent className="p-4"><p className="text-xs font-medium text-slate-500">Activas</p><p className="mt-1 text-2xl font-bold text-emerald-600">{memberships.filter(m => m.activo !== false).length}</p></CardContent></Card>
        <Card className="border-slate-200 bg-white shadow-sm"><CardContent className="p-4"><p className="text-xs font-medium text-slate-500">Inactivas</p><p className="mt-1 text-2xl font-bold text-slate-500">{memberships.filter(m => m.activo === false).length}</p></CardContent></Card>
      </div>

      <div className="flex flex-col gap-3 md:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar usuario, correo o tenant..." className="bg-white pl-10" />
        </div>
        <select value={tenantFilter} onChange={e => setTenantFilter(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
          <option value="">Todos los tenants</option>
          {tenants.map(t => <option key={t.id} value={t.id}>{t.nombre_clinica}</option>)}
        </select>
        <select value={roleFilter} onChange={e => setRoleFilter(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
          <option value="">Todos los roles</option>
          {ROLES.map(r => <option key={r} value={r}>{r}</option>)}
        </select>
      </div>

      <Card className="overflow-hidden border-slate-200 bg-white shadow-sm">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px]">
              <thead><tr className="border-b border-slate-100 bg-slate-50">
                {["Usuario", "Correo", "Tenant", "Rol", "Estado", "Acciones"].map(h => <th key={h} className="px-4 py-3 text-left text-xs font-medium text-slate-500">{h}</th>)}
              </tr></thead>
              <tbody className="divide-y divide-slate-50">
                {filtered.map(m => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-sm font-medium text-slate-800">{m.nombre || "Sin nombre"}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{m.email}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{tenantById.get(m.tenant_id)?.nombre_clinica || "Tenant no encontrado"}</td>
                    <td className="px-4 py-3"><Badge className="border border-indigo-100 bg-indigo-50 text-indigo-700">{m.rol}</Badge></td>
                    <td className="px-4 py-3"><Badge className={m.activo === false ? "border border-slate-200 bg-slate-100 text-slate-500" : "border border-emerald-200 bg-emerald-50 text-emerald-700"}>{m.activo === false ? "Inactiva" : "Activa"}</Badge></td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <button onClick={() => setEditing({ ...m })} className="rounded-lg p-1.5 hover:bg-slate-100" title="Editar"><Pencil className="h-4 w-4 text-slate-500" /></button>
                        {m.activo === false ? (
                          <button onClick={() => setMembershipActive.mutate({ membership: m, active: true })} className="rounded-lg p-1.5 hover:bg-emerald-50" title="Activar"><ShieldCheck className="h-4 w-4 text-emerald-600" /></button>
                        ) : (
                          <button onClick={() => { if (confirm("¿Desactivar esta membresía?")) setMembershipActive.mutate({ membership: m, active: false }); }} className="rounded-lg p-1.5 hover:bg-amber-50" title="Desactivar"><ShieldOff className="h-4 w-4 text-amber-600" /></button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {!loading && filtered.length === 0 && <tr><td colSpan={6} className="py-12 text-center text-sm text-slate-400">No hay membresías para estos filtros</td></tr>}
                {loading && <tr><td colSpan={6} className="py-12 text-center text-sm text-slate-400">Cargando membresías...</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="border-t border-slate-100 px-4 py-3 text-xs text-slate-400">{filtered.length} registros</div>
        </CardContent>
      </Card>

      {editing && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-slate-800">{editing.id ? "Editar membresía" : "Nueva membresía"}</h2>
              <button onClick={() => setEditing(null)}><X className="h-4 w-4 text-slate-400" /></button>
            </div>
            <div className="space-y-3">
              <div><label className="text-xs text-slate-500">Tenant *</label>
                <select value={editing.tenant_id || ""} disabled={!!editing.id} onChange={e => setEditing(p => ({ ...p, tenant_id: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
                  <option value="">Seleccionar tenant...</option>{tenants.map(t => <option key={t.id} value={t.id}>{t.nombre_clinica}</option>)}
                </select>
              </div>
              <div><label className="text-xs text-slate-500">Nombre *</label><Input value={editing.nombre || ""} onChange={e => setEditing(p => ({ ...p, nombre: e.target.value }))} /></div>
              <div><label className="text-xs text-slate-500">Correo *</label><Input type="email" value={editing.email || ""} onChange={e => setEditing(p => ({ ...p, email: e.target.value }))} /></div>
              <div><label className="text-xs text-slate-500">Teléfono</label><Input value={editing.telefono || ""} onChange={e => setEditing(p => ({ ...p, telefono: e.target.value }))} /></div>
              <div><label className="text-xs text-slate-500">ID Empresa *</label><Input value={editing.empresa_id || ""} onChange={e => setEditing(p => ({ ...p, empresa_id: e.target.value }))} placeholder="ID de una empresa del Tenant seleccionado" /></div>
              <div><label className="text-xs text-slate-500">ID Sede *</label><Input value={editing.sede_id || ""} onChange={e => setEditing(p => ({ ...p, sede_id: e.target.value }))} placeholder="ID de una sede de esa empresa" /></div>
              <div><label className="text-xs text-slate-500">Rol *</label>
                <select value={editing.rol || "operador"} onChange={e => setEditing(p => ({ ...p, rol: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
                  {ROLES.map(r => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" onClick={() => setEditing(null)} className="flex-1">Cancelar</Button>
              <Button onClick={() => saveMembership.mutate(editing)} disabled={saveMembership.isPending || !editing.tenant_id || !editing.nombre?.trim() || !editing.email?.trim() || !editing.empresa_id?.trim() || (["admin_sede", "operador"].includes(editing.rol || "operador") && !editing.sede_id?.trim())} className="flex-1 bg-indigo-500 text-white hover:bg-indigo-600">
                {saveMembership.isPending ? "Guardando..." : "Guardar"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
