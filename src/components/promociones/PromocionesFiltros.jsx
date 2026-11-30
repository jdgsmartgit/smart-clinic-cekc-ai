import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ESTADOS_PROMOCION } from "@/lib/promociones";
import SelectorBuscable from "@/components/integraciones/zernio/SelectorBuscable";

export default function PromocionesFiltros({ filtros, setFiltros, empresas = [], sedes = [] }) {
  const set = (campo, valor) => setFiltros((prev) => ({ ...prev, [campo]: valor }));
  return (
    <div className="rounded-2xl border border-sage-200 bg-white p-4 space-y-3">
      <div className="relative">
        <Search className="w-4 h-4 text-sage-500 absolute left-3 top-1/2 -translate-y-1/2" />
        <Input
          value={filtros.q}
          onChange={(e) => set("q", e.target.value)}
          placeholder="Buscar por código o nombre"
          className="pl-9 rounded-xl"
        />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {["TODAS", ...Object.keys(ESTADOS_PROMOCION)].map((estado) => (
          <button
            key={estado}
            type="button"
            onClick={() => set("estado", estado)}
            className={`rounded-full border px-3 py-1 text-xs transition-colors ${
              filtros.estado === estado
                ? "bg-sage-600 border-sage-600 text-white"
                : "bg-white border-sage-200 text-slate-600 hover:bg-sage-50"
            }`}
          >
            {estado === "TODAS" ? "Todas" : ESTADOS_PROMOCION[estado].label}
          </button>
        ))}
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
        <div>
          <label className="text-[11px] text-slate-500">Vigente desde</label>
          <Input type="date" value={filtros.desde} onChange={(e) => set("desde", e.target.value)} className="rounded-lg h-9 text-xs" />
        </div>
        <div>
          <label className="text-[11px] text-slate-500">Vigente hasta</label>
          <Input type="date" value={filtros.hasta} onChange={(e) => set("hasta", e.target.value)} className="rounded-lg h-9 text-xs" />
        </div>
        <div>
          <label className="text-[11px] text-slate-500">Empresa</label>
          <SelectorBuscable value={filtros.empresa_id} onChange={(v) => set("empresa_id", v)} options={empresas} placeholder="Todas" vacioLabel="Todas las empresas" />
        </div>
        <div>
          <label className="text-[11px] text-slate-500">Sede</label>
          <SelectorBuscable value={filtros.sede_id} onChange={(v) => set("sede_id", v)} options={sedes} placeholder="Todas" vacioLabel="Todas las sedes" />
        </div>
      </div>
    </div>
  );
}