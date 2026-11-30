import { X } from "lucide-react";
import SelectorBuscable from "@/components/integraciones/zernio/SelectorBuscable";

// Selector buscable de varios elementos con chips removibles.
export default function ListaSeleccion({ etiqueta, opciones = [], valores = [], onChange, placeholder = "Buscar..." }) {
  const disponibles = opciones.filter((o) => !valores.includes(o.value));
  const nombre = (id) => opciones.find((o) => o.value === id)?.label || id;
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-slate-600">{etiqueta}</label>
      <SelectorBuscable
        value=""
        onChange={(v) => v && onChange([...valores, v])}
        options={disponibles}
        placeholder={placeholder}
        vacioLabel="Seleccionar..."
      />
      {valores.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {valores.map((v) => (
            <span key={v} className="inline-flex items-center gap-1 rounded-full bg-sage-100 text-sage-800 text-[11px] px-2 py-0.5">
              {nombre(v)}
              <button type="button" onClick={() => onChange(valores.filter((x) => x !== v))} aria-label="Quitar">
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}