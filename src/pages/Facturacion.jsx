import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Search, FileText, TrendingUp, DollarSign, Clock, CheckCircle2 } from "lucide-react";
import GenerarFacturaDialog from "@/components/facturacion/GenerarFacturaDialog";
import EditarPagoDialog from "@/components/facturacion/EditarPagoDialog";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";

const ESTADO_STYLES = {
  Pagado: "bg-green-100 text-green-700",
  Abono: "bg-yellow-100 text-yellow-700",
  Pendiente: "bg-orange-100 text-orange-700",
};

export default function Facturacion() {
  const [showGenerar, setShowGenerar] = useState(false);
  const [editFactura, setEditFactura] = useState(null);
  const [search, setSearch] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("todos");
  const [filtroMes, setFiltroMes] = useState(new Date().toISOString().slice(0, 7));

  const { data: facturas = [], isLoading } = useQuery({
    queryKey: ["facturas"],
    queryFn: () => base44.entities.Factura.list("-fecha_factura")
  });

  // Métricas
  const stats = useMemo(() => {
    const mesActual = facturas.filter(f => f.fecha_factura?.startsWith(filtroMes));
    const totalFacturado = mesActual.reduce((s, f) => s + (f.total || 0), 0);
    const totalCobrado = mesActual.reduce((s, f) => s + (f.abono || 0), 0);
    const pendiente = mesActual.reduce((s, f) => s + (f.saldo || 0), 0);
    return { totalFacturado, totalCobrado, pendiente, count: mesActual.length };
  }, [facturas, filtroMes]);

  // Ingresos por día (últimos 14 días)
  const ingresosData = useMemo(() => {
    const days = {};
    const today = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = d.toISOString().split("T")[0];
      days[key] = { fecha: d.getDate() + "/" + (d.getMonth()+1), cobrado: 0, pendiente: 0 };
    }
    facturas.forEach(f => {
      if (days[f.fecha_factura]) {
        days[f.fecha_factura].cobrado += f.abono || 0;
        days[f.fecha_factura].pendiente += f.saldo || 0;
      }
    });
    return Object.values(days);
  }, [facturas]);

  // Filtros tabla
  const facturasFiltradas = facturas.filter(f => {
    const matchSearch = !search ||
      f.paciente_nombre?.toLowerCase().includes(search.toLowerCase()) ||
      f.numero_factura?.toLowerCase().includes(search.toLowerCase()) ||
      f.servicio?.toLowerCase().includes(search.toLowerCase());
    const matchEstado = filtroEstado === "todos" || f.estado_pago === filtroEstado;
    const matchMes = !filtroMes || f.fecha_factura?.startsWith(filtroMes);
    return matchSearch && matchEstado && matchMes;
  });

  const months = [...new Set(facturas.map(f => f.fecha_factura?.slice(0, 7)).filter(Boolean))].sort((a, b) => b.localeCompare(a));

  return (
    <div className="p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Facturación</h1>
          <p className="text-slate-500 text-sm mt-1">Gestión de pagos e ingresos</p>
        </div>
        <Button onClick={() => setShowGenerar(true)} className="bg-gradient-to-r from-teal-500 to-teal-600 text-white rounded-xl">
          <Plus className="w-4 h-4 mr-2" /> Nueva Factura
        </Button>
      </div>

      {/* Filtro de mes para stats */}
      <div className="flex items-center gap-2">
        <span className="text-sm text-slate-500">Mes:</span>
        <input type="month" value={filtroMes} onChange={e => setFiltroMes(e.target.value)}
          className="text-sm border border-slate-200 rounded-xl px-3 py-1.5 text-slate-700 focus:outline-none focus:ring-1 focus:ring-teal-400" />
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Facturas emitidas", value: stats.count, icon: FileText, color: "text-slate-700", bg: "bg-slate-50" },
          { label: "Total facturado", value: `$${stats.totalFacturado.toLocaleString("es-CO")}`, icon: TrendingUp, color: "text-blue-600", bg: "bg-blue-50" },
          { label: "Total cobrado", value: `$${stats.totalCobrado.toLocaleString("es-CO")}`, icon: CheckCircle2, color: "text-green-600", bg: "bg-green-50" },
          { label: "Por cobrar", value: `$${stats.pendiente.toLocaleString("es-CO")}`, icon: Clock, color: "text-orange-600", bg: "bg-orange-50" },
        ].map(s => (
          <div key={s.label} className={`${s.bg} rounded-2xl p-4 flex items-start gap-3`}>
            <s.icon className={`w-5 h-5 mt-0.5 ${s.color}`} />
            <div><p className={`text-xl font-bold ${s.color}`}>{s.value}</p><p className="text-sm text-slate-600 mt-0.5">{s.label}</p></div>
          </div>
        ))}
      </div>

      {/* Gráfico ingresos */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
        <h3 className="font-semibold text-slate-800 mb-4">Ingresos – Últimos 14 días</h3>
        <ResponsiveContainer width="100%" height={180}>
          <BarChart data={ingresosData} barSize={14}>
            <XAxis dataKey="fecha" tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} tickFormatter={v => `$${(v/1000).toFixed(0)}k`} />
            <Tooltip formatter={(v) => `$${v.toLocaleString("es-CO")}`} contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0" }} />
            <Bar dataKey="cobrado" name="Cobrado" fill="#14b8a6" radius={[4,4,0,0]} />
            <Bar dataKey="pendiente" name="Pendiente" fill="#fed7aa" radius={[4,4,0,0]} />
          </BarChart>
        </ResponsiveContainer>
        <div className="flex gap-4 mt-2 text-xs text-slate-500">
          <div className="flex items-center gap-1"><div className="w-3 h-3 rounded-sm bg-teal-400" /> Cobrado</div>
          <div className="flex items-center gap-1"><div className="w-3 h-3 rounded-sm bg-orange-200" /> Pendiente</div>
        </div>
      </div>

      {/* Tabla */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 px-5 py-4 border-b border-slate-50">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar paciente, factura…" className="pl-9 rounded-xl" />
          </div>
          <Select value={filtroEstado} onValueChange={setFiltroEstado}>
            <SelectTrigger className="w-36 rounded-xl text-sm"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos</SelectItem>
              <SelectItem value="Pendiente">Pendiente</SelectItem>
              <SelectItem value="Abono">Abono</SelectItem>
              <SelectItem value="Pagado">Pagado</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-16 text-slate-400">Cargando facturas…</div>
        ) : facturasFiltradas.length === 0 ? (
          <div className="flex flex-col items-center py-16 text-slate-400">
            <FileText className="w-10 h-10 mb-3 opacity-40" />
            <p>No hay facturas registradas</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500 border-b border-slate-50 bg-slate-50/50">
                  <th className="px-5 py-3 font-semibold">Factura</th>
                  <th className="px-5 py-3 font-semibold">Paciente</th>
                  <th className="px-5 py-3 font-semibold">Servicio</th>
                  <th className="px-5 py-3 font-semibold">Fecha</th>
                  <th className="px-5 py-3 font-semibold text-right">Total</th>
                  <th className="px-5 py-3 font-semibold text-right">Abono</th>
                  <th className="px-5 py-3 font-semibold text-right">Saldo</th>
                  <th className="px-5 py-3 font-semibold">Estado</th>
                  <th className="px-5 py-3 font-semibold">Método</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {facturasFiltradas.map(f => (
                  <tr key={f.id} onClick={() => setEditFactura(f)} className="hover:bg-slate-50 cursor-pointer transition-colors">
                    <td className="px-5 py-3 font-mono text-xs text-slate-500">{f.numero_factura}</td>
                    <td className="px-5 py-3 font-medium text-slate-800">{f.paciente_nombre}</td>
                    <td className="px-5 py-3 text-slate-600">{f.servicio}{f.numero_sesion ? ` · S${f.numero_sesion}` : ""}</td>
                    <td className="px-5 py-3 text-slate-500">{f.fecha_factura}</td>
                    <td className="px-5 py-3 text-right font-semibold">${(f.total||0).toLocaleString("es-CO")}</td>
                    <td className="px-5 py-3 text-right text-green-600">${(f.abono||0).toLocaleString("es-CO")}</td>
                    <td className="px-5 py-3 text-right text-orange-600">${(f.saldo||0).toLocaleString("es-CO")}</td>
                    <td className="px-5 py-3"><Badge className={`text-xs ${ESTADO_STYLES[f.estado_pago] || "bg-slate-100 text-slate-600"}`}>{f.estado_pago}</Badge></td>
                    <td className="px-5 py-3 text-slate-500 text-xs">{f.metodo_pago}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <GenerarFacturaDialog open={showGenerar} onClose={() => setShowGenerar(false)} />
      <EditarPagoDialog factura={editFactura} open={!!editFactura} onClose={() => setEditFactura(null)} />
    </div>
  );
}