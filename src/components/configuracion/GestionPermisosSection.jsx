import { useState } from "react";
import InvitarUsuarioDialog from "./InvitarUsuarioDialog";
import { useTenant } from "@/lib/TenantContext";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Plus, X, Pencil, Trash2, Shield, Users, Check, RotateCw, XCircle } from "lucide-react";

// Catálogo de permisos disponibles agrupados por módulo
const PERMISOS_DISPONIBLES = {
  "Dashboard": [
    { key: "dashboard:ver", label: "Ver dashboard" },
  ],
  "Pacientes": [
    { key: "paciente:ver", label: "Ver pacientes" },
    { key: "paciente:crear", label: "Crear pacientes" },
    { key: "paciente:editar", label: "Editar pacientes" },
    { key: "paciente:eliminar", label: "Eliminar pacientes" },
  ],
  "Planes de Tratamiento": [
    { key: "tratamiento:ver", label: "Ver planes de tratamiento" },
    { key: "tratamiento:crear", label: "Crear planes de tratamiento" },
    { key: "tratamiento:editar", label: "Editar planes de tratamiento" },
    { key: "tratamiento:eliminar", label: "Eliminar planes de tratamiento" },
    { key: "tratamiento:sesion:ver", label: "Ver sesiones de tratamiento" },
    { key: "tratamiento:sesion:crear", label: "Registrar sesiones de tratamiento" },
    { key: "tratamiento:sesion:editar", label: "Editar sesiones de tratamiento" },
    { key: "tratamiento:sesion:eliminar", label: "Eliminar sesiones de tratamiento" },
  ],
  "Sesiones de Tratamiento · Costos": [
    { key: "tratamiento:sesion:costos:ver", label: "Ver costos en sesiones (val. unit. y total de insumos, recursos, técnicas, etc.)" },
    { key: "tratamiento:sesion:costos:crear", label: "Registrar costos en sesiones" },
    { key: "tratamiento:sesion:costos:editar", label: "Editar costos en sesiones" },
    { key: "tratamiento:sesion:costos:eliminar", label: "Eliminar costos en sesiones" },
  ],
  "Sesiones de Tratamiento · Precios de Venta": [
    { key: "tratamiento:sesion:precios:ver", label: "Ver precios de venta al público en sesiones" },
    { key: "tratamiento:sesion:precios:crear", label: "Registrar precios de venta en sesiones" },
    { key: "tratamiento:sesion:precios:editar", label: "Editar precios de venta en sesiones" },
    { key: "tratamiento:sesion:precios:eliminar", label: "Eliminar precios de venta en sesiones" },
  ],
  "Sesiones de Tratamiento · Cantidades": [
    { key: "tratamiento:sesion:cantidades:ver", label: "Ver cantidades de insumos/recursos en sesiones" },
    { key: "tratamiento:sesion:cantidades:crear", label: "Registrar cantidades en sesiones" },
    { key: "tratamiento:sesion:cantidades:editar", label: "Editar cantidades en sesiones" },
    { key: "tratamiento:sesion:cantidades:eliminar", label: "Eliminar cantidades en sesiones" },
  ],
  "Agenda": [
    { key: "agenda:ver", label: "Ver agenda" },
    { key: "agenda:crear", label: "Crear citas" },
    { key: "agenda:editar", label: "Editar citas" },
    { key: "agenda:eliminar", label: "Eliminar citas" },
  ],
  "Ventas": [
    { key: "ventas:ver", label: "Ver ventas" },
    { key: "ventas:crear", label: "Crear ventas" },
    { key: "ventas:editar", label: "Editar ventas" },
    { key: "ventas:cancelar", label: "Cancelar ventas" },
    { key: "ventas:factura", label: "Gestionar facturas" },
    { key: "ventas:cierre_caja", label: "Cierre de caja" },
  ],
  "Servicios": [
    { key: "servicios:ver", label: "Ver servicios" },
    { key: "servicios:crear", label: "Crear servicios" },
    { key: "servicios:editar", label: "Editar servicios" },
    { key: "servicios:eliminar", label: "Eliminar servicios" },
  ],
  "Servicios · Costos": [
    { key: "servicios:costos:ver", label: "Ver costos (valor unit. y total de insumos, recursos, técnicas, etc.)" },
    { key: "servicios:costos:crear", label: "Registrar costos en servicios" },
    { key: "servicios:costos:editar", label: "Editar costos en servicios" },
    { key: "servicios:costos:eliminar", label: "Eliminar costos en servicios" },
  ],
  "Servicios · Precios de Venta": [
    { key: "servicios:precios:ver", label: "Ver precios de venta al público" },
    { key: "servicios:precios:crear", label: "Registrar precios de venta" },
    { key: "servicios:precios:editar", label: "Editar precios de venta" },
    { key: "servicios:precios:eliminar", label: "Eliminar precios de venta" },
  ],
  "Servicios · Cantidades": [
    { key: "servicios:cantidades:ver", label: "Ver cantidades de insumos/recursos en servicios" },
    { key: "servicios:cantidades:crear", label: "Registrar cantidades en servicios" },
    { key: "servicios:cantidades:editar", label: "Editar cantidades en servicios" },
    { key: "servicios:cantidades:eliminar", label: "Eliminar cantidades en servicios" },
  ],
  "Inventarios": [
    { key: "inventarios:ver", label: "Ver inventarios" },
    { key: "inventarios:editar", label: "Editar inventarios" },
    { key: "inventarios:ajuste", label: "Realizar ajustes" },
    { key: "inventarios:conteo", label: "Conteo físico" },
  ],
  "Compras": [
    { key: "compras:ver", label: "Ver compras" },
    { key: "compras:crear", label: "Crear órdenes de compra" },
    { key: "compras:editar", label: "Editar compras" },
    { key: "compras:transferencias", label: "Gestionar transferencias" },
    { key: "compras:devoluciones", label: "Gestionar devoluciones" },
  ],
  "Gastos": [
    { key: "gastos:ver", label: "Ver gastos" },
    { key: "gastos:crear", label: "Registrar gastos" },
    { key: "gastos:editar", label: "Editar gastos" },
    { key: "gastos:eliminar", label: "Eliminar gastos" },
  ],
  "Tesorería": [
    { key: "tesoreria:ver", label: "Consultar cuentas, saldos, movimientos e historial" },
    { key: "tesoreria:movimientos", label: "Registrar ingresos y egresos manuales" },
    { key: "tesoreria:conciliar", label: "Registrar conciliaciones" },
    { key: "tesoreria:administrar", label: "Crear y administrar cuentas financieras" },
    { key: "tesoreria:retiros:ver", label: "Consultar retiros y estado de traslados" },
    { key: "tesoreria:retiros:procesar", label: "Reprocesar traslados de retiros recibidos" },
  ],
  "Personal": [
    { key: "personal:ver", label: "Ver personal" },
    { key: "personal:crear", label: "Crear empleados" },
    { key: "personal:editar", label: "Editar empleados" },
    { key: "personal:eliminar", label: "Eliminar empleados" },
  ],
  "Reportes": [
    { key: "reportes:ver", label: "Ver reportes" },
    { key: "reportes:exportar", label: "Exportar reportes" },
  ],
  "Formularios": [
    { key: "formularios:ver", label: "Ver formularios" },
    { key: "formularios:crear", label: "Crear formularios" },
    { key: "formularios:editar", label: "Editar formularios" },
    { key: "formularios:eliminar", label: "Eliminar formularios" },
  ],
  "Marketing": [
    { key: "marketing:mensajeria", label: "Acceder a la bandeja de mensajes compartida" },
    { key: "marketing:pipeline", label: "Acceder al pipeline comercial" },
    { key: "marketing:anuncios", label: "Consultar catálogo de anuncios" },
    { key: "marketing:automatizacion_ia", label: "Gestionar automatización IA" },
  ],
  "Configuración": [
    { key: "configuracion:ver", label: "Ver configuración" },
    { key: "configuracion:editar", label: "Editar configuración" },
    { key: "configuracion:roles", label: "Gestionar roles y permisos" },
  ],
};

function Toggle({ checked, onChange }) {
  return (
    <label className="relative inline-flex items-center cursor-pointer">
      <input type="checkbox" className="sr-only" checked={!!checked} onChange={(e) => onChange(e.target.checked)} />
      <div className={`w-10 h-6 rounded-full transition-colors ${checked ? "bg-teal-500" : "bg-slate-200"}`}>
        <div className={`w-4 h-4 bg-white rounded-full shadow mt-1 transition-transform ${checked ? "translate-x-5" : "translate-x-1"}`} />
      </div>
    </label>
  );
}

function RolForm({ rol, onClose, onSaved, enrichData, initialData }) {
  const qc = useQueryClient();
  const isEdit = !!rol?.id;
  const [form, setForm] = useState({
    nombre: rol?.nombre || initialData?.nombre || "",
    descripcion: rol?.descripcion || initialData?.descripcion || "",
    permissions: rol?.permissions || initialData?.permissions || [],
    activo: rol?.activo !== false,
  });

  const mutation = useMutation({
    mutationFn: (data) => {
      const payload = enrichData ? enrichData(data) : data;
      return base44.functions.invoke("gestionarRolesTenant", {
        action: "guardar_rol",
        id: isEdit ? rol.id : undefined,
        data: payload,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["gestion_roles_tenant"] });
      toast.success(isEdit ? "Rol actualizado" : "Rol creado");
      onSaved?.();
      onClose();
    },
    onError: () => toast.error("Error al guardar el rol"),
  });

  const togglePermiso = (key) => {
    setForm((p) => ({
      ...p,
      permissions: p.permissions.includes(key)
        ? p.permissions.filter((k) => k !== key)
        : [...p.permissions, key],
    }));
  };

  const toggleGrupo = (permisos) => {
    const keys = permisos.map((p) => p.key);
    const allSelected = keys.every((k) => form.permissions.includes(k));
    setForm((p) => ({
      ...p,
      permissions: allSelected
        ? p.permissions.filter((k) => !keys.includes(k))
        : [...new Set([...p.permissions, ...keys])],
    }));
  };

  return (
    <div className="border border-teal-100 rounded-2xl p-5 bg-teal-50/30 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-slate-700">{isEdit ? "Editar Rol" : "Nuevo Rol"}</h3>
        <button onClick={onClose}><X className="w-4 h-4 text-slate-400" /></button>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label className="text-xs">Nombre *</Label>
          <Input value={form.nombre} onChange={(e) => setForm((p) => ({ ...p, nombre: e.target.value }))} className="mt-1 rounded-xl" placeholder="Ej: Recepcionista" />
        </div>
        <div>
          <Label className="text-xs">Descripción</Label>
          <Input value={form.descripcion} onChange={(e) => setForm((p) => ({ ...p, descripcion: e.target.value }))} className="mt-1 rounded-xl" placeholder="Descripción del rol" />
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-2">
          <Label className="text-xs font-semibold text-slate-700">Permisos</Label>
          <span className="text-xs text-teal-600 font-medium">{form.permissions.length} seleccionado(s)</span>
        </div>
        <div className="space-y-3">
          {Object.entries(PERMISOS_DISPONIBLES).map(([grupo, permisos]) => {
            const keys = permisos.map((p) => p.key);
            const allSelected = keys.every((k) => form.permissions.includes(k));
            const someSelected = keys.some((k) => form.permissions.includes(k));
            return (
              <div key={grupo} className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                <button
                  onClick={() => toggleGrupo(permisos)}
                  className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-slate-50 transition-colors"
                >
                  <span className="font-medium text-sm text-slate-700">{grupo}</span>
                  <div className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-colors ${allSelected ? "bg-teal-500 border-teal-500" : someSelected ? "border-teal-400 bg-teal-50" : "border-slate-300"}`}>
                    {allSelected && <Check className="w-3 h-3 text-white" />}
                    {someSelected && !allSelected && <div className="w-2 h-2 bg-teal-400 rounded-sm" />}
                  </div>
                </button>
                <div className="border-t border-slate-100 px-4 py-2 grid grid-cols-2 gap-2">
                  {permisos.map((permiso) => (
                    <label key={permiso.key} className="flex items-center gap-2 cursor-pointer py-1">
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={form.permissions.includes(permiso.key)}
                        onChange={() => togglePermiso(permiso.key)}
                      />
                      <div className={`w-4 h-4 rounded border-2 flex items-center justify-center shrink-0 transition-colors ${form.permissions.includes(permiso.key) ? "bg-teal-500 border-teal-500" : "border-slate-300"}`}>
                        {form.permissions.includes(permiso.key) && <Check className="w-2.5 h-2.5 text-white" />}
                      </div>
                      <span className="text-xs text-slate-600">{permiso.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between">
        <Label className="text-xs text-slate-600">Activo</Label>
        <Toggle checked={form.activo} onChange={(v) => setForm((p) => ({ ...p, activo: v }))} />
      </div>

      <div className="flex gap-2 pt-1">
        <Button variant="outline" onClick={onClose} className="flex-1 rounded-xl">Cancelar</Button>
        <Button onClick={() => mutation.mutate(form)} disabled={!form.nombre || mutation.isPending} className="flex-1 rounded-xl bg-teal-500 hover:bg-teal-600 text-white">
          {mutation.isPending ? "Guardando..." : "Guardar"}
        </Button>
      </div>
    </div>
  );
}

function AsignarRolesUsuario({ usuario, roles, onClose }) {
  const qc = useQueryClient();
  const [selectedRoles, setSelectedRoles] = useState(usuario.assigned_roles || []);

  const mutation = useMutation({
    mutationFn: () => base44.functions.invoke("gestionarRolesTenant", {
      action: "asignar_roles",
      user_id: usuario.id,
      role_ids: selectedRoles,
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["gestion_roles_tenant"] });
      toast.success("Roles actualizados");
      onClose();
    },
    onError: () => toast.error("Error al actualizar roles"),
  });

  const toggleRol = (rolId) => {
    setSelectedRoles((prev) =>
      prev.includes(rolId) ? prev.filter((r) => r !== rolId) : [...prev, rolId]
    );
  };

  return (
    <div className="border border-purple-100 rounded-2xl p-5 bg-purple-50/20 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-slate-700">Asignar Roles</h3>
          <p className="text-xs text-slate-500 mt-0.5">{usuario.full_name || usuario.email}</p>
        </div>
        <button onClick={onClose}><X className="w-4 h-4 text-slate-400" /></button>
      </div>

      <div className="space-y-2">
        {roles.filter((r) => r.activo !== false).map((rol) => (
          <label key={rol.id} className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 bg-white cursor-pointer hover:border-teal-200 hover:bg-teal-50/30 transition-colors">
            <div className={`w-5 h-5 rounded border-2 flex items-center justify-center shrink-0 transition-colors ${selectedRoles.includes(rol.id) ? "bg-teal-500 border-teal-500" : "border-slate-300"}`}>
              {selectedRoles.includes(rol.id) && <Check className="w-3 h-3 text-white" />}
            </div>
            <input type="checkbox" className="sr-only" checked={selectedRoles.includes(rol.id)} onChange={() => toggleRol(rol.id)} />
            <div className="flex-1 min-w-0">
              <p className="font-medium text-sm text-slate-700">{rol.nombre}</p>
              {rol.descripcion && <p className="text-xs text-slate-400 truncate">{rol.descripcion}</p>}
            </div>
            <span className="text-xs text-slate-400">{(rol.permissions || []).length} permisos</span>
          </label>
        ))}
        {roles.filter((r) => r.activo !== false).length === 0 && (
          <p className="text-sm text-slate-400 text-center py-4">No hay roles activos disponibles</p>
        )}
      </div>

      <div className="flex gap-2">
        <Button variant="outline" onClick={onClose} className="flex-1 rounded-xl">Cancelar</Button>
        <Button onClick={() => mutation.mutate()} disabled={mutation.isPending} className="flex-1 rounded-xl bg-teal-500 hover:bg-teal-600 text-white">
          {mutation.isPending ? "Guardando..." : "Guardar"}
        </Button>
      </div>
    </div>
  );
}

export default function GestionPermisosSection() {
  const qc = useQueryClient();
  const { tenant, empresa, sede, isSuperAdmin } = useTenant();
  const [activeView, setActiveView] = useState("roles"); // "roles" | "usuarios"
  const [editingRol, setEditingRol] = useState(null);
  const [showNewRol, setShowNewRol] = useState(false);
  const [newRolePreset, setNewRolePreset] = useState(null);
  const [asignandoUsuario, setAsignandoUsuario] = useState(null);
  const [showInvitar, setShowInvitar] = useState(false);

  const { data: gestion = { roles: [], usuarios: [] } } = useQuery({
    queryKey: ["gestion_roles_tenant", tenant?.id, empresa?.id, sede?.id],
    queryFn: async () => {
      const response = await base44.functions.invoke("gestionarRolesTenant", { action: "listar" });
      const data = response?.data ?? response;
      if (!data?.ok) throw new Error(data?.error || "No fue posible cargar roles y usuarios.");
      return { roles: data.roles || [], usuarios: data.usuarios || [] };
    },
    enabled: Boolean(tenant?.id) || isSuperAdmin,
  });
  const roles = gestion.roles;
  const usuarios = gestion.usuarios;

  const { data: invitaciones = [], isLoading: loadingInvitaciones } = useQuery({
    queryKey: ["invitaciones_tenant", tenant?.id, empresa?.id, sede?.id],
    queryFn: async () => {
      const response = await base44.functions.invoke("gestionarInvitacionesTenant", { action: "listar" });
      const data = response?.data ?? response;
      if (!data?.ok) throw new Error(data?.error || "No fue posible cargar las invitaciones.");
      return data.invitations || [];
    },
    enabled: Boolean(tenant?.id) && activeView === "usuarios",
  });

  const gestionarInvitacion = useMutation({
    mutationFn: ({ action, invitation_id }) => base44.functions.invoke("gestionarInvitacionesTenant", { action, invitation_id }),
    onSuccess: (response, variables) => {
      const data = response?.data ?? response;
      if (data?.ok === false) throw new Error(data.error || "No fue posible actualizar la invitación.");
      qc.invalidateQueries({ queryKey: ["invitaciones_tenant"] });
      toast.success(variables.action === "cancelar" ? "Invitación cancelada" : "Invitación reenviada");
    },
    onError: (error) => toast.error(error?.message || "No fue posible gestionar la invitación."),
  });

  const deleteRol = useMutation({
    mutationFn: (id) => base44.functions.invoke("gestionarRolesTenant", { action: "eliminar_rol", id }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["gestion_roles_tenant"] }); toast.success("Rol desactivado"); },
    onError: (error) => toast.error(error?.message || "No fue posible desactivar el rol"),
  });

  // El backend determina y valida el scope a partir de UsuarioTenant.
  const enrichWithScope = (data) => data;

  const getRolesUsuario = (usuario) => {
    const ids = usuario.assigned_roles || [];
    return roles.filter((r) => ids.includes(r.id));
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-slate-800">Gestión de Permisos</h2>
      </div>

      {/* Sub-nav */}
      <div className="flex gap-2 border-b border-slate-100 pb-1">
        <button
          onClick={() => setActiveView("roles")}
          className={`flex items-center gap-2 px-4 py-2 rounded-t-xl text-sm font-medium transition-colors ${activeView === "roles" ? "bg-teal-50 text-teal-700 border-b-2 border-teal-500" : "text-slate-500 hover:text-slate-700"}`}
        >
          <Shield className="w-4 h-4" /> Roles
        </button>
        <button
          onClick={() => setActiveView("usuarios")}
          className={`flex items-center gap-2 px-4 py-2 rounded-t-xl text-sm font-medium transition-colors ${activeView === "usuarios" ? "bg-teal-50 text-teal-700 border-b-2 border-teal-500" : "text-slate-500 hover:text-slate-700"}`}
        >
          <Users className="w-4 h-4" /> Usuarios
        </button>
      </div>

      {/* Roles View */}
      {activeView === "roles" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Define roles y asígnales permisos específicos.</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => { setNewRolePreset({ nombre: "Tesorería", descripcion: "Gestión financiera y trazabilidad de Tesorería para CEKC.", permissions: PERMISOS_DISPONIBLES["Tesorería"].map((p) => p.key) }); setShowNewRol(true); setEditingRol(null); }} className="rounded-xl gap-2">
                <Plus className="w-4 h-4" /> Crear rol Tesorería
              </Button>
              <Button size="sm" onClick={() => { setNewRolePreset(null); setShowNewRol(true); setEditingRol(null); }} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl gap-2">
                <Plus className="w-4 h-4" /> Nuevo Rol
              </Button>
            </div>
          </div>

          {(showNewRol && !editingRol) && (
            <RolForm initialData={newRolePreset} onClose={() => { setShowNewRol(false); setNewRolePreset(null); }} onSaved={() => { setShowNewRol(false); setNewRolePreset(null); }} enrichData={enrichWithScope} />
          )}

          <div className="space-y-2">
            {roles.map((rol) => (
              <div key={rol.id}>
                {editingRol?.id === rol.id ? (
                  <RolForm rol={rol} onClose={() => setEditingRol(null)} onSaved={() => setEditingRol(null)} enrichData={enrichWithScope} />
                ) : (
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
                    <div className="flex items-center gap-3">
                      <div className={`w-2 h-2 rounded-full ${rol.activo !== false ? "bg-green-400" : "bg-slate-300"}`} />
                      <div>
                        <p className="font-medium text-slate-800 text-sm">{rol.nombre}</p>
                        <p className="text-xs text-slate-400">
                          {(rol.permissions || []).length === 0
                            ? "Sin permisos asignados"
                            : (rol.permissions || []).join(" · ")}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs bg-teal-50 text-teal-600 px-2 py-0.5 rounded-lg">{(rol.permissions || []).length} permisos</span>
                      {rol.tenant_id || isSuperAdmin ? (
                        <>
                          <button onClick={() => { setEditingRol(rol); setShowNewRol(false); }} className="p-1.5 hover:bg-white rounded-lg" title="Editar rol del tenant">
                            <Pencil className="w-3.5 h-3.5 text-slate-400" />
                          </button>
                          <button onClick={() => deleteRol.mutate(rol.id)} className="p-1.5 hover:bg-red-50 rounded-lg" title="Desactivar rol">
                            <Trash2 className="w-3.5 h-3.5 text-red-400" />
                          </button>
                        </>
                      ) : (
                        <span className="text-xs text-slate-400">Plantilla global · Solo lectura</span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}
            {roles.length === 0 && !showNewRol && (
              <p className="text-sm text-slate-400 text-center py-8">No hay roles configurados. Crea el primero.</p>
            )}
          </div>
        </div>
      )}

      {/* Usuarios View */}
      {activeView === "usuarios" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Asigna uno o más roles a cada usuario del sistema.</p>
            <Button size="sm" onClick={() => setShowInvitar(true)} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl gap-2">
              <Plus className="w-4 h-4" /> Invitar Usuario
            </Button>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-800">Invitaciones</h3>
                <p className="text-xs text-slate-500">Seguimiento de invitaciones enviadas y pendientes de vinculación.</p>
              </div>
              <span className="text-xs text-slate-500">{invitaciones.length} registro(s)</span>
            </div>
            {loadingInvitaciones ? (
              <p className="text-xs text-slate-400 py-2">Cargando invitaciones...</p>
            ) : invitaciones.length === 0 ? (
              <p className="text-xs text-slate-400 py-2">No hay invitaciones registradas.</p>
            ) : (
              <div className="space-y-2">
                {invitaciones.map((invitation) => (
                  <div key={invitation.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800 truncate">{invitation.nombre || invitation.email}</p>
                      <p className="text-xs text-slate-500 truncate">{invitation.email}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {invitation.rol?.replaceAll("_", " ")} · Vence: {invitation.fecha_expiracion ? new Date(invitation.fecha_expiracion).toLocaleDateString("es-CO") : "Sin fecha"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`text-[10px] font-semibold px-2 py-1 rounded-full ${
                        invitation.estado === "ACEPTADA" ? "bg-emerald-100 text-emerald-700" :
                        invitation.estado === "ENVIADA" ? "bg-sky-100 text-sky-700" :
                        invitation.estado === "ERROR_ENVIO" ? "bg-red-100 text-red-700" :
                        invitation.estado === "CANCELADA" || invitation.estado === "EXPIRADA" ? "bg-slate-200 text-slate-600" :
                        "bg-amber-100 text-amber-700"
                      }`}>{invitation.estado}</span>
                      {["PENDIENTE", "ERROR_ENVIO", "EXPIRADA"].includes(invitation.estado) && (
                        <button
                          type="button"
                          onClick={() => gestionarInvitacion.mutate({ action: "reenviar", invitation_id: invitation.id })}
                          disabled={gestionarInvitacion.isPending}
                          className="p-1.5 rounded-lg hover:bg-white disabled:opacity-50"
                          title="Reenviar invitación"
                        >
                          <RotateCw className="w-3.5 h-3.5 text-teal-600" />
                        </button>
                      )}
                      {["PENDIENTE", "ENVIADA", "ERROR_ENVIO"].includes(invitation.estado) && (
                        <button
                          type="button"
                          onClick={() => gestionarInvitacion.mutate({ action: "cancelar", invitation_id: invitation.id })}
                          disabled={gestionarInvitacion.isPending}
                          className="p-1.5 rounded-lg hover:bg-white disabled:opacity-50"
                          title="Cancelar invitación"
                        >
                          <XCircle className="w-3.5 h-3.5 text-red-500" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            {usuarios.map((usuario) => {
              const rolesUsuario = getRolesUsuario(usuario);
              return (
                <div key={usuario.id}>
                  {asignandoUsuario?.id === usuario.id ? (
                    <AsignarRolesUsuario usuario={usuario} roles={roles} onClose={() => setAsignandoUsuario(null)} />
                  ) : (
                    <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-rose-100 to-teal-100 flex items-center justify-center text-xs font-semibold text-slate-700">
                          {(usuario.full_name || usuario.email || "?").charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="font-medium text-slate-800 text-sm">{usuario.full_name || "Sin nombre"}</p>
                          <p className="text-xs text-slate-400">{usuario.email}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="flex gap-1 flex-wrap justify-end max-w-xs">
                          {rolesUsuario.length === 0 ? (
                            <span className="text-xs text-slate-400">Sin roles asignados</span>
                          ) : (
                            rolesUsuario.map((r) => (
                              <span key={r.id} className="text-xs bg-teal-50 text-teal-600 px-2 py-0.5 rounded-lg">{r.nombre}</span>
                            ))
                          )}
                        </div>
                        <button onClick={() => setAsignandoUsuario(usuario)} className="p-1.5 hover:bg-white rounded-lg shrink-0">
                          <Pencil className="w-3.5 h-3.5 text-slate-400" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            {usuarios.length === 0 && (
              <p className="text-sm text-slate-400 text-center py-8">No hay usuarios registrados.</p>
            )}
          </div>
        </div>
      )}

      <InvitarUsuarioDialog
        open={showInvitar}
        onClose={() => setShowInvitar(false)}
        onInvited={() => {
          qc.invalidateQueries({ queryKey: ["invitaciones_tenant"] });
          qc.invalidateQueries({ queryKey: ["gestion_roles_tenant"] });
        }}
      />
    </div>
  );
}