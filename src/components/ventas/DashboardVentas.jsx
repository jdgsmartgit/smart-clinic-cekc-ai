import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { fmtFechaHora, fmtMonto } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";
import { BarChart, Bar, PieChart, Pie, Cell, ResponsiveContainer, XAxis, YAxis, Tooltip } from "recharts";
import { ShoppingBag, FileText, Archive, Users, TrendingUp } from "lucide-react";

const COLORS = ["#14b8a6","#8b5cf6","#f59e0b","#ef4444","#3b82f6","#10b981"];

export default function DashboardVentas() {
  const { config: regionalConfig } = useRegional();
  const fmt = (n) => fmtMonto(n, regionalConfig);
  const { data: ordenes = [] } = useQuery({ queryKey: ["ordenes_venta"], queryFn: () => base44.entities.OrdenVenta.list() });
  const { data: facturas = [] } = useQuery({ queryKey: ["facturas_todas"], queryFn: () => base44.entities.Factura.list() });
  const { data: lineas = [] } = useQuery({ queryKey: ["lineas_orden"], queryFn: () => base44.entities.LineaOrden.list() });
  const { data: trans = [] } = useQuery({ queryKey: ["transacciones"], queryFn: () => base44.entities.TransaccionPago.list("-created_date") });

  const ordenesComp = ordenes.filter(o => o.estado === "Completada");
  const totalFacturado = facturas.reduce((s, f) => s + (f.total || 0), 0);
  const archivadas = facturas.filter(f => f.archivada);
  
  // Top servicios/productos
  const topPorTipo = (tipo) => {
    const map = {};
    lineas.filter(l => l.tipo === tipo).forEach(l => { map[l.nombre] = (map[l.nombre] || 0) + l.cantidad; });
    return Object.entries(map).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([name,value])=>({name,value}));
  };

  // Top clientes por monto — basado en facturas reales
  const topClientesMonto = () => {
    const map = {};
    facturas.forEach(f => { if (f.cliente_nombre) map[f.cliente_nombre] = (map[f.cliente_nombre] || 0) + (f.total || 0); });
    return Object.entries(map).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([name,value])=>({name,value}));
  };

  // Ventas por método
  const ventasPorMetodo = () => {
    const map = {};
    trans.forEach(t => { map[t.metodo] = (map[t.metodo] || 0) + (t.monto || 0); });
    return Object.entries(map).map(([name,value])=>({name,value}));
  };

  // Ventas por tipo
  const tiposVenta = ["Servicio","Producto","Membresía","Tarjeta Regalo"].map(tipo => ({
    tipo,
    cantidad: lineas.filter(l=>l.tipo===tipo).reduce((s,l)=>s+l.cantidad,0),
    total: lineas.filter(l=>l.tipo===tipo).reduce((s,l)=>s+(l.subtotal||0),0)
  }));

  const stats = [
    { label: "Órdenes Completadas", value: ordenesComp.length, sub: fmt(ordenesComp.reduce((s,o)=>s+(o.total||0),0)) + " total", icon: ShoppingBag, bg: "bg-teal-50", color: "text-teal-700" },
    { label: "Facturas Emitidas", value: facturas.filter(f=>!f.archivada).length, sub: fmt(totalFacturado) + " facturado", icon: FileText, bg: "bg-purple-50", color: "text-purple-700" },
    { label: "Facturas Archivadas", value: archivadas.length, sub: fmt(archivadas.reduce((s,f)=>s+(f.total||0),0)) + " en deuda", icon: Archive, bg: "bg-orange-50", color: "text-orange-700" },
    { label: "Ventas por Personal", value: [...new Set(lineas.map(l=>l.vendedor).filter(Boolean))].length, sub: fmt(trans.reduce((s,t)=>s+(t.monto||0),0)) + " recaudado", icon: Users, bg: "bg-blue-50", color: "text-blue-700" },
  ];

  const metodoData = ventasPorMetodo();
  const topServicios = topPorTipo("Servicio");
  const topProductos = topPorTipo("Producto");
  const topClientes = topClientesMonto();

  return (
    <div className="p-6 space-y-6">
      <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2"><TrendingUp className="w-5 h-5 text-teal-500" /> Dashboard de Ventas</h2>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map(s => (
          <div key={s.label} className={`${s.bg} rounded-2xl p-4 flex gap-3 items-start`}>
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center bg-white/60`}><s.icon className={`w-5 h-5 ${s.color}`} /></div>
            <div><p className={`text-2xl font-bold ${s.color}`}>{s.value}</p><p className="text-xs text-slate-600 mt-0.5">{s.label}</p><p className="text-xs text-slate-400">{s.sub}</p></div>
          </div>
        ))}
      </div>

      {/* Charts row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-slate-100 p-5">
          <h3 className="font-semibold text-slate-700 mb-4 flex items-center gap-2">⚡ Top Servicios Más Vendidos</h3>
          {topServicios.length === 0 ? <p className="text-sm text-slate-400 text-center py-6">Sin datos</p> : (
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={topServicios} layout="vertical">
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={100} />
                <Tooltip />
                <Bar dataKey="value" fill="#14b8a6" radius={[0,4,4,0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
        <div className="bg-white rounded-2xl border border-slate-100 p-5">
          <h3 className="font-semibold text-slate-700 mb-4 flex items-center gap-2">📦 Top Productos Más Vendidos</h3>
          {topProductos.length === 0 ? <p className="text-sm text-slate-400 text-center py-6">Sin datos</p> : (
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={topProductos} layout="vertical">
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={100} />
                <Tooltip />
                <Bar dataKey="value" fill="#8b5cf6" radius={[0,4,4,0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Charts row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-slate-100 p-5">
          <h3 className="font-semibold text-slate-700 mb-4 flex items-center gap-2">🏆 Top Clientes por Facturación</h3>
          {topClientes.length === 0 ? <p className="text-sm text-slate-400 text-center py-6">Sin datos</p> : (
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={topClientes}>
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip formatter={v => fmt(v)} />
                <Bar dataKey="value" radius={[4,4,0,0]}>{topClientes.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
        <div className="bg-white rounded-2xl border border-slate-100 p-5">
          <h3 className="font-semibold text-slate-700 mb-4 flex items-center gap-2">💵 Ventas por Método de Pago</h3>
          {metodoData.length === 0 ? <p className="text-sm text-slate-400 text-center py-6">Sin datos</p> : (
            <div className="flex items-center gap-4">
              <ResponsiveContainer width={160} height={160}>
                <PieChart><Pie data={metodoData} cx="50%" cy="50%" innerRadius={50} outerRadius={75} dataKey="value">{metodoData.map((_,i)=><Cell key={i} fill={COLORS[i%COLORS.length]}/>)}</Pie></PieChart>
              </ResponsiveContainer>
              <div className="space-y-1.5 flex-1">
                {metodoData.map((m, i) => (
                  <div key={m.name} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full" style={{background:COLORS[i%COLORS.length]}} /><span className="text-slate-600">{m.name}</span></div>
                    <span className="font-semibold text-slate-800">{fmt(m.value)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Ventas por tipo */}
      <div className="bg-white rounded-2xl border border-slate-100 p-5">
        <h3 className="font-semibold text-slate-700 mb-4">📊 Ventas por Categoría</h3>
        <table className="w-full text-sm">
          <thead><tr className="border-b border-slate-100">{["Categoría","Cantidad","Total"].map(h=><th key={h} className="text-left pb-2 text-xs text-slate-500 font-semibold uppercase">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-50">
            {tiposVenta.map((t,i) => (
              <tr key={t.tipo} className="hover:bg-slate-50">
                <td className="py-3 font-medium text-slate-700 flex items-center gap-2"><div className="w-3 h-3 rounded-full" style={{background:COLORS[i%COLORS.length]}} />{t.tipo}</td>
                <td className="py-3 text-slate-600">{t.cantidad}</td>
                <td className="py-3 font-semibold text-slate-800">{fmt(t.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Últimos pagos */}
      <div className="bg-white rounded-2xl border border-slate-100 p-5">
        <h3 className="font-semibold text-slate-700 mb-4">💳 Últimos Pagos Recibidos</h3>
        <table className="w-full text-sm">
          <thead><tr className="border-b border-slate-100">{["Factura","Cliente","Método","Monto","Fecha"].map(h=><th key={h} className="text-left pb-2 text-xs text-slate-500 font-semibold uppercase">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-50">
            {trans.slice(0,10).map(t => (
              <tr key={t.id} className="hover:bg-slate-50">
                <td className="py-2 font-mono text-teal-600 font-bold">{t.factura_numero}</td>
                <td className="py-2 text-slate-700">{t.cliente_nombre}</td>
                <td className="py-2 text-slate-600">{t.metodo}</td>
                <td className="py-2 font-semibold text-teal-700">{fmt(t.monto)}</td>
                <td className="py-2 text-slate-400 text-xs">{fmtFechaHora(t.fecha || t.created_date, regionalConfig)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}