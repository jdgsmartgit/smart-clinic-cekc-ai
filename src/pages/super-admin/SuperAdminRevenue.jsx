import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DollarSign, TrendingUp, ArrowUpRight, CreditCard, BarChart3, Calendar } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line } from "recharts";

export default function SuperAdminRevenue() {
  const [filtroPlan, setFiltroPlan] = useState("");
  const { data: suscripciones = [] } = useQuery({ queryKey: ["sa_suscripciones"], queryFn: () => base44.entities.Suscripcion.list("-created_date", 500) });
  const { data: planes = [] } = useQuery({ queryKey: ["sa_planes"], queryFn: () => base44.entities.Plan.list("-created_date", 50) });
  const { data: tenants = [] } = useQuery({ queryKey: ["sa_tenants"], queryFn: () => base44.entities.Tenant.list("-created_date", 200) });

  const subsActivas = suscripciones.filter(s => s.estado === "Activa");

  const mrr = subsActivas.reduce((sum, s) => {
    const p = planes.find(pp => pp.id === s.plan_id);
    return sum + (p?.precio_mensual || 0);
  }, 0);

  const arr = mrr * 12;
  const ingresoPromedio = subsActivas.length > 0 ? Math.round(mrr / subsActivas.length) : 0;

  // Revenue by plan
  const revenueByPlan = {};
  planes.forEach(p => {
    const count = subsActivas.filter(s => s.plan_id === p.id).length;
    if (count > 0) revenueByPlan[p.nombre] = { count, revenue: count * p.precio_mensual };
  });

  // Monthly projection (last 12 months)
  const meses = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
  const currentMonth = new Date().getMonth();
  const monthlyData = [];
  for (let i = 11; i >= 0; i--) {
    const monthIdx = (currentMonth - i + 12) % 12;
    monthlyData.push({ name: meses[monthIdx], Ingresos: mrr });
  }

  // Subscription status distribution for revenue
  const suscPorEstado = {};
  suscripciones.forEach(s => {
    suscPorEstado[s.estado] = (suscPorEstado[s.estado] || 0) + 1;
  });

  // Recent subscriptions (as payment proxy)
  const recientes = [...suscripciones].sort((a, b) => new Date(b.created_date) - new Date(a.created_date)).slice(0, 10);

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Ingresos</h1>
        <p className="text-slate-500 text-sm mt-1">Metricas financieras de la plataforma</p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "MRR", value: `$${mrr.toLocaleString()}`, sub: "Ingreso mensual recurrente", icon: DollarSign, color: "text-emerald-600", bg: "bg-emerald-50" },
          { label: "ARR", value: `$${arr.toLocaleString()}`, sub: "Ingreso anual recurrente", icon: TrendingUp, color: "text-blue-600", bg: "bg-blue-50" },
          { label: "Susc. Activas", value: subsActivas.length, sub: `${suscripciones.length} totales`, icon: CreditCard, color: "text-violet-600", bg: "bg-violet-50" },
          { label: "Ingreso Prom.", value: `$${ingresoPromedio.toLocaleString()}`, sub: "por clinica/mes", icon: ArrowUpRight, color: "text-amber-600", bg: "bg-amber-50" },
        ].map(s => (
          <Card key={s.label} className="bg-white border-slate-200 shadow-sm">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500 uppercase tracking-wider">{s.label}</p>
                  <p className={`text-2xl font-bold mt-1 ${s.color}`}>{s.value}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{s.sub}</p>
                </div>
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${s.bg}`}>
                  <s.icon className={`w-5 h-5 ${s.color}`} />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Monthly Revenue Chart */}
        <Card className="bg-white border-slate-200 shadow-sm">
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-emerald-600" />
              <CardTitle className="text-sm text-slate-700">Ingresos Mensuales Proyectados (USD)</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fill: "#64748b", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: "#64748b", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ backgroundColor: "#fff", border: "1px solid #e2e8f0", borderRadius: "8px", color: "#334155" }}
                    formatter={(v) => [`$${v.toLocaleString()}`, "Ingresos"]} />
                  <Bar dataKey="Ingresos" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Revenue by Plan */}
        <Card className="bg-white border-slate-200 shadow-sm">
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-indigo-600" />
              <CardTitle className="text-sm text-slate-700">Ingresos por Plan</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {Object.entries(revenueByPlan).map(([plan, data]) => (
                <div key={plan} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                  <div>
                    <span className="text-sm font-medium text-slate-700">{plan}</span>
                    <span className="text-xs text-slate-400 ml-2">{data.count} clinicas</span>
                  </div>
                  <span className="text-sm font-bold text-emerald-600">${data.revenue.toLocaleString()}/mes</span>
                </div>
              ))}
              {Object.keys(revenueByPlan).length === 0 && <p className="text-slate-400 text-sm text-center py-6">Sin datos de ingresos</p>}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Subscriptions Table */}
      <Card className="bg-white border-slate-200 shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-slate-500" />
              <CardTitle className="text-sm text-slate-700">Suscripciones Recientes</CardTitle>
            </div>
            <select value={filtroPlan} onChange={e => setFiltroPlan(e.target.value)}
              className="text-xs bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-slate-600">
              <option value="">Todos los planes</option>
              {planes.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50">
                  {["Clinica", "Plan", "Estado", "Precio", "Inicio", "Fin"].map(h => (
                    <th key={h} className="text-left text-xs text-slate-500 font-medium px-4 py-2.5">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {recientes.filter(s => !filtroPlan || s.plan_id === filtroPlan).map(s => {
                  const t = tenants.find(tt => tt.id === s.tenant_id);
                  const p = planes.find(pp => pp.id === s.plan_id);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-sm text-slate-800">{t?.nombre_clinica || "-"}</td>
                      <td className="px-4 py-3 text-sm text-indigo-600">{p?.nombre || "-"}</td>
                      <td className="px-4 py-3"><Badge className={`text-xs border ${s.estado === "Activa" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : s.estado === "Suspendida" ? "bg-amber-50 text-amber-700 border-amber-200" : "bg-slate-100 text-slate-500 border-slate-200"}`}>{s.estado}</Badge></td>
                      <td className="px-4 py-3 text-sm text-slate-600">${p?.precio_mensual || 0}/mes</td>
                      <td className="px-4 py-3 text-sm text-slate-500">{s.fecha_inicio || "-"}</td>
                      <td className="px-4 py-3 text-sm text-slate-500">{s.fecha_fin || "-"}</td>
                    </tr>
                  );
                })}
                {recientes.length === 0 && <tr><td colSpan={6} className="text-center text-slate-400 py-8">Sin suscripciones</td></tr>}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}