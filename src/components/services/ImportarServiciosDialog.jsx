import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

// Previsualización de importación: muestra el resultado de la validación por fila
// antes de escribir. Si alguna fila es inválida, no se importa ninguna.
export default function ImportarServiciosDialog({ preview, importando, onCancel, onConfirm }) {
  return (
    <Dialog open={!!preview} onOpenChange={(open) => { if (!open) onCancel(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Previsualización de importación</DialogTitle></DialogHeader>
        {preview && (
          <div className="space-y-3 pt-1">
            <p className="text-sm text-slate-600">{preview.validos} fila(s) válida(s) · {preview.invalidos} con error</p>
            <div className="max-h-64 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
              {(preview.resultados || []).map((r) => (
                <div key={r.fila} className="flex items-start justify-between gap-3 px-3 py-2 text-xs">
                  <span className="shrink-0 text-slate-500">Fila {r.fila}</span>
                  <span className={`text-right ${r.ok ? "text-emerald-700" : "text-red-600"}`}>
                    {r.ok ? (r.nombre || "Válida") : r.error}
                  </span>
                </div>
              ))}
            </div>
            <p className="text-xs text-slate-500">
              {preview.invalidos > 0
                ? "Corrige las filas con error: no se importará ninguna fila hasta que todas sean válidas."
                : "Se crearán en el tenant, empresa y sede autorizados."}
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={onCancel}>Cancelar</Button>
              <Button disabled={preview.invalidos > 0 || importando} onClick={onConfirm}>
                {importando ? "Importando…" : `Importar ${preview.validos}`}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}