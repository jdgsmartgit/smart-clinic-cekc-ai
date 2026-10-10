import { AlertTriangle, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AvisoCosteoIncompleto({ resultadoCosto, costeando, onReintentar }) {
  if (costeando) {
    return (
      <div className="flex items-center gap-2 text-xs text-slate-500 bg-slate-50 rounded-xl p-3">
        <Loader2 className="w-4 h-4 animate-spin" /> Registrando costo de venta...
      </div>
    );
  }
  if (!resultadoCosto || resultadoCosto.exito) return null;
  const incompletas = resultadoCosto.incompletas || [];
  return (
    <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-2">
      <div className="flex items-start gap-2 text-amber-800 text-sm font-medium">
        <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
        <span>La venta se guardó, pero el costo quedó incompleto. {resultadoCosto.motivo}</span>
      </div>
      {incompletas.length > 0 && (
        <ul className="text-xs text-amber-700 list-disc pl-6 space-y-0.5">
          {incompletas.map((l) => <li key={l.lineaId}>{l.nombre}: {l.motivo}</li>)}
        </ul>
      )}
      <Button size="sm" variant="outline" onClick={onReintentar} className="rounded-lg border-amber-300 text-amber-800">
        <RefreshCw className="w-3.5 h-3.5 mr-1" /> Reintentar
      </Button>
    </div>
  );
}