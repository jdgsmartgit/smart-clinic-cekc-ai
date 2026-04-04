import { useState } from "react";
import { Settings2, GripVertical, Eye, EyeOff, X } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * ColumnCustomizer — panel deslizable para toggle y reordenamiento de columnas
 * Props:
 *   columns: [{ key, label, visible }]
 *   onChange: (newColumns) => void
 */
export default function ColumnCustomizer({ columns, onChange }) {
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(null);
  const [over, setOver] = useState(null);

  const toggle = (key) => {
    onChange(columns.map(c => c.key === key ? { ...c, visible: !c.visible } : c));
  };

  const onDragStart = (key) => setDragging(key);
  const onDragOver = (e, key) => { e.preventDefault(); setOver(key); };
  const onDrop = (targetKey) => {
    if (!dragging || dragging === targetKey) { setDragging(null); setOver(null); return; }
    const from = columns.findIndex(c => c.key === dragging);
    const to = columns.findIndex(c => c.key === targetKey);
    const next = [...columns];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange(next);
    setDragging(null); setOver(null);
  };

  return (
    <div className="relative">
      <Button variant="outline" size="sm" onClick={() => setOpen(o => !o)} className="rounded-xl gap-1.5 text-xs">
        <Settings2 className="w-3.5 h-3.5" /> Columnas
      </Button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full mt-2 z-40 bg-white border border-slate-200 rounded-2xl shadow-xl w-64 p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-semibold text-slate-700">Personalizar columnas</span>
              <button onClick={() => setOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <p className="text-xs text-slate-400 mb-3">Arrastra para reordenar · Ojo para mostrar/ocultar</p>
            <div className="space-y-1">
              {columns.map(col => (
                <div
                  key={col.key}
                  draggable
                  onDragStart={() => onDragStart(col.key)}
                  onDragOver={e => onDragOver(e, col.key)}
                  onDrop={() => onDrop(col.key)}
                  onDragEnd={() => { setDragging(null); setOver(null); }}
                  className={`flex items-center gap-2 px-2 py-2 rounded-xl cursor-grab transition-colors ${over === col.key ? "bg-teal-50 border border-teal-200" : "hover:bg-slate-50"} ${dragging === col.key ? "opacity-40" : ""}`}
                >
                  <GripVertical className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                  <span className={`flex-1 text-xs ${col.visible ? "text-slate-700" : "text-slate-400 line-through"}`}>{col.label}</span>
                  <button onClick={() => toggle(col.key)} className="p-1 rounded hover:bg-slate-100">
                    {col.visible
                      ? <Eye className="w-3.5 h-3.5 text-teal-500" />
                      : <EyeOff className="w-3.5 h-3.5 text-slate-300" />}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}