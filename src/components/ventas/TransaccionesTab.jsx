import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { fmtMonto, fmtFechaHora } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";
import { base44 } from "@/api/base44Client";
import { Search, Download, ChevronDown, FileText } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import FacturaDetalle from "./FacturaDetalleDialog";

export default function TransaccionesTab() {
  const { config: regionalConfig } = useRegional();
  const fmt = (n) => fmtMonto(n, regionalConfig);
  const [search, setSearch] = useState("");
  const [selectedFactura, setSelectedFactura] = useState(null);
  const { data: trans = [] } = useQuery({ queryKey: ["transacciones"], queryFn: () => base44.entities.TransaccionPago.list("-created_date") });
  const { data: facturas = [] } = useQuery({ queryKey: ["facturas_todas"], queryFn: () => base44.entities.Factura.list("-created_date") });
  const { data: devoluciones = [] } = useQuery({ queryKey: ["devoluciones_venta"], queryFn: () => base44.entities.DevolucionVenta.list("-created_date") });

  // Combinar transacciones normales + devoluciones como filas negativas
  const devRows = devoluciones
    .filter(d => d.estado === "Confirmado" && d.monto_reembolso > 0)
    .map(d => ({
      id: "dev-" + d.id,
      factura_id: d.factura_id,
      factura_numero: d.factura_numero,
      cliente_nombre: d.cliente_nombre,
      metodo: d.metodo_reembolso_nombre || "Reembolso",
      monto: -(d.monto_reembolso || 0),
      referencia: d.numero,
      fecha: d.fecha,
      created_date: d.created_date,
      creado_por: d.created_by,
      esDev: true,
    }));

  // Mapa id → numero para resolver facturas sin numero guardado
  const facturaMap = Object.fromEntries(facturas.map(f => [f.id, f]));

  const todasLasFilas = [
    ...trans.map(t => ({
      ...t,
      esDev: false,
      factura_numero_display: t.factura_numero || facturaMap[t.factura_id]?.numero || t.orden_numero || "—",
    })),
    ...devRows.map(d => ({
      ...d,
      factura_numero_display: d.factura_numero || facturaMap[d.factura_id]?.numero || "—",
    })),
  ].sort((a, b) => new Date(b.created_date) - new Date(a.created_date));

  const total = trans.reduce((s, t) => s + (t.monto || 0), 0);
  const filtradas = todasLasFilas.filter(t =>
    (t.factura_numero_display || "").toLowerCase().includes(search.toLowerCase()) || (t.cliente_nombre || "").toLowerCase().includes(search.toLowerCase()) || (t.metodo || "").toLowerCase().includes(search.toLowerCase())
  );

  const [showExportMenu, setShowExportMenu] = useState(false);

  const exportCSV = () => {
    const rows = [["Factura","Cliente","Método","Monto","Referencia","Fecha"],...filtradas.map(t=>[t.factura_numero_display, t.cliente_nombre, t.metodo, t.monto, t.referencia, t.created_date?.slice(0,16)])];
    const csv = rows.map(r=>r.join(",")).join("\n");
    const a = document.createElement("a"); a.href = "data:text/csv;charset=utf-8,"+encodeURIComponent(csv); a.download = "transacciones.csv"; a.click();
  };

  const exportXLS = () => {
    const headers = ["Factura","Cliente","Método","Monto","Referencia","Fecha"];
    const dataRows = filtradas.map(t=>[t.factura_numero_display, t.cliente_nombre, t.metodo, t.monto, t.referencia, t.created_date?.slice(0,16)]);
    const tableRows = [headers, ...dataRows].map(r => `<tr>${r.map(v => `<td>${v}</td>`).join("")}</tr>`).join("");
    const html = `<html><head><meta charset="utf-8"></head><body><table>${tableRows}</table></body></html>`;
    const blob = new Blob([html], { type: "application/vnd.ms-excel;charset=utf-8;" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "transacciones.xls"; a.click();
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-800">💳 Transacciones de Pago</h2>
          <p className="text-sm text-slate-500 mt-0.5">Total: <strong className="text-teal-700">{fmt(total)}</strong></p>
        </div>
        <div className="relative">
          <Button variant="outline" size="sm" onClick={() => setShowExportMenu(p => !p)} className="rounded-xl gap-2"><Download className="w-4 h-4" /> Exportar <ChevronDown className="w-3.5 h-3.5" /></Button>
          {showExportMenu && (
            <div className="absolute right-0 top-9 z-50 bg-white border border-slate-200 rounded-xl shadow-lg py-1 min-w-[160px]">
              <button onClick={() => { exportCSV(); setShowExportMenu(false); }} className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"><FileText className="w-4 h-4 text-slate-400" /> CSV (.csv)</button>
              <button onClick={() => { exportXLS(); setShowExportMenu(false); }} className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"><FileText className="w-4 h-4 text-green-600" /> Excel (.xls)</button>
            </div>
          )}
        </div>
      </div>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por factura, cliente, método..." className="pl-9 rounded-xl" />
      </div>
      <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-100">
            <tr>{["Factura","Cliente","Método","Monto","Referencia","Fecha","Creado por"].map(h=><th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {filtradas.length === 0 && <tr><td colSpan={7} className="text-center py-10 text-slate-400">No hay transacciones</td></tr>}
            {filtradas.map(t => (
              <tr key={t.id} className={t.esDev ? "bg-red-50 hover:bg-red-100" : "hover:bg-slate-50"}>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    {t.esDev && <span className="text-xs bg-red-100 text-red-700 font-semibold px-1.5 py-0.5 rounded">DEV</span>}
                    {t.factura_id ? (
                      <button
                        onClick={() => {
                          const f = facturaMap[t.factura_id];
                          if (f) setSelectedFactura(f);
                        }}
                        className={`font-mono font-semibold hover:underline text-left ${t.esDev ? "text-red-700 hover:text-red-900" : "text-teal-700 hover:text-teal-900"}`}
                      >
                        {t.factura_numero_display}
                      </button>
                    ) : (
                      <span className={`font-mono font-semibold ${t.esDev ? "text-red-700" : "text-teal-700"}`}>{t.factura_numero_display}</span>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3 text-slate-700">{t.cliente_nombre}</td>
                <td className="px-4 py-3 font-medium text-slate-700">{t.metodo}</td>
                <td className={`px-4 py-3 font-bold ${t.esDev ? "text-red-600" : "text-teal-700"}`}>{fmt(t.monto)}</td>
                <td className="px-4 py-3 text-slate-500">{t.referencia || "—"}</td>
                <td className="px-4 py-3 text-slate-500">{fmtFechaHora(t.fecha || t.created_date, regionalConfig)}</td>
                <td className="px-4 py-3 text-slate-500">{t.creado_por || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={!!selectedFactura} onOpenChange={o => !o && setSelectedFactura(null)}>
        {selectedFactura && <FacturaDetalle factura={selectedFactura} onClose={() => setSelectedFactura(null)} />}
      </Dialog>
    </div>
  );
}