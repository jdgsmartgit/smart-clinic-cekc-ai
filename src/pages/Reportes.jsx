import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { TrendingUp, Users, Calendar, Package, Loader2, Receipt, Layers, BarChart2 } from "lucide-react";
import ReporteGastos from "@/components/gastos/ReporteGastos";
import ReporteServicios from "@/components/reportes/ReporteServicios";
import ReporteBalance from "@/components/reportes/ReporteBalance";
import ReporteClientes from "@/components/reportes/ReporteClientes";

const COLORS = ["#7EB8B6","#F8A4B8","#6B9FD4","#F8C470","#A78BFA"];

export default function Reportes() {
  const [seccion, setSeccion] = useState("general");
  const { data: pacientes = [], isLoading: loadingP } = useQuery({ queryKey: ["pacientes"], queryFn: () => base44.entities.Patient.list() });
  const { data: citas = [], isLoading: loadingC } = useQuery({ queryKey: ["citas"], queryFn: () => base44.entities.Cita?.list() ?? [] });
  const { data: servicios = [] } = useQuery({
    queryKey: ["servicios"],
    queryFn: async () => (await base44.entities.Servicio.list()).filter(s => s.is_invasive !== true)
  });
  const { data: inventario = [] } = useQuery({ queryKey: ["inventario"], queryFn: () => base44.entities.Inventario.list() });

  const isLoading = loadingP || loadingC;

  // Pacientes por mes
  const pacientesPorMes = (() => {
    const meses = ["Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Sep","Oct","Nov","Dic"];
    const counts = Array(12).fill(0);
    pacientes.forEach(p => { const m = new Date(p.created_date).getMonth(); if(!isNaN(m)) counts[m]++; });
    return meses.map((m, i) => ({ mes: m, pacientes: counts[i] }));
  })();

  // Citas por estado
  const citasEstado = ["Pendiente","Confirmada","Completada","Cancelada"].map(e => ({
    name: e, value: citas.filter(c => c.estado === e).length
  })).filter(d => d.value > 0);

  // Servicios por tipo
  const serviciosTipo = (() => {
    const map = {};
    servicios.forEach(s => { map[s.tipo_servicio] = (map[s.tipo_servicio]||0)+1; });
    return Object.entries(map).map(([name, value]) => ({ name, value }));
  })();

  const stats = [
    { label: "Total Pacientes", value: pacientes.length, icon: Users, color: "text-teal-600", bg: "bg-teal-50" },
    { label: "Citas este mes", value: citas.filter(c => c.fecha?.startsWith(new Date().toISOString().slice(0,7))).length, icon: Calendar, color: "text-blue-600", bg: "bg-blue-50" },
    { label: "Servicios activos", value: servicios.length, icon: Package, color: "text-purple-600", bg: "bg-purple-50" },
    { label: "Pacientes activos", value: pacientes.filter(p => p.status === "Activo").length, icon: TrendingUp, color: "text-green-600", bg: "bg-green-50" },
  ];

  if (isLoading) return <div className="flex justify-center items-center min-h-[400px]"><Loader2 className="w-8 h-8 animate-spin text-teal-500" /></div>;

  return (
    <div className="p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center gap-2 border-b border-slate-100 pb-4">
        <button onClick={() => setSeccion("general")} className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${seccion === "general" ? "bg-teal-50 text-teal-700" : "text-slate-500 hover:bg-slate-50"}`}>General</button>
        <button onClick={() => setSeccion("gastos")} className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all ${seccion === "gastos" ? "bg-red-50 text-red-700" : "text-slate-500 hover:bg-slate-50"}`}><Receipt className="w-4 h-4" /> Gastos</button>
        <button onClick={() => setSeccion("servicios")} className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all ${seccion === "servicios" ? "bg-teal-50 text-teal-700" : "text-slate-500 hover:bg-slate-50"}`}><Layers className="w-4 h-4" /> Servicios</button>
        <button onClick={() => setSeccion("balance")} className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all ${seccion === "balance" ? "bg-teal-50 text-teal-700" : "text-slate-500 hover:bg-slate-50"}`}><BarChart2 className="w-4 h-4" /> Balance</button>
        <button onClick={() => setSeccion("clientes")} className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all ${seccion === "clientes" ? "bg-teal-50 text-teal-700" : "text-slate-500 hover:bg-slate-50"}`}><Users className="w-4 h-4" /> Clientes</button>
      </div>
      {seccion === "gastos" && <div className="pb-6"><ReporteGastos /></div>}
      {seccion === "servicios" && <div className="pb-6"><ReporteServicios /></div>}
      {seccion === "balance" && <div className="pb-6"><ReporteBalance /></div>}
      {seccion === "clientes" && <div className="pb-6"><ReporteClientes /></div>}
      {seccion === "general" && <>
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Reportes</h1>
        <p className="text-slate-500 text-sm mt-1">Métricas y estadísticas del negocio</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {stats.map(s => (
          <div key={s.label} className={`${s.bg} rounded-2xl p-5 border border-white shadow-sm`}>
            <div className="flex items-center justify-between mb-3">
              <s.icon className={`w-5 h-5 ${s.color}`} />
            </div>
            <p className={`text-3xl font-bold ${s.color}`}>{s.value}</p>
            <p className="text-sm text-slate-600 mt-1">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
          <h3 className="font-semibold text-slate-800 mb-4">Nuevos Pacientes por Mes</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={pacientesPorMes}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="mes" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="pacientes" fill="#7EB8B6" radius={[6,6,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
          <h3 className="font-semibold text-slate-800 mb-4">Citas por Estado</h3>
          {citasEstado.length === 0 ? <div className="flex items-center justify-center h-[220px] text-slate-400">No hay datos de citas</div> : (
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={citasEstado} cx="50%" cy="50%" outerRadius={80} dataKey="value" label={({ name, value }) => `${name}: ${value}`} labelLine={false}>
                  {citasEstado.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
          <h3 className="font-semibold text-slate-800 mb-4">Servicios por Tipo</h3>
          {serviciosTipo.length === 0 ? <div className="flex items-center justify-center h-[220px] text-slate-400">No hay servicios registrados</div> : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={serviciosTipo} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis type="number" tick={{ fontSize: 12 }} allowDecimals={false} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 12 }} width={90} />
                <Tooltip />
                <Bar dataKey="value" fill="#F8A4B8" radius={[0,6,6,0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
          <h3 className="font-semibold text-slate-800 mb-4">Resumen de Inventario</h3>
          <div className="space-y-3">
            {inventario.slice(0,6).map(item => (
              <div key={item.id} className="flex items-center justify-between">
                <span className="text-sm text-slate-700 truncate flex-1">{item.nombre}</span>
                <div className="flex items-center gap-2 ml-3">
                  <div className="w-24 bg-slate-100 rounded-full h-2">
                    <div className="bg-teal-400 h-2 rounded-full" style={{ width: `${Math.min(100, (Number(item.stock_actual)/Math.max(1, Number(item.stock_minimo)*3))*100)}%` }} />
                  </div>
                  <span className={`text-xs font-medium w-12 text-right ${Number(item.stock_actual) <= Number(item.stock_minimo) ? "text-red-500" : "text-slate-600"}`}>{item.stock_actual} {item.unidad}</span>
                </div>
              </div>
            ))}
            {inventario.length === 0 && <p className="text-center text-slate-400 py-8">No hay productos en inventario</p>}
          </div>
        </div>
      </div>
      </>}
    </div>
  );
}