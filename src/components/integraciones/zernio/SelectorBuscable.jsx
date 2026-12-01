import { useMemo, useState } from "react";
import { Check, Search, ChevronDown } from "lucide-react";

export default function SelectorBuscable({
  value, onChange, options = [], placeholder = "Buscar...",
  vacioLabel = "Sin asignar", disabled = false,
}) {
  const [abierto, setAbierto] = useState(false);
  const [query, setQuery] = useState("");

  const seleccionado = options.find((o) => o.value === value);

  const filtradas = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => String(o.label || "").toLowerCase().includes(q));
  }, [query, options]);

  const elegir = (nuevo) => {
    onChange?.(nuevo);
    setAbierto(false);
    setQuery("");
  };

  return (
    <div className={`relative ${abierto ? "z-50" : "z-10"}`}>
      <Search className="w-3.5 h-3.5 text-sage-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        value={abierto ? query : seleccionado?.label || ""}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => { setQuery(e.target.value); setAbierto(true); }}
        onFocus={() => { setQuery(""); setAbierto(true); }}
        onClick={() => { if (!abierto) setAbierto(true); }}
        onBlur={() => setTimeout(() => setAbierto(false), 200)}
        className="w-full h-9 rounded-lg border border-sage-300 bg-white pl-8 pr-7 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sage-200 disabled:bg-sage-50 disabled:text-slate-400 cursor-pointer"
      />
      <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center pointer-events-none text-slate-400">
        <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-150 ${abierto ? "rotate-180 text-sage-600" : ""}`} />
      </div>
      {abierto &&
        <ul className="absolute left-0 right-0 top-full z-50 mt-1 max-h-64 overflow-y-auto rounded-lg border border-sage-200 bg-white shadow-xl shadow-slate-900/10 py-1">
          <li>
            <button
              type="button"
              onMouseDown={(e) => { e.preventDefault(); elegir(""); }}
              className={`w-full text-left px-2.5 py-1.5 text-xs hover:bg-sage-50 ${!value ? "font-semibold text-sage-700" : "text-slate-500"}`}
            >
              {vacioLabel}
            </button>
          </li>
          {filtradas.map((opcion) =>
            <li key={opcion.value}>
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); elegir(opcion.value); }}
                className={`w-full flex items-center gap-2 text-left px-2.5 py-1.5 text-xs hover:bg-sage-50 ${
                  opcion.value === value ? "font-semibold text-sage-700" : "text-slate-700"}`}
              >
                <span className="flex-1 truncate">{opcion.label}</span>
                {opcion.value === value && <Check className="w-3.5 h-3.5 shrink-0 text-sage-600" />}
              </button>
            </li>
          )}
          {filtradas.length === 0 && <li className="px-2.5 py-2 text-xs text-slate-400 text-center">Sin resultados</li>}
        </ul>}
    </div>
  );
}