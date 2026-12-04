import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Loader2, RefreshCw, Search, SlidersHorizontal, X } from "lucide-react";
import { canalInfo } from "@/components/integraciones/zernio/canales.jsx";

const selectClass =
  "text-xs rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-slate-600 focus:outline-none focus:ring-2 focus:ring-teal-100";

export default function BandejaFiltros({ filtros, onChange, canales = [], equipo = [], onRefrescar, loading, busqueda = "", onBusquedaChange, sugerencias = [] }) {
  const [filtrosMovilesAbiertos, setFiltrosMovilesAbiertos] = useState(false);
  const actualizar = (parcial) => onChange({ ...filtros, ...parcial });
  const filtrosActivos = [
    filtros.lectura !== "Todos",
    filtros.ordenFecha !== "Recientes",
    filtros.canal !== "Todos",
    filtros.estado !== "Todas",
    filtros.responsable !== "Todos",
    Number(filtros.esperaMinutos || 0) > 0
  ].filter(Boolean).length;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-0 flex-1 max-w-[280px]">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
        <input
          type="search"
          value={busqueda}
          onChange={(e) => onBusquedaChange?.(e.target.value)}
          list="crm-contactos-sugerencias"
          placeholder="Buscar nombre, contacto o lead..."
          className="w-full text-xs rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-2 text-slate-600 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-100"
          aria-label="Buscar conversaciones por nombre, contacto o lead"
        />
        <datalist id="crm-contactos-sugerencias">
          {sugerencias.map((nombre) => <option key={nombre} value={nombre} />)}
        </datalist>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <Button
          size="sm"
          variant="outline"
          onClick={onRefrescar}
          disabled={loading}
          className="rounded-lg px-2.5"
          aria-label="Actualizar conversaciones"
          title="Actualizar conversaciones"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          <span className="ml-1 hidden lg:inline">Actualizar</span>
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => setFiltrosMovilesAbiertos((abierto) => !abierto)}
          className="rounded-lg px-2.5 lg:hidden relative"
          aria-label={filtrosMovilesAbiertos ? "Cerrar filtros" : "Abrir filtros"}
          aria-expanded={filtrosMovilesAbiertos}
          title="Filtros"
        >
          {filtrosMovilesAbiertos ? <X className="w-4 h-4" /> : <SlidersHorizontal className="w-4 h-4" />}
          {filtrosActivos > 0 && <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-teal-600 px-1 text-[9px] font-semibold text-white">{filtrosActivos}</span>}
        </Button>
      </div>

      <div className="hidden lg:contents">
      <select value={filtros.lectura || "Todos"} onChange={(e) => actualizar({ lectura: e.target.value })} className={selectClass}>
        <option value="Todos">Leídos y no leídos</option>
        <option value="NoLeidos">No leídos</option>
        <option value="Leidos">Leídos</option>
      </select>

      <select value={filtros.ordenFecha || "Recientes"} onChange={(e) => actualizar({ ordenFecha: e.target.value })} className={selectClass}>
        <option value="Recientes">Más recientes</option>
        <option value="Antiguos">Más antiguos</option>
      </select>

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
      <select value={String(filtros.esperaMinutos || 0)} onChange={(e) => actualizar({ esperaMinutos: Number(e.target.value) })} className={selectClass} aria-label="Filtrar por tiempo de espera">
        <option value="0">Cualquier espera</option>
        <option value="1">Espera mayor a 1 min</option>
        <option value="2">Espera mayor a 2 min</option>
        <option value="5">Espera mayor a 5 min</option>
        <option value="10">Espera mayor a 10 min</option>
        <option value="30">Espera mayor a 30 min</option>
        <option value="60">Espera mayor a 1 hora</option>
      </select>

      </div>

      {filtrosMovilesAbiertos && (
        <div className="grid w-full grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 lg:hidden">
          <label className="flex min-w-0 flex-col gap-1 text-[11px] font-medium text-slate-500">
            Lectura
            <select value={filtros.lectura || "Todos"} onChange={(e) => actualizar({ lectura: e.target.value })} className={selectClass}>
              <option value="Todos">Leídos y no leídos</option>
              <option value="NoLeidos">No leídos</option>
              <option value="Leidos">Leídos</option>
            </select>
          </label>
          <label className="flex min-w-0 flex-col gap-1 text-[11px] font-medium text-slate-500">
            Orden
            <select value={filtros.ordenFecha || "Recientes"} onChange={(e) => actualizar({ ordenFecha: e.target.value })} className={selectClass}>
              <option value="Recientes">Más recientes</option>
              <option value="Antiguos">Más antiguos</option>
            </select>
          </label>
          <label className="flex min-w-0 flex-col gap-1 text-[11px] font-medium text-slate-500">
            Canal
            <select value={filtros.canal} onChange={(e) => actualizar({ canal: e.target.value })} className={selectClass}>
              <option value="Todos">Todos los canales</option>
              {canales.map((canal) => <option key={canal} value={canal}>{canalInfo(canal).nombre}</option>)}
            </select>
          </label>
          <label className="flex min-w-0 flex-col gap-1 text-[11px] font-medium text-slate-500">
            Seguimiento
            <select value={filtros.estado} onChange={(e) => actualizar({ estado: e.target.value })} className={selectClass}>
              <option value="Todas">Todo el seguimiento</option>
              <option value="Pendiente">Pendientes</option>
              <option value="Resuelta">Resueltas</option>
            </select>
          </label>
          <label className="flex min-w-0 flex-col gap-1 text-[11px] font-medium text-slate-500">
            Tiempo de espera
            <select value={String(filtros.esperaMinutos || 0)} onChange={(e) => actualizar({ esperaMinutos: Number(e.target.value) })} className={selectClass}>
              <option value="0">Cualquier espera</option><option value="1">Más de 1 min</option><option value="2">Más de 2 min</option><option value="5">Más de 5 min</option><option value="10">Más de 10 min</option><option value="30">Más de 30 min</option><option value="60">Más de 1 hora</option>
            </select>
          </label>
          <label className="col-span-2 flex min-w-0 flex-col gap-1 text-[11px] font-medium text-slate-500">
            Asignación
            <select value={filtros.responsable} onChange={(e) => actualizar({ responsable: e.target.value })} className={selectClass}>
              <option value="Todos">Todos los responsables</option>
              <option value="sin_asignar">Sin asignar</option>
              {equipo.map((miembro) => <option key={miembro.user_id} value={miembro.user_id}>{miembro.nombre}</option>)}
            </select>
          </label>
          <div className="col-span-2 flex justify-end">
            <Button size="sm" variant="ghost" onClick={() => actualizar({ lectura: "Todos", ordenFecha: "Recientes", canal: "Todos", estado: "Todas", responsable: "Todos", esperaMinutos: 0 })} className="text-xs">
              Limpiar filtros
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}