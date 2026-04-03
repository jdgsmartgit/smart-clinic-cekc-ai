import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Search, Download, CreditCard } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ConsecutivoBtn from "./ConsecutivoBtn";

const fmt = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0 }).format(n || 0);

function TransaccionDetalle({ trans, onClose }) {
  return (
    <DialogContent className="max-w-sm">
      <DialogHeader>
        <DialogTitle className="text-teal-700 font-bold">Transacción · {trans.factura_numero}</DialogTitle>
        <p className="text-sm text-slate-500">{trans.cliente_nombre || "Sin cliente"}</p>
      </DialogHeader>
      <div className="mt-2 space-y-3 text-sm">
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-slate-50 rounded-xl p-3">
            <p className="text-xs text-slate-400 uppercase">Método</p>
            <p className="font-bold text-slate-700">{trans.metodo}</p>
          </div>
          <div className="bg-teal-50 rounded-xl p-3">
            <p className="text-xs text-slate-400 uppercase">Monto</p>
            <p className="font-bold text-teal-700">{fmt(trans.monto)}</p>
          </div>
        </div>
        {trans.referencia && (
          <div className="bg-slate-50 rounded-xl p-3">
            <p className="text-xs text-slate-400 uppercase">Referencia</p>
            <p className="font-medium text-slate-700">{trans.referencia}</p>
          </div>
        )}
        <div className="text-xs text-slate-400">
          Orden: <span className="font-mono text-teal-600">{trans.orden_numero || "—"}</span>
          <span className="mx-2">·</span>
          Fecha: {trans.created_date?.slice(0,16)}
        </div>
      </div>
    </DialogContent>
  );
}

export default function TransaccionesTab() {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const { data: trans = [] } = useQuery({ queryKey: ["transacciones"], queryFn: () => base44.entities.TransaccionPago.list("-created_date") });

  const total = trans.reduce((s, t) => s + (t.monto || 0), 0);
  const filtradas = trans.filter(t =>
    (t.factura_numero || "").includes(search) || (t.cliente_nombre || "").toLowerCase().includes(search.toLowerCase()) || (t.metodo || "").toLowerCase().includes(search.toLowerCase())
  );

  const exportCSV = () => {
    const rows = [["Factura","Cliente","Método","Monto","Referencia","Fecha"],...filtradas.map(t=>[t.factura_numero, t.cliente_nombre, t.metodo, t.monto, t.referencia, t.created_date?.slice(0,16)])];
    const csv = rows.map(r=>r.join(",")).join("\n");
    const a = document.createElement("a"); a.href = "data:text/csv;charset=utf-8,"+encodeURIComponent(csv); a.download = "transacciones.csv"; a.click();
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-800">💳 Transacciones de Pago</h2>
          <p className="text-sm text-slate-500 mt-0.5">Total: <strong className="text-teal-700">{fmt(total)}</strong></p>
        </div>
        <Button variant="outline" size="sm" onClick={exportCSV} className="rounded-xl gap-2"><Download className="w-4 h-4" /> Exportar</Button>
      </div>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por factura, cliente, método..." className="pl-9 rounded-xl" />
      </div>
      <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-100">
            <tr>{["Factura","Cliente","Método","Monto","Referencia","Fecha"].map(h=><th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {filtradas.length === 0 && <tr><td colSpan={6} className="text-center py-10 text-slate-400">No hay transacciones</td></tr>}
            {filtradas.map(t => (
              <tr key={t.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <ConsecutivoBtn label={t.factura_numero} id={t.id} tab="transacciones" icon={CreditCard} onOpen={() => setSelected(t)} />
                </td>
                <td className="px-4 py-3 text-slate-700">{t.cliente_nombre}</td>
                <td className="px-4 py-3 font-medium text-slate-700">{t.metodo}</td>
                <td className="px-4 py-3 font-bold text-teal-700">{fmt(t.monto)}</td>
                <td className="px-4 py-3 text-slate-500">{t.referencia || "—"}</td>
                <td className="px-4 py-3 text-slate-500">{t.created_date?.slice(0,16)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={!!selected} onOpenChange={o => !o && setSelected(null)}>
        {selected && <TransaccionDetalle trans={selected} onClose={() => setSelected(null)} />}
      </Dialog>
    </div>
  );
}