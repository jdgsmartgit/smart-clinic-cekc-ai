import { useState, useMemo, useCallback, memo } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, Search, ChevronUp, ChevronDown, ChevronsUpDown, Filter, X, GripVertical } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { fmtMonto } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";
import { useTenant } from "@/lib/TenantContext";

const ALL_COLUMNS = [
  { key: "servicio",        label: "Servicio" },
  { key: "paciente",        label: "Paciente" },
  { key: "sesiones",        label: "Sesiones" },
  { key: "progreso",        label: "Progreso" },
  { key: "inasistencias",   label: "Inasistencias" },
  { key: "valor_servicio",  label: "Valor Servicio" },
  { key: "valor_venta",     label: "Valor Venta" },
  { key: "valor_abonado",   label: "Valor Abonado" },
  { key: "valor_saldo",     label: "Valor Saldo" },
  { key: "vendido_por",     label: "Vendido por" },
];

function SortIcon({ col, sortKey, sortDir }) {
  if (sortKey !== col) return <ChevronsUpDown className="w-3.5 h-3.5 text-slate-300 ml-1 inline" />;
  return sortDir === "asc"
    ? <ChevronUp className="w-3.5 h-3.5 text-teal-600 ml-1 inline" />
    : <ChevronDown className="w-3.5 h-3.5 text-teal-600 ml-1 inline" />;
}

function ColumnFilterPopover({ colKey, label, values, activeFilters, onFilterChange }) {
  const [colSearch, setColSearch] = useState("");
  const active = activeFilters[colKey] || [];
  const allSelected = active.length === 0;

  const filtered = useMemo(() => {
    if (!colSearch.trim()) return values;
    return values.filter(v => v.toLowerCase().includes(colSearch.toLowerCase()));
  }, [values, colSearch]);

  const toggle = (val) => {
    const cur = activeFilters[colKey] || [];
    if (cur.includes(val)) {
      onFilterChange(colKey, cur.filter(v => v !== val));
    } else {
      onFilterChange(colKey, [...cur, val]);
    }
  };

  const clearCol = () => { onFilterChange(colKey, []); setColSearch(""); };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button className={`ml-1 inline-flex items-center ${active.length > 0 ? "text-teal-600" : "text-slate-300 hover:text-slate-500"}`}>
          <Filter className="w-3 h-3" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-56 p-2 z-50" align="start">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-slate-600">{label}</span>
          {active.length > 0 && (
            <button onClick={clearCol} className="text-xs text-red-500 hover:underline flex items-center gap-0.5">
              <X className="w-3 h-3" /> Limpiar
            </button>
          )}
        </div>
        <div className="relative mb-2">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400" />
          <input
            value={colSearch}
            onChange={e => setColSearch(e.target.value)}
            placeholder="Buscar..."
            className="w-full pl-6 pr-2 py-1 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-teal-400"
          />
          {colSearch && (
            <button onClick={() => setColSearch("")} className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
              <X className="w-2.5 h-2.5" />
            </button>
          )}
        </div>
        <div className="max-h-44 overflow-y-auto space-y-0.5">
          {filtered.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-2">Sin resultados</p>
          ) : filtered.map(v => (
            <label key={v} className="flex items-center gap-2 px-1 py-0.5 rounded hover:bg-slate-50 cursor-pointer text-xs text-slate-700">
              <Checkbox
                checked={allSelected || active.includes(v)}
                onCheckedChange={() => toggle(v)}
                className="h-3.5 w-3.5"
              />
              <span className="truncate">{v || "(vacío)"}</span>
            </label>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export default function ReporteServicios() {
  const { config: regionalConfig } = useRegional();
  const { tenant } = useTenant();
  const tenantId = tenant?.id;
  const fmt = (n) => n == null ? "—" : fmtMonto(n, regionalConfig);
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState("paciente");
  const [sortDir, setSortDir] = useState("asc");
  const [columnFilters, setColumnFilters] = useState({});
  const [columnOrder, setColumnOrder] = useState(ALL_COLUMNS.map(c => c.key));
  const [dragging, setDragging] = useState(null);
  const [dragOver, setDragOver] = useState(null);

  const { data: plans = [], isLoading: loadingP } = useQuery({
    queryKey: ["treatment_plans_reporte"],
    queryFn: () => base44.entities.TreatmentPlan.list()
      .then((rows) => (rows || []).filter((t) => !t.is_invasive)),
  });
  const { data: patients = [], isLoading: loadingPat } = useQuery({
    queryKey: ["patients_reporte"],
    queryFn: () => base44.entities.Patient.list(),
  });
  const { data: citas = [], isLoading: loadingC } = useQuery({
    queryKey: ["citas_reporte"],
    queryFn: () => base44.entities.Cita.list(),
  });
  const { data: ordenes = [], isLoading: loadingO } = useQuery({
    queryKey: ["ordenes_reporte"],
    queryFn: () => base44.entities.OrdenVenta.list(),
  });
  const { data: facturas = [], isLoading: loadingF } = useQuery({
    queryKey: ["facturas_reporte"],
    queryFn: () => base44.entities.Factura.list(),
  });
  const { data: lineas = [], isLoading: loadingL } = useQuery({
    queryKey: ["lineas_reporte", tenantId],
    enabled: !!tenantId,
    queryFn: () => base44.entities.LineaOrden.filter({ tenant_id: tenantId }),
  });

  const isLoading = loadingP || loadingPat || loadingC || loadingO || loadingF || loadingL;

  // Build patient map
  const patientMap = useMemo(() => {
    const m = {};
    patients.forEach(p => { m[p.id] = p; });
    return m;
  }, [patients]);

  // Build rows
  const rows = useMemo(() => {
    return plans.map(plan => {
      const patient = patientMap[plan.patient_id];
      const paciente = patient ? `${patient.first_name} ${patient.last_name}` : "—";

      // Citas de este plan (excluir reprogramadas)
      const citasPlan = citas.filter(c => c.treatment_plan_id === plan.id);
      const citasValidas = citasPlan.filter(c => c.estado !== "Reprogramada");
      // Usar completed_sessions del plan como fuente principal, sino contar citas realizadas
      const sesionesTomadas = plan.completed_sessions != null
        ? plan.completed_sessions
        : citasValidas.filter(c => c.cita_realizada).length;
      const inasistencias = citasValidas.filter(c => c.estado === "Inasistencia").length;

      // Buscar orden/factura asociada al plan
      const lineasPlan = lineas.filter(l => l.treatment_plan_id === plan.id);
      const ordenId = lineasPlan[0]?.orden_id || null;
      const orden = ordenId ? ordenes.find(o => o.id === ordenId) : null;

      // Valor sin descuento
      const valor_servicio = lineasPlan.reduce((s, l) => s + (l.precio_unitario || 0) * (l.cantidad || 1), 0);

      // Valor venta (total de la orden)
      const valor_venta = orden?.total ?? valor_servicio;

      // Factura
      const factura = orden ? facturas.find(f => f.orden_id === orden.id) : null;
      const valor_abonado = factura ? (factura.total - (factura.saldo || 0)) : 0;
      const valor_saldo = factura?.saldo ?? (orden ? valor_venta : 0);

      const vendido_por = orden?.created_by || plan.creado_por || "—";

      return {
        id: plan.id,
        servicio: plan.treatment_name || "—",
        paciente,
        sesiones: plan.total_sessions ?? "—",
        progreso: `${sesionesTomadas} / ${plan.total_sessions ?? "?"}`,
        sesiones_raw: plan.total_sessions ?? 0,
        progreso_raw: sesionesTomadas,
        inasistencias,
        valor_servicio,
        valor_venta,
        valor_abonado,
        valor_saldo,
        vendido_por,
      };
    });
  }, [plans, patientMap, citas, lineas, ordenes, facturas]);

  // Unique values per column for filter dropdowns
  const columnUniqueValues = useMemo(() => {
    const result = {};
    ALL_COLUMNS.forEach(col => {
      const vals = [...new Set(rows.map(r => String(r[col.key] ?? "")))].sort();
      result[col.key] = vals;
    });
    return result;
  }, [rows]);

  // Filter + search + sort
  const filtered = useMemo(() => {
    let data = rows;

    // search
    if (search.trim()) {
      const s = search.toLowerCase();
      data = data.filter(r =>
        r.servicio.toLowerCase().includes(s) ||
        r.paciente.toLowerCase().includes(s) ||
        r.vendido_por.toLowerCase().includes(s)
      );
    }

    // column filters
    Object.entries(columnFilters).forEach(([col, vals]) => {
      if (!vals || vals.length === 0) return;
      data = data.filter(r => vals.includes(String(r[col] ?? "")));
    });

    // sort
    data = [...data].sort((a, b) => {
      const av = a[sortKey + "_raw"] !== undefined ? a[sortKey + "_raw"] : a[sortKey];
      const bv = b[sortKey + "_raw"] !== undefined ? b[sortKey + "_raw"] : b[sortKey];
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === "number") return sortDir === "asc" ? av - bv : bv - av;
      return sortDir === "asc"
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av));
    });

    return data;
  }, [rows, search, columnFilters, sortKey, sortDir]);

  const handleSort = (key) => {
    if (sortKey === key) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortKey(key); setSortDir("asc"); }
  };

  const handleFilterChange = useCallback((col, vals) => {
    setColumnFilters(prev => ({ ...prev, [col]: vals }));
  }, []);

  // Drag to reorder columns
  const handleDragStart = (key) => setDragging(key);
  const handleDragOver = (e, key) => { e.preventDefault(); setDragOver(key); };
  const handleDrop = (targetKey) => {
    if (!dragging || dragging === targetKey) { setDragging(null); setDragOver(null); return; }
    const newOrder = [...columnOrder];
    const fromIdx = newOrder.indexOf(dragging);
    const toIdx = newOrder.indexOf(targetKey);
    newOrder.splice(fromIdx, 1);
    newOrder.splice(toIdx, 0, dragging);
    setColumnOrder(newOrder);
    setDragging(null);
    setDragOver(null);
  };

  const orderedColumns = columnOrder.map(k => ALL_COLUMNS.find(c => c.key === k)).filter(Boolean);

  const activeFiltersCount = Object.values(columnFilters).filter(v => v && v.length > 0).length;

  const renderCell = (row, key) => {
    switch (key) {
      case "valor_servicio":
      case "valor_venta":
      case "valor_abonado":
      case "valor_saldo":
        return <span className={key === "valor_saldo" && row.valor_saldo > 0 ? "text-red-600 font-medium" : ""}>{fmt(row[key])}</span>;
      case "inasistencias":
        return row.inasistencias > 0
          ? <Badge className="bg-red-100 text-red-700 text-xs">{row.inasistencias}</Badge>
          : <span className="text-slate-400">0</span>;
      case "progreso":
        return (
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-700 whitespace-nowrap">{row.progreso}</span>
            <div className="w-16 bg-slate-100 rounded-full h-1.5">
              <div
                className="bg-teal-500 h-1.5 rounded-full"
                style={{ width: `${Math.min(100, (row.progreso_raw / Math.max(1, row.sesiones_raw)) * 100)}%` }}
              />
            </div>
          </div>
        );
      default:
        return <span className="text-slate-700">{row[key]}</span>;
    }
  };

  if (isLoading) return (
    <div className="flex justify-center items-center py-20">
      <Loader2 className="w-7 h-7 animate-spin text-teal-500" />
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-800">Reporte de Servicios</h2>
          <p className="text-xs text-slate-400 mt-0.5">{filtered.length} registros</p>
        </div>
        <div className="flex items-center gap-2">
          {activeFiltersCount > 0 && (
            <Button variant="outline" size="sm" onClick={() => setColumnFilters({})} className="text-xs gap-1 text-red-600 border-red-200 hover:bg-red-50">
              <X className="w-3.5 h-3.5" /> Limpiar filtros ({activeFiltersCount})
            </Button>
          )}
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar servicio, paciente..."
              className="pl-8 h-9 w-64 text-sm"
            />
            {search && (
              <button onClick={() => setSearch("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100">
                {orderedColumns.map(col => (
                  <th
                    key={col.key}
                    draggable
                    onDragStart={() => handleDragStart(col.key)}
                    onDragOver={e => handleDragOver(e, col.key)}
                    onDrop={() => handleDrop(col.key)}
                    onDragEnd={() => { setDragging(null); setDragOver(null); }}
                    className={`px-3 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap cursor-grab select-none transition-colors ${dragOver === col.key && dragging !== col.key ? "bg-teal-50" : ""}`}
                  >
                    <div className="flex items-center gap-1">
                      <GripVertical className="w-3 h-3 text-slate-300 shrink-0" />
                      <button
                        onClick={() => handleSort(col.key)}
                        className="flex items-center gap-0.5 hover:text-slate-700"
                      >
                        {col.label}
                        <SortIcon col={col.key} sortKey={sortKey} sortDir={sortDir} />
                      </button>
                      <ColumnFilterPopover
                        colKey={col.key}
                        label={col.label}
                        values={columnUniqueValues[col.key] || []}
                        activeFilters={columnFilters}
                        onFilterChange={handleFilterChange}
                      />
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={orderedColumns.length} className="text-center py-12 text-slate-400 text-sm">
                    No hay registros que coincidan con los filtros aplicados
                  </td>
                </tr>
              ) : (
                filtered.map((row, i) => (
                  <tr key={row.id} className={`border-b border-slate-50 hover:bg-slate-50/60 transition-colors ${i % 2 === 0 ? "" : "bg-slate-50/30"}`}>
                    {orderedColumns.map(col => (
                      <td key={col.key} className="px-3 py-2.5 text-xs">
                        {renderCell(row, col.key)}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}