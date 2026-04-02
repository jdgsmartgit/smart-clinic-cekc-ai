import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Search, Download, Archive, RotateCcw, Eye } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";

const fmt = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0 }).format(n || 0);
const ESTADO_F = { Facturada: "bg-green-100 text-green-700", "Sin facturar": "bg-slate-100 text-slate-600", Cancelada: "bg-red-100 text-red-700", Reembolsada: "bg-purple-100 text-purple-700" };
const ESTADO_P = { "Pagada Total": "bg-green-100 text-green-700", "Pagada Parcial": "bg-yellow-100 text-yellow-700", Pendiente: "bg-orange-100 text-orange-700" };

export default function FacturasTab({ archivadas = false }) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("Todos");
  const { data: facturas = [] } = useQuery({ queryKey: ["facturas_todas"], queryFn: () => base44.entities.Factura.list("-created_date") });

  const archiveMutation = useMutation({
    mutationFn: (id) => base44.entities.Factura.update(id, { archivada: true, estado_factura: "Abandonada" }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["facturas_todas"] }); toast.success("Factura archivada"); }
  });
  const restoreMutation = useMutation({
    mutationFn: (id) => base44.entities.Factura.update(id, { archivada: false }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["facturas_todas"] }); toast.success("Factura restaurada"); }
  });

  const lista = facturas.filter(f => f.archivada === archivadas);
  const filtradas = lista.filter(f => {
    const matchSearch = (f.numero || "").includes(search) || (f.cliente_nombre || "").toLowerCase().includes(search.toLowerCase()) || (f.orden_numero || "").includes(search);
    const matchEstado = filtroEstado === "Todos" || f.estado_factura === filtroEstado;
    return matchSearch && matchEstado;
  });

  const exportCSV = () => {
    const rows = [["Factura","Cliente","Estado","Pago","Total","Saldo","OV","Fecha"],...filtradas.map(f=>[f.numero, f.cliente_nombre, f.estado_factura, f.estado_pago, f.total, f.saldo, f.orden_numero, f.created_date?.slice(0,10)])];
    const csv = rows.map(r => r.join(",")).join("\n");
    const a = document.createElement("a"); a.href = "data:text/csv;charset=utf-8," + encodeURIComponent(csv); a.download = "facturas.csv"; a.click();
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h2 className="text-lg font-bold text-slate-800">{archivadas ? "📦 Facturas Archivadas" : "🧾 Facturas"}</h2>
        <Button variant="outline" size="sm" onClick={exportCSV} className="rounded-xl gap-2"><Download className="w-4 h-4" /> Exportar</Button>
      </div>
      <div className="flex gap-3 flex-wrap">
        <div className="relative flex-1 min-w-48"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" /><Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar..." className="pl-9 rounded-xl" /></div>
        <Select value={filtroEstado} onValueChange={setFiltroEstado}>
          <SelectTrigger className="w-40 rounded-xl"><SelectValue /></SelectTrigger>
          <SelectContent>{["Todos","Facturada","Sin facturar","Cancelada","Reembolsada","Abandonada"].map(e=><SelectItem key={e} value={e}>{e}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
        {filtradas.length === 0 ? (
          <div className="text-center py-14 text-slate-400"><div className="text-4xl mb-2">📋</div>No hay facturas {archivadas ? "archivadas" : ""}</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-100">
              <tr>{["Nº Factura","Cliente","Estado","Pago","Total","Saldo","Orden Venta","Fecha","Acciones"].map(h=><th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {filtradas.map(f => (
                <tr key={f.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-teal-600 font-bold">{f.numero}</td>
                  <td className="px-4 py-3 text-slate-700">{f.cliente_nombre}</td>
                  <td className="px-4 py-3"><Badge className={ESTADO_F[f.estado_factura] || "bg-slate-100 text-slate-600"}>{f.estado_factura}</Badge></td>
                  <td className="px-4 py-3"><Badge className={ESTADO_P[f.estado_pago] || "bg-slate-100"}>{f.estado_pago}</Badge></td>
                  <td className="px-4 py-3 font-semibold">{fmt(f.total)}</td>
                  <td className="px-4 py-3 text-slate-500">{fmt(f.saldo)}</td>
                  <td className="px-4 py-3 font-mono text-teal-600">{f.orden_numero}</td>
                  <td className="px-4 py-3 text-slate-500">{f.created_date?.slice(0,10)}</td>
                  <td className="px-4 py-3 flex gap-1">
                    <button className="p-1.5 hover:bg-slate-100 rounded-lg"><Eye className="w-4 h-4 text-slate-400" /></button>
                    {!archivadas && <button onClick={() => archiveMutation.mutate(f.id)} className="p-1.5 hover:bg-orange-100 rounded-lg"><Archive className="w-4 h-4 text-orange-400" /></button>}
                    {archivadas && <button onClick={() => restoreMutation.mutate(f.id)} className="p-1.5 hover:bg-green-100 rounded-lg"><RotateCcw className="w-4 h-4 text-green-500" /></button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}