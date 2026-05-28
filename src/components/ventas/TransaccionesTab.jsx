import { useState, useRef, useEffect, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { fmtMonto, fmtFechaHora } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";
import { base44 } from "@/api/base44Client";
import {
  Search, Download, ChevronDown, FileText,
  ArrowUp, ArrowDown, ArrowUpDown,
  Filter, X, GripVertical, Settings2
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import FacturaDetalle from "./FacturaDetalleDialog";

// ── Definición de columnas ────────────────────────────────────────────────────
const ALL_COLUMNS = [
  { key: "factura_numero_display", label: "Factura" },
  { key: "cliente_nombre",         label: "Cliente" },
  { key: "metodo",                 label: "Método" },
  { key: "monto",                  label: "Monto" },
  { key: "referencia",             label: "Referencia" },
  { key: "fecha",                  label: "Fecha" },
  { key: "creado_por",             label: "Creado por" },
];

// ── Helpers fecha ─────────────────────────────────────────────────────────────
// Extrae YYYY-MM-DD de un campo que puede ser "YYYY-MM-DD HH:MM" o ISO
function extractDate(val) {
  if (!val) return "";
  return String(val).slice(0, 10); // toma los primeros 10 chars → YYYY-MM-DD
}

// Convierte "YYYY-MM" → "Mayo 2026" para mostrar en cabecera de grupo
const MESES = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
function labelMesAnio(ym) {
  const [y, m] = ym.split("-");
  return `${MESES[parseInt(m, 10) - 1]} ${y}`;
}

// ── Componente: filtro de columna (dropdown estilo Excel) ─────────────────────
function ColFilter({ colKey, label, rows, value, onChange }) {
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

  // Para columna fecha: extraer solo la fecha (sin hora) y agrupar por año-mes
  const dateGroups = (() => {
    if (!isDateCol) return null;
    // Unique dates (solo YYYY-MM-DD), ordenadas de más reciente a más antigua
    const uniqueDates = [...new Set(
      rows.map(r => extractDate(r[colKey] || r.created_date))
    )].filter(Boolean).sort((a, b) => b.localeCompare(a));

    // Agrupar por YYYY-MM
    const groups = {};
    uniqueDates.forEach(d => {
      const ym = d.slice(0, 7);
      if (!groups[ym]) groups[ym] = [];
      groups[ym].push(d);
    });
    // Ordenar grupos: más reciente primero
    return Object.entries(groups).sort((a, b) => b[0].localeCompare(a[0]));
  })();

  // Para columnas normales: valores únicos ordenados
  const uniqueNormal = isDateCol ? [] : [...new Set(rows.map(r => String(r[colKey] ?? "")))]
    .sort()
    .filter(v => !search || v.toLowerCase().includes(search.toLowerCase()));

  const active = value !== "";

  const toggleGroup = (ym) => setExpandedGroups(p => ({ ...p, [ym]: !p[ym] }));

  // Al seleccionar un día concreto en fecha, filtramos por YYYY-MM-DD
  const handleDateSelect = (dateStr) => { onChange(dateStr); setOpen(false); };
  // Al seleccionar un mes completo, filtramos por YYYY-MM
  const handleMonthSelect = (ym) => { onChange(ym); setOpen(false); };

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
          {/* Buscador */}
          <div className="px-3 pb-1 pt-2 sticky top-0 bg-white border-b border-slate-100">
            <Input
              autoFocus
              placeholder="Buscar..."
              className="h-7 text-xs rounded-lg"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          {/* Quitar filtro */}
          <button
            onClick={() => { onChange(""); setSearch(""); setOpen(false); }}
            className="w-full text-left px-3 py-1.5 text-xs text-slate-500 hover:bg-slate-50 flex items-center gap-1"
          >
            <X className="w-3 h-3" /> Quitar filtro
          </button>

          {/* Columna Fecha: árbol año → mes → día */}
          {isDateCol && dateGroups && dateGroups
            .filter(([ym]) => !search || ym.includes(search) || labelMesAnio(ym).toLowerCase().includes(search.toLowerCase()))
            .map(([ym, days]) => {
              const isExpanded = expandedGroups[ym] !== false; // expandido por defecto
              const isMonthActive = value === ym;
              return (
                <div key={ym}>
                  {/* Cabecera de mes */}
                  <div className="flex items-center gap-1 px-2 py-1 sticky top-[44px] bg-slate-50 border-y border-slate-100">
                    <button
                      onClick={() => toggleGroup(ym)}
                      className="flex items-center gap-1 flex-1 text-xs font-semibold text-slate-600 hover:text-slate-800"
                    >
                      <ChevronDown className={`w-3 h-3 transition-transform ${isExpanded ? "" : "-rotate-90"}`} />
                      {labelMesAnio(ym)}
                      <span className="ml-auto text-slate-400 font-normal">({days.length})</span>
                    </button>
                    <button
                      onClick={() => handleMonthSelect(ym)}
                      className={`text-xs px-1.5 py-0.5 rounded hover:bg-teal-100 ${isMonthActive ? "bg-teal-100 text-teal-700 font-semibold" : "text-slate-500"}`}
                      title="Seleccionar mes completo"
                    >
                      Todo
                    </button>
                  </div>
                  {/* Días del mes */}
                  {isExpanded && days
                    .filter(d => !search || d.includes(search))
                    .map(d => (
                      <button
                        key={d}
                        onClick={() => handleDateSelect(d)}
                        className={`w-full text-left pl-7 pr-3 py-1.5 text-xs hover:bg-teal-50 ${value === d ? "text-teal-700 font-semibold bg-teal-50" : "text-slate-700"}`}
                      >
                        {d}
                      </button>
                    ))
                  }
                </div>
              );
            })
          }

          {/* Columnas normales */}
          {!isDateCol && uniqueNormal.map(v => (
            <button
              key={v}
              onClick={() => { onChange(v); setOpen(false); }}
              className={`w-full text-left px-3 py-1.5 text-xs hover:bg-teal-50 ${value === v ? "text-teal-700 font-semibold bg-teal-50" : "text-slate-700"}`}
            >
              {v || "(vacío)"}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Componente: cabecera de columna con sort + filter ─────────────────────────
function ColHeader({ col, sort, onSort, rows, filter, onFilter, onDragStart, onDragOver, onDrop }) {
  const isActive = sort.key === col.key;
  return (
    <th
      draggable
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase select-none cursor-grab active:cursor-grabbing"
    >
      <div className="flex items-center gap-1">
        <GripVertical className="w-3 h-3 text-slate-300 shrink-0" />
        <button
          onClick={() => onSort(col.key)}
          className="flex items-center gap-1 hover:text-slate-800 transition-colors"
        >
          {col.label}
          {isActive ? (
            sort.dir === "asc" ? <ArrowUp className="w-3 h-3 text-teal-600" /> : <ArrowDown className="w-3 h-3 text-teal-600" />
          ) : (
            <ArrowUpDown className="w-3 h-3 text-slate-300" />
          )}
        </button>
        <ColFilter colKey={col.key} label={col.label} rows={rows} value={filter} onChange={onFilter} />
      </div>
    </th>
  );
}

// ── Componente principal ──────────────────────────────────────────────────────
export default function TransaccionesTab() {
  const { config: regionalConfig } = useRegional();
  const fmt = (n) => fmtMonto(n, regionalConfig);

  const [search, setSearch]             = useState("");
  const [selectedFactura, setSelectedFactura] = useState(null);
  const [showExportMenu, setShowExportMenu]   = useState(false);
  const [showColPicker, setShowColPicker]     = useState(false);
  const [sort, setSort]                 = useState({ key: "fecha", dir: "desc" });
  const [colFilters, setColFilters]     = useState({});           // { colKey: "valor" }
  const [colOrder, setColOrder]         = useState(ALL_COLUMNS.map(c => c.key));
  const [visibleCols, setVisibleCols]   = useState(new Set(ALL_COLUMNS.map(c => c.key)));
  const dragCol = useRef(null);
  const colPickerRef = useRef();

  useEffect(() => {
    const handler = (e) => { if (colPickerRef.current && !colPickerRef.current.contains(e.target)) setShowColPicker(false); };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const { data: trans = [] }       = useQuery({ queryKey: ["transacciones"], queryFn: () => base44.entities.TransaccionPago.list("-created_date") });
  const { data: facturas = [] }    = useQuery({ queryKey: ["facturas_todas"], queryFn: () => base44.entities.Factura.list("-created_date") });
  const { data: devoluciones = [] }= useQuery({ queryKey: ["devoluciones_venta"], queryFn: () => base44.entities.DevolucionVenta.list("-created_date") });

  const devRows = devoluciones
    .filter(d => d.estado === "Confirmado" && d.monto_reembolso > 0)
    .map(d => ({
      id: "dev-" + d.id, factura_id: d.factura_id, factura_numero: d.factura_numero,
      cliente_nombre: d.cliente_nombre, metodo: d.metodo_reembolso_nombre || "Reembolso",
      monto: -(d.monto_reembolso || 0), referencia: d.numero, fecha: d.fecha,
      created_date: d.created_date, creado_por: d.created_by, esDev: true,
    }));

  const facturaMap = Object.fromEntries(facturas.map(f => [f.id, f]));

  const todasLasFilas = [
    ...trans.map(t => ({ ...t, esDev: false, factura_numero_display: t.factura_numero || facturaMap[t.factura_id]?.numero || t.orden_numero || "—" })),
    ...devRows.map(d => ({ ...d, factura_numero_display: d.factura_numero || facturaMap[d.factura_id]?.numero || "—" })),
  ].map(r => ({ ...r, creado_por: r.creado_por || r.created_by || "—" }));

  const total = trans.reduce((s, t) => s + (t.monto || 0), 0);

  // ── Aplicar filtro global + filtros por columna ───────────────────────────
  const filtradas = todasLasFilas.filter(t => {
    const globalMatch = !search || [t.factura_numero_display, t.cliente_nombre, t.metodo]
      .some(v => (v || "").toLowerCase().includes(search.toLowerCase()));
    const colMatch = Object.entries(colFilters).every(([k, v]) => {
      if (!v) return true;
      if (k === "fecha") {
        // Comparar contra la fecha sin hora del campo fecha o created_date
        const dateStr = extractDate(t.fecha || t.created_date);
        return dateStr.startsWith(v); // funciona para día exacto (YYYY-MM-DD) o mes (YYYY-MM)
      }
      return String(t[k] ?? "").toLowerCase().includes(v.toLowerCase());
    });
    return globalMatch && colMatch;
  });

  // ── Ordenar ───────────────────────────────────────────────────────────────
  const sorted = [...filtradas].sort((a, b) => {
    const va = a[sort.key] ?? "";
    const vb = b[sort.key] ?? "";
    const cmp = typeof va === "number"
      ? va - vb
      : String(va).localeCompare(String(vb));
    return sort.dir === "asc" ? cmp : -cmp;
  });

  const handleSort = (key) => {
    setSort(s => s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" });
  };

  const setColFilter = useCallback((key, val) => {
    setColFilters(prev => ({ ...prev, [key]: val }));
  }, []);

  // ── Drag-and-drop columnas ────────────────────────────────────────────────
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

  // Columnas en el orden actual y visibles
  const activeCols = colOrder
    .map(k => ALL_COLUMNS.find(c => c.key === k))
    .filter(c => c && visibleCols.has(c.key));

  // ── Export ────────────────────────────────────────────────────────────────
  const exportCSV = () => {
    const headers = activeCols.map(c => c.label);
    const rows = [headers, ...sorted.map(t => activeCols.map(c => t[c.key] ?? ""))];
    const csv = rows.map(r => r.join(",")).join("\n");
    const a = document.createElement("a"); a.href = "data:text/csv;charset=utf-8," + encodeURIComponent(csv); a.download = "transacciones.csv"; a.click();
  };
  const exportXLS = () => {
    const headers = activeCols.map(c => c.label);
    const dataRows = sorted.map(t => activeCols.map(c => t[c.key] ?? ""));
    const tableRows = [headers, ...dataRows].map(r => `<tr>${r.map(v => `<td>${v}</td>`).join("")}</tr>`).join("");
    const html = `<html><head><meta charset="utf-8"></head><body><table>${tableRows}</table></body></html>`;
    const blob = new Blob([html], { type: "application/vnd.ms-excel;charset=utf-8;" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "transacciones.xls"; a.click();
  };

  const activeFiltersCount = Object.values(colFilters).filter(Boolean).length;

  return (
    <div className="p-6 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-800">💳 Transacciones de Pago</h2>
          <p className="text-sm text-slate-500 mt-0.5">Total: <strong className="text-teal-700">{fmt(total)}</strong></p>
        </div>
        <div className="flex items-center gap-2">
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
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => setVisibleCols(prev => {
                          const next = new Set(prev);
                          checked ? next.delete(k) : next.add(k);
                          return next;
                        })}
                        className="accent-teal-500"
                      />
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

      {/* Búsqueda global */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por factura, cliente, método..." className="pl-9 rounded-xl" />
      </div>

      {/* Tabla */}
      <div className="bg-white rounded-2xl border border-slate-100 overflow-x-auto">
        <table className="w-full text-sm min-w-[700px]">
          <thead className="bg-slate-50 border-b border-slate-100 sticky top-0 z-10">
            <tr>
              {activeCols.map(col => (
                <ColHeader
                  key={col.key}
                  col={col}
                  sort={sort}
                  onSort={handleSort}
                  rows={todasLasFilas}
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
              <tr><td colSpan={activeCols.length} className="text-center py-10 text-slate-400">No hay transacciones</td></tr>
            )}
            {sorted.map(t => (
              <tr key={t.id} className={t.esDev ? "bg-red-50 hover:bg-red-100" : "hover:bg-slate-50"}>
                {activeCols.map(col => {
                  if (col.key === "factura_numero_display") return (
                    <td key={col.key} className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {t.esDev && <span className="text-xs bg-red-100 text-red-700 font-semibold px-1.5 py-0.5 rounded">DEV</span>}
                        {t.factura_id ? (
                          <button onClick={() => { const f = facturaMap[t.factura_id]; if (f) setSelectedFactura(f); }}
                            className={`font-mono font-semibold hover:underline text-left ${t.esDev ? "text-red-700" : "text-teal-700"}`}>
                            {t.factura_numero_display}
                          </button>
                        ) : (
                          <span className={`font-mono font-semibold ${t.esDev ? "text-red-700" : "text-teal-700"}`}>{t.factura_numero_display}</span>
                        )}
                      </div>
                    </td>
                  );
                  if (col.key === "monto") return (
                    <td key={col.key} className={`px-4 py-3 font-bold ${t.esDev ? "text-red-600" : "text-teal-700"}`}>{fmt(t.monto)}</td>
                  );
                  if (col.key === "fecha") return (
                    <td key={col.key} className="px-4 py-3 text-slate-500">{fmtFechaHora(t.fecha || t.created_date, regionalConfig)}</td>
                  );
                  return (
                    <td key={col.key} className="px-4 py-3 text-slate-700">{t[col.key] || "—"}</td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={!!selectedFactura} onOpenChange={o => !o && setSelectedFactura(null)}>
        {selectedFactura && <FacturaDetalle factura={selectedFactura} onClose={() => setSelectedFactura(null)} />}
      </Dialog>
    </div>
  );
}