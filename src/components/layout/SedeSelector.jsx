import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTenant } from "@/lib/TenantContext";
import { MapPin, ChevronDown, Check, Building2 } from "lucide-react";

export default function SedeSelector() {
  const { tenant, empresa, sede, isSuperAdmin, setContexto } = useTenant();
  const [open, setOpen] = useState(false);

  const { data: sedes = [] } = useQuery({
    queryKey: ["selector_sedes", empresa?.id],
    queryFn: () => empresa ? base44.entities.Sede.filter({ empresa_id: empresa.id }) : [],
    enabled: !!empresa,
  });

  if (!empresa && !isSuperAdmin) return null;

  const label = sede ? sede.nombre : empresa ? `Todas las sedes de ${empresa.nombre}` : "Vista global";

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(o => !o)}
        className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-teal-50 border border-teal-100 hover:border-teal-300 transition-colors text-sm"
      >
        <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
        <span className="text-teal-700 font-medium max-w-[160px] truncate">{label}</span>
        <ChevronDown className={`w-3.5 h-3.5 text-teal-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute top-full mt-1 left-0 z-50 bg-white border border-slate-200 rounded-xl shadow-lg min-w-[240px] py-1 overflow-hidden">
            {/* Opción: todas las sedes */}
            <button
              onClick={() => { setContexto({ tenant, empresa, sede: null }); setOpen(false); }}
              className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50 text-left"
            >
              <Building2 className="w-4 h-4 text-teal-500 shrink-0" />
              <span className="text-sm text-slate-700 flex-1">Todas las sedes</span>
              {!sede && <Check className="w-3.5 h-3.5 text-teal-500" />}
            </button>
            {sedes.length > 0 && <div className="border-t border-slate-100 my-1" />}
            {sedes.map(s => (
              <button
                key={s.id}
                onClick={() => { setContexto({ tenant, empresa, sede: s }); setOpen(false); }}
                className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50 text-left"
              >
                <MapPin className="w-4 h-4 text-rose-400 shrink-0" />
                <span className="text-sm text-slate-700 flex-1">{s.nombre}</span>
                {sede?.id === s.id && <Check className="w-3.5 h-3.5 text-teal-500" />}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}