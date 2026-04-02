import React, { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { motion } from "framer-motion";
import { CreditCard, Search, Download, TrendingUp, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const fmt = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(n || 0);

const METHOD_COLORS = { Efectivo: "bg-green-100 text-green-700", "Tarjeta débito": "bg-blue-100 text-blue-700", "Tarjeta crédito": "bg-purple-100 text-purple-700", Transferencia: "bg-teal-100 text-teal-700", "Nequi/Daviplata": "bg-pink-100 text-pink-700" };

export default function Transacciones() {
  const [search, setSearch] = useState("");
  const [metodoFilter, setMetodoFilter] = useState("all");
  const [exportFmt, setExportFmt] = useState("");

  const { data: pagos = [], isLoading } = useQuery({ queryKey: ["pagos_venta"], queryFn: () => base44.entities.PagoVenta.list("-created_date", 200) });
  const { data: metodos = [] } = useQuery({ queryKey: ["metodos_pago"], queryFn: () => base44.entities.MetodoPago.list() });

  const filtered = useMemo(() => pagos.filter(p => {
    const ms = !search || (p.cliente_nombre || "").toLowerCase().includes(search.toLowerCase()) || (p.factura_id || "").includes(search);
    const mm = metodoFilter === "all" || p.metodo_pago_nombre === metodoFilter;
    return ms && mm;
  }), [pagos, search, metodoFilter]);

  const totalFiltrado = useMemo(() => filtered.reduce((s, p) => s + (p.monto || 0), 0), [filtered]);

  const byMetodo = useMemo(() => {
    const map = {};
    filtered.forEach(p => { map[p.metodo_pago_nombre] = (map[p.metodo_pago_nombre] || 0) + p.monto; });
    return map;
  }, [filtered]);

  const handleExport = () => {
    if (!exportFmt) return;
    const headers = "Factura\tCliente\tMétodo\tMonto\tFecha\tReferencia\n";
    const rows = filtered.map(p => `${p.factura_id}\t${p.cliente_nombre}\t${p.metodo_pago_nombre}\t${p.monto}\t${p.fecha_pago}\t${p.referencia || ""}`).join("\n");
    if (exportFmt === "json") { const a = document.createElement("a"); a.href = "data:application/json," + encodeURIComponent(JSON.stringify(filtered, null, 2)); a.download = "transacciones.json"; a.click(); }
    else { const a = document.createElement("a"); a.href = `data:text/${exportFmt === "csv" ? "csv" : "plain"},` + encodeURIComponent(headers.replace(/\t/g, exportFmt === "csv" ? "," : "\t") + rows.replace(/\t/g, exportFmt === "csv" ? "," : "\t")); a.download = `transacciones.${exportFmt === "excel" ? "xls" : "csv"}`; a.click(); }
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2"><CreditCard className="w-6 h-6 text-emerald-600" /> Transacciones de Pago</h2>
        <div className="text-sm font-semibold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-xl border border-emerald-100"><TrendingUp className="w-4 h-4 inline mr-1" />{fmt(totalFiltrado)}</div>
      </div>

      {/* Resumen por método */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {Object.entries(byMetodo).map(([metodo, total]) => (
          <div key={metodo} className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100">
            <p className="text-xs text-slate-500">{metodo}</p>
            <p className="text-lg font-bold text-slate-800 mt-1">{fmt(total)}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar..." className="pl-9 rounded-xl" />
        </div>
        <Select value={metodoFilter} onValueChange={setMetodoFilter}>
          <SelectTrigger className="w-44 rounded-xl"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos los métodos</SelectItem>
            {metodos.map(m => <SelectItem key={m.id} value={m.nombre}>{m.nombre}</SelectItem>)}
          </SelectContent>
        </Select>
        <div className="flex gap-1">
          <Select value={exportFmt} onValueChange={setExportFmt}>
            <SelectTrigger className="w-28 rounded-xl"><SelectValue placeholder="Exportar" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="csv">CSV</SelectItem>
              <SelectItem value="excel">Excel</SelectItem>
              <SelectItem value="json">JSON/PowerBI</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={handleExport} className="rounded-xl"><Download className="w-4 h-4" /></Button>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        {isLoading ? <div className="flex justify-center py-12"><Loader2 className="w-8 h-8 animate-spin text-emerald-500" /></div> :
          filtered.length === 0 ? <div className="text-center py-12 text-slate-400"><CreditCard className="w-10 h-10 mx-auto mb-2 opacity-30" /><p>No hay transacciones</p></div> : (
            <table className="w-full">
              <thead className="bg-slate-50 border-b border-slate-100">
                <tr>{["Factura", "Cliente", "Método", "Monto", "Fecha", "Referencia"].map(h => <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {filtered.map(p => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-xs text-slate-600 font-mono">{p.factura_id?.slice(0, 8)}...</td>
                    <td className="px-4 py-3 text-sm text-slate-700">{p.cliente_nombre || "—"}</td>
                    <td className="px-4 py-3"><Badge className={METHOD_COLORS[p.metodo_pago_nombre] || "bg-slate-100 text-slate-600"}>{p.metodo_pago_nombre}</Badge></td>
                    <td className="px-4 py-3 text-sm font-semibold text-emerald-700">{fmt(p.monto)}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{p.fecha_pago}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{p.referencia || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </div>
    </motion.div>
  );
}