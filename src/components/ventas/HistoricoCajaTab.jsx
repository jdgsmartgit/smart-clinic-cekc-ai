import { useState, useRef, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fmtMonto } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";
import { useTenant } from "@/lib/TenantContext";
import { base44 } from "@/api/base44Client";
import { Search, Download, Lock, ChevronDown, FileText, ArrowUp, ArrowDown, ArrowUpDown, Filter, GripVertical, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import ConsecutivoBtn from "./ConsecutivoBtn";

// Base44 created_date/updated_date pueden llegar como ISO sin sufijo de zona
// (por ejemplo: 2026-12-05T00:48:17.813000). En ese caso el contrato
// de metadatos del servidor es UTC: se normaliza agregando Z antes de parsear.
// Si ya incluyen Z u offset explícito, se conserva sin modificar.
function parseServerTimestamp(timestamp) {
  if (!timestamp) return null;
  if (timestamp instanceof Date) {
    return Number.isNaN(timestamp.getTime()) ? null : timestamp;
  }
  if (typeof timestamp === "number") {
    const date = new Date(timestamp);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  const value = String(timestamp).trim();
  if (!value) return null;

  const hasExplicitTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value);
  const normalized = hasExplicitTimezone ? value : `${value}Z`;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatHoraLocal(timestamp, timeZone = "America/Bogota") {
  const date = parseServerTimestamp(timestamp);
  if (!date) return "";
  try {
    return new Intl.DateTimeFormat("es-CO", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat("es-CO", {
      timeZone: "America/Bogota",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(date);
  }
}

function CierreDetalle({ cierre, consecutivo, canEditReal, onEditReal }) {
  const { config: regionalConfig } = useRegional();
  let audit = {};
  try { audit = JSON.parse(cierre.conciliacion_detalle || "{}"); } catch {}
  const fmt = (n) => fmtMonto(n, regionalConfig);
  const tz = regionalConfig?.zona_horaria || "America/Bogota";
  const estadoColor = cierre.estado === "Cuadre Exacto" ? "text-green-600" : cierre.estado === "Sobrante" ? "text-blue-600" : "text-red-600";
  return (
    <DialogContent className="fixed left-1/2 top-1/2 flex w-[calc(100vw-1.5rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden max-h-[calc(100dvh-1.5rem)] p-4 sm:p-6">
      <DialogHeader className="shrink-0 pr-7">
        <DialogTitle className="text-teal-700 font-bold">{consecutivo} · Cierre de Caja</DialogTitle>
        <p className="text-sm text-slate-500 break-words">{cierre.fecha} · {formatHoraLocal(cierre.corte_at_utc || cierre.created_date, tz)} · {cierre.cerrado_por}</p>
      </DialogHeader>
      <div className="mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1 space-y-3 text-sm">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="bg-slate-50 rounded-xl p-3">
            <p className="text-xs text-slate-400 uppercase">Total Ventas</p>
            <p className="text-xl font-bold text-slate-800">{fmt(cierre.total_ventas)}</p>
          </div>
          <div className={`rounded-xl p-3 ${cierre.estado === "Cuadre Exacto" ? "bg-green-50" : cierre.estado === "Sobrante" ? "bg-blue-50" : "bg-red-50"}`}>
            <p className="text-xs text-slate-400 uppercase">Estado</p>
            <p className={`font-bold ${estadoColor}`}>{cierre.estado}</p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-slate-50 rounded-xl p-3">
            <p className="text-xs text-slate-400 uppercase">Ef. Esperado</p>
            <p className="font-semibold text-slate-700">{fmt(cierre.efectivo_esperado)}</p>
          </div>
          <div className="bg-slate-50 rounded-xl p-3">
            <p className="text-xs text-slate-400 uppercase">Ef. Real</p>
            <p className="font-semibold text-slate-700">{fmt(cierre.efectivo_real)}</p>
          </div>
          <div className="bg-slate-50 rounded-xl p-3">
            <p className="text-xs text-slate-400 uppercase">Diferencia</p>
            <p className={`font-bold ${cierre.diferencia > 0 ? "text-blue-600" : cierre.diferencia < 0 ? "text-red-600" : "text-green-600"}`}>
              {cierre.diferencia >= 0 ? "+" : ""}{fmt(cierre.diferencia)}
            </p>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 p-3 space-y-2">
          <p className="text-xs text-slate-400 uppercase">Estado de conciliación</p>
          <p className="font-semibold text-slate-700">{cierre.conciliacion_estado || "Sin conciliar"}</p>
          {cierre.tesoreria_estado && <div className="mt-2 rounded-lg border border-slate-200 p-2 text-xs"><p className="font-semibold text-slate-700">Vínculo con Tesorería: {cierre.tesoreria_estado}</p><p className="text-slate-500">Saldo libro: {fmt(cierre.tesoreria_saldo_snapshot)} · Diferencia vs. efectivo esperado: {fmt(cierre.tesoreria_diferencia_snapshot)}</p></div>}
          {audit.correccion_inferida && (
            <div className="rounded-lg bg-blue-50 p-2 text-xs text-blue-800">
              <strong>Corrección reconstruida:</strong> {fmt(audit.correccion_inferida.valor_anterior)} → {fmt(audit.correccion_inferida.valor_corregido)}. {audit.correccion_inferida.criterio}
            </div>
          )}
          {audit.movimientos_pendientes?.length > 0 && (
            <div className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">
              <strong>{audit.movimientos_pendientes.length} movimiento(s) pendiente(s)</strong>
              <ul className="mt-1 list-disc pl-4">
                {audit.movimientos_pendientes.map((m, i) => <li key={m.id || i}>{m.origen_entidad}: {fmt(m.monto)} · {m.motivo_revision}</li>)}
              </ul>
            </div>
          )}
          {audit.ajuste_propuesto && (
            <div className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">
              <strong>Ajuste propuesto no contabilizado:</strong> {audit.ajuste_propuesto.direccion} {fmt(audit.ajuste_propuesto.monto)}
            </div>
          )}
        </div>
        {cierre.desglose_metodos && (
          <div className="bg-slate-50 rounded-xl p-3">
            <p className="text-xs text-slate-400 uppercase mb-1">Desglose Métodos</p>
            <p className="text-slate-600 text-xs whitespace-pre-line">{cierre.desglose_metodos}</p>
          </div>
        )}
        {cierre.historial_ediciones_efectivo_real?.length > 0 && (
          <div className="rounded-xl border border-slate-200 p-3 space-y-2">
            <p className="text-xs text-slate-500 uppercase font-semibold">Historial de correcciones del efectivo real</p>
            {cierre.historial_ediciones_efectivo_real.map((item, index) => (
              <div key={index} className="text-xs border-t border-slate-100 pt-2">
                <p className="font-semibold text-slate-700">{fmt(item.valor_anterior)} → {fmt(item.valor_nuevo)}</p>
                <p className="text-slate-500">{item.motivo}</p>
                <p className="text-slate-400 break-words">{item.actor_email} · {item.actor_rol} · {item.fecha_utc}</p>
              </div>
            ))}
          </div>
        )}
        {canEditReal && (
          <Button className="w-full bg-teal-600 hover:bg-teal-700 text-white" onClick={() => onEditReal(cierre)}>
            Corregir efectivo real
          </Button>
        )}
        {cierre.notas && <div className="p-3 bg-amber-50 rounded-xl text-slate-600"><strong>Notas:</strong> {cierre.notas}</div>}
      </div>
    </DialogContent>
  );
}

const ALL_COLUMNS = [
  { key: "consecutivo", label: "Consecutivo", numeric: false },
  { key: "fecha", label: "Fecha", numeric: false },
  { key: "cerrado_por", label: "Cerrado por", numeric: false },
  { key: "total_ventas", label: "Total Ventas", numeric: true },
  { key: "efectivo_esperado", label: "Ef. Esperado", numeric: true },
  { key: "efectivo_real", label: "Ef. Real", numeric: true },
  { key: "diferencia", label: "Diferencia", numeric: true },
  { key: "estado", label: "Estado", numeric: false },
  { key: "conciliacion_estado", label: "Conciliación", numeric: false },
  { key: "notas", label: "Notas", numeric: false },
];

function getColValue(c, key, consecutivoMap, timeZone = "America/Bogota") {
  if (key === "consecutivo") return consecutivoMap[c.id] || "";
  if (key === "fecha") return `${c.fecha} ${formatHoraLocal(c.corte_at_utc || c.created_date, timeZone)}`.trim();
  return c[key] ?? "";
}

function FilterDropdown({ column, data, consecutivoMap, timeZone = "America/Bogota", activeFilters, onFilter, onClose }) {
  const values = [...new Set(data.map(c => String(getColValue(c, column.key, consecutivoMap, timeZone) ?? "")))].sort();
  const current = activeFilters[column.key] || [];
  const [local, setLocal] = useState(current);
  const [search, setSearch] = useState("");
  const filtered = values.filter(v => v.toLowerCase().includes(search.toLowerCase()));

  const toggle = (v) => setLocal(prev => prev.includes(v) ? prev.filter(x => x !== v) : [...prev, v]);
  const apply = () => { onFilter(column.key, local); onClose(); };
  const clear = () => { setLocal([]); onFilter(column.key, []); onClose(); };

  return (
    <div className="absolute top-full left-0 z-50 bg-white border border-slate-200 rounded-xl shadow-xl w-56 p-3 space-y-2 mt-1">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-600 uppercase">{column.label}</span>
        <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X className="w-3.5 h-3.5" /></button>
      </div>
      <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar..." className="h-7 text-xs rounded-lg" />
      <div className="max-h-40 overflow-y-auto space-y-1">
        {filtered.map(v => (
          <label key={v} className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-slate-50 cursor-pointer text-xs text-slate-700">
            <input type="checkbox" checked={local.includes(v)} onChange={() => toggle(v)} className="rounded" />
            <span className="truncate">{v || "(vacío)"}</span>
          </label>
        ))}
      </div>
      <div className="flex gap-2 pt-1 border-t border-slate-100">
        <Button size="sm" onClick={apply} className="flex-1 h-7 text-xs rounded-lg bg-teal-600 hover:bg-teal-700 text-white">Aplicar</Button>
        <Button size="sm" variant="outline" onClick={clear} className="flex-1 h-7 text-xs rounded-lg">Limpiar</Button>
      </div>
    </div>
  );
}

export default function HistoricoCajaTab() {
  const { config: regionalConfig } = useRegional();
  const { usuarioTenant, isSuperAdmin } = useTenant();
  const queryClient = useQueryClient();
  const canEditReal = isSuperAdmin || usuarioTenant?.rol === "admin_tenant";
  const [editingReal, setEditingReal] = useState(null);
  const [nuevoEfectivoReal, setNuevoEfectivoReal] = useState("");
  const [motivoEdicionReal, setMotivoEdicionReal] = useState("");
  const [savingReal, setSavingReal] = useState(false);
  const [errorEdicionReal, setErrorEdicionReal] = useState("");
  const fmt = (n) => fmtMonto(n, regionalConfig);
  const tz = regionalConfig?.zona_horaria || "America/Bogota";
  const [search, setSearch] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("Todos");
  const [selected, setSelected] = useState(null);
  const [sortKey, setSortKey] = useState("consecutivo");
  const [sortDir, setSortDir] = useState("desc");
  const [activeFilters, setActiveFilters] = useState({});
  const [openFilter, setOpenFilter] = useState(null);
  const [columns, setColumns] = useState(ALL_COLUMNS.map(c => c.key));
  const [showExportMenu, setShowExportMenu] = useState(false);
  const filterRef = useRef(null);

  const { data: cierres = [], isLoading: cargandoCierres, isError: errorCierres, error: detalleErrorCierres, refetch: recargarCierres } = useQuery({
    queryKey: ["cierres_caja"],
    queryFn: async () => {
      const response = await base44.functions.invoke("listarHistoricoCaja", {});
      if (response?.data?.success !== true) {
        throw new Error(response?.data?.error || "No fue posible cargar el histórico de caja.");
      }
      return response.data.items || [];
    },
    retry: 1,
  });

  const sorted_asc = [...cierres].sort((a, b) => (parseServerTimestamp(a.created_date)?.getTime() ?? 0) - (parseServerTimestamp(b.created_date)?.getTime() ?? 0));
  const consecutivoMap = Object.fromEntries(sorted_asc.map((c, i) => [c.id, `CC-${String(i + 1).padStart(4, "0")}`]));

  // Close filter on outside click
  useEffect(() => {
    const handler = (e) => { if (filterRef.current && !filterRef.current.contains(e.target)) setOpenFilter(null); };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const openEditReal = (cierre) => {
    setEditingReal(cierre);
    setNuevoEfectivoReal(String(cierre.efectivo_real ?? 0));
    setMotivoEdicionReal("");
    setErrorEdicionReal("");
  };

  const saveEditReal = async () => {
    const amount = Number(nuevoEfectivoReal);
    if (!Number.isFinite(amount) || amount < 0) return setErrorEdicionReal("Ingresa un valor válido mayor o igual a cero.");
    if (motivoEdicionReal.trim().length < 8) return setErrorEdicionReal("El motivo debe tener al menos 8 caracteres.");
    setSavingReal(true);
    setErrorEdicionReal("");
    try {
      const response = await base44.functions.invoke("gestionarCaja", {
        action: "editar_efectivo_real",
        cierre_id: editingReal.id,
        nuevo_efectivo_real: amount,
        motivo: motivoEdicionReal.trim()
      });
      if (response?.data?.success !== true) throw new Error(response?.data?.error || "No fue posible corregir el efectivo real.");
      await queryClient.invalidateQueries({ queryKey: ["cierres_caja"] });
      const updated = response.data.cierre;
      if (updated) setSelected(updated);
      setEditingReal(null);
    } catch (error) {
      setErrorEdicionReal(error?.message || "Error al guardar la corrección.");
    } finally {
      setSavingReal(false);
    }
  };

  const handleSort = (key) => {
    if (sortKey === key) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortKey(key); setSortDir("asc"); }
  };

  const handleFilter = (key, values) => {
    setActiveFilters(prev => ({ ...prev, [key]: values }));
  };

  const hasFilter = (key) => activeFilters[key]?.length > 0;
  const activeFilterCount = Object.values(activeFilters).filter(v => v.length > 0).length;

  const clearAllFilters = () => setActiveFilters({});

  // Apply global search + estado filter + column filters
  let filtrados = cierres.filter(c => {
    const cc = consecutivoMap[c.id] || "";
    const matchSearch = !search || cc.toLowerCase().includes(search.toLowerCase()) || (c.cerrado_por || "").includes(search) || (c.notas || "").toLowerCase().includes(search.toLowerCase());
    const matchEstado = filtroEstado === "Todos" || c.estado === filtroEstado;
    if (!matchSearch || !matchEstado) return false;
    // Column filters
    for (const [key, values] of Object.entries(activeFilters)) {
      if (!values.length) continue;
      const val = String(getColValue(c, key, consecutivoMap, tz) ?? "");
      if (!values.includes(val)) return false;
    }
    return true;
  });

  // Sort
  filtrados = [...filtrados].sort((a, b) => {
    const col = ALL_COLUMNS.find(c => c.key === sortKey);
    const va = getColValue(a, sortKey, consecutivoMap, tz);
    const vb = getColValue(b, sortKey, consecutivoMap, tz);
    let cmp = 0;
    if (col?.numeric) cmp = Number(va) - Number(vb);
    else cmp = String(va).localeCompare(String(vb));
    return sortDir === "asc" ? cmp : -cmp;
  });

  const orderedCols = columns.map(k => ALL_COLUMNS.find(c => c.key === k)).filter(Boolean);

  const onDragEnd = (result) => {
    if (!result.destination) return;
    const next = [...columns];
    const [moved] = next.splice(result.source.index, 1);
    next.splice(result.destination.index, 0, moved);
    setColumns(next);
  };

  const exportCSV = () => {
    const headers = orderedCols.map(c => c.label);
    const rows = [headers, ...filtrados.map(c => orderedCols.map(col => getColValue(c, col.key, consecutivoMap, tz)))];
    const csv = rows.map(r => r.join(",")).join("\n");
    const a = document.createElement("a"); a.href = "data:text/csv;charset=utf-8," + encodeURIComponent(csv); a.download = "historico-caja.csv"; a.click();
  };

  const exportXLS = () => {
    const headers = orderedCols.map(c => c.label);
    const dataRows = filtrados.map(c => orderedCols.map(col => getColValue(c, col.key, consecutivoMap, tz)));
    const tableRows = [headers, ...dataRows].map(r => `<tr>${r.map(v => `<td>${v}</td>`).join("")}</tr>`).join("");
    const html = `<html><head><meta charset="utf-8"></head><body><table>${tableRows}</table></body></html>`;
    const blob = new Blob([html], { type: "application/vnd.ms-excel;charset=utf-8;" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "historico-caja.xls"; a.click();
  };

  const SortIcon = ({ col }) => {
    if (sortKey !== col.key) return <ArrowUpDown className="w-3 h-3 text-slate-300" />;
    return sortDir === "asc" ? <ArrowUp className="w-3 h-3 text-teal-500" /> : <ArrowDown className="w-3 h-3 text-teal-500" />;
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">🕐 Histórico de Cierre de Caja</h2>
        <div className="flex gap-2 items-center">
          {activeFilterCount > 0 && (
            <Button variant="outline" size="sm" onClick={clearAllFilters} className="rounded-xl gap-2 border-orange-300 text-orange-600 hover:bg-orange-50">
              <X className="w-3.5 h-3.5" /> {activeFilterCount} filtro(s)
            </Button>
          )}
          <div className="relative">
            <Button variant="outline" size="sm" onClick={() => setShowExportMenu(p => !p)} className="rounded-xl gap-2">
              <Download className="w-4 h-4" /> Exportar <ChevronDown className="w-3.5 h-3.5" />
            </Button>
            {showExportMenu && (
              <div className="absolute right-0 top-9 z-50 bg-white border border-slate-200 rounded-xl shadow-lg py-1 min-w-[160px]">
                <button onClick={() => { exportCSV(); setShowExportMenu(false); }} className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"><FileText className="w-4 h-4 text-slate-400" /> CSV (.csv)</button>
                <button onClick={() => { exportXLS(); setShowExportMenu(false); }} className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"><FileText className="w-4 h-4 text-green-600" /> Excel (.xls)</button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex gap-3 flex-wrap">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por CC, usuario o notas..." className="pl-9 rounded-xl" />
        </div>
        <select value={filtroEstado} onChange={e => setFiltroEstado(e.target.value)} className="border border-slate-200 rounded-xl px-3 text-sm text-slate-600">
          {["Todos","Cuadre Exacto","Sobrante","Faltante"].map(e => <option key={e} value={e}>{e}</option>)}
        </select>
      </div>

      <p className="text-xs text-slate-400 flex items-center gap-1.5">
        <GripVertical className="w-3.5 h-3.5" /> Arrastra los encabezados para reordenar columnas · Haz clic en el encabezado para ordenar · <Filter className="w-3.5 h-3.5" /> para filtrar
      </p>

      <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[900px]">
            <thead className="bg-slate-50 border-b border-slate-100 sticky top-0 z-10">
              <DragDropContext onDragEnd={onDragEnd}>
                <Droppable droppableId="columns" direction="horizontal">
                  {(provided) => (
                    <tr ref={provided.innerRef} {...provided.droppableProps}>
                      {orderedCols.map((col, idx) => (
                        <Draggable key={col.key} draggableId={col.key} index={idx}>
                          {(drag, snapshot) => (
                            <th
                              ref={drag.innerRef}
                              {...drag.draggableProps}
                              className={`px-3 py-3 text-left text-xs font-semibold text-slate-500 uppercase select-none ${snapshot.isDragging ? "bg-teal-50 shadow-lg rounded-lg" : ""}`}
                            >
                              <div className="flex items-center gap-1 group" ref={col.key === openFilter ? filterRef : null}>
                                {/* Drag handle */}
                                <span {...drag.dragHandleProps} className="cursor-grab active:cursor-grabbing text-slate-300 hover:text-slate-500 shrink-0">
                                  <GripVertical className="w-3.5 h-3.5" />
                                </span>
                                {/* Sort button */}
                                <button
                                  onClick={() => handleSort(col.key)}
                                  className="flex items-center gap-1 hover:text-slate-800 transition-colors"
                                >
                                  {col.label}
                                  <SortIcon col={col} />
                                </button>
                                {/* Filter button */}
                                <div className="relative">
                                  <button
                                    onClick={(e) => { e.stopPropagation(); setOpenFilter(openFilter === col.key ? null : col.key); }}
                                    className={`p-0.5 rounded transition-colors ${hasFilter(col.key) ? "text-teal-600 bg-teal-50" : "text-slate-300 hover:text-slate-600 opacity-0 group-hover:opacity-100"}`}
                                  >
                                    <Filter className="w-3 h-3" />
                                  </button>
                                  {openFilter === col.key && (
                                    <div ref={filterRef}>
                                      <FilterDropdown
                                        column={col}
                                        data={cierres}
                                        consecutivoMap={consecutivoMap}
                                        timeZone={tz}
                                        activeFilters={activeFilters}
                                        onFilter={handleFilter}
                                        onClose={() => setOpenFilter(null)}
                                      />
                                    </div>
                                  )}
                                </div>
                              </div>
                            </th>
                          )}
                        </Draggable>
                      ))}
                      {provided.placeholder}
                    </tr>
                  )}
                </Droppable>
              </DragDropContext>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {cargandoCierres && (
                <tr><td colSpan={orderedCols.length} className="text-center py-10 text-slate-400">Cargando histórico de caja...</td></tr>
              )}
              {errorCierres && (
                <tr><td colSpan={orderedCols.length} className="text-center py-8 text-red-600">
                  <p>{detalleErrorCierres?.message || "No fue posible consultar el histórico."}</p>
                  <Button variant="outline" size="sm" className="mt-3" onClick={() => recargarCierres()}>Reintentar</Button>
                </td></tr>
              )}
              {!cargandoCierres && !errorCierres && filtrados.length === 0 && (
                <tr><td colSpan={orderedCols.length} className="text-center py-10 text-slate-400">No hay registros para el ámbito autorizado.</td></tr>
              )}
              {filtrados.map(c => (
                <tr key={c.id} className="hover:bg-slate-50">
                  {orderedCols.map(col => {
                    if (col.key === "consecutivo") return (
                      <td key={col.key} className="px-3 py-3">
                        <ConsecutivoBtn label={consecutivoMap[c.id]} id={c.id} tab="historico" icon={Lock} onOpen={() => setSelected(c)} />
                      </td>
                    );
                    if (col.key === "fecha") return (
                      <td key={col.key} className="px-3 py-3 text-slate-700">{c.fecha} {formatHoraLocal(c.corte_at_utc || c.created_date, tz)}</td>
                    );
                    if (col.key === "cerrado_por") return (
                      <td key={col.key} className="px-3 py-3 text-slate-600">{c.cerrado_por}</td>
                    );
                    if (col.key === "total_ventas") return (
                      <td key={col.key} className="px-3 py-3 font-semibold">{fmt(c.total_ventas)}</td>
                    );
                    if (col.key === "efectivo_esperado") return (
                      <td key={col.key} className="px-3 py-3">{fmt(c.efectivo_esperado)}</td>
                    );
                    if (col.key === "efectivo_real") return (
                      <td key={col.key} className="px-3 py-3">{fmt(c.efectivo_real)}</td>
                    );
                    if (col.key === "diferencia") return (
                      <td key={col.key} className="px-3 py-3 font-semibold" style={{color: c.diferencia > 0 ? "#2563eb" : c.diferencia < 0 ? "#dc2626" : "#16a34a"}}>
                        {c.diferencia >= 0 ? "+" : ""}{fmt(c.diferencia)}
                      </td>
                    );
                    if (col.key === "estado") return (
                      <td key={col.key} className="px-3 py-3">
                        <span className={`px-2 py-1 rounded-lg text-xs font-semibold ${c.estado === "Cuadre Exacto" ? "bg-green-100 text-green-700" : c.estado === "Sobrante" ? "bg-blue-100 text-blue-700" : "bg-red-100 text-red-700"}`}>
                          {c.estado === "Cuadre Exacto" ? "✔ " : c.estado === "Sobrante" ? "⬆ " : "⬇ "}{c.estado}
                        </span>
                      </td>
                    );
                    if (col.key === "conciliacion_estado") return (
                      <td key={col.key} className="px-3 py-3">
                        <span className={`px-2 py-1 rounded-lg text-xs font-semibold ${c.conciliacion_estado === "CONCILIADO" ? "bg-green-100 text-green-700" : c.conciliacion_estado === "RECONSTRUIDO" ? "bg-blue-100 text-blue-700" : "bg-amber-100 text-amber-800"}`}>
                          {c.conciliacion_estado || "Sin conciliar"}
                        </span>
                      </td>
                    );
                    if (col.key === "notas") return (
                      <td key={col.key} className="px-3 py-3 text-slate-400 text-xs max-w-[160px] truncate">{c.notas}</td>
                    );
                    return <td key={col.key} className="px-3 py-3" />;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Dialog open={!!selected} onOpenChange={o => !o && setSelected(null)}>
        {selected && <CierreDetalle cierre={selected} consecutivo={consecutivoMap[selected.id]} canEditReal={canEditReal} onEditReal={openEditReal} />}
      </Dialog>
      <Dialog open={!!editingReal} onOpenChange={o => !o && !savingReal && setEditingReal(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-teal-700">Corregir efectivo real</DialogTitle>
          </DialogHeader>
          {editingReal && (
            <div className="space-y-3">
              <div className="rounded-lg bg-slate-50 p-3 text-sm space-y-1">
                <p><span className="text-slate-500">Efectivo real registrado:</span> <strong>{fmt(editingReal.efectivo_real)}</strong></p>
                <p><span className="text-slate-500">Efectivo esperado (solo lectura):</span> <strong>{fmt(editingReal.efectivo_esperado)}</strong></p>
              </div>
              <label className="block text-sm font-medium text-slate-700">Nuevo efectivo real (COP)</label>
              <Input type="number" min="0" step="1" value={nuevoEfectivoReal} onChange={e => setNuevoEfectivoReal(e.target.value)} />
              <label className="block text-sm font-medium text-slate-700">Motivo obligatorio de la corrección</label>
              <textarea value={motivoEdicionReal} onChange={e => setMotivoEdicionReal(e.target.value)} maxLength={500} rows={3} placeholder="Describe por qué se corrige el valor digitado..." className="w-full rounded-lg border border-slate-200 p-3 text-sm" />
              {errorEdicionReal && <p className="text-sm text-red-600">{errorEdicionReal}</p>}
              <p className="text-xs text-slate-400">La corrección queda auditada. El efectivo esperado y los movimientos de caja no se modifican.</p>
              <div className="flex justify-end gap-2">
                <Button variant="outline" disabled={savingReal} onClick={() => setEditingReal(null)}>Cancelar</Button>
                <Button disabled={savingReal} onClick={saveEditReal} className="bg-teal-600 hover:bg-teal-700 text-white">{savingReal ? "Guardando..." : "Guardar corrección"}</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}