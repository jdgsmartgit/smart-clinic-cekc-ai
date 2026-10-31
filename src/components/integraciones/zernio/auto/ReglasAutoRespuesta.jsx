import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import ReglaAutoRespuestaDialog from "./ReglaAutoRespuestaDialog";

const mensajeError = (e) =>
  e?.response?.data?.error || e?.message || "No fue posible completar la operación.";

export default function ReglasAutoRespuesta({ invoke }) {
  const [reglas, setReglas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [dialogo, setDialogo] = useState(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const result = await invoke("reglas.list");
      setReglas(result.reglas || []);
    } catch (e) {
      toast.error(mensajeError(e));
    } finally {
      setCargando(false);
    }
  }, [invoke]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const guardar = async (regla) => {
    try {
      await invoke("reglas.save", { regla });
      toast.success("Regla guardada.");
      setDialogo(null);
      await cargar();
      return true;
    } catch (e) {
      toast.error(mensajeError(e));
      return false;
    }
  };

  const alternar = async (regla, valor) => {
    try {
      await invoke("reglas.save", { regla: { ...regla, activa: valor } });
      setReglas((prev) => prev.map((item) => (item.id === regla.id ? { ...item, activa: valor } : item)));
    } catch (e) {
      toast.error(mensajeError(e));
    }
  };

  const eliminar = async (regla) => {
    try {
      await invoke("reglas.delete", { id: regla.id });
      setReglas((prev) => prev.filter((item) => item.id !== regla.id));
      toast.success("Regla eliminada.");
    } catch (e) {
      toast.error(mensajeError(e));
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-700">Reglas de respuesta</p>
          <p className="text-[11px] text-slate-500">
            La automatización solo responde cuando una regla coincide con el mensaje.
          </p>
        </div>
        <Button size="sm" onClick={() => setDialogo({})} className="rounded-lg gap-1.5 bg-teal-600 hover:bg-teal-700 text-white">
          <Plus className="w-3.5 h-3.5" /> Nueva
        </Button>
      </div>

      {cargando && (
        <div className="flex justify-center py-6">
          <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
        </div>
      )}

      {!cargando && reglas.length === 0 && (
        <p className="rounded-xl border border-dashed border-slate-200 p-4 text-xs text-slate-500">
          Todavía no hay reglas. Crea al menos una para que la automatización responda.
        </p>
      )}

      <div className="space-y-2">
        {reglas.map((regla) => (
          <div key={regla.id} className="rounded-xl border border-slate-200 p-3 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-800 truncate">{regla.nombre}</p>
                <p className="text-[11px] text-slate-500">
                  Prioridad {regla.prioridad || 10}
                  {regla.canales?.length ? ` · ${regla.canales.join(", ")}` : " · todos los canales"}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Switch checked={regla.activa !== false} onCheckedChange={(valor) => alternar(regla, valor)} />
                <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setDialogo(regla)}>
                  <Pencil className="w-3.5 h-3.5 text-slate-500" />
                </Button>
                <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => eliminar(regla)}>
                  <Trash2 className="w-3.5 h-3.5 text-red-500" />
                </Button>
              </div>
            </div>
            {regla.palabras_clave?.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {regla.palabras_clave.map((clave) => (
                  <Badge key={clave} variant="secondary" className="text-[10px] font-normal">{clave}</Badge>
                ))}
              </div>
            )}
            {regla.instruccion && <p className="text-xs text-slate-600 line-clamp-2">{regla.instruccion}</p>}
          </div>
        ))}
      </div>

      <ReglaAutoRespuestaDialog
        abierto={Boolean(dialogo)}
        regla={dialogo?.id ? dialogo : null}
        onCerrar={() => setDialogo(null)}
        onGuardar={guardar}
      />
    </div>
  );
}