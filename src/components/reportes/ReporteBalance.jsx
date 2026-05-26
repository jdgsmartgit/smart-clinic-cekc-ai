import { useState, useRef, useEffect, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useRegional } from "@/lib/RegionalContext";
import { fmtMonto } from "@/utils/formatDate";
import {
  Search, Download, ChevronDown, FileText,
  ArrowUp, ArrowDown, ArrowUpDown,
  Filter, X, GripVertical, Settings2, Loader2, AlertTriangle
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

// ── Columnas de la tabla ──────────────────────────────────────────────────────
const ALL_COLUMNS = [
  { key: "fecha",           label: "Fecha" },
  { key: "daviplata",       label: "Daviplata" },
  { key: "transferencia",   label: "Transferencia" },
  { key: "sistecredito",    label: "Sistecredito" },
  { key: "efectivo",        label: "Efectivo" },
  { key: "en_caja",         label: "Caja" },
  { key: "caja_calculado",  label: "Caja Calculado" },
  { key: "diferencia",      label: "Diferencia" },
  { key: "total_ingresos",  label: "Total Ingresos" },
  { key: "gastos",          label: "Gastos" },
  { key: "balance_diario",  label: "Balance Diario" },
];

// ── Helpers ───────────────────────────────────────────────────────────────────
/**
 * Convierte un valor de fecha/timestamp a una cadena YYYY-MM-DD
 * usando la zona horaria regional (no UTC ni del servidor).
 */
function toLocalDateStr(val, timezone) {
  if (!val) return "";
  const s = String(val);
  // Si ya es fecha plana YYYY-MM-DD, úsala tal cual
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  // Si tiene hora/timestamp, convertir a la zona horaria local
  const date = new Date(s);
  if (isNaN(date.getTime())) return s.slice(0, 10);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone || "America/Bogota",
    year: "numeric", month: "2-digit", day: "2-digit"
  }).format(date);
}

const MESES = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
function labelMesAnio(ym) {
  const [y, m] = ym.split("-");
  return `${MESES[parseInt(m, 10) - 1]} ${y}`;
}
function fmtDateDisplay(dateStr) {
  if (!dateStr) return "—";
  const [y, m, d] = dateStr.split("-");
  return `${d}-${m}-${y}`;
}

// ── ColFilter ─────────────────────────────────────────────────────────────────
function ColFilter({ colKey, rows, label, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [expandedGroups, setExpandedGroups] = useState({});
  const ref = useRef();
  const isDateCol = colKey === "fecha";

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const dateGroups = (() => {
    if (!isDateCol) return null;
    const uniqueDates = [...new Set(rows.map(r => r.fecha))].filter(Boolean).sort((a, b) => b.localeCompare(a));
    const groups = {};
    uniqueDates.forEach(d => {
      const ym = d.slice(0, 7);
      if (!groups[ym]) groups[ym] = [];
      groups[ym].push(d);
    });
    return Object.entries(groups).sort((a, b) => b[0].localeCompare(a[0]));
  })();

  const uniqueNormal = isDateCol ? [] : [...new Set(rows.map(r => String(r[colKey] ?? "")))].sort()
    .filter(v => !search || v.toLowerCase().includes(search.toLowerCase()));

  const active = value !== "";
  const toggleGroup = (ym) => setExpandedGroups(p => ({ ...p, [ym]: !p[ym] }));

  return (
    <div ref={ref} className="relative inline-block">
      <button
        onClick={() => setOpen(p => !p)}
        className={`ml-1 p-0.5 rounded transition-colors ${active ? "text-teal-600" : "text-slate-400 hover:text-slate-600"}`}
        title={`Filtrar ${label}`}
      >
        <Filter className="w-3 h-3" />
      </button>
      {open && (
        <div className="absolute left-0 top-6 z-50 bg-white border border-slate-200 rounded-xl shadow-xl min-w-[220px] max-h-72 overflow-y-auto py-1">
          <div className="px-3 pb-1 pt-2 sticky top-0 bg-white border-b border-slate-100">
            <Input autoFocus placeholder="Buscar..." className="h-7 text-xs rounded-lg" value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <button onClick={() => { onChange(""); setSearch(""); setOpen(false); }} className="w-full text-left px-3 py-1.5 text-xs text-slate-500 hover:bg-slate-50 flex items-center gap-1">
            <X className="w-3 h-3" /> Quitar filtro
          </button>

          {isDateCol && dateGroups && dateGroups
            .filter(([ym]) => !search || labelMesAnio(ym).toLowerCase().includes(search.toLowerCase()))
            .map(([ym, days]) => {
              const isExpanded = expandedGroups[ym] !== false;
              const isMonthActive = value === ym;
              return (
                <div key={ym}>
                  <div className="flex items-center gap-1 px-2 py-1 sticky top-[44px] bg-slate-50 border-y border-slate-100">
                    <button onClick={() => toggleGroup(ym)} className="flex items-center gap-1 flex-1 text-xs font-semibold text-slate-600 hover:text-slate-800">
                      <ChevronDown className={`w-3 h-3 transition-transform ${isExpanded ? "" : "-rotate-90"}`} />
                      {labelMesAnio(ym)}
                      <span className="ml-auto text-slate-400 font-normal">({days.length})</span>
                    </button>
                    <button onClick={() => { onChange(ym); setOpen(false); }} className={`text-xs px-1.5 py-0.5 rounded hover:bg-teal-100 ${isMonthActive ? "bg-teal-100 text-teal-700 font-semibold" : "text-slate-500"}`} title="Seleccionar mes completo">Todo</button>
                  </div>
                  {isExpanded && days.filter(d => !search || d.includes(search)).map(d => (
                    <button key={d} onClick={() => { onChange(d); setOpen(false); }} className={`w-full text-left pl-7 pr-3 py-1.5 text-xs hover:bg-teal-50 ${value === d ? "text-teal-700 font-semibold bg-teal-50" : "text-slate-700"}`}>
                      {fmtDateDisplay(d)}
                    </button>
                  ))}
                </div>
              );
            })
          }

          {!isDateCol && uniqueNormal.map(v => (
            <button key={v} onClick={() => { onChange(v); setOpen(false); }} className={`w-full text-left px-3 py-1.5 text-xs hover:bg-teal-50 ${value === v ? "text-teal-700 font-semibold bg-teal-50" : "text-slate-700"}`}>
              {v || "(vacío)"}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── ColHeader ─────────────────────────────────────────────────────────────────
function ColHeader({ col, sort, onSort, rows, filter, onFilter, onDragStart, onDragOver, onDrop }) {
  const isActive = sort.key === col.key;
  return (
    <th draggable onDragStart={onDragStart} onDragOver={onDragOver} onDrop={onDrop}
      className="px-3 py-3 text-left text-xs font-semibold text-slate-500 uppercase select-none cursor-grab active:cursor-grabbing whitespace-nowrap">
      <div className="flex items-center gap-1">
        <GripVertical className="w-3 h-3 text-slate-300 shrink-0" />
        <button onClick={() => onSort(col.key)} className="flex items-center gap-1 hover:text-slate-800 transition-colors">
          {col.label}
          {isActive ? (sort.dir === "asc" ? <ArrowUp className="w-3 h-3 text-teal-600" /> : <ArrowDown className="w-3 h-3 text-teal-600" />) : <ArrowUpDown className="w-3 h-3 text-slate-300" />}
        </button>
        <ColFilter colKey={col.key} label={col.label} rows={rows} value={filter} onChange={onFilter} />
      </div>
    </th>
  );
}

// ── Componente principal ──────────────────────────────────────────────────────
export default function ReporteBalance() {
  const { config: regionalConfig } = useRegional();
  const fmt = (n) => fmtMonto(n ?? 0, regionalConfig);

  const [search, setSearch]           = useState("");
  const [sort, setSort]               = useState({ key: "fecha", dir: "desc" });
  const [colFilters, setColFilters]   = useState({});
  const [colOrder, setColOrder]       = useState(ALL_COLUMNS.map(c => c.key));
  const [visibleCols, setVisibleCols] = useState(new Set(ALL_COLUMNS.map(c => c.key)));
  const [showColPicker, setShowColPicker] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const dragCol = useRef(null);
  const colPickerRef = useRef();

  useEffect(() => {
    const handler = (e) => { if (colPickerRef.current && !colPickerRef.current.contains(e.target)) setShowColPicker(false); };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const timezone = regionalConfig?.zona_horaria || "America/Bogota";

  const { data: trans = [], isLoading: loadingT }   = useQuery({ queryKey: ["transacciones"], queryFn: () => base44.entities.TransaccionPago.list("-created_date") });
  const { data: gastos = [], isLoading: loadingG }  = useQuery({ queryKey: ["gastos"], queryFn: () => base44.entities.Gasto.list("-created_date") });
  const { data: cierres = [], isLoading: loadingC } = useQuery({ queryKey: ["cierres_caja"], queryFn: () => base44.entities.CierreCaja.list("-created_date") });

  const isLoading = loadingT || loadingG || loadingC;

  // ── Construir filas diarias (con zona horaria regional) ─────────────────
  const rows = (() => {
    if (isLoading) return [];

    // Agrupamos transacciones por fecha usando zona horaria regional
    const txByDate = {};
    trans.forEach(t => {
      const d = toLocalDateStr(t.fecha || t.created_date, timezone);
      if (!d) return;
      if (!txByDate[d]) txByDate[d] = [];
      txByDate[d].push(t);
    });

    // Agrupamos gastos por fecha usando zona horaria regional
    const gastosByDate = {};
    gastos.filter(g => g.estado !== "Anulado").forEach(g => {
      const d = toLocalDateStr(g.fecha || g.created_date, timezone);
      if (!d) return;
      if (!gastosByDate[d]) gastosByDate[d] = [];
      gastosByDate[d].push(g);
    });

    // Mapa de cierres por fecha usando zona horaria regional
    const cierreByDate = {};
    cierres.forEach(c => {
      const d = toLocalDateStr(c.fecha || c.created_date, timezone);
      if (d) cierreByDate[d] = c;
    });

    // Unión de todas las fechas con actividad
    const allDates = [...new Set([...Object.keys(txByDate), ...Object.keys(gastosByDate)])].sort((a, b) => b.localeCompare(a));

    // Calcular en orden ascendente para acumular el saldo de caja
    const datesAsc = [...allDates].sort();

    // saldoCajaAnterior: efectivo acumulado al cierre del día previo (caja_calculado del día anterior)
    let saldoCajaAnterior = 0;

    const rowMap = {};
    datesAsc.forEach(d => {
      const dayTx = txByDate[d] || [];
      const dayGastos = gastosByDate[d] || [];

      const daviplata     = dayTx.filter(t => /daviplata/i.test(t.metodo)).reduce((s, t) => s + (Number(t.monto) || 0), 0);
      const transferencia = dayTx.filter(t => /transfer/i.test(t.metodo)).reduce((s, t) => s + (Number(t.monto) || 0), 0);
      const sistecredito  = dayTx.filter(t => /siste/i.test(t.metodo)).reduce((s, t) => s + (Number(t.monto) || 0), 0);
      const efectivo      = dayTx.filter(t => /efectivo/i.test(t.metodo)).reduce((s, t) => s + (Number(t.monto) || 0), 0);
      const total_ingresos = dayTx.reduce((s, t) => s + (Number(t.monto) || 0), 0);
      const gastosDia     = dayGastos.reduce((s, g) => s + (Number(g.valor) || 0), 0);
      const balance_diario = total_ingresos - gastosDia;

      // Caja calculado = efectivo del día anterior + efectivo cobrado hoy - gastos en efectivo hoy
      const gastosEfectivoDia = dayGastos.filter(g => /efectivo/i.test(g.metodo_pago)).reduce((s, g) => s + (Number(g.valor) || 0), 0);
      const caja_calculado = saldoCajaAnterior + efectivo - gastosEfectivoDia;

      // Caja (en_caja): lo que el usuario digitó en el cierre de ese día
      const cierre = cierreByDate[d];
      const en_caja = cierre ? Number(cierre.efectivo_real) : null;

      // Diferencia = Caja Calculado - Caja (lo que debería haber vs lo que hay)
      const diferencia = en_caja !== null ? caja_calculado - en_caja : null;

      rowMap[d] = { fecha: d, daviplata, transferencia, sistecredito, efectivo, en_caja, caja_calculado, diferencia, total_ingresos, gastos: gastosDia, balance_diario };

      // El saldo para el día siguiente es el caja_calculado de hoy
      saldoCajaAnterior = caja_calculado;
    });

    return Object.values(rowMap).sort((a, b) => b.fecha.localeCompare(a.fecha));
  })();

  // ── Filtros y búsqueda ────────────────────────────────────────────────────
  const filtered = rows.filter(r => {
    const globalMatch = !search || r.fecha.includes(search);
    const colMatch = Object.entries(colFilters).every(([k, v]) => {
      if (!v) return true;
      if (k === "fecha") return r.fecha.startsWith(v);
      return String(r[k] ?? "").toLowerCase().includes(v.toLowerCase());
    });
    return globalMatch && colMatch;
  });

  const sorted = [...filtered].sort((a, b) => {
    const va = a[sort.key] ?? "";
    const vb = b[sort.key] ?? "";
    const cmp = typeof va === "number" ? va - vb : String(va).localeCompare(String(vb));
    return sort.dir === "asc" ? cmp : -cmp;
  });

  const handleSort = (key) => setSort(s => s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" });
  const setColFilter = useCallback((key, val) => setColFilters(prev => ({ ...prev, [key]: val })), []);

  // ── Drag & drop columnas ──────────────────────────────────────────────────
  const handleDragStart = (key) => { dragCol.current = key; };
  const handleDragOver  = (e)   => e.preventDefault();
  const handleDrop      = (key) => {
    if (!dragCol.current || dragCol.current === key) return;
    setColOrder(prev => {
      const next = [...prev];
      const from = next.indexOf(dragCol.current);
      const to   = next.indexOf(key);
      next.splice(from, 1);
      next.splice(to, 0, dragCol.current);
      return next;
    });
    dragCol.current = null;
  };

  const activeCols = colOrder.map(k => ALL_COLUMNS.find(c => c.key === k)).filter(c => c && visibleCols.has(c.key));

  // ── Export ────────────────────────────────────────────────────────────────
  const exportCSV = () => {
    const headers = activeCols.map(c => c.label);
    const dataRows = sorted.map(r => activeCols.map(c => r[c.key] ?? ""));
    const csv = [headers, ...dataRows].map(r => r.join(",")).join("\n");
    const a = document.createElement("a"); a.href = "data:text/csv;charset=utf-8," + encodeURIComponent(csv); a.download = "balance_diario.csv"; a.click();
  };
  const exportXLS = () => {
    const headers = activeCols.map(c => c.label);
    const dataRows = sorted.map(r => activeCols.map(c => r[c.key] ?? ""));
    const tableRows = [headers, ...dataRows].map(r => `<tr>${r.map(v => `<td>${v}</td>`).join("")}</tr>`).join("");
    const html = `<html><head><meta charset="utf-8"></head><body><table>${tableRows}</table></body></html>`;
    const blob = new Blob([html], { type: "application/vnd.ms-excel;charset=utf-8;" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "balance_diario.xls"; a.click();
  };

  const activeFiltersCount = Object.values(colFilters).filter(Boolean).length;

  // ── Renderizado de celda ──────────────────────────────────────────────────
  const renderCell = (col, r) => {
    if (col.key === "fecha") {
      const tieneDiferencia = r.diferencia !== null && r.diferencia !== 0;
      return (
        <td key={col.key} className="px-3 py-3 font-medium text-slate-700 whitespace-nowrap">
          <div className="flex items-center gap-2">
            {fmtDateDisplay(r.fecha)}
            {tieneDiferencia && (
              <span title={`Diferencia en caja: ${r.diferencia > 0 ? '+' : ''}${fmt(r.diferencia)}`}>
                <AlertTriangle className={`w-3.5 h-3.5 shrink-0 ${r.diferencia > 0 ? 'text-blue-500' : 'text-red-500'}`} />
              </span>
            )}
          </div>
        </td>
      );
    }
    if (col.key === "diferencia") {
      const val = r.diferencia;
      if (val === null) return <td key={col.key} className="px-3 py-3 text-slate-400 text-right">—</td>;
      if (val === 0) return <td key={col.key} className="px-3 py-3 font-semibold text-right text-green-600">✓ {fmt(val)}</td>;
      return (
        <td key={col.key} className={`px-3 py-3 font-semibold text-right ${val > 0 ? 'text-blue-600' : 'text-red-600'}`}>
          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs ${val > 0 ? 'bg-blue-50' : 'bg-red-50'}`}>
            <AlertTriangle className="w-3 h-3" />
            {val > 0 ? "+" : ""}{fmt(val)}
          </span>
        </td>
      );
    }
    if (col.key === "en_caja") {
      const val = r.en_caja;
      return <td key={col.key} className="px-3 py-3 text-right text-slate-700">{val !== null ? fmt(val) : <span className="text-slate-300">—</span>}</td>;
    }
    if (col.key === "balance_diario") {
      return <td key={col.key} className={`px-3 py-3 font-bold text-right ${r.balance_diario >= 0 ? "text-teal-700" : "text-red-600"}`}>{fmt(r.balance_diario)}</td>;
    }
    if (col.key === "gastos") return <td key={col.key} className="px-3 py-3 text-right text-red-600 font-medium">{fmt(r.gastos)}</td>;
    if (col.key === "total_ingresos") return <td key={col.key} className="px-3 py-3 text-right text-teal-700 font-semibold">{fmt(r.total_ingresos)}</td>;
    // Montos numéricos
    const numCols = ["daviplata","transferencia","sistecredito","efectivo","caja_calculado"];
    if (numCols.includes(col.key)) return <td key={col.key} className="px-3 py-3 text-right text-slate-700">{fmt(r[col.key])}</td>;
    return <td key={col.key} className="px-3 py-3 text-slate-700">{r[col.key] ?? "—"}</td>;
  };

  if (isLoading) return <div className="flex justify-center items-center min-h-[300px]"><Loader2 className="w-8 h-8 animate-spin text-teal-500" /></div>;

  return (
    <div className="p-6 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-800">📊 Balance Diario</h2>
          <p className="text-sm text-slate-500 mt-0.5">{sorted.length} día{sorted.length !== 1 ? "s" : ""} con actividad</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {/* Column picker */}
          <div ref={colPickerRef} className="relative">
            <Button variant="outline" size="sm" onClick={() => setShowColPicker(p => !p)} className="rounded-xl gap-2">
              <Settings2 className="w-4 h-4" /> Columnas
            </Button>
            {showColPicker && (
              <div className="absolute right-0 top-9 z-50 bg-white border border-slate-200 rounded-xl shadow-xl p-3 min-w-[200px] space-y-1">
                <p className="text-xs font-semibold text-slate-500 uppercase mb-2">Columnas visibles</p>
                {colOrder.map(k => {
                  const col = ALL_COLUMNS.find(c => c.key === k);
                  if (!col) return null;
                  const checked = visibleCols.has(k);
                  return (
                    <label key={k} className="flex items-center gap-2 cursor-pointer text-sm text-slate-700 hover:text-slate-900 py-0.5">
                      <input type="checkbox" checked={checked} onChange={() => setVisibleCols(prev => { const next = new Set(prev); checked ? next.delete(k) : next.add(k); return next; })} className="accent-teal-500" />
                      {col.label}
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Limpiar filtros */}
          {activeFiltersCount > 0 && (
            <Button variant="outline" size="sm" onClick={() => setColFilters({})} className="rounded-xl gap-1 text-red-600 border-red-200 hover:bg-red-50">
              <X className="w-3.5 h-3.5" /> Limpiar filtros ({activeFiltersCount})
            </Button>
          )}

          {/* Export */}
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

      {/* Búsqueda */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por fecha (YYYY-MM-DD)..." className="pl-9 rounded-xl" />
      </div>

      {/* Tabla */}
      <div className="bg-white rounded-2xl border border-slate-100 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-100">
            <tr>
              {activeCols.map(col => (
                <ColHeader
                  key={col.key}
                  col={col}
                  sort={sort}
                  onSort={handleSort}
                  rows={rows}
                  filter={colFilters[col.key] || ""}
                  onFilter={(v) => setColFilter(col.key, v)}
                  onDragStart={() => handleDragStart(col.key)}
                  onDragOver={handleDragOver}
                  onDrop={() => handleDrop(col.key)}
                />
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {sorted.length === 0 && (
              <tr><td colSpan={activeCols.length} className="text-center py-10 text-slate-400">No hay datos de balance</td></tr>
            )}
            {sorted.map(r => (
              <tr key={r.fecha} className={`hover:bg-slate-50 ${r.diferencia !== null && r.diferencia !== 0 ? 'bg-red-50/30' : ''}`}>
                {activeCols.map(col => renderCell(col, r))}
              </tr>
            ))}
          </tbody>
          {sorted.length > 0 && (
            <tfoot className="border-t-2 border-slate-200 bg-slate-50">
              <tr>
                {activeCols.map(col => {
                  if (col.key === "fecha") return <td key={col.key} className="px-3 py-3 text-xs font-bold text-slate-600 uppercase">Totales</td>;
                  const numericKeys = ["daviplata","transferencia","sistecredito","efectivo","total_ingresos","gastos","balance_diario"];
                  if (numericKeys.includes(col.key)) {
                    const total = sorted.reduce((s, r) => s + (Number(r[col.key]) || 0), 0);
                    return <td key={col.key} className={`px-3 py-3 text-right text-xs font-bold ${col.key === "gastos" ? "text-red-600" : col.key === "balance_diario" ? (total >= 0 ? "text-teal-700" : "text-red-600") : "text-slate-700"}`}>{fmt(total)}</td>;
                  }
                  return <td key={col.key} className="px-3 py-3 text-right text-xs text-slate-400">—</td>;
                })}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}