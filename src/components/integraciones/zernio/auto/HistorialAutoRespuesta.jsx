import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Loader2, RefreshCw } from "lucide-react";

const ESTILOS = {
  ENVIADA: "bg-emerald-50 text-emerald-700",
  OMITIDA: "bg-slate-100 text-slate-600",
  ERROR: "bg-red-50 text-red-700",
};

const mensajeError = (e) =>
  e?.response?.data?.error || e?.message || "No fue posible cargar el historial.";

export default function HistorialAutoRespuesta({ invoke, activa }) {
  const [registros, setRegistros] = useState([]);
  const [cargando, setCargando] = useState(true);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const result = await invoke("historial.list");
      setRegistros(result.historial || []);
    } catch (e) {
      toast.error(mensajeError(e));
    } finally {
      setCargando(false);
    }
  }, [invoke]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-700">Trazabilidad de respuestas</p>
          <p className="text-[11px] text-slate-500">
            {activa
              ? "Cada mensaje procesado queda registrado con su resultado."
              : "La automatización está pausada: los mensajes llegan a la bandeja sin respuesta automática."}
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={cargar} disabled={cargando} className="rounded-lg gap-1.5">
          {cargando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />} Actualizar
        </Button>
      </div>

      {cargando && registros.length === 0 && (
        <div className="flex justify-center py-6">
          <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
        </div>
      )}

      {!cargando && registros.length === 0 && (
        <p className="rounded-xl border border-dashed border-slate-200 p-4 text-xs text-slate-500">
          Todavía no hay ejecuciones registradas.
        </p>
      )}

      <div className="space-y-2">
        {registros.map((registro) => (
          <div key={registro.id} className="rounded-xl border border-slate-200 p-3 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${ESTILOS[registro.estado] || ESTILOS.OMITIDA}`}>
                {registro.estado}
              </span>
              <span className="text-[11px] text-slate-500 truncate">
                {registro.contacto_nombre || "Contacto"}
                {registro.canal ? ` · ${registro.canal}` : ""}
              </span>
              <span className="ml-auto text-[11px] text-slate-400">{registro.fecha_creacion}</span>
            </div>

            {registro.mensaje_entrante && (
              <p className="text-xs text-slate-600 line-clamp-2">
                <span className="text-slate-400">Entrante: </span>
                {registro.mensaje_entrante}
              </p>
            )}

            {registro.respuesta && (
              <p className="text-xs text-slate-800 whitespace-pre-wrap">
                <span className="text-slate-400">Respuesta: </span>
                {registro.respuesta}
              </p>
            )}

            <div className="flex flex-wrap gap-2 text-[11px] text-slate-500">
              {registro.regla_nombre && <span>Regla: {registro.regla_nombre}</span>}
              {registro.proveedor_ia && <span>Proveedor: {registro.proveedor_ia}</span>}
              {registro.modelo && <span>Modelo: {registro.modelo}</span>}
              {registro.motivo && <span>Motivo: {registro.motivo}</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}