import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Download, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const fmt = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0 }).format(n || 0);

function exportXlsx(rows) {
  const headers = ["Número Factura","Cliente","Fecha","Saldo Pendiente","Total"];
  const csvContent = [headers, ...rows.map(f => [f.numero, f.cliente_nombre || "", f.created_date?.split("T")[0] || "", f.saldo || 0, f.total || 0])].map(r => r.join(",")).join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = "facturas_por_pagar.csv"; a.click();
}

export default function FacturasPorPagarTab() {
  const [search, setSearch] = useState("");
  const { data: facturas = [], isLoading } = useQuery({
    queryKey: ["facturas_por_pagar"],
    queryFn: () => base44.entities.Factura.filter({ estado_pago: "Pendiente" }, "-created_date")
  });

  const filtered = facturas.filter(f =>
    !search || f.numero?.includes(search) || (f.cliente_nombre || "").toLowerCase().includes(search.toLowerCase())
  );

  const totalSaldo = filtered.reduce((s, f) => s + (f.saldo || 0), 0);

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-lg font-semibold text-slate-800">Facturas por Pagar</h2>
          <p className="text-sm text-slate-500">Total pendiente: <span className="font-bold text-red-600">{fmt(totalSaldo)}</span></p>
        </div>
        <div className="flex gap-2 items-center">
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar..." className="rounded-xl w-52" />
          <Button variant="outline" onClick={() => exportXlsx(filtered)} className="rounded-xl gap-2">
            <Download className="w-4 h-4" /> Exportar
          </Button>
        </div>
      </div>

      {isLoading ? <p className="text-slate-400 text-sm">Cargando...</p> : (
        <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="text-left px-4 py-3">Número</th>
                <th className="text-left px-4 py-3">Cliente</th>
                <th className="text-left px-4 py-3">Fecha</th>
                <th className="text-right px-4 py-3">Total</th>
                <th className="text-right px-4 py-3">Saldo Pendiente</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {filtered.map(f => (
                <tr key={f.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono font-bold text-teal-700">{f.numero}</td>
                  <td className="px-4 py-3 text-slate-700">{f.cliente_nombre || "—"}</td>
                  <td className="px-4 py-3 text-slate-500">{f.created_date?.split("T")[0] || "—"}</td>
                  <td className="px-4 py-3 text-right text-slate-700">{fmt(f.total)}</td>
                  <td className="px-4 py-3 text-right font-bold text-red-600">{fmt(f.saldo)}</td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={5} className="text-center py-12 text-slate-400">
                  <AlertCircle className="w-8 h-8 mx-auto mb-2 opacity-30" />
                  No hay facturas pendientes
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}