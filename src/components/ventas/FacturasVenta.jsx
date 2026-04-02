import React, { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { motion } from "framer-motion";
import { Receipt, Search, Download, Plus, Check, X, Archive, Loader2, DollarSign, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { format } from "date-fns";

const STATUS_FACTURA_COLORS = { "Sin facturar": "bg-slate-100 text-slate-600", Facturada: "bg-blue-100 text-blue-700", Cancelada: "bg-red-100 text-red-700", Reembolsada: "bg-purple-100 text-purple-700", Abandonada: "bg-gray-100 text-gray-700" };
const STATUS_PAGO_COLORS = { "Pendiente de pago": "bg-orange-100 text-orange-700", "Pagada Parcial": "bg-yellow-100 text-yellow-700", "Pagada Total": "bg-green-100 text-green-700" };
const fmt = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(n || 0);

function exportCSV(data) {
  const headers = ["Factura", "Cliente", "Total", "Pagado", "Saldo", "Estado Factura", "Estado Pago", "Fecha"];
  const rows = data.map(f => [f.numero_factura, f.cliente_nombre, f.total, f.total_pagado, f.saldo, f.estado_factura, f.estado_pago, f.fecha_factura]);
  const csv = [headers, ...rows].map(r => r.join(",")).join("\n");
  const a = document.createElement("a"); a.href = "data:text/csv," + encodeURIComponent(csv); a.download = "facturas.csv"; a.click();
}

export default function FacturasVenta() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [estadoF, setEstadoF] = useState("all");
  const [estadoP, setEstadoP] = useState("all");
  const [pagoDialog, setPagoDialog] = useState(null);
  const [pagoForm, setPagoForm] = useState({ monto: "", metodo_id: "", referencia: "" });
  const [exportFmt, setExportFmt] = useState("");

  const { data: facturas = [], isLoading } = useQuery({ queryKey: ["facturas_venta"], queryFn: () => base44.entities.FacturaVenta.filter({ archivada: false }) });
  const { data: metodosPago = [] } = useQuery({ queryKey: ["metodos_pago"], queryFn: () => base44.entities.MetodoPago.filter({ activo: true }) });

  const addPagoMutation = useMutation({
    mutationFn: async ({ factura, pago }) => {
      const metodo = metodosPago.find(m => m.id === pago.metodo_id);
      const nuevoPagado = (factura.total_pagado || 0) + parseFloat(pago.monto);
      const nuevoSaldo = factura.total - nuevoPagado;
      const estadoPago = nuevoSaldo <= 0 ? "Pagada Total" : "Pagada Parcial";
      await base44.entities.PagoVenta.create({ factura_id: factura.id, orden_id: factura.orden_id, metodo_pago_id: pago.metodo_id, metodo_pago_nombre: metodo?.nombre || "", monto: parseFloat(pago.monto), fecha_pago: format(new Date(), "yyyy-MM-dd"), referencia: pago.referencia, cliente_nombre: factura.cliente_nombre });
      await base44.entities.FacturaVenta.update(factura.id, { total_pagado: nuevoPagado, saldo: Math.max(0, nuevoSaldo), estado_pago: estadoPago });
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["facturas_venta"] }); queryClient.invalidateQueries({ queryKey: ["pagos_venta"] }); toast.success("Pago registrado"); setPagoDialog(null); setPagoForm({ monto: "", metodo_id: "", referencia: "" }); }
  });

  const cancelMutation = useMutation({
    mutationFn: async (factura) => {
      if ((factura.total_pagado || 0) > 0) { toast.error("No se puede cancelar: tiene pagos registrados"); throw new Error(""); }
      await base44.entities.FacturaVenta.update(factura.id, { estado_factura: "Cancelada" });
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["facturas_venta"] }); toast.success("Factura cancelada"); }
  });

  const archiveMutation = useMutation({
    mutationFn: (id) => base44.entities.FacturaVenta.update(id, { estado_factura: "Abandonada", archivada: true }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["facturas_venta"] }); toast.success("Factura archivada"); }
  });

  const filtered = useMemo(() => facturas.filter(f => {
    const ms = !search || (f.cliente_nombre || "").toLowerCase().includes(search.toLowerCase()) || (f.numero_factura || "").includes(search);
    const mf = estadoF === "all" || f.estado_factura === estadoF;
    const mp = estadoP === "all" || f.estado_pago === estadoP;
    return ms && mf && mp;
  }), [facturas, search, estadoF, estadoP]);

  const handleExport = () => {
    if (exportFmt === "csv") exportCSV(filtered);
    else if (exportFmt === "json") { const a = document.createElement("a"); a.href = "data:application/json," + encodeURIComponent(JSON.stringify(filtered, null, 2)); a.download = "facturas.json"; a.click(); }
    else if (exportFmt === "excel") { const h = "Factura\tCliente\tTotal\tPagado\tSaldo\tEstado\tFecha\n"; const rows = filtered.map(f => `${f.numero_factura}\t${f.cliente_nombre}\t${f.total}\t${f.total_pagado}\t${f.saldo}\t${f.estado_factura}\t${f.fecha_factura}`).join("\n"); const a = document.createElement("a"); a.href = "data:application/vnd.ms-excel," + encodeURIComponent(h + rows); a.download = "facturas.xls"; a.click(); }
    else toast.error("Selecciona formato");
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2"><Receipt className="w-6 h-6 text-emerald-600" /> Facturas</h2>
        <div className="text-sm text-slate-500">{filtered.length} facturas</div>
      </div>

      <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar..." className="pl-9 rounded-xl" />
        </div>
        <Select value={estadoF} onValueChange={setEstadoF}>
          <SelectTrigger className="w-36 rounded-xl"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Estado factura</SelectItem>
            {["Sin facturar", "Facturada", "Cancelada", "Reembolsada"].map(e => <SelectItem key={e} value={e}>{e}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={estadoP} onValueChange={setEstadoP}>
          <SelectTrigger className="w-40 rounded-xl"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Estado pago</SelectItem>
            {["Pendiente de pago", "Pagada Parcial", "Pagada Total"].map(e => <SelectItem key={e} value={e}>{e}</SelectItem>)}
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
          filtered.length === 0 ? <div className="text-center py-12 text-slate-400"><Receipt className="w-10 h-10 mx-auto mb-2 opacity-30" /><p>No hay facturas</p></div> : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-50 border-b border-slate-100">
                  <tr>{["Factura", "Cliente", "Total", "Pagado", "Saldo", "Estado", "Pago", "Fecha", ""].map(h => <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase whitespace-nowrap">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {filtered.map(f => (
                    <tr key={f.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3 text-sm font-medium text-slate-800 whitespace-nowrap">{f.numero_factura}</td>
                      <td className="px-4 py-3 text-sm text-slate-700">{f.cliente_nombre || "—"}</td>
                      <td className="px-4 py-3 text-sm font-semibold text-slate-800">{fmt(f.total)}</td>
                      <td className="px-4 py-3 text-sm text-emerald-600">{fmt(f.total_pagado)}</td>
                      <td className="px-4 py-3 text-sm text-orange-600 font-medium">{fmt(f.saldo)}</td>
                      <td className="px-4 py-3"><Badge className={STATUS_FACTURA_COLORS[f.estado_factura] || "bg-slate-100 text-slate-600"}>{f.estado_factura}</Badge></td>
                      <td className="px-4 py-3"><Badge className={STATUS_PAGO_COLORS[f.estado_pago] || "bg-slate-100"}>{f.estado_pago}</Badge></td>
                      <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{f.fecha_factura}</td>
                      <td className="px-4 py-3">
                        <div className="flex gap-1">
                          {f.estado_factura === "Facturada" && f.estado_pago !== "Pagada Total" && (
                            <Button size="sm" variant="ghost" onClick={() => { setPagoDialog(f); setPagoForm({ monto: String(f.saldo || 0), metodo_id: "", referencia: "" }); }} className="h-7 text-xs px-2 text-emerald-600 hover:bg-emerald-50"><DollarSign className="w-3.5 h-3.5 mr-1" />Pago</Button>
                          )}
                          {f.estado_factura === "Facturada" && (f.total_pagado || 0) === 0 && (
                            <Button size="sm" variant="ghost" onClick={() => cancelMutation.mutate(f)} className="h-7 text-xs px-2 text-red-400 hover:bg-red-50"><X className="w-3.5 h-3.5" /></Button>
                          )}
                          {f.estado_factura === "Facturada" && (
                            <Button size="sm" variant="ghost" onClick={() => archiveMutation.mutate(f.id)} className="h-7 text-xs px-2 text-slate-400 hover:bg-slate-100"><Archive className="w-3.5 h-3.5" /></Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </div>

      {/* Pago Dialog */}
      <Dialog open={!!pagoDialog} onOpenChange={() => setPagoDialog(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Registrar Pago — {pagoDialog?.numero_factura}</DialogTitle></DialogHeader>
          <div className="space-y-3 mt-3">
            <div className="flex justify-between text-sm p-3 bg-slate-50 rounded-xl">
              <span>Saldo pendiente</span><span className="font-bold text-orange-600">{fmt(pagoDialog?.saldo)}</span>
            </div>
            <div>
              <Label>Método de pago</Label>
              <Select value={pagoForm.metodo_id} onValueChange={v => setPagoForm(p => ({ ...p, metodo_id: v }))}>
                <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                <SelectContent>{metodosPago.map(m => <SelectItem key={m.id} value={m.id}>{m.nombre}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>Monto</Label><Input type="number" value={pagoForm.monto} onChange={e => setPagoForm(p => ({ ...p, monto: e.target.value }))} className="mt-1 rounded-xl" /></div>
            <div><Label>Referencia (opcional)</Label><Input value={pagoForm.referencia} onChange={e => setPagoForm(p => ({ ...p, referencia: e.target.value }))} className="mt-1 rounded-xl" /></div>
            <Button onClick={() => addPagoMutation.mutate({ factura: pagoDialog, pago: pagoForm })} disabled={!pagoForm.monto || !pagoForm.metodo_id || addPagoMutation.isPending} className="w-full bg-emerald-500 text-white rounded-xl">
              {addPagoMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Check className="w-4 h-4 mr-1" />} Registrar Pago
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}