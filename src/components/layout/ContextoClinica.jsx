import { useTenant } from "@/lib/TenantContext";
import { Building2, Briefcase, MapPin } from "lucide-react";

/**
 * Muestra bajo el título de la app el contexto activo del usuario:
 * tenant (centro), empresa y sede.
 */
export default function ContextoClinica() {
  const { tenant, empresa, sede, isSuperAdmin, loading } = useTenant();

  if (loading) return null;

  if (isSuperAdmin) {
    return (
      <p className="text-[11px] font-medium leading-tight text-indigo-600">
        Super Admin Global · Plataforma
      </p>
    );
  }

  const filas = [
    { icon: Building2, label: tenant?.nombre_clinica, clase: "text-slate-700 font-medium" },
    { icon: Briefcase, label: empresa?.nombre, clase: "text-slate-500" },
    { icon: MapPin, label: sede?.nombre || (empresa ? "Todas las sedes" : null), clase: "text-teal-600" },
  ].filter((fila) => fila.label);

  if (!filas.length) return null;

  return (
    <div className="mt-1 space-y-0.5">
      {filas.map(({ icon: Icon, label, clase }, index) => (
        <p key={index} className={`flex items-center gap-1 text-[11px] leading-tight ${clase}`}>
          <Icon className="h-3 w-3 shrink-0 opacity-70" />
          <span className="max-w-[148px] truncate" title={label}>{label}</span>
        </p>
      ))}
    </div>
  );
}