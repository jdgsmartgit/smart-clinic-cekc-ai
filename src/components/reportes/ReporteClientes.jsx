import { useState, useMemo, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useRegional } from "@/lib/RegionalContext";
import { useTenant } from "@/lib/TenantContext";
import { fmtFecha } from "@/utils/formatDate";
import {
  ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import {
  Users, Download, ChevronDown, FileText, Loader2, Calendar, TrendingUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const MESES = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
const MESES_CORTOS = ["Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Sep","Oct","Nov","Dic"];

const FRECUENCIAS = [
  { value: "dia", label: "Día" },
  { value: "semana", label: "Semana" },
  { value: "mes", label: "Mes" },
  { value: "semestre", label: "Semestre" },
  { value: "anio", label: "Año" },
];

// Devuelve la fecha local (Bogotá) en formato YYYY-MM-DD a partir de un ISO/created_date
function fechaLocalBogota(iso) {
  if (!iso) return null;
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Bogota",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(iso));
  } catch {
    return null;
  }
}

// Clave de agrupación según frecuencia
function claveGrupo(fechaStr, freq) {
  if (!fechaStr) return null;
  const [y, m, d] = fechaStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  switch (freq) {
    case "dia":
      return fechaStr;
    case "semana": {
      // ISO week: lunes como primer día
      const tmp = new Date(Date.UTC(y, m - 1, d));
      const dayNum = (tmp.getUTCDay() + 6) % 7;
      tmp.setUTCDate(tmp.getUTCDate() - dayNum + 3);
      const firstThursday = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 4));
      const week = Math.ceil(((tmp - firstThursday) / 86400000 + 1) / 7);
      const weekYear = tmp.getUTCFullYear();
      return `${weekYear}-W${String(week).padStart(2, "0")}`;
    }
    case "mes":
      return `${y}-${String(m).padStart(2, "0")}`;
    case "semestre": {
      const s = m <= 6 ? 1 : 2;
      return `${y}-S${s}`;
    }
    case "anio":
      return `${y}`;
    default:
      return fechaStr;
  }
}

// Etiqueta legible de la clave de grupo
function etiquetaGrupo(clave, freq) {
  if (!clave) return "";
  switch (freq) {
    case "dia": {
      const [y, m, d] = clave.split("-");
      return `${d}/${m}/${y}`;
    }
    case "semana": {
      const [y, w] = clave.split("-W");
      return `Sem ${w} · ${y}`;
    }
    case "mes": {
      const [y, m] = clave.split("-");
      return `${MESES_CORTOS[parseInt(m, 10) - 1]} ${y}`;
    }
    case "semestre": {
      const [y, s] = clave.split("-S");
      return `S${s} · ${y}`;
    }
    case "anio":
      return clave;
    default:
      return clave;
  }
}

// Etiqueta larga para la tabla y CSV
function etiquetaLarga(clave, freq) {
  if (!clave) return "";
  switch (freq) {
    case "dia": {
      const [y, m, d] = clave.split("-");
      return `${d}/${m}/${y}`;
    }
    case "semana": {
      const [y, w] = clave.split("-W");
      return `Semana ${w} de ${y}`;
    }
    case "mes": {
      const [y, m] = clave.split("-");
      return `${MESES[parseInt(m, 10) - 1]} ${y}`;
    }
    case "semestre": {
      const [y, s] = clave.split("-S");
      return `Semestre ${s} · ${y}`;
    }
    case "anio":
      return `Año ${clave}`;
    default:
      return clave;
  }
}

export default function ReporteClientes() {
  const { config: regionalConfig } = useRegional();
  const { sede, empresa, tenant, isSuperAdmin } = useTenant();

  // Rango por defecto: últimos 12 meses hasta hoy
  const hoy = new Date();
  const haceUnAnio = new Date(hoy);
  haceUnAnio.setFullYear(haceUnAnio.getFullYear() - 1);
  const p = (n) => String(n).padStart(2, "0");
  const hoyStr = `${hoy.getFullYear()}-${p(hoy.getMonth() + 1)}-${p(hoy.getDate())}`;
  const inicioStr = `${haceUnAnio.getFullYear()}-${p(haceUnAnio.getMonth() + 1)}-${p(haceUnAnio.getDate())}`;

  const [fechaInicial, setFechaInicial] = useState(inicioStr);
  const [fechaFinal, setFechaFinal] = useState(hoyStr);
  const [frecuencia, setFrecuencia] = useState("mes");
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportRef = useRef();

  useEffect(() => {
    const handler = (e) => {
      if (exportRef.current && !exportRef.current.contains(e.target)) setShowExportMenu(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // Carga paginada de pacientes (límite 5000 por consulta)
  const { data: pacientes = [], isLoading } = useQuery({
    queryKey: ["pacientes_reporte_clientes"],
    queryFn: async () => {
      let todos = [];
      let skip = 0;
      const limit = 5000;
      let hasMore = true;
      while (hasMore) {
        const lote = await base44.entities.Patient.list("-created_date", limit, skip);
        todos = todos.concat(lote);
        hasMore = lote.length === limit;
        skip += limit;
      }
      return todos;
    },
  });

  // Filtra por scope multi-tenant
  const pacientesFiltradosScope = useMemo(() => {
    if (isSuperAdmin) return pacientes;
    if (sede?.id) return pacientes.filter((p) => p.sede_id === sede.id);
    if (empresa?.id) return pacientes.filter((p) => p.empresa_id === empresa.id);
    if (tenant?.id) return pacientes.filter((p) => p.tenant_id === tenant.id);
    return pacientes;
  }, [pacientes, sede, empresa, tenant, isSuperAdmin]);

  // Filtra por rango de fechas (comparación de strings YYYY-MM-DD) y agrupa por frecuencia
  const datosAgrupados = useMemo(() => {
    const grupos = {};
    pacientesFiltradosScope.forEach((pac) => {
      const fechaLocal = fechaLocalBogota(pac.created_date);
      if (!fechaLocal) return;
      // Filtro por rango: ambos son strings "YYYY-MM-DD", la comparación lexicográfica equivale a la cronológica
      if (fechaInicial && fechaLocal < fechaInicial) return;
      if (fechaFinal && fechaLocal > fechaFinal) return;
      const clave = claveGrupo(fechaLocal, frecuencia);
      if (!clave) return;
      if (!grupos[clave]) grupos[clave] = { clave, cantidad: 0, pacientes: [] };
      grupos[clave].cantidad += 1;
      grupos[clave].pacientes.push(pac);
    });

    return Object.values(grupos).sort((a, b) => a.clave.localeCompare(b.clave));
  }, [pacientesFiltradosScope, fechaInicial, fechaFinal, frecuencia]);

  const totalNuevos = datosAgrupados.reduce((s, g) => s + g.cantidad, 0);
  const promedio = datosAgrupados.length > 0 ? Math.round(totalNuevos / datosAgrupados.length) : 0;
  const maxGrupo = datosAgrupados.reduce((m, g) => Math.max(m, g.cantidad), 0);

  // Calcula porcentaje por periodo y línea de tendencia (regresión lineal)
  const chartData = useMemo(() => {
    const total = totalNuevos;
    const n = datosAgrupados.length;
    const base = datosAgrupados.map((g, i) => ({
      etiqueta: etiquetaGrupo(g.clave, frecuencia),
      cantidad: g.cantidad,
      porcentaje: total > 0 ? +((g.cantidad / total) * 100).toFixed(1) : 0,
    }));

    if (n < 2) return base;

    // Regresión lineal simple: y = a*x + b
    const sumX = (n * (n - 1)) / 2;
    const sumX2 = (n * (n - 1) * (2 * n - 1)) / 6;
    const sumY = datosAgrupados.reduce((s, g) => s + g.cantidad, 0);
    const sumXY = datosAgrupados.reduce((s, g, i) => s + i * g.cantidad, 0);
    const a = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
    const b = (sumY - a * sumX) / n;

    return base.map((d, i) => ({
      ...d,
      tendencia: Math.max(0, +(a * i + b).toFixed(1)),
    }));
  }, [datosAgrupados, totalNuevos, frecuencia]);

  // Exportar CSV
  const exportCSV = () => {
    const headers = ["Periodo", "Clientes Nuevos"];
    const dataRows = datosAgrupados.map((g) => [
      `"${etiquetaLarga(g.clave, frecuencia)}"`,
      g.cantidad,
    ]);
    const csv = [headers, ...dataRows].map((r) => r.join(",")).join("\n");
    const a = document.createElement("a");
    a.href = "data:text/csv;charset=utf-8," + encodeURIComponent(csv);
    a.download = `clientes_nuevos_${frecuencia}.csv`;
    a.click();
    setShowExportMenu(false);
  };

  // Exportar Excel (HTML table → .xls)
  const exportXLS = () => {
    const headers = ["Periodo", "Clientes Nuevos"];
    const tableRows = [headers, ...datosAgrupados.map((g) => [etiquetaLarga(g.clave, frecuencia), g.cantidad])]
      .map((r) => `<tr>${r.map((v) => `<td>${v}</td>`).join("")}</tr>`)
      .join("");
    const html = `<html><head><meta charset="utf-8"></head><body><table>${tableRows}</table></body></html>`;
    const blob = new Blob([html], { type: "application/vnd.ms-excel;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `clientes_nuevos_${frecuencia}.xls`;
    a.click();
    setShowExportMenu(false);
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-[300px]">
        <Loader2 className="w-8 h-8 animate-spin text-teal-500" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
            <Users className="w-5 h-5 text-teal-600" /> Clientes Nuevos
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {totalNuevos} cliente{totalNuevos !== 1 ? "s" : ""} nuevo{totalNuevos !== 1 ? "s" : ""} en el periodo seleccionado
          </p>
        </div>

        {/* Export */}
        <div ref={exportRef} className="relative">
          <Button variant="outline" size="sm" onClick={() => setShowExportMenu((p) => !p)} className="rounded-xl gap-2">
            <Download className="w-4 h-4" /> Descargar <ChevronDown className="w-3.5 h-3.5" />
          </Button>
          {showExportMenu && (
            <div className="absolute right-0 top-9 z-50 bg-white border border-slate-200 rounded-xl shadow-lg py-1 min-w-[160px]">
              <button
                onClick={exportCSV}
                className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"
              >
                <FileText className="w-4 h-4 text-slate-400" /> CSV (.csv)
              </button>
              <button
                onClick={exportXLS}
                className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"
              >
                <FileText className="w-4 h-4 text-green-600" /> Excel (.xls)
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Barra de filtros */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4">
        <div className="flex flex-wrap items-end gap-4">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-slate-500 flex items-center gap-1">
              <Calendar className="w-3 h-3" /> Fecha inicial
            </label>
            <Input
              type="date"
              value={fechaInicial}
              onChange={(e) => setFechaInicial(e.target.value)}
              className="h-9 w-44 text-sm rounded-xl"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-slate-500 flex items-center gap-1">
              <Calendar className="w-3 h-3" /> Fecha final
            </label>
            <Input
              type="date"
              value={fechaFinal}
              onChange={(e) => setFechaFinal(e.target.value)}
              className="h-9 w-44 text-sm rounded-xl"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-slate-500">Frecuencia</label>
            <div className="flex bg-slate-100 rounded-xl p-1">
              {FRECUENCIAS.map((f) => (
                <button
                  key={f.value}
                  onClick={() => setFrecuencia(f.value)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    frecuencia === f.value
                      ? "bg-white text-teal-700 shadow-sm"
                      : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Tarjetas resumen */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-teal-50 rounded-2xl p-5 border border-white shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <Users className="w-5 h-5 text-teal-600" />
          </div>
          <p className="text-3xl font-bold text-teal-700">{totalNuevos}</p>
          <p className="text-sm text-slate-600 mt-1">Total clientes nuevos</p>
        </div>
        <div className="bg-rose-50 rounded-2xl p-5 border border-white shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <TrendingUp className="w-5 h-5 text-rose-500" />
          </div>
          <p className="text-3xl font-bold text-rose-600">{promedio}</p>
          <p className="text-sm text-slate-600 mt-1">Promedio por {FRECUENCIAS.find((f) => f.value === frecuencia)?.label.toLowerCase()}</p>
        </div>
        <div className="bg-blue-50 rounded-2xl p-5 border border-white shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <Calendar className="w-5 h-5 text-blue-600" />
          </div>
          <p className="text-3xl font-bold text-blue-600">{maxGrupo}</p>
          <p className="text-sm text-slate-600 mt-1">Máximo en un periodo</p>
        </div>
      </div>

      {/* Gráfico de barras */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
        <h3 className="font-semibold text-slate-800 mb-4">Tendencia de Clientes Nuevos</h3>
        {chartData.length === 0 ? (
          <div className="flex items-center justify-center h-[300px] text-slate-400 text-sm">
            No hay datos para el periodo seleccionado
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={340}>
            <ComposedChart data={chartData} margin={{ top: 10, right: 50, left: 0, bottom: 10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="etiqueta" tick={{ fontSize: 11 }} interval="preserveStartEnd" angle={chartData.length > 12 ? -35 : 0} textAnchor={chartData.length > 12 ? "end" : "middle"} height={chartData.length > 12 ? 60 : 30} />
              <YAxis yAxisId="left" tick={{ fontSize: 12 }} allowDecimals={false} />
              <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 12 }} tickFormatter={(v) => `${v}%`} />
              <Tooltip
                formatter={(value, name) => {
                  if (name === "porcentaje") return [`${value}%`, "% del total"];
                  if (name === "tendencia") return [value, "Tendencia general"];
                  return [`${value} clientes`, "Nuevos"];
                }}
                contentStyle={{ borderRadius: "12px", border: "1px solid #e2e8f0", fontSize: "12px" }}
              />
              <Legend
                formatter={(value) => {
                  if (value === "cantidad") return "Clientes nuevos";
                  if (value === "porcentaje") return "% del total";
                  if (value === "tendencia") return "Tendencia general";
                  return value;
                }}
                wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }}
              />
              <Bar yAxisId="left" dataKey="cantidad" fill="#7EB8B6" radius={[6, 6, 0, 0]} />
              <Line yAxisId="right" type="monotone" dataKey="porcentaje" stroke="#f43f5e" strokeWidth={2} dot={{ r: 3 }} />
              <Line yAxisId="left" type="monotone" dataKey="tendencia" stroke="#6366f1" strokeWidth={2} strokeDasharray="6 4" dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Tabla detallada */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="font-semibold text-slate-800">Detalle por periodo</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-100">
              <tr>
                <th className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">Periodo</th>
                <th className="px-5 py-3 text-right text-xs font-semibold text-slate-500 uppercase tracking-wide">Clientes nuevos</th>
                <th className="px-5 py-3 text-right text-xs font-semibold text-slate-500 uppercase tracking-wide">% del total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {datosAgrupados.length === 0 ? (
                <tr>
                  <td colSpan={3} className="text-center py-10 text-slate-400">
                    No hay registros para el periodo seleccionado
                  </td>
                </tr>
              ) : (
                datosAgrupados.map((g) => (
                  <tr key={g.clave} className="hover:bg-slate-50/60 transition-colors">
                    <td className="px-5 py-2.5 text-slate-700 font-medium">{etiquetaLarga(g.clave, frecuencia)}</td>
                    <td className="px-5 py-2.5 text-right text-teal-700 font-semibold">{g.cantidad}</td>
                    <td className="px-5 py-2.5 text-right text-slate-500">
                      {totalNuevos > 0 ? ((g.cantidad / totalNuevos) * 100).toFixed(1) : 0}%
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {datosAgrupados.length > 0 && (
              <tfoot className="border-t-2 border-slate-200 bg-slate-50">
                <tr>
                  <td className="px-5 py-3 text-xs font-bold text-slate-600 uppercase">Total</td>
                  <td className="px-5 py-3 text-right text-xs font-bold text-teal-700">{totalNuevos}</td>
                  <td className="px-5 py-3 text-right text-xs text-slate-400">100%</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}