import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTenant } from "@/lib/TenantContext";
import { useRegional } from "@/lib/RegionalContext";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { ShieldAlert, ShoppingBag, Globe, Loader2 } from "lucide-react";
import { fechaHoraRegional } from "@/lib/costeoServicio";

const DEFAULTS = { mostrar_invasivos: false, disponibilidad_comercial_activa: true, venta_online_activa: false };

export default function ServiciosOperacionSection() {
  const qc = useQueryClient();
  const { tenant, usuarioTenant, isSuperAdmin } = useTenant();
  const { config: regional } = useRegional();
  const tenantId = tenant?.id || usuarioTenant?.tenant_id || null;
  const canManage = isSuperAdmin || ["superadmin", "admin_tenant"].includes(usuarioTenant?.rol);

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["configuracion_servicios", tenantId],
    enabled: !!tenantId,
    queryFn: () => base44.entities.ConfiguracionServicios.filter({ tenant_id: tenantId }, "-fecha_modificacion", 1),
  });
  const current = rows[0] || null;
  const settings = { ...DEFAULTS, ...(current || {}) };

  const saveMutation = useMutation({
    mutationFn: async ({ field, value }) => {
      if (!tenantId) throw new Error("No se pudo resolver el tenant activo.");
      const payload = { ...settings, [field]: value, tenant_id: tenantId,
        modificado_por: usuarioTenant?.nombre || usuarioTenant?.email || "Administrador",
        fecha_modificacion: fechaHoraRegional(regional) };
      if (current?.id) return base44.entities.ConfiguracionServicios.update(current.id, payload);
      return base44.entities.ConfiguracionServicios.create(payload);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["configuracion_servicios", tenantId] });
      toast.success("Configuración de servicios actualizada.");
    },
    onError: (error) => toast.error(error?.message || "No fue posible guardar la configuración."),
  });

  const controls = [
    { field: "mostrar_invasivos", title: "Mostrar y habilitar servicios invasivos", description: "Al activarlo, los servicios invasivos se muestran y pueden venderse en canales internos (Agenda, POS y cotizaciones). Al desactivarlo, no se muestran a usuarios no administradores y no pueden venderse. No modifica su clasificación.", icon: ShieldAlert },
    { field: "disponibilidad_comercial_activa", title: "Disponibilidad comercial general", description: "Habilita o bloquea la oferta comercial de servicios en los canales internos y el agente.", icon: ShoppingBag },
    { field: "venta_online_activa", title: "Disponibilidad para venta online", description: "Prepara la exposición de servicios para canales online. No conecta ni publica productos en Wix.", icon: Globe },
  ];

  if (!canManage) return <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">No tienes permisos para modificar la configuración global de servicios.</div>;

  return <div className="space-y-5">
    <div><h2 className="text-lg font-semibold text-slate-800">Servicios</h2><p className="text-sm text-slate-500 mt-1">Políticas generales de visibilidad y disponibilidad por tenant.</p></div>
    {isLoading ? <div className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Cargando configuración…</div> :
      <div className="space-y-3">{controls.map(({field,title,description,icon:Icon}) =>
        <div key={field} className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-4">
          <div className="rounded-lg bg-slate-50 p-2 text-slate-600"><Icon className="h-5 w-5" /></div>
          <div className="min-w-0 flex-1"><p className="text-sm font-medium text-slate-800">{title}</p><p className="mt-1 text-xs text-slate-500">{description}</p></div>
          <Switch checked={settings[field] === true} disabled={saveMutation.isPending} onCheckedChange={(value) => saveMutation.mutate({field,value})} />
        </div>)}</div>}
    <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-4 text-xs text-blue-800">
      <strong>Regla permanente del agente IA:</strong> los servicios invasivos nunca se describen, cotizan, recomiendan ni ofrecen por el agente, aunque estén visibles en el catálogo administrativo o se encuentren mencionados en Notion.
    </div>
  </div>;
}
