import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTenant } from "@/lib/TenantContext";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const CATEGORIAS_EQUIPO_SESION = ["Equipamiento estético", "Equipamiento médico"];

const moneda = (valor) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 2 }).format(valor || 0);

export default function EquipoSesionFields({ form, onChange }) {
  const { tenant, empresa, sede } = useTenant();
  const query = {
    ...(tenant?.id && { tenant_id: tenant.id }),
    ...(empresa?.id && { empresa_id: empresa.id }),
    ...(sede?.id && { sede_id: sede.id }),
    estado: "Operativo",
    categoria: { $in: CATEGORIAS_EQUIPO_SESION },
  };
  const { data: activos = [], isLoading } = useQuery({
    queryKey: ["activos_operativos_sede", tenant?.id, empresa?.id, sede?.id || "todas"],
    queryFn: async () => {
      const page = await base44.entities.ActivoFijo.filter(query, { sort: "nombre", limit: 100 });
      return page.items ?? page;
    },
    enabled: Boolean(tenant?.id && empresa?.id),
  });
  const activo = activos.find((item) => item.id === form.activo_fijo_id);
  const cantidad = Number(form.cantidad) || 1;
  const tiempo = Number(form.tiempo_minutos) || 0;
  const costo = activo?.costo_minuto ?? null;
  const total = costo === null ? null : cantidad * tiempo * costo;
  return <div className="col-span-full rounded-xl border border-teal-200 bg-teal-50 p-3 space-y-3">
    <div><Label className="text-xs text-teal-800">Activo fijo / Equipo *</Label><Select value={form.activo_fijo_id || ""} onValueChange={(id) => onChange({ activo_fijo_id: id })}><SelectTrigger className="mt-1 h-8 bg-white text-sm"><SelectValue placeholder={isLoading ? "Cargando equipos..." : "Seleccionar equipo operativo"} /></SelectTrigger><SelectContent>{activos.map((item) => <SelectItem key={item.id} value={item.id}>{[item.nombre, item.marca, item.modelo, item.codigo_interno].filter(Boolean).join(" · ")}</SelectItem>)}</SelectContent></Select></div>
    {activo && <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs"><div><p className="text-teal-600">Equipo</p><p className="font-semibold text-slate-700">{activo.nombre}</p></div><div><p className="text-teal-600">Costo por minuto</p><p className="font-semibold text-slate-700">{costo === null ? "Pendiente de parámetros" : moneda(costo)}</p></div><div><p className="text-teal-600">Costo del equipo</p><p className="font-semibold text-teal-800">{total === null ? "Pendiente" : moneda(total)}</p></div></div>}
  </div>;
}