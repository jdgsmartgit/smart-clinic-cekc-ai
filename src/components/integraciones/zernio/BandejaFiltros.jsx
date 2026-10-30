import { Button } from "@/components/ui/button";
import { Loader2, RefreshCw } from "lucide-react";
import { canalInfo } from "./canales";

const selectClass =
  "text-xs rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-slate-600 focus:outline-none focus:ring-2 focus:ring-teal-100";

export default function BandejaFiltros({ filtros, onChange, canales = [], equipo = [], onRefrescar, loading }) {
  const actualizar = (parcial) => onChange({ ...filtros, ...parcial });

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select value={filtros.canal} onChange={(e) => actualizar({ canal: e.target.value })} className={selectClass}>
        <option value="Todos">Todos los canales</option>
        {canales.map((canal) => (
          <option key={canal} value={canal}>{canalInfo(canal).nombre}</option>
        ))}
      </select>

      <select value={filtros.estado} onChange={(e) => actualizar({ estado: e.target.value })} className={selectClass}>
        <option value="Todas">Todo el seguimiento</option>
        <option value="Pendiente">Pendientes</option>
        <option value="Resuelta">Resueltas</option>
      </select>

      <select value={filtros.responsable} onChange={(e) => actualizar({ responsable: e.target.value })} className={selectClass}>
        <option value="Todos">Todos los responsables</option>
        <option value="sin_asignar">Sin asignar</option>
        {equipo.map((miembro) => (
          <option key={miembro.user_id} value={miembro.user_id}>{miembro.nombre}</option>
        ))}
      </select>

      <Button size="sm" variant="outline" onClick={onRefrescar} disabled={loading} className="rounded-lg ml-auto">
        {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
        <span className="ml-1">Actualizar</span>
      </Button>
    </div>
  );
}