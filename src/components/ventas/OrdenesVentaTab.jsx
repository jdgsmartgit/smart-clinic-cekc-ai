import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Search, Download, Eye } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const fmt = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0 }).format(n || 0);
const STATUS_COLORS = { Borrador: "bg-slate-100 text-slate-600", Completada: "bg-green-100 text-green-700", Cancelada: "bg-red-100 text-red-700" };

export default function OrdenesVentaTab() {
  const [search, setSearch] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("Todos");

  const { data: ordenes = [] } = useQuery({ queryKey: ["ordenes_venta"], queryFn: () => base44.entities.OrdenVenta.list("-created_date") });
  const { data: facturas = [] } = useQuery({ queryKey: ["facturas_todas"], queryFn: () => base44.entities.Factura.list() });

  const filtradas = ordenes.filter(o => {
    const matchSearch = (o.numero || "").toLowerCase().includes(search.toLowerCase()) || (o.cliente_nombre || "").toLowerCase().includes(search.toLowerCase());
    const matchEstado = filtroEstado === "Todos" || o.estado === filtroEstado;
    return matchSearch && matchEstado;
  });

  const getFac = (ovId) => facturas.find(f => f.orden_id === ovId);

  const exportCSV = () => {
    const rows = [["N° Orden","Cliente","Total","Estado","Factura","Fecha"],...filtradas.map(o => [o.numero, o.cliente_nombre, o.total, o.estado, getFac(o.id)?.numero || "", o.created_date?.slice(0,10) || ""])];
    const csv = rows.map(r => r.join(",")).join("\n");
    const a = document.createElement("a"); a.href = "data:text/csv;charset=utf-8," + encodeURIComponent(csv); a.download = "ordenes.csv"; a.click();
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">📋 Órdenes de Venta</h2>
        <Button variant="outline" size="sm" onClick={exportCSV} className="rounded-xl gap-2"><Download className="w-4 h-4" /> Exportar</Button>
      </div>
      <div className="flex gap-3 flex-wrap">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por Nº orden o cliente..." className="pl-9 rounded-xl" />
        </div>
        <Select value={filtroEstado} onValueChange={setFiltroEstado}>
          <SelectTrigger className="w-36 rounded-xl"><SelectValue /></SelectTrigger>
          <SelectContent>{["Todos","Borrador","Completada","Cancelada"].map(e=><SelectItem key={e} value={e}>{e}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-100">
            <tr>{["Nº Orden","Cliente","Estado","Total","Factura No","Fecha","Acciones"].map(h=><th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {filtradas.length === 0 && <tr><td colSpan={7} className="text-center py-10 text-slate-400">No hay órdenes</td></tr>}
            {filtradas.map(o => {
              const fac = getFac(o.id);
              return (
                <tr key={o.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-teal-600 font-bold">{o.numero}</td>
                  <td className="px-4 py-3 text-slate-700">{o.cliente_nombre}</td>
                  <td className="px-4 py-3"><Badge className={STATUS_COLORS[o.estado]}>{o.estado}</Badge></td>
                  <td className="px-4 py-3 font-semibold">{fmt(o.total)}</td>
                  <td className="px-4 py-3">{fac ? <span className="text-teal-600 font-mono font-bold">{fac.numero}</span> : <span className="text-slate-300">—</span>}</td>
                  <td className="px-4 py-3 text-slate-500">{o.created_date?.slice(0,10)}</td>
                  <td className="px-4 py-3"><button className="p-1.5 hover:bg-slate-100 rounded-lg"><Eye className="w-4 h-4 text-slate-400" /></button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}