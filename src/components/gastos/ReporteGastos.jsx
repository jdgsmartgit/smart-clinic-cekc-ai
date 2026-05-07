import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { BarChart, Bar, PieChart, Pie, Cell, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { Download, TrendingDown, TrendingUp, DollarSign } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fmtMonto } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";
const COLORS = ["#7EB8B6","#F8A4B8","#6B9FD4","#F8C470","#A78BFA","#6EE7B7","#FCA5A5","#93C5FD"];

export default function ReporteGastos() {
  const { config: regionalConfig } = useRegional();
  const fmt = (n) => fmtMonto(n || 0, regionalConfig);
  const [desde, setDesde] = useState(new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split("T")[0]);
  const [hasta, setHasta] = useState(new Date().toISOString().split("T")[0]);

  const { data: gastos = [] } = useQuery({ queryKey: ["gastos"], queryFn: () => base44.entities.Gasto.list() });
  const { data: transacciones = [] } = useQuery({ queryKey: ["transacciones"], queryFn: () => base44.entities.TransaccionPago.list() });

  const filtrados = gastos.filter(g => g.estado !== "Anulado" && g.fecha >= desde && g.fecha <= hasta);

  // Por categoría
  const porCategoria = filtrados.reduce((acc, g) => {
    acc[g.categoria || "Sin categoría"] = (acc[g.categoria || "Sin categoría"] || 0) + (g.valor || 0);
    return acc;
  }, {});
  const dataCat = Object.entries(porCategoria).map(([name, value]) => ({ name, value })).sort((a,b) => b.value - a.value);

  // Por proveedor
  const porProveedor = filtrados.reduce((acc, g) => {
    const k = g.proveedor_nombre || "Sin proveedor";
    acc[k] = (acc[k] || 0) + (g.valor || 0);
    return acc;
  }, {});
  const dataProv = Object.entries(porProveedor).map(([name, value]) => ({ name, value })).sort((a,b) => b.value - a.value).slice(0, 8);

  // Ingresos del período
  const ingresos = transacciones.filter(t => {
    const d = (t.created_date || "").split("T")[0];
    return d >= desde && d <= hasta;
  }).reduce((s, t) => s + (t.monto || 0), 0);

  const totalGastos = filtrados.reduce((s, g) => s + (g.valor || 0), 0);
  const utilidad = ingresos - totalGastos;

  // Por mes (últimos 6)
  const mesesData = (() => {
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(); d.setMonth(d.getMonth() - i);
      const key = d.toISOString().slice(0, 7);
      const label = d.toLocaleDateString(undefined, { month: "short" });
      const gastosMes = gastos.filter(g => g.fecha?.startsWith(key) && g.estado !== "Anulado").reduce((s, g) => s + (g.valor || 0), 0);
      const ingresosMes = transacciones.filter(t => (t.created_date || "").startsWith(key)).reduce((s, t) => s + (t.monto || 0), 0);
      months.push({ mes: label, gastos: gastosMes, ingresos: ingresosMes });
    }
    return months;
  })();

  const exportCSV = () => {
    const rows = [["Número","Fecha","Categoría","Proveedor","Descripción","Valor","Método","Estado","Origen"],
      ...filtrados.map(g => [g.numero||"",g.fecha||"",g.categoria||"",g.proveedor_nombre||"",g.descripcion||"",g.valor||0,g.metodo_pago||"",g.estado||"",g.origen||""])];
    const csv = rows.map(r => r.join(",")).join("\n");
    const a = document.createElement("a"); a.href = "data:text/csv;charset=utf-8," + encodeURIComponent(csv); a.download = "gastos.csv"; a.click();
  };

  return (
    <div className="space-y-5">
      {/* Filtros */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 text-sm text-slate-600 flex-1">
          <div className="flex items-center gap-2 flex-1">
            <span className="text-slate-500 text-xs shrink-0">Desde</span>
            <Input type="date" value={desde} onChange={e => setDesde(e.target.value)} className="rounded-xl flex-1 min-w-0" />
          </div>
          <div className="flex items-center gap-2 flex-1">
            <span className="text-slate-500 text-xs shrink-0">Hasta</span>
            <Input type="date" value={hasta} onChange={e => setHasta(e.target.value)} className="rounded-xl flex-1 min-w-0" />
          </div>
        </div>
        <Button variant="outline" onClick={exportCSV} className="rounded-xl gap-2 shrink-0 w-full sm:w-auto">
          <Download className="w-4 h-4" /> Exportar
        </Button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-red-50 rounded-2xl p-4 border border-red-100">
          <TrendingDown className="w-4 h-4 text-red-500 mb-1.5" />
          <p className="text-lg font-bold text-red-700 leading-tight">{fmt(totalGastos)}</p>
          <p className="text-xs text-slate-500 mt-0.5">Total Gastos</p>
        </div>
        <div className="bg-teal-50 rounded-2xl p-4 border border-teal-100">
          <TrendingUp className="w-4 h-4 text-teal-500 mb-1.5" />
          <p className="text-lg font-bold text-teal-700 leading-tight">{fmt(ingresos)}</p>
          <p className="text-xs text-slate-500 mt-0.5">Total Ingresos</p>
        </div>
        <div className={`${utilidad >= 0 ? "bg-green-50 border-green-100" : "bg-orange-50 border-orange-100"} rounded-2xl p-4 border`}>
          <DollarSign className={`w-4 h-4 ${utilidad >= 0 ? "text-green-500" : "text-orange-500"} mb-1.5`} />
          <p className={`text-lg font-bold leading-tight ${utilidad >= 0 ? "text-green-700" : "text-orange-700"}`}>{fmt(utilidad)}</p>
          <p className="text-xs text-slate-500 mt-0.5">Utilidad Neta</p>
        </div>
        <div className="bg-blue-50 rounded-2xl p-4 border border-blue-100">
          <p className="text-lg font-bold text-blue-700 leading-tight">{filtrados.length}</p>
          <p className="text-xs text-slate-500 mt-0.5">Registros</p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Gastos por Categoría */}
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100">
          <h3 className="font-semibold text-slate-800 text-sm mb-3">Gastos por Categoría</h3>
          {dataCat.length === 0 ? <p className="text-center text-slate-400 py-10 text-sm">Sin datos</p> : (
            <>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={dataCat} cx="50%" cy="50%" outerRadius={75} dataKey="value">
                    {dataCat.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v, name) => [fmt(v), name]} />
                </PieChart>
              </ResponsiveContainer>
              <div className="mt-2 space-y-1.5 max-h-40 overflow-y-auto">
                {dataCat.map((d, i) => (
                  <div key={d.name} className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                      <span className="text-xs text-slate-600 truncate">{d.name}</span>
                    </div>
                    <span className="text-xs font-medium text-slate-700 shrink-0">{fmt(d.value)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Gastos vs Ingresos */}
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100">
          <h3 className="font-semibold text-slate-800 text-sm mb-3">Gastos vs Ingresos (6 meses)</h3>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={mesesData} margin={{ left: -10, right: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="mes" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 10 }} tickFormatter={v => `$${(v/1000).toFixed(0)}k`} width={40} />
              <Tooltip formatter={(v) => fmt(v)} />
              <Legend iconSize={8} wrapperStyle={{ fontSize: 11 }} />
              <Line type="monotone" dataKey="ingresos" stroke="#7EB8B6" strokeWidth={2} name="Ingresos" dot={false} />
              <Line type="monotone" dataKey="gastos" stroke="#F87171" strokeWidth={2} name="Gastos" dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Gastos por Proveedor */}
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 md:col-span-2">
          <h3 className="font-semibold text-slate-800 text-sm mb-3">Gastos por Proveedor</h3>
          {dataProv.length === 0 ? <p className="text-center text-slate-400 py-10 text-sm">Sin datos</p> : (
            <ResponsiveContainer width="100%" height={Math.max(160, dataProv.length * 32)}>
              <BarChart data={dataProv} layout="vertical" margin={{ left: 0, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis type="number" tick={{ fontSize: 10 }} tickFormatter={v => `$${(v/1000).toFixed(0)}k`} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 10 }} width={100} />
                <Tooltip formatter={(v) => fmt(v)} />
                <Bar dataKey="value" fill="#A78BFA" radius={[0,6,6,0]} name="Total" />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
}