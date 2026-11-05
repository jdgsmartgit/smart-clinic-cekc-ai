import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  FileText, TrendingUp, Building2, Users, CreditCard,
  Layers, Activity, ChevronRight, Download, Calendar
} from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, PieChart, Pie, Cell } from "recharts";

const COLORS = ["#6366f1", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4"];

export default function SuperAdminReports() {
  const [reporteActivo, setReporteActivo] = useState("crecimiento");

  const { data: tenants = [] } = useQuery({ queryKey: ["sa_tenants"], queryFn: () => base44.entities.Tenant.list("-created_date", 500) });
  const { data: suscripciones = [] } = useQuery({ queryKey: ["sa_suscripciones"], queryFn: () => base44.entities.Suscripcion.list("-created_date", 500) });
  const { data: planes = [] } = useQuery({ queryKey: ["sa_planes"], queryFn: () => base44.entities.Plan.list("-created_date", 50) });
  const { data: usuarios = [] } = useQuery({ queryKey: ["sa_all_usuarios"], queryFn: () => base44.entities.UsuarioTenant.list("-created_date", 500) });

  // Calculos
  const activas = tenants.filter(t => t.estado === "Activo").length;
  const suspendidas = tenants.filter(t => t.estado === "Suspendido").length;
  const inactivas = tenants.filter(t => t.estado === "Inactivo").length;

  const subsActivas = suscripciones.filter(s => s.estado === "Activa").length;
  const subsExpiradas = suscripciones.filter(s => s.estado === "Expirada").length;
  const subsSuspendidas = suscripciones.filter(s => s.estado === "Suspendida").length;
  const subsCanceladas = suscripciones.filter(s => s.estado === "Cancelada").length;
  const subsPendientes = suscripciones.filter(s => s.estado === "Pendiente").length;

  const mrr = suscripciones.filter(s => s.estado === "Activa").reduce((sum, s) => {
    const p = planes.find(pp => pp.id === s.plan_id);
    return sum + (p?.precio_mensual || 0);
  }, 0);

  // Crecimiento mensual
  const meses = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
  const currentYear = new Date().getFullYear();
  const monthCounts = {};
  for (let i = 0; i < 12; i++) monthCounts[meses[i]] = 0;
  tenants.forEach(t => {
    if (t.created_date) {
      const d = new Date(t.created_date);
      if (d.getFullYear() === currentYear) monthCounts[meses[d.getMonth()]]++;
    }
  });
  const growthData = Object.entries(monthCounts).map(([name, count]) => ({ name, Clinicas: count }));

  // Plan distribution
  const planDist = {};
  suscripciones.forEach(s => {
    const p = planes.find(pp => pp.id === s.plan_id);
    const name = p?.nombre || "Sin plan";
    planDist[name] = (planDist[name] || 0) + 1;
  });
  const planData = Object.entries(planDist).map(([name, value]) => ({ name, value }));

  // Subscription status
  const suscData = [
    { name: "Activas", value: subsActivas },
    { name: "Expiradas", value: subsExpiradas },
    { name: "Suspendidas", value: subsSuspendidas },
    { name: "Canceladas", value: subsCanceladas },
    { name: "Pendientes", value: subsPendientes },
  ].filter(d => d.value > 0);

  // Clinics por estado
  const estadoData = [
    { name: "Activas", value: activas },
    { name: "Inactivas", value: inactivas },
    { name: "Suspendidas", value: suspendidas },
  ];

  const reportes = [
    { id: "crecimiento", label: "Crecimiento", desc: "Nuevas clinicas por mes", icon: TrendingUp },
    { id: "ingresos", label: "Ingresos", desc: `MRR: $${mrr.toLocaleString()}`, icon: CreditCard },
    { id: "clinicas", label: "Clinicas", desc: `${activas} activas de ${tenants.length}`, icon: Building2 },
    { id: "planes", label: "Planes", desc: "Distribucion por plan", icon: Layers },
    { id: "suscripciones", label: "Suscripciones", desc: "Estado de suscripciones", icon: Activity },
    { id: "usuarios", label: "Usuarios", desc: `${usuarios.length} registrados`, icon: Users },
  ];

  const renderReporte = () => {
    switch (reporteActivo) {
      case "crecimiento":
        return (
          <div className="space-y-4">
            <Card className="bg-white border-slate-200 shadow-sm">
              <CardHeader><CardTitle className="text-sm text-slate-700">Clinicas registradas por mes ({currentYear})</CardTitle></CardHeader>
              <CardContent>
                <div className="h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={growthData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fill: "#64748b", fontSize: 12 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: "#64748b", fontSize: 12 }} axisLine={false} tickLine={false} allowDecimals={false} />
                      <Tooltip contentStyle={{ backgroundColor: "#fff", border: "1px solid #e2e8f0", borderRadius: "8px" }} />
                      <Bar dataKey="Clinicas" fill="#6366f1" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[{ label: "Total Clinicas", val: tenants.length }, { label: "Este mes", val: monthCounts[meses[new Date().getMonth()]] || 0 }, { label: "Mes pasado", val: monthCounts[meses[(new Date().getMonth() - 1 + 12) % 12]] || 0 }, { label: "Prom. mensual", val: tenants.length > 0 ? Math.round(tenants.length / Math.max(1, new Date().getMonth() + 1)) : 0 }].map(m => (
                <div key={m.label} className="bg-slate-50 rounded-xl p-3 text-center">
                  <p className="text-xs text-slate-500">{m.label}</p>
                  <p className="text-xl font-bold text-slate-800">{m.val}</p>
                </div>
              ))}
            </div>
          </div>
        );
      case "ingresos":
        return (
          <Card className="bg-white border-slate-200 shadow-sm">
            <CardHeader><CardTitle className="text-sm text-slate-700">Resumen de Ingresos</CardTitle></CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                {[{ label: "MRR", val: `$${mrr.toLocaleString()}` }, { label: "ARR", val: `$${(mrr * 12).toLocaleString()}` }, { label: "Susc. Activas", val: subsActivas }, { label: "Promedio", val: subsActivas > 0 ? `$${Math.round(mrr / subsActivas).toLocaleString()}` : "$0" }].map(m => (
                  <div key={m.label} className="bg-slate-50 rounded-xl p-3 text-center">
                    <p className="text-xs text-slate-500">{m.label}</p>
                    <p className="text-xl font-bold text-emerald-600">{m.val}</p>
                  </div>
                ))}
              </div>
              <div className="space-y-3">
                <p className="text-xs font-medium text-slate-500 uppercase">Ingresos por plan</p>
                {planes.filter(p => planDist[p.nombre]).map(p => (
                  <div key={p.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                    <span className="text-sm text-slate-700">{p.nombre} ({planDist[p.nombre]} clinicas)</span>
                    <span className="text-sm font-bold text-emerald-600">${((planDist[p.nombre] || 0) * p.precio_mensual).toLocaleString()}/mes</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        );
      case "clinicas":
        return (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="bg-white border-slate-200 shadow-sm">
              <CardHeader><CardTitle className="text-sm text-slate-700">Clinicas por Estado</CardTitle></CardHeader>
              <CardContent>
                <div className="h-[250px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={estadoData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} label={({ name, value }) => `${name}: ${value}`}>
                        {estadoData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
            <Card className="bg-white border-slate-200 shadow-sm">
              <CardHeader><CardTitle className="text-sm text-slate-700">Distribucion de Clinicas</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-3 max-h-[280px] overflow-y-auto">
                  {tenants.slice(0, 15).map(t => {
                    const s = suscripciones.find(sc => sc.tenant_id === t.id);
                    const p = s ? planes.find(pp => pp.id === s.plan_id) : null;
                    return (
                      <div key={t.id} className="flex items-center justify-between p-2.5 bg-slate-50 rounded-lg">
                        <div>
                          <p className="text-sm font-medium text-slate-700">{t.nombre_clinica}</p>
                          <p className="text-xs text-slate-400">{t.ciudad || "-"}</p>
                        </div>
                        <Badge className={`text-xs ${t.estado === "Activo" ? "bg-emerald-50 text-emerald-700" : t.estado === "Suspendido" ? "bg-orange-50 text-orange-600" : "bg-slate-100 text-slate-500"}`}>{t.estado}</Badge>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>
        );
      case "planes":
        return (
          <Card className="bg-white border-slate-200 shadow-sm">
            <CardHeader><CardTitle className="text-sm text-slate-700">Distribucion de Clinicas por Plan</CardTitle></CardHeader>
            <CardContent>
              <div className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={planData} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis type="number" tick={{ fill: "#64748b", fontSize: 12 }} axisLine={false} tickLine={false} allowDecimals={false} />
                    <YAxis dataKey="name" type="category" tick={{ fill: "#64748b", fontSize: 12 }} axisLine={false} tickLine={false} width={80} />
                    <Tooltip contentStyle={{ backgroundColor: "#fff", border: "1px solid #e2e8f0", borderRadius: "8px" }} />
                    <Bar dataKey="value" name="Clinicas" radius={[0, 6, 6, 0]}>
                      {planData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        );
      case "suscripciones":
        return (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="bg-white border-slate-200 shadow-sm">
              <CardHeader><CardTitle className="text-sm text-slate-700">Estado de Suscripciones</CardTitle></CardHeader>
              <CardContent>
                <div className="h-[250px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={suscData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} label={({ name, value }) => `${name}: ${value}`}>
                        {suscData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
            <Card className="bg-white border-slate-200 shadow-sm">
              <CardHeader><CardTitle className="text-sm text-slate-700">Suscripciones por Vencer</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-3 max-h-[280px] overflow-y-auto">
                  {suscripciones.filter(s => s.estado === "Activa").slice(0, 10).map(s => {
                    const t = tenants.find(tt => tt.id === s.tenant_id);
                    const p = planes.find(pp => pp.id === s.plan_id);
                    return (
                      <div key={s.id} className="p-3 bg-slate-50 rounded-xl">
                        <div className="flex justify-between">
                          <span className="text-sm font-medium text-slate-700">{t?.nombre_clinica || "-"}</span>
                          <span className="text-xs text-slate-400">{s.fecha_fin || "Sin fecha fin"}</span>
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-xs text-indigo-600">{p?.nombre}</span>
                          <span className="text-xs text-slate-400">${p?.precio_mensual}/mes</span>
                        </div>
                      </div>
                    );
                  })}
                  {suscripciones.filter(s => s.estado === "Activa").length === 0 && <p className="text-slate-400 text-sm text-center py-4">Sin suscripciones activas</p>}
                </div>
              </CardContent>
            </Card>
          </div>
        );
      case "usuarios":
        return (
          <Card className="bg-white border-slate-200 shadow-sm">
            <CardHeader><CardTitle className="text-sm text-slate-700">Resumen de Usuarios ({usuarios.length})</CardTitle></CardHeader>
            <CardContent>
              <div className="space-y-3">
                {["superadmin", "admin_tenant", "admin_empresa", "admin_sede", "operador"].map(rol => {
                  const count = usuarios.filter(u => u.rol === rol).length;
                  if (count === 0) return null;
                  return (
                    <div key={rol} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                      <span className="text-sm text-slate-700">{rol}</span>
                      <div className="flex items-center gap-3">
                        <div className="w-32 bg-slate-200 rounded-full h-2">
                          <div className="h-2 rounded-full bg-indigo-500" style={{ width: `${(count / usuarios.length) * 100}%` }} />
                        </div>
                        <span className="text-sm font-bold text-slate-700 w-10 text-right">{count}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        );
      default:
        return null;
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Reportes</h1>
        <p className="text-slate-500 text-sm mt-1">Analisis y metricas de la plataforma SaaS</p>
      </div>

      {/* Report selector */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {reportes.map(r => (
          <button
            key={r.id}
            onClick={() => setReporteActivo(r.id)}
            className={`flex items-center gap-3 p-3 rounded-xl border transition-colors text-left
              ${reporteActivo === r.id ? "bg-indigo-50 border-indigo-200" : "bg-white border-slate-200 hover:border-slate-300"}`}
          >
            <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${reporteActivo === r.id ? "bg-indigo-100" : "bg-slate-50"}`}>
              <r.icon className={`w-4 h-4 ${reporteActivo === r.id ? "text-indigo-600" : "text-slate-400"}`} />
            </div>
            <div className="min-w-0">
              <p className={`text-sm font-medium truncate ${reporteActivo === r.id ? "text-indigo-700" : "text-slate-700"}`}>{r.label}</p>
              <p className="text-xs text-slate-400 truncate">{r.desc}</p>
            </div>
          </button>
        ))}
      </div>

      {/* Report content */}
      {renderReporte()}
    </div>
  );
}