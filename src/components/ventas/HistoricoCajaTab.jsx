import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { fmtMonto } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";
import { base44 } from "@/api/base44Client";
import { Search, Download, Lock, ChevronDown, FileText } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ConsecutivoBtn from "./ConsecutivoBtn";

function CierreDetalle({ cierre, consecutivo }) {
  const { config: regionalConfig } = useRegional();
  const fmt = (n) => fmtMonto(n, regionalConfig);
  const estadoColor = cierre.estado === "Cuadre Exacto" ? "text-green-600" : cierre.estado === "Sobrante" ? "text-blue-600" : "text-red-600";
  return (
    <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle className="text-teal-700 font-bold">{consecutivo} · Cierre de Caja</DialogTitle>
        <p className="text-sm text-slate-500">{cierre.fecha} · {cierre.created_date?.slice(11, 16)} · {cierre.cerrado_por}</p>
      </DialogHeader>
      <div className="mt-3 space-y-3 text-sm">
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-slate-50 rounded-xl p-3">
            <p className="text-xs text-slate-400 uppercase">Total Ventas</p>
            <p className="text-xl font-bold text-slate-800">{fmt(cierre.total_ventas)}</p>
          </div>
          <div className={`rounded-xl p-3 ${cierre.estado === "Cuadre Exacto" ? "bg-green-50" : cierre.estado === "Sobrante" ? "bg-blue-50" : "bg-red-50"}`}>
            <p className="text-xs text-slate-400 uppercase">Estado</p>
            <p className={`font-bold ${estadoColor}`}>{cierre.estado}</p>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-slate-50 rounded-xl p-3">
            <p className="text-xs text-slate-400 uppercase">Ef. Esperado</p>
            <p className="font-semibold text-slate-700">{fmt(cierre.efectivo_esperado)}</p>
          </div>
          <div className="bg-slate-50 rounded-xl p-3">
            <p className="text-xs text-slate-400 uppercase">Ef. Real</p>
            <p className="font-semibold text-slate-700">{fmt(cierre.efectivo_real)}</p>
          </div>
          <div className="bg-slate-50 rounded-xl p-3">
            <p className="text-xs text-slate-400 uppercase">Diferencia</p>
            <p className={`font-bold ${cierre.diferencia > 0 ? "text-blue-600" : cierre.diferencia < 0 ? "text-red-600" : "text-green-600"}`}>
              {cierre.diferencia >= 0 ? "+" : ""}{fmt(cierre.diferencia)}
            </p>
          </div>
        </div>
        {cierre.desglose_metodos &&
        <div className="bg-slate-50 rounded-xl p-3">
            <p className="text-xs text-slate-400 uppercase mb-1">Desglose Métodos</p>
            <p className="text-slate-600 text-xs whitespace-pre-line">{cierre.desglose_metodos}</p>
          </div>
        }
        {cierre.notas && <div className="p-3 bg-amber-50 rounded-xl text-slate-600"><strong>Notas:</strong> {cierre.notas}</div>}
      </div>
    </DialogContent>);

}

export default function HistoricoCajaTab() {
  const { config: regionalConfig } = useRegional();
  const fmt = (n) => fmtMonto(n, regionalConfig);
  const [search, setSearch] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("Todos");
  const [selected, setSelected] = useState(null);

  const { data: cierres = [] } = useQuery({ queryKey: ["cierres_caja"], queryFn: () => base44.entities.CierreCaja.list("-created_date") });

  // Generar consecutivos CC-XXXX en orden de creación (más antiguo = CC-0001)
  const sorted = [...cierres].sort((a, b) => new Date(a.created_date) - new Date(b.created_date));
  const consecutivoMap = Object.fromEntries(sorted.map((c, i) => [c.id, `CC-${String(i + 1).padStart(4, "0")}`]));

  const filtrados = cierres.filter((c) => {
    const cc = consecutivoMap[c.id] || "";
    const matchSearch = cc.toLowerCase().includes(search.toLowerCase()) || (c.cerrado_por || "").includes(search) || (c.notas || "").toLowerCase().includes(search.toLowerCase());
    const matchEstado = filtroEstado === "Todos" || c.estado === filtroEstado;
    return matchSearch && matchEstado;
  });

  const [showExportMenu, setShowExportMenu] = useState(false);

  const exportCSV = () => {
    const rows = [["Consecutivo", "Fecha", "Cerrado por", "Total Ventas", "Ef. Esperado", "Ef. Real", "Diferencia", "Estado", "Notas"], ...filtrados.map((c) => [consecutivoMap[c.id], c.fecha, c.cerrado_por, c.total_ventas, c.efectivo_esperado, c.efectivo_real, c.diferencia, c.estado, c.notas])];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const a = document.createElement("a");a.href = "data:text/csv;charset=utf-8," + encodeURIComponent(csv);a.download = "historico-caja.csv";a.click();
  };

  const exportXLS = () => {
    const headers = ["Consecutivo", "Fecha", "Cerrado por", "Total Ventas", "Ef. Esperado", "Ef. Real", "Diferencia", "Estado", "Notas"];
    const dataRows = filtrados.map((c) => [consecutivoMap[c.id], c.fecha, c.cerrado_por, c.total_ventas, c.efectivo_esperado, c.efectivo_real, c.diferencia, c.estado, c.notas]);
    const tableRows = [headers, ...dataRows].map((r) => `<tr>${r.map((v) => `<td>${v}</td>`).join("")}</tr>`).join("");
    const html = `<html><head><meta charset="utf-8"></head><body><table>${tableRows}</table></body></html>`;
    const blob = new Blob([html], { type: "application/vnd.ms-excel;charset=utf-8;" });
    const a = document.createElement("a");a.href = URL.createObjectURL(blob);a.download = "historico-caja.xls";a.click();
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">🕐 Histórico de Cierre de Caja</h2>
        <div className="relative">
          <Button variant="outline" size="sm" onClick={() => setShowExportMenu((p) => !p)} className="rounded-xl gap-2"><Download className="w-4 h-4" /> Exportar <ChevronDown className="w-3.5 h-3.5" /></Button>
          {showExportMenu &&
          <div className="absolute right-0 top-9 z-50 bg-white border border-slate-200 rounded-xl shadow-lg py-1 min-w-[160px]">
              <button onClick={() => {exportCSV();setShowExportMenu(false);}} className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"><FileText className="w-4 h-4 text-slate-400" /> CSV (.csv)</button>
              <button onClick={() => {exportXLS();setShowExportMenu(false);}} className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"><FileText className="w-4 h-4 text-green-600" /> Excel (.xls)</button>
            </div>
          }
        </div>
      </div>
      <div className="flex gap-3 flex-wrap">
        <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" /><Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por CC, usuario o notas..." className="pl-9 rounded-xl" /></div>
        <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)} className="border border-slate-200 rounded-xl px-3 text-sm text-slate-600">
          {["Todos", "Cuadre Exacto", "Sobrante", "Faltante"].map((e) => <option key={e} value={e}>{e}</option>)}
        </select>
      </div>
      <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-100">
            <tr>{["Consecutivo", "Fecha", "Cerrado por", "Total Ventas", "Ef. Esperado", "Ef. Real", "Diferencia", "Estado", "Notas"].map((h) => <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {filtrados.length === 0 && <tr><td colSpan={9} className="text-center py-10 text-slate-400">No hay registros</td></tr>}
            {filtrados.map((c) =>
            <tr key={c.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <ConsecutivoBtn label={consecutivoMap[c.id]} id={c.id} tab="historico" icon={Lock} onOpen={() => setSelected(c)} />
                </td>
                <td className="text-slate-700 whitespace-nowrap px-2 mx-2">{c.fecha} {c.created_date?.slice(11, 16)}</td>
                <td className="px-4 py-3 text-slate-600">{c.cerrado_por}</td>
                <td className="px-4 py-3 font-semibold whitespace-nowrap">{fmt(c.total_ventas)}</td>
                <td className="px-4 py-3 whitespace-nowrap">{fmt(c.efectivo_esperado)}</td>
                <td className="px-4 py-3 whitespace-nowrap">{fmt(c.efectivo_real)}</td>
                <td className="px-4 py-3 font-semibold" style={{ color: c.diferencia > 0 ? "#2563eb" : c.diferencia < 0 ? "#dc2626" : "#16a34a" }}>{c.diferencia >= 0 ? "+" : ""}{fmt(c.diferencia)}</td>
                <td className="px-4 py-3"><span className={`px-2 py-1 rounded-lg text-xs font-semibold ${c.estado === "Cuadre Exacto" ? "bg-green-100 text-green-700" : c.estado === "Sobrante" ? "bg-blue-100 text-blue-700" : "bg-red-100 text-red-700"}`}>{c.estado === "Cuadre Exacto" ? "✔ " : c.estado === "Sobrante" ? "⬆ " : "⬇ "}{c.estado}</span></td>
                <td className="px-4 py-3 text-slate-400 text-xs">{c.notas}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        {selected && <CierreDetalle cierre={selected} consecutivo={consecutivoMap[selected.id]} />}
      </Dialog>
    </div>);

}