import React, { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { motion } from "framer-motion";
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis,
  CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from "recharts";
import {
  ShoppingCart, Receipt, Archive, Users, TrendingUp, DollarSign,
  Package, Layers, Star, Gift, Settings, Sparkles, Award, Filter, Loader2
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

const fmt = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(n || 0);
const COLORS = ["#10b981", "#3b82f6", "#8b5cf6", "#f59e0b", "#ef4444", "#06b6d4", "#ec4899"];

const ALL_WIDGETS = [
  "card_ordenes", "card_facturas", "card_archivadas", "card_personal",
  "chart_top_servicios", "chart_top_productos", "chart_mejores_clientes_monto",
  "chart_mejores_clientes_compras", "table_servicios", "table_productos",
  "table_membresias", "table_tarjetas", "table_metodos_pago", "chart_pagos_recientes"
];

const WIDGET_LABELS = {
  card_ordenes: "Tarjeta Órdenes", card_facturas: "Tarjeta Facturas",
  card_archivadas: "Tarjeta Archivadas", card_personal: "Tarjeta Personal",
  chart_top_servicios: "Top Servicios", chart_top_productos: "Top Productos",
  chart_mejores_clientes_monto: "Mejores Clientes (Monto)", chart_mejores_clientes_compras: "Clientes con más Compras",
  table_servicios: "Tabla Servicios", table_productos: "Tabla Productos",
  table_membresias: "Tabla Membresías", table_tarjetas: "Tabla Tarjetas Regalo",
  table_metodos_pago: "Métodos de Pago", chart_pagos_recientes: "Últimos Pagos"
};

function StatCard({ title, value, sub, icon: Icon, color, onClick }) {
  return (
    <motion.div whileHover={{ y: -2, scale: 1.01 }} onClick={onClick} className={`bg-white rounded-2xl p-5 shadow-sm border border-slate-100 cursor-pointer group`}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-slate-500">{title}</p>
          <p className={`text-2xl font-bold mt-1 ${color}`}>{value}</p>
          {sub && <p className="text-xs text-slate-400 mt-1">{sub}</p>}
        </div>
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center bg-gradient-to-br ${color.includes("emerald") ? "from-emerald-100 to-teal-100" : color.includes("blue") ? "from-blue-100 to-indigo-100" : color.includes("purple") ? "from-purple-100 to-pink-100" : "from-orange-100 to-amber-100"} group-hover:scale-110 transition-transform`}>
          <Icon className={`w-5 h-5 ${color}`} />
        </div>
      </div>
    </motion.div>
  );
}

export default function DashboardVentas({ onNuevaVenta }) {
  const queryClient = useQueryClient();
  const [customizing, setCustomizing] = useState(false);
  const [periodo, setPeriodo] = useState("30");
  const [visibleWidgets, setVisibleWidgets] = useState(ALL_WIDGETS);

  const { data: ordenes = [] } = useQuery({ queryKey: ["ordenes_venta"], queryFn: () => base44.entities.OrdenVenta.list("-created_date", 500) });
  const { data: facturas = [] } = useQuery({ queryKey: ["facturas_venta"], queryFn: () => base44.entities.FacturaVenta.filter({ archivada: false }) });
  const { data: archivadas = [] } = useQuery({ queryKey: ["facturas_archivadas"], queryFn: () => base44.entities.FacturaVenta.filter({ archivada: true }) });
  const { data: pagos = [] } = useQuery({ queryKey: ["pagos_venta"], queryFn: () => base44.entities.PagoVenta.list("-created_date", 500) });
  const { data: items = [] } = useQuery({ queryKey: ["items_orden"], queryFn: () => base44.entities.ItemOrdenVenta.list("-created_date", 1000) });

  const { data: ventasConfig } = useQuery({
    queryKey: ["ventas_config"],
    queryFn: async () => { const me = await base44.auth.me(); const c = await base44.entities.VentasConfig.filter({ user_id: me.id }); return c[0] || null; }
  });

  const saveConfig = async () => {
    const me = await base44.auth.me();
    const configs = await base44.entities.VentasConfig.filter({ user_id: me.id });
    if (configs.length) await base44.entities.VentasConfig.update(configs[0].id, { dashboard_widgets: visibleWidgets });
    else await base44.entities.VentasConfig.create({ user_id: me.id, dashboard_widgets: visibleWidgets });
    toast.success("Dashboard guardado");
    setCustomizing(false);
    queryClient.invalidateQueries({ queryKey: ["ventas_config"] });
  };

  const diasAtras = parseInt(periodo);
  const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - diasAtras);

  const facturasFiltradas = useMemo(() => facturas.filter(f => f.fecha_factura && new Date(f.fecha_factura) >= cutoff), [facturas, periodo]);
  const pagosFiltrados = useMemo(() => pagos.filter(p => p.fecha_pago && new Date(p.fecha_pago) >= cutoff), [pagos, periodo]);

  const totalFacturado = useMemo(() => facturasFiltradas.reduce((s, f) => s + (f.total || 0), 0), [facturasFiltradas]);
  const totalRecaudado = useMemo(() => pagosFiltrados.reduce((s, p) => s + (p.monto || 0), 0), [pagosFiltrados]);
  const totalPendiente = useMemo(() => facturasFiltradas.filter(f => f.estado_pago !== "Pagada Total").reduce((s, f) => s + (f.saldo || 0), 0), [facturasFiltradas]);

  // Top servicios/productos from items
  const topServicios = useMemo(() => {
    const map = {}; items.filter(i => i.tipo === "Servicio").forEach(i => { map[i.nombre] = (map[i.nombre] || 0) + (i.subtotal || 0); });
    return Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([nombre, total]) => ({ nombre: nombre.length > 20 ? nombre.slice(0, 18) + "..." : nombre, total }));
  }, [items]);

  const topProductos = useMemo(() => {
    const map = {}; items.filter(i => i.tipo === "Producto").forEach(i => { map[i.nombre] = (map[i.nombre] || 0) + (i.cantidad || 1); });
    return Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([nombre, cantidad]) => ({ nombre, cantidad }));
  }, [items]);

  const topClientesMonto = useMemo(() => {
    const map = {}; facturas.forEach(f => { map[f.cliente_nombre || "—"] = (map[f.cliente_nombre || "—"] || 0) + (f.total || 0); });
    return Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([nombre, total]) => ({ nombre, total }));
  }, [facturas]);

  const topClientesCompras = useMemo(() => {
    const map = {}; facturas.forEach(f => { map[f.cliente_nombre || "—"] = (map[f.cliente_nombre || "—"] || 0) + 1; });
    return Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([nombre, compras]) => ({ nombre, compras }));
  }, [facturas]);

  const byMetodoPago = useMemo(() => {
    const map = {}; pagosFiltrados.forEach(p => { map[p.metodo_pago_nombre] = (map[p.metodo_pago_nombre] || 0) + (p.monto || 0); });
    return Object.entries(map).map(([nombre, monto], i) => ({ nombre, monto, fill: COLORS[i % COLORS.length] }));
  }, [pagosFiltrados]);

  const pagosRecientes = useMemo(() => {
    const map = {};
    pagosFiltrados.sort((a, b) => new Date(a.fecha_pago) - new Date(b.fecha_pago)).forEach(p => {
      map[p.fecha_pago] = (map[p.fecha_pago] || 0) + (p.monto || 0);
    });
    return Object.entries(map).slice(-14).map(([fecha, monto]) => ({ fecha: fecha.slice(5), monto }));
  }, [pagosFiltrados]);

  const tableByTipo = (tipo) => {
    const map = {}; items.filter(i => i.tipo === tipo).forEach(i => { if (!map[i.nombre]) map[i.nombre] = { nombre: i.nombre, cantidad: 0, total: 0 }; map[i.nombre].cantidad += (i.cantidad || 1); map[i.nombre].total += (i.subtotal || 0); });
    return Object.values(map).sort((a, b) => b.total - a.total).slice(0, 10);
  };

  const show = (id) => visibleWidgets.includes(id);

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2"><Sparkles className="w-6 h-6 text-emerald-600" /> Dashboard de Ventas</h2>
        <div className="flex gap-2 flex-wrap">
          <Select value={periodo} onValueChange={setPeriodo}>
            <SelectTrigger className="w-40 rounded-xl"><Filter className="w-3.5 h-3.5 mr-1" /><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="7">Últimos 7 días</SelectItem>
              <SelectItem value="30">Últimos 30 días</SelectItem>
              <SelectItem value="90">Últimos 90 días</SelectItem>
              <SelectItem value="365">Último año</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={() => setCustomizing(!customizing)} className="rounded-xl"><Settings className="w-4 h-4 mr-1" />Personalizar</Button>
          <Button onClick={onNuevaVenta} className="bg-emerald-500 text-white rounded-xl"><ShoppingCart className="w-4 h-4 mr-1" />Nueva Venta</Button>
        </div>
      </div>

      {customizing && (
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
          <h4 className="font-semibold text-slate-700 mb-3">Widgets visibles</h4>
          <div className="flex flex-wrap gap-2">
            {ALL_WIDGETS.map(w => (
              <button key={w} onClick={() => setVisibleWidgets(p => p.includes(w) ? p.filter(x => x !== w) : [...p, w])} className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${visibleWidgets.includes(w) ? "bg-emerald-500 text-white" : "bg-slate-100 text-slate-600"}`}>{WIDGET_LABELS[w]}</button>
            ))}
          </div>
          <Button size="sm" onClick={saveConfig} className="mt-3 bg-emerald-500 text-white rounded-xl">Guardar</Button>
        </motion.div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {show("card_ordenes") && <StatCard title="Órdenes de Venta" value={ordenes.filter(o => o.estado !== "Cancelada").length} sub={`${ordenes.filter(o => o.estado === "Borrador").length} borradores`} icon={ShoppingCart} color="text-emerald-600" />}
        {show("card_facturas") && <StatCard title="Facturado (período)" value={fmt(totalFacturado)} sub={`${facturasFiltradas.length} facturas`} icon={Receipt} color="text-blue-600" />}
        {show("card_archivadas") && <StatCard title="Deuda Abandonada" value={fmt(archivadas.reduce((s, f) => s + (f.saldo || 0), 0))} sub={`${archivadas.length} facturas archivadas`} icon={Archive} color="text-orange-600" />}
        {show("card_personal") && <StatCard title="Recaudado (período)" value={fmt(totalRecaudado)} sub={`Pendiente: ${fmt(totalPendiente)}`} icon={TrendingUp} color="text-purple-600" />}
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {show("chart_top_servicios") && topServicios.length > 0 && (
          <motion.div whileHover={{ y: -1 }} className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
            <h4 className="font-semibold text-slate-800 mb-4 flex items-center gap-2"><Layers className="w-4 h-4 text-emerald-600" />Top Servicios Vendidos</h4>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={topServicios} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis type="number" tick={{ fontSize: 10 }} tickFormatter={v => `$${(v / 1000).toFixed(0)}k`} />
                <YAxis dataKey="nombre" type="category" tick={{ fontSize: 10 }} width={90} />
                <Tooltip formatter={v => fmt(v)} />
                <Bar dataKey="total" fill="#10b981" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </motion.div>
        )}

        {show("chart_top_productos") && topProductos.length > 0 && (
          <motion.div whileHover={{ y: -1 }} className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
            <h4 className="font-semibold text-slate-800 mb-4 flex items-center gap-2"><Package className="w-4 h-4 text-blue-600" />Top Productos Vendidos</h4>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={topProductos} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis type="number" tick={{ fontSize: 10 }} />
                <YAxis dataKey="nombre" type="category" tick={{ fontSize: 10 }} width={90} />
                <Tooltip />
                <Bar dataKey="cantidad" fill="#3b82f6" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </motion.div>
        )}
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {show("chart_mejores_clientes_monto") && topClientesMonto.length > 0 && (
          <motion.div whileHover={{ y: -1 }} className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
            <h4 className="font-semibold text-slate-800 mb-4 flex items-center gap-2"><Award className="w-4 h-4 text-amber-500" />Top Clientes por Facturación</h4>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={topClientesMonto}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="nombre" tick={{ fontSize: 9 }} />
                <YAxis tick={{ fontSize: 10 }} tickFormatter={v => `$${(v / 1000).toFixed(0)}k`} />
                <Tooltip formatter={v => fmt(v)} />
                <Bar dataKey="total" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </motion.div>
        )}

        {show("chart_mejores_clientes_compras") && topClientesCompras.length > 0 && (
          <motion.div whileHover={{ y: -1 }} className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
            <h4 className="font-semibold text-slate-800 mb-4 flex items-center gap-2"><Users className="w-4 h-4 text-purple-600" />Top Clientes por Compras</h4>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={topClientesCompras}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="nombre" tick={{ fontSize: 9 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="compras" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </motion.div>
        )}
      </div>

      {/* Pagos recientes + Métodos de pago */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {show("chart_pagos_recientes") && pagosRecientes.length > 0 && (
          <motion.div whileHover={{ y: -1 }} className="lg:col-span-2 bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
            <h4 className="font-semibold text-slate-800 mb-4 flex items-center gap-2"><TrendingUp className="w-4 h-4 text-emerald-600" />Pagos Recientes</h4>
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={pagosRecientes}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="fecha" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} tickFormatter={v => `$${(v / 1000).toFixed(0)}k`} />
                <Tooltip formatter={v => fmt(v)} />
                <Line type="monotone" dataKey="monto" stroke="#10b981" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </motion.div>
        )}

        {show("table_metodos_pago") && byMetodoPago.length > 0 && (
          <motion.div whileHover={{ y: -1 }} className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
            <h4 className="font-semibold text-slate-800 mb-4 flex items-center gap-2"><DollarSign className="w-4 h-4 text-teal-600" />Por Método de Pago</h4>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={byMetodoPago} dataKey="monto" nameKey="nombre" cx="50%" cy="50%" outerRadius={70} label={({ nombre, percent }) => `${nombre} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                  {byMetodoPago.map((entry, i) => <Cell key={i} fill={entry.fill} />)}
                </Pie>
                <Tooltip formatter={v => fmt(v)} />
              </PieChart>
            </ResponsiveContainer>
          </motion.div>
        )}
      </div>

      {/* Tables */}
      {["Servicio", "Producto", "Membresía", "Tarjeta Regalo"].map((tipo, ti) => {
        const widgetId = ["table_servicios", "table_productos", "table_membresias", "table_tarjetas"][ti];
        const data = tableByTipo(tipo);
        if (!show(widgetId) || data.length === 0) return null;
        const ICONS = [Layers, Package, Star, Gift];
        const Icon = ICONS[ti];
        const colorClasses = ["text-emerald-600", "text-blue-600", "text-amber-600", "text-purple-600"];
        return (
          <motion.div key={tipo} whileHover={{ y: -1 }} className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
            <h4 className="font-semibold text-slate-800 mb-4 flex items-center gap-2"><Icon className={`w-4 h-4 ${colorClasses[ti]}`} />Ventas por {tipo}</h4>
            <table className="w-full">
              <thead><tr className="border-b border-slate-100">{["Nombre", "Cantidad", "Total"].map(h => <th key={h} className="text-left py-2 text-xs font-semibold text-slate-500 uppercase">{h}</th>)}</tr></thead>
              <tbody>{data.map((row, i) => <tr key={i} className="border-b border-slate-50 hover:bg-slate-50"><td className="py-2 text-sm text-slate-800">{row.nombre}</td><td className="py-2 text-sm text-slate-600">{row.cantidad}</td><td className="py-2 text-sm font-semibold text-emerald-700">{fmt(row.total)}</td></tr>)}</tbody>
            </table>
          </motion.div>
        );
      })}
    </motion.div>
  );
}