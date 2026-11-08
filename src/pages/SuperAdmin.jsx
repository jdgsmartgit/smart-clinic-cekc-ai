import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Plus, Building2, MapPin, Users, ChevronRight, X, Pencil, Trash2, Globe, ShieldOff, ShieldCheck } from "lucide-react";
import { useTenant } from "@/lib/TenantContext";

const estadoColor = {
  Activo: "bg-green-100 text-green-700",
  Inactivo: "bg-slate-100 text-slate-500",
  Suspendido: "bg-red-100 text-red-600",
  Activa: "bg-green-100 text-green-700",
};

const nowBogota = () => {
  const ms = Date.now() + (-5 * 60 * 60 * 1000);
  const d = new Date(ms);
  const p = n => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth()+1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
};

function FormModal({ title, fields, initial, onSave, onClose, saving }) {
  const [form, setForm] = useState(initial || {});
  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-slate-800">{title}</h3>
          <button onClick={onClose}><X className="w-4 h-4 text-slate-400" /></button>
        </div>
        <div className="space-y-3">
          {fields.map(f => (
            <div key={f.key}>
              <Label className="text-xs">{f.label}{f.required && " *"}</Label>
              {(f.options || f.getOptions) ? (
                <select
                  className="mt-1 w-full border border-input rounded-md px-3 py-2 text-sm bg-transparent focus:outline-none focus:ring-1 focus:ring-ring"
                  value={form[f.key] || f.default || ""}
                  onChange={e => setForm(p => ({ ...p, [f.key]: e.target.value }))}
                >
                  <option value="">Seleccionar...</option>
                  {(f.getOptions ? f.getOptions(form) : f.options).map(o => {
                    const value = typeof o === "string" ? o : o.value;
                    const label = typeof o === "string" ? o : o.label;
                    return <option key={value} value={value}>{label}</option>;
                  })}
                </select>
              ) : (
                <Input
                  className="mt-1"
                  value={form[f.key] || ""}
                  placeholder={f.placeholder}
                  onChange={e => setForm(p => ({ ...p, [f.key]: e.target.value }))}
                />
              )}
            </div>
          ))}
        </div>
        <div className="flex gap-2 pt-2">
          <Button variant="outline" onClick={onClose} className="flex-1">Cancelar</Button>
          <Button onClick={() => onSave(form)} disabled={saving} className="flex-1 bg-teal-500 hover:bg-teal-600 text-white">
            {saving ? "Guardando..." : "Guardar"}
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function SuperAdmin() {
  const qc = useQueryClient();
  const { usuarioTenant, isSuperAdmin, loading: tenantLoading, tenant: contextTenant } = useTenant();

  const [currentUser, setCurrentUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [selectedTenant, setSelectedTenant] = useState(null);
  const [tenantProfileOverride, setTenantProfileOverride] = useState(null);
  const [selectedEmpresa, setSelectedEmpresa] = useState(null);
  const [modal, setModal] = useState(null);

  const PAGE_SIZE = 50;
  const [tenantPage, setTenantPage] = useState(1);
  const [empresaPage, setEmpresaPage] = useState(1);
  const [sedePage, setSedePage] = useState(1);
  const [usuarioPage, setUsuarioPage] = useState(1);

  useEffect(() => {
    base44.auth.me()
      .then(u => { setCurrentUser(u); setAuthLoading(false); })
      .catch(() => setAuthLoading(false));
  }, []);

  // Determinar el tenant_id que este usuario puede ver:
  // - SuperAdmin puro (sin usuarioTenant): puede ver y seleccionar todos los tenants
  // - Admin_tenant (tiene usuarioTenant.tenant_id): solo su propio tenant
  const scopedTenantId = usuarioTenant?.tenant_id || null;

  // Para admin_tenant: usar el tenant que ya cargó el TenantContext directamente
  const ownTenant = tenantProfileOverride || contextTenant || null;

  // Auto-seleccionar el propio tenant cuando cargue (para admin_tenant)
  useEffect(() => {
    if (!isSuperAdmin && ownTenant && !selectedTenant) {
      setSelectedTenant(ownTenant);
    }
  }, [isSuperAdmin, ownTenant, selectedTenant]);

  const withAudit = (data, isEdit = false) => {
    const ts = nowBogota();
    const by = currentUser?.email || "";
    if (isEdit) return { ...data, modificado_por: by, fecha_modificacion: ts };
    return { ...data, creado_por: by, fecha_creacion: ts, modificado_por: by, fecha_modificacion: ts };
  };

  const invokeStructure = async (payload) => {
    const response = await base44.functions.invoke("gestionarEstructuraTenant", payload);
    const result = response?.data ?? response;
    if (!result?.ok) throw new Error(result?.error || "No fue posible completar la operación.");
    return result;
  };

  // --- QUERIES ---
  // Tenants: solo si es SuperAdmin puro
  const { data: allTenants = [], isFetching: fetchingTenants } = useQuery({
    queryKey: ["sa_tenants", tenantPage],
    queryFn: () => base44.entities.Tenant.list("-created_date", PAGE_SIZE * tenantPage),
    enabled: isSuperAdmin && !tenantLoading,
  });
  const tenants = isSuperAdmin ? allTenants : (ownTenant ? [ownTenant] : []);
  const tenantHasMore = isSuperAdmin && allTenants.length === PAGE_SIZE * tenantPage;

  // Stats: scoped por tenant si no es superadmin
  // Para admin_tenant esperamos a que el contexto haya cargado el tenant (ownTenant disponible)
  const statsEnabled = !tenantLoading && (isSuperAdmin || !!scopedTenantId);
  const { data: allEmpresas = [] } = useQuery({
    queryKey: ["sa_all_empresas", scopedTenantId],
    queryFn: () => scopedTenantId
      ? base44.entities.Empresa.filter({ tenant_id: scopedTenantId }, "-created_date", 5000)
      : base44.entities.Empresa.list("-created_date", 5000),
    enabled: statsEnabled,
  });
  const { data: allSedes = [] } = useQuery({
    queryKey: ["sa_all_sedes", scopedTenantId],
    queryFn: () => scopedTenantId
      ? base44.entities.Sede.filter({ tenant_id: scopedTenantId }, "-created_date", 5000)
      : base44.entities.Sede.list("-created_date", 5000),
    enabled: statsEnabled,
  });
  const { data: allUsuarios = [] } = useQuery({
    queryKey: ["sa_all_usuarios", scopedTenantId],
    queryFn: async () => {
      if (!scopedTenantId) return base44.entities.UsuarioTenant.list("-created_date", 5000);
      const result = await invokeStructure({ action: "listar_usuarios", tenant_id: scopedTenantId });
      return result.usuarios || [];
    },
    enabled: statsEnabled,
  });

  const { data: empresas = [], isFetching: fetchingEmpresas } = useQuery({
    queryKey: ["sa_empresas", selectedTenant?.id, empresaPage],
    queryFn: () => base44.entities.Empresa.filter({ tenant_id: selectedTenant.id }, "-created_date", PAGE_SIZE * empresaPage),
    enabled: !!selectedTenant,
  });
  const empresaHasMore = empresas.length === PAGE_SIZE * empresaPage;

  const { data: sedes = [], isFetching: fetchingSedes } = useQuery({
    queryKey: ["sa_sedes", selectedEmpresa?.id, sedePage],
    queryFn: () => base44.entities.Sede.filter({ empresa_id: selectedEmpresa.id }, "-created_date", PAGE_SIZE * sedePage),
    enabled: !!selectedEmpresa,
  });
  const sedeHasMore = sedes.length === PAGE_SIZE * sedePage;

  const { data: usuarios = [], isFetching: fetchingUsuarios } = useQuery({
    queryKey: ["sa_usuarios", selectedTenant?.id, usuarioPage],
    queryFn: async () => {
      const result = await invokeStructure({ action: "listar_usuarios", tenant_id: selectedTenant.id });
      return (result.usuarios || []).slice(0, PAGE_SIZE * usuarioPage);
    },
    enabled: !!selectedTenant,
  });
  const usuarioHasMore = usuarios.length === PAGE_SIZE * usuarioPage;

  // --- MUTATIONS ---
  const saveTenant = useMutation({
    mutationFn: d => {
      if (!isSuperAdmin && d.id) {
        const { id, ...profile } = d;
        return invokeStructure({ action: "actualizar_tenant", tenant_id: id, data: profile });
      }
      return d.id ? base44.entities.Tenant.update(d.id, withAudit(d, true)) : base44.entities.Tenant.create(withAudit(d));
    },
    onSuccess: result => {
      qc.invalidateQueries({ queryKey: ["sa_tenants"] });
      if (!isSuperAdmin && result?.tenant) setTenantProfileOverride(result.tenant);
      toast.success("Tenant guardado");
      setModal(null);
    },
    onError: error => toast.error(error?.message || "No fue posible actualizar el Tenant"),
  });
  const saveEmpresa = useMutation({
    mutationFn: d => invokeStructure({
      action: d.id ? "actualizar_empresa" : "crear_empresa",
      tenant_id: selectedTenant.id,
      id: d.id,
      data: withAudit(d, Boolean(d.id)),
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["sa_empresas"] }); qc.invalidateQueries({ queryKey: ["sa_all_empresas"] }); toast.success("Empresa guardada"); setModal(null); },
  });
  const saveSede = useMutation({
    mutationFn: d => invokeStructure({
      action: d.id ? "actualizar_sede" : "crear_sede",
      tenant_id: selectedTenant.id,
      id: d.id,
      data: withAudit({ ...d, empresa_id: selectedEmpresa.id }, Boolean(d.id)),
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["sa_sedes"] }); qc.invalidateQueries({ queryKey: ["sa_all_sedes"] }); toast.success("Sede guardada"); setModal(null); },
  });
  const saveUsuario = useMutation({
    mutationFn: d => invokeStructure({
      action: d.id ? "actualizar_usuario" : "crear_usuario",
      tenant_id: selectedTenant.id,
      id: d.id,
      data: withAudit(d, Boolean(d.id)),
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["sa_usuarios"] }); qc.invalidateQueries({ queryKey: ["sa_all_usuarios"] }); toast.success("Usuario guardado"); setModal(null); },
  });
  const deleteTenant = useMutation({
    // Los tenants se desactivan, no se eliminan físicamente: conservamos relaciones e historial.
    mutationFn: id => base44.entities.Tenant.update(id, withAudit({ estado: "Inactivo" }, true)),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["sa_tenants"] }); setSelectedTenant(null); toast.success("Tenant desactivado; se conservan sus datos"); },
  });
  const deleteEmpresa = useMutation({
    mutationFn: id => base44.entities.Empresa.delete(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["sa_empresas"] }); qc.invalidateQueries({ queryKey: ["sa_all_empresas"] }); setSelectedEmpresa(null); },
  });
  const deleteSede = useMutation({
    mutationFn: id => base44.entities.Sede.delete(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["sa_sedes"] }); qc.invalidateQueries({ queryKey: ["sa_all_sedes"] }); },
  });
  const deleteUsuario = useMutation({
    mutationFn: id => invokeStructure({ action: "desactivar_usuario", tenant_id: selectedTenant.id, id }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["sa_usuarios"] }); qc.invalidateQueries({ queryKey: ["sa_all_usuarios"] }); toast.success("Acceso del usuario desactivado"); },
  });

  const activarUsuario = useMutation({
    mutationFn: id => invokeStructure({ action: "activar_usuario", tenant_id: selectedTenant.id, id }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["sa_usuarios"] }); qc.invalidateQueries({ queryKey: ["sa_all_usuarios"] }); toast.success("Acceso del usuario activado"); },
    onError: e => toast.error(e?.message || "No fue posible activar el acceso"),
  });

  // --- FIELD CONFIGS ---
  const tenantFields = [
    { key: "nombre_clinica", label: "Nombre clínica", required: true },
    { key: "nit", label: "NIT" },
    { key: "ciudad", label: "Ciudad" },
    { key: "telefono", label: "Teléfono" },
    { key: "email_contacto", label: "Email contacto" },
    { key: "plan", label: "Plan", options: ["Básico", "Profesional", "Empresarial"], default: "Básico" },
    { key: "estado", label: "Estado", options: ["Activo", "Inactivo", "Suspendido"], default: "Activo" },
  ];
  const tenantAdminFields = [
    { key: "nombre_clinica", label: "Nombre del Tenant", required: true },
    { key: "nit", label: "NIT" },
    { key: "ciudad", label: "Ciudad" },
    { key: "telefono", label: "Teléfono" },
    { key: "whatsapp", label: "WhatsApp" },
    { key: "email_contacto", label: "Email de contacto" },
    { key: "logo_url", label: "URL del logo" },
  ];
  const empresaFields = [
    { key: "nombre", label: "Nombre empresa", required: true },
    { key: "nit", label: "NIT" },
    { key: "ciudad", label: "Ciudad" },
    { key: "direccion", label: "Dirección" },
    { key: "telefono", label: "Teléfono" },
    { key: "email", label: "Email" },
    { key: "estado", label: "Estado", options: ["Activa", "Inactiva"], default: "Activa" },
  ];
  const sedeFields = [
    { key: "nombre", label: "Nombre sede", required: true },
    { key: "ciudad", label: "Ciudad" },
    { key: "direccion", label: "Dirección" },
    { key: "telefono", label: "Teléfono" },
    { key: "email", label: "Email" },
    { key: "estado", label: "Estado", options: ["Activa", "Inactiva"], default: "Activa" },
  ];
  const usuarioFields = [
    { key: "nombre", label: "Nombre", required: true },
    { key: "email", label: "Email", required: true },
    { key: "telefono", label: "Teléfono" },
    { key: "rol", label: "Rol", options: isSuperAdmin ? ["admin_tenant", "admin_empresa", "admin_sede", "operador"] : ["admin_empresa", "admin_sede", "operador"], default: "operador" },
    {
      key: "empresa_id",
      label: "Empresa",
      required: true,
      getOptions: () => allEmpresas
        .filter(e => e.tenant_id === selectedTenant?.id && e.estado === "Activa")
        .map(e => ({ value: e.id, label: e.nombre }))
    },
    {
      key: "sede_id",
      label: "Sede (requerida para Admin Sede y Operador)",
      getOptions: form => allSedes
        .filter(s => s.tenant_id === selectedTenant?.id && s.empresa_id === form.empresa_id && s.estado === "Activa")
        .map(s => ({ value: s.id, label: s.nombre }))
    },
  ];

  // --- GUARDS ---
  if (authLoading || tenantLoading) return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="w-8 h-8 border-4 border-slate-200 border-t-teal-500 rounded-full animate-spin" />
    </div>
  );

  // Solo pueden entrar el Super Admin Global o el Admin Tenant de una membresía activa.
  const rolPermitido = isSuperAdmin || ["superadmin", "admin_tenant"].includes(usuarioTenant?.rol);
  if (!currentUser || !rolPermitido) return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 text-center p-8">
      <div className="w-16 h-16 rounded-2xl bg-red-50 flex items-center justify-center">
        <ShieldOff className="w-8 h-8 text-red-400" />
      </div>
      <h2 className="text-xl font-bold text-slate-800">Acceso Restringido</h2>
      <p className="text-sm text-slate-500 max-w-sm">Este módulo está disponible únicamente para el Super Admin Global y el Admin Tenant autorizado.</p>
    </div>
  );

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-100 to-teal-100 flex items-center justify-center">
          <Globe className="w-5 h-5 text-purple-600" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-slate-800">
            {isSuperAdmin ? "Administración Global de Tenants" : `Administración del Tenant — ${ownTenant?.nombre_clinica || "Cargando..."}`}
          </h1>
          <p className="text-sm text-slate-500">
            {isSuperAdmin ? "Administración global de la plataforma Smart Clinik" : "Gestiona exclusivamente las empresas, sedes y usuarios de tu Tenant"}
          </p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: isSuperAdmin ? "Tenants" : "Tu Tenant", value: isSuperAdmin ? tenants.length : 1, color: "text-purple-700", sub: isSuperAdmin ? `${tenants.filter(t => t.estado === "Activo").length} activos` : ownTenant?.estado || "" },
          { label: "Empresas", value: allEmpresas.length, color: "text-teal-700", sub: `${allEmpresas.filter(e => e.estado === "Activa").length} activas` },
          { label: "Sedes", value: allSedes.length, color: "text-rose-700", sub: `${allSedes.filter(s => s.estado === "Activa").length} activas` },
          { label: "Usuarios", value: allUsuarios.length, color: "text-blue-700", sub: `${allUsuarios.filter(u => u.activo !== false).length} activos` },
        ].map(stat => (
          <div key={stat.label} className="bg-white rounded-xl border border-slate-100 shadow-sm p-4">
            <p className="text-xs text-slate-500 font-medium">{stat.label}</p>
            <p className={`text-2xl font-bold mt-1 ${stat.color}`}>{stat.value}</p>
            <p className="text-xs text-slate-400 mt-0.5">{stat.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Tenants — lista completa para superadmin, card de solo lectura para admin_tenant */}
        {isSuperAdmin ? (
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50">
              <span className="font-semibold text-sm text-slate-700 flex items-center gap-2">
                <Globe className="w-4 h-4 text-purple-500" /> Tenants ({tenants.length})
              </span>
              <Button size="sm" onClick={() => setModal({ type: "tenant" })} className="h-7 px-2 bg-teal-500 hover:bg-teal-600 text-white text-xs">
                <Plus className="w-3 h-3 mr-1" /> Nuevo
              </Button>
            </div>
            <div className="divide-y divide-slate-50 max-h-[60vh] overflow-y-auto">
              {tenants.map(t => {
                const tEmpresas = allEmpresas.filter(e => e.tenant_id === t.id).length;
                const tUsuarios = allUsuarios.filter(u => u.tenant_id === t.id).length;
                return (
                  <div
                    key={t.id}
                    onClick={() => { setSelectedTenant(t); setSelectedEmpresa(null); setEmpresaPage(1); setUsuarioPage(1); }}
                    className={`flex items-center justify-between px-4 py-3 cursor-pointer transition-colors ${selectedTenant?.id === t.id ? "bg-teal-50 border-l-2 border-teal-500" : "hover:bg-slate-50"}`}
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-sm text-slate-800 truncate">{t.nombre_clinica}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className={`text-xs px-1.5 py-0.5 rounded-md font-medium ${estadoColor[t.estado] || ""}`}>{t.estado}</span>
                        <span className="text-xs text-slate-400">{t.plan}</span>
                        <span className="text-xs text-slate-300">·</span>
                        <span className="text-xs text-slate-400">{tEmpresas} emp · {tUsuarios} usr</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0 ml-2">
                      <button onClick={e => { e.stopPropagation(); setModal({ type: "tenant", data: t }); }} className="p-1 hover:bg-white rounded-lg">
                        <Pencil className="w-3 h-3 text-slate-400" />
                      </button>
                      <button onClick={e => { e.stopPropagation(); if (confirm("¿Desactivar este tenant? Se conservarán sus usuarios, empresas y registros.")) deleteTenant.mutate(t.id); }} className="p-1 hover:bg-amber-50 rounded-lg" title="Desactivar tenant">
                        <ShieldOff className="w-3 h-3 text-amber-600" />
                      </button>
                      <ChevronRight className="w-3 h-3 text-slate-300" />
                    </div>
                  </div>
                );
              })}
              {tenants.length === 0 && <p className="text-xs text-slate-400 text-center py-8">Sin tenants</p>}
              {tenantHasMore && (
                <button onClick={() => setTenantPage(p => p + 1)} disabled={fetchingTenants} className="w-full py-2 text-xs text-teal-600 hover:bg-teal-50 font-medium transition-colors">
                  {fetchingTenants ? "Cargando..." : "Cargar más"}
                </button>
              )}
            </div>
          </div>
        ) : (
          /* Card de info del propio tenant para admin_tenant */
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50">
              <span className="font-semibold text-sm text-slate-700 flex items-center gap-2">
                <Globe className="w-4 h-4 text-purple-500" /> Mi Tenant
              </span>
              {ownTenant && <button onClick={() => setModal({ type: "tenant_profile", data: ownTenant })} className="p-1 hover:bg-white rounded-lg" title="Editar datos del Tenant"><Pencil className="w-3 h-3 text-slate-400" /></button>}
            </div>
            <div className="p-4">
              {ownTenant ? (
                <div className="space-y-2">
                  <p className="font-semibold text-slate-800">{ownTenant.nombre_clinica}</p>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-xs px-2 py-0.5 rounded-md font-medium ${estadoColor[ownTenant.estado] || ""}`}>{ownTenant.estado}</span>
                    <span className="text-xs bg-purple-50 text-purple-600 px-2 py-0.5 rounded-md">{ownTenant.plan}</span>
                  </div>
                  {ownTenant.ciudad && <p className="text-xs text-slate-500">{ownTenant.ciudad}</p>}
                  {ownTenant.email_contacto && <p className="text-xs text-slate-500">{ownTenant.email_contacto}</p>}
                  {ownTenant.telefono && <p className="text-xs text-slate-500">{ownTenant.telefono}</p>}
                  <p className="text-xs text-slate-400 pt-1">ID: <span className="font-mono text-slate-600">{ownTenant.id}</span></p>
                </div>
              ) : (
                <p className="text-xs text-slate-400 text-center py-4">Cargando tenant...</p>
              )}
            </div>
          </div>
        )}

        {/* Empresas */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50">
            <span className="font-semibold text-sm text-slate-700 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-teal-500" />
              {selectedTenant ? `Empresas — ${selectedTenant.nombre_clinica}` : "Empresas"}
            </span>
            {selectedTenant && (
              <Button size="sm" onClick={() => setModal({ type: "empresa" })} className="h-7 px-2 bg-teal-500 hover:bg-teal-600 text-white text-xs">
                <Plus className="w-3 h-3 mr-1" /> Nueva
              </Button>
            )}
          </div>
          <div className="divide-y divide-slate-50 max-h-[60vh] overflow-y-auto">
            {!selectedTenant && <p className="text-xs text-slate-400 text-center py-8">Selecciona un tenant</p>}
            {selectedTenant && empresas.map(e => (
              <div
                key={e.id}
                onClick={() => { setSelectedEmpresa(e); setSedePage(1); }}
                className={`flex items-center justify-between px-4 py-3 cursor-pointer transition-colors ${selectedEmpresa?.id === e.id ? "bg-teal-50 border-l-2 border-teal-500" : "hover:bg-slate-50"}`}
              >
                <div className="min-w-0">
                  <p className="font-medium text-sm text-slate-800 truncate">{e.nombre}</p>
                  <p className="text-xs text-slate-400 truncate">{e.ciudad || "—"}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0 ml-2">
                  <button onClick={ev => { ev.stopPropagation(); setModal({ type: "empresa", data: e }); }} className="p-1 hover:bg-white rounded-lg">
                    <Pencil className="w-3 h-3 text-slate-400" />
                  </button>
                  {isSuperAdmin && (
                    <button onClick={ev => { ev.stopPropagation(); if (confirm("¿Eliminar empresa?")) deleteEmpresa.mutate(e.id); }} className="p-1 hover:bg-red-50 rounded-lg">
                      <Trash2 className="w-3 h-3 text-red-400" />
                    </button>
                  )}
                  <ChevronRight className="w-3 h-3 text-slate-300" />
                </div>
              </div>
            ))}
            {selectedTenant && empresas.length === 0 && <p className="text-xs text-slate-400 text-center py-8">Sin empresas</p>}
            {empresaHasMore && (
              <button onClick={() => setEmpresaPage(p => p + 1)} disabled={fetchingEmpresas} className="w-full py-2 text-xs text-teal-600 hover:bg-teal-50 font-medium transition-colors">
                {fetchingEmpresas ? "Cargando..." : "Cargar más"}
              </button>
            )}
          </div>
        </div>

        {/* Sedes */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50">
            <span className="font-semibold text-sm text-slate-700 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-rose-500" />
              {selectedEmpresa ? `Sedes — ${selectedEmpresa.nombre}` : "Sedes"}
            </span>
            {selectedEmpresa && (
              <Button size="sm" onClick={() => setModal({ type: "sede" })} className="h-7 px-2 bg-teal-500 hover:bg-teal-600 text-white text-xs">
                <Plus className="w-3 h-3 mr-1" /> Nueva
              </Button>
            )}
          </div>
          <div className="divide-y divide-slate-50 max-h-[60vh] overflow-y-auto">
            {!selectedEmpresa && <p className="text-xs text-slate-400 text-center py-8">Selecciona una empresa</p>}
            {selectedEmpresa && sedes.map(s => (
              <div key={s.id} className="flex items-center justify-between px-4 py-3 hover:bg-slate-50">
                <div className="min-w-0">
                  <p className="font-medium text-sm text-slate-800 truncate">{s.nombre}</p>
                  <p className="text-xs text-slate-400 truncate">{s.direccion || s.ciudad || "—"}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0 ml-2">
                  <button onClick={() => setModal({ type: "sede", data: s })} className="p-1 hover:bg-white rounded-lg">
                    <Pencil className="w-3 h-3 text-slate-400" />
                  </button>
                  {isSuperAdmin && (
                    <button onClick={() => { if (confirm("¿Eliminar sede?")) deleteSede.mutate(s.id); }} className="p-1 hover:bg-red-50 rounded-lg">
                      <Trash2 className="w-3 h-3 text-red-400" />
                    </button>
                  )}
                </div>
              </div>
            ))}
            {selectedEmpresa && sedes.length === 0 && <p className="text-xs text-slate-400 text-center py-8">Sin sedes</p>}
            {sedeHasMore && (
              <button onClick={() => setSedePage(p => p + 1)} disabled={fetchingSedes} className="w-full py-2 text-xs text-teal-600 hover:bg-teal-50 font-medium transition-colors">
                {fetchingSedes ? "Cargando..." : "Cargar más"}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Usuarios del tenant seleccionado */}
      {selectedTenant && (
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50">
            <span className="font-semibold text-sm text-slate-700 flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-500" /> Usuarios de {selectedTenant.nombre_clinica}
            </span>
            <Button size="sm" onClick={() => setModal({ type: "usuario" })} className="h-7 px-2 bg-teal-500 hover:bg-teal-600 text-white text-xs">
              <Plus className="w-3 h-3 mr-1" /> Agregar
            </Button>
          </div>
          <div className="divide-y divide-slate-50">
            {usuarios.map(u => (
              <div key={u.id} className="flex items-center justify-between px-4 py-3">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-rose-100 to-teal-100 flex items-center justify-center text-xs font-semibold text-slate-700">
                    {(u.nombre || u.email || "?").charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="font-medium text-sm text-slate-800">{u.nombre || "Sin nombre"}</p>
                    <p className="text-xs text-slate-400">{u.email}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs bg-purple-50 text-purple-600 px-2 py-0.5 rounded-lg">{u.rol}</span>
                  {u.activo === false && (
                    <span className="text-xs bg-slate-100 text-slate-500 px-2 py-0.5 rounded-lg">Inactivo</span>
                  )}
                  <button onClick={() => setModal({ type: "usuario", data: u })} className="p-1 hover:bg-slate-100 rounded-lg">
                    <Pencil className="w-3 h-3 text-slate-400" />
                  </button>
                  {u.activo === false ? (
                    <button onClick={() => { if (confirm("¿Activar el acceso de este usuario?")) activarUsuario.mutate(u.id); }} className="p-1 hover:bg-green-50 rounded-lg" title="Activar acceso">
                      <ShieldCheck className="w-3 h-3 text-green-600" />
                    </button>
                  ) : (
                    <button onClick={() => { if (confirm("¿Desactivar el acceso de este usuario?")) deleteUsuario.mutate(u.id); }} className="p-1 hover:bg-amber-50 rounded-lg" title="Desactivar acceso">
                      <ShieldOff className="w-3 h-3 text-amber-500" />
                    </button>
                  )}
                </div>
              </div>
            ))}
            {usuarios.length === 0 && <p className="text-xs text-slate-400 text-center py-6">Sin usuarios asignados</p>}
            {usuarioHasMore && (
              <button onClick={() => setUsuarioPage(p => p + 1)} disabled={fetchingUsuarios} className="w-full py-2 text-xs text-teal-600 hover:bg-teal-50 font-medium transition-colors">
                {fetchingUsuarios ? "Cargando..." : "Cargar más"}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Modals */}
      {modal?.type === "tenant" && isSuperAdmin && (
        <FormModal title={modal.data ? "Editar Tenant" : "Nuevo Tenant"} fields={tenantFields} initial={modal.data} onClose={() => setModal(null)} onSave={saveTenant.mutate} saving={saveTenant.isPending} />
      )}
      {modal?.type === "tenant_profile" && !isSuperAdmin && (
        <FormModal title="Editar datos del Tenant" fields={tenantAdminFields} initial={modal.data} onClose={() => setModal(null)} onSave={saveTenant.mutate} saving={saveTenant.isPending} />
      )}
      {modal?.type === "empresa" && (
        <FormModal title={modal.data ? "Editar Empresa" : "Nueva Empresa"} fields={empresaFields} initial={modal.data} onClose={() => setModal(null)} onSave={saveEmpresa.mutate} saving={saveEmpresa.isPending} />
      )}
      {modal?.type === "sede" && (
        <FormModal title={modal.data ? "Editar Sede" : "Nueva Sede"} fields={sedeFields} initial={modal.data} onClose={() => setModal(null)} onSave={saveSede.mutate} saving={saveSede.isPending} />
      )}
      {modal?.type === "usuario" && (
        <FormModal title={modal.data ? "Editar Usuario" : "Agregar Usuario"} fields={usuarioFields} initial={modal.data} onClose={() => setModal(null)} onSave={saveUsuario.mutate} saving={saveUsuario.isPending} />
      )}
    </div>
  );
}