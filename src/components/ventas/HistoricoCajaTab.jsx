import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Search, Download } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

const fmt = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0 }).format(n || 0);

export default function HistoricoCajaTab() {
  const [search, setSearch] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("Todos");
  const { data: cierres = [] } = useQuery({ queryKey: ["cierres_caja"], queryFn: () => base44.entities.CierreCaja.list("-created_date") });

  const filtrados = cierres.filter(c => {
    const matchSearch = (c.cerrado_por || "").includes(search) || (c.notas || "").toLowerCase().includes(search.toLowerCase());
    const matchEstado = filtroEstado === "Todos" || c.estado === filtroEstado;
    return matchSearch && matchEstado;
  });

  const exportCSV = () => {
    const rows = [["Fecha","Cerrado por","Total Ventas","Ef. Esperado","Ef. Real","Diferencia","Estado","Notas"],...filtrados.map(c=>[c.fecha, c.cerrado_por, c.total_ventas, c.efectivo_esperado, c.efectivo_real, c.diferencia, c.estado, c.notas])];
    const csv = rows.map(r=>r.join(",")).join("\n");
    const a = document.createElement("a"); a.href = "data:text/csv;charset=utf-8,"+encodeURIComponent(csv); a.download = "historico-caja.csv"; a.click();
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">🕐 Histórico de Cierre de Caja</h2>
        <Button variant="outline" size="sm" onClick={exportCSV} className="rounded-xl gap-2"><Download className="w-4 h-4" /> Exportar</Button>
      </div>
      <div className="flex gap-3 flex-wrap">
        <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" /><Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por usuario o notas..." className="pl-9 rounded-xl" /></div>
        <select value={filtroEstado} onChange={e => setFiltroEstado(e.target.value)} className="border border-slate-200 rounded-xl px-3 text-sm text-slate-600">
          {["Todos","Cuadre Exacto","Sobrante","Faltante"].map(e=><option key={e} value={e}>{e}</option>)}
        </select>
      </div>
      <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-100">
            <tr>{["Fecha","Cerrado por","Total Ventas","Ef. Esperado","Ef. Real","Diferencia","Estado","Notas"].map(h=><th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {filtrados.length === 0 && <tr><td colSpan={8} className="text-center py-10 text-slate-400">No hay registros</td></tr>}
            {filtrados.map(c => (
              <tr key={c.id} className="hover:bg-slate-50">
                <td className="px-4 py-3 text-slate-700">{c.fecha} {c.created_date?.slice(11,16)}</td>
                <td className="px-4 py-3 text-slate-600">{c.cerrado_por}</td>
                <td className="px-4 py-3 font-semibold">{fmt(c.total_ventas)}</td>
                <td className="px-4 py-3">{fmt(c.efectivo_esperado)}</td>
                <td className="px-4 py-3">{fmt(c.efectivo_real)}</td>
                <td className="px-4 py-3 font-semibold" style={{color: c.diferencia > 0 ? "#2563eb" : c.diferencia < 0 ? "#dc2626" : "#16a34a"}}>{c.diferencia >= 0 ? "+" : ""}{fmt(c.diferencia)}</td>
                <td className="px-4 py-3"><span className={`px-2 py-1 rounded-lg text-xs font-semibold ${c.estado === "Cuadre Exacto" ? "bg-green-100 text-green-700" : c.estado === "Sobrante" ? "bg-blue-100 text-blue-700" : "bg-red-100 text-red-700"}`}>{c.estado === "Cuadre Exacto" ? "✔ " : c.estado === "Sobrante" ? "⬆ " : "⬇ "}{c.estado}</span></td>
                <td className="px-4 py-3 text-slate-400 text-xs">{c.notas}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}