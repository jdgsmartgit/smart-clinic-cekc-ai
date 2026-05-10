import { useState } from "react";
import { Settings2, GripVertical, X } from "lucide-react";
import { Button } from "@/components/ui/button";

const ALL_COLUMNS = [
  { key: "numero",                   label: "Nº Orden" },
  { key: "cliente_nombre",           label: "Cliente" },
  { key: "estado",                   label: "Estado" },
  { key: "fecha_venta",              label: "Fecha Venta" },
  { key: "fecha",                    label: "Fecha Creación" },
  { key: "total",                    label: "Total" },
  { key: "subtotal",                 label: "Subtotal" },
  { key: "subtotal_sin_descuento",   label: "Subtotal s/Desc." },
  { key: "descuento_lineas",         label: "Desc. Líneas" },
  { key: "descuento_global",         label: "Desc. Global" },
  { key: "cargos_lineas",            label: "Cargos Líneas" },
  { key: "cargos_global",            label: "Cargos Global" },
  { key: "propina",                  label: "Propina" },
  { key: "iva",                      label: "IVA" },
  { key: "factura",                  label: "Factura No" },
  { key: "cotizacion",               label: "Cotización" },
  { key: "comentarios",              label: "Comentarios" },
];

export const DEFAULT_COLS = ["numero", "cliente_nombre", "estado", "total", "factura", "cotizacion", "fecha"];

export { ALL_COLUMNS };

export default function ColumnPickerOV({ columns, onChange }) {
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(null);
  const [dragOver, setDragOver] = useState(null);

  const toggle = (key) => {
    if (columns.includes(key)) {
      if (columns.length === 1) return; // siempre al menos 1
      onChange(columns.filter(c => c !== key));
    } else {
      onChange([...columns, key]);
    }
  };

  const handleDragStart = (key) => setDragging(key);
  const handleDragOver = (e, key) => { e.preventDefault(); setDragOver(key); };
  const handleDrop = (key) => {
    if (!dragging || dragging === key) { setDragging(null); setDragOver(null); return; }
    const newCols = [...columns];
    const fromIdx = newCols.indexOf(dragging);
    const toIdx = newCols.indexOf(key);
    if (fromIdx === -1 || toIdx === -1) { setDragging(null); setDragOver(null); return; }
    newCols.splice(fromIdx, 1);
    newCols.splice(toIdx, 0, dragging);
    onChange(newCols);
    setDragging(null);
    setDragOver(null);
  };

  return (
    <div className="relative">
      <Button variant="outline" size="sm" onClick={() => setOpen(p => !p)} className="rounded-xl gap-2">
        <Settings2 className="w-4 h-4" /> Columnas
      </Button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-10 z-50 bg-white border border-slate-200 rounded-2xl shadow-xl p-4 w-64">
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-semibold text-slate-700">Personalizar columnas</p>
              <button onClick={() => setOpen(false)} className="text-slate-400 hover:text-slate-600"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-xs text-slate-400 mb-3">Activa/desactiva y arrastra para reordenar</p>

            {/* Columnas activas (ordenables por drag) */}
            <div className="space-y-1 mb-3">
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">Activas</p>
              {columns.map(key => {
                const col = ALL_COLUMNS.find(c => c.key === key);
                if (!col) return null;
                return (
                  <div
                    key={key}
                    draggable
                    onDragStart={() => handleDragStart(key)}
                    onDragOver={e => handleDragOver(e, key)}
                    onDrop={() => handleDrop(key)}
                    className={`flex items-center gap-2 px-2 py-1.5 rounded-lg cursor-grab select-none transition-colors ${dragOver === key ? "bg-teal-50 ring-1 ring-teal-300" : "bg-slate-50 hover:bg-slate-100"}`}
                  >
                    <GripVertical className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                    <span className="flex-1 text-sm text-slate-700">{col.label}</span>
                    <button onClick={() => toggle(key)} className="text-slate-300 hover:text-red-400 transition-colors">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Columnas inactivas */}
            {ALL_COLUMNS.filter(c => !columns.includes(c.key)).length > 0 && (
              <div className="space-y-1 border-t border-slate-100 pt-3">
                <p className="text-xs font-medium text-slate-400 uppercase tracking-wide mb-1">Inactivas</p>
                {ALL_COLUMNS.filter(c => !columns.includes(c.key)).map(col => (
                  <button
                    key={col.key}
                    onClick={() => toggle(col.key)}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-slate-400 hover:bg-slate-50 hover:text-slate-600 transition-colors"
                  >
                    <span className="w-3.5 h-3.5 shrink-0 rounded-sm border border-slate-300" />
                    <span className="text-sm">{col.label}</span>
                  </button>
                ))}
              </div>
            )}

            <button
              onClick={() => onChange(DEFAULT_COLS)}
              className="mt-3 w-full text-xs text-teal-600 hover:text-teal-800 text-center py-1"
            >
              Restaurar por defecto
            </button>
          </div>
        </>
      )}
    </div>
  );
}