import { useCallback, useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useTenant } from "@/lib/TenantContext";

export default function AlertasIntegridadPaciente() {
  const { tenant } = useTenant();
  const [alertas, setAlertas] = useState([]);

  const cargar = useCallback(async () => {
    if (!tenant?.id) return;
    const result = await base44.entities.AlertaIntegridadPaciente.filter(
      { tenant_id: tenant.id, estado: { $in: ["ABIERTA", "EN_REVISION"] } },
      { sort: "-last_detected_at", limit: 10 },
    );
    setAlertas(Array.isArray(result) ? result : (result?.items || []));
  }, [tenant?.id]);

  useEffect(() => {
    if (!tenant?.id) return undefined;
    let activo = true;
    const refrescar = async () => {
      try {
        await cargar();
      } catch (error) {
        console.warn("No se pudieron cargar alertas de integridad:", error?.message || error);
      }
    };
    refrescar();
    const unsubscribe = base44.entities.AlertaIntegridadPaciente.subscribe((event) => {
      if (event?.data?.tenant_id === tenant.id) refrescar();
    });
    const intervalId = window.setInterval(refrescar, 60000);
    return () => {
      activo = false;
      window.clearInterval(intervalId);
      unsubscribe?.();
    };
  }, [cargar, tenant?.id]);

  if (!alertas.length) return null;

  return (
    <div className="shrink-0 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-amber-950" role="alert">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">
            {alertas.length} alerta{alertas.length === 1 ? "" : "s"} de integridad de pacientes
          </p>
          <div className="mt-1 space-y-1">
            {alertas.map((alerta) => (
              <p key={alerta.id} className="text-xs leading-relaxed">
                <span className="font-semibold">{alerta.registros_detectados || 2} registros detectados</span>
                {alerta.canal ? ` · ${alerta.canal}` : ""}
                {alerta.detalle ? ` — ${alerta.detalle}` : " — Revisar y consolidar la identidad antes de continuar."}
              </p>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
