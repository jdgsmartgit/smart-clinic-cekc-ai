import { useState } from "react";
import { fmtFechaHora, fmtMonto } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Search, Download, Archive, RotateCcw, FileText, ChevronDown, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import ConsecutivoBtn from "./ConsecutivoBtn";
import FacturaDetalle from "./FacturaDetalleDialog";
import { usePermisos } from "@/lib/PermisosContext";

// fmt se define dentro del componente para usar config regional (ver useFmt hook abajo)
const ESTADO_F = { Facturada: "bg-green-100 text-green-700", "Sin facturar": "bg-slate-100 text-slate-600", Cancelada: "bg-red-100 text-red-700", Reembolsada: "bg-purple-100 text-purple-700" };
const ESTADO_P = { "Pagada Total": "bg-green-100 text-green-700", "Pagada Parcial": "bg-yellow-100 text-yellow-700", Pendiente: "bg-orange-100 text-orange-700", "Reembolsada Total": "bg-red-600 text-white", "Reembolsada Parcial": "bg-red-500 text-white" };

function useFmt() {
  const { config } = useRegional();
  return (n) => fmtMonto(n, config);
}

export default function FacturasTab({ archivadas = false }) {
  const fmt = useFmt();
  const { config: regionalConfig } = useRegional();
  const queryClient = useQueryClient();
  const { hasPermiso, isAdmin } = usePermisos();
  const puedeEliminar = isAdmin || hasPermiso("ventas:factura:eliminar");
  const [search, setSearch] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("Todos");
  const [filtroPago, setFiltroPago] = useState("Todos");
  const [selected, setSelected] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const { data: facturas = [] } = useQuery({ queryKey: ["facturas_todas"], queryFn: () => base44.entities.Factura.list("-created_date") });

  const archiveMutation = useMutation({
    mutationFn: (id) => base44.entities.Factura.update(id, { archivada: true, estado_factura: "Abandonada" }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["facturas_todas"] }); toast.success("Factura archivada"); }
  });
  const restoreMutation = useMutation({
    mutationFn: (id) => base44.entities.Factura.update(id, { archivada: false, estado_factura: "Facturada" }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["facturas_todas"] }); toast.success("Factura restaurada"); }
  });
  const deleteMutation = useMutation({
    mutationFn: (id) => base44.functions.invoke("eliminarFactura", { factura_id: id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["facturas_todas"] });
      queryClient.invalidateQueries({ queryKey: ["ordenes_venta"] });
      queryClient.invalidateQueries({ queryKey: ["transacciones"] });
      toast.success("Factura eliminada y balances revertidos");
      setConfirmDelete(null);
    }
  });

  const lista = facturas.filter(f => f.archivada === archivadas);
  const filtradas = lista.filter(f => {
    const matchSearch = (f.numero || "").includes(search) || (f.cliente_nombre || "").toLowerCase().includes(search.toLowerCase()) || (f.orden_numero || "").includes(search);
    const matchEstado = filtroEstado === "Todos" || f.estado_factura === filtroEstado;
    const matchPago = filtroPago === "Todos" || f.estado_pago === filtroPago;
    return matchSearch && matchEstado && matchPago;
  });

  const [showAudit, setShowAudit] = useState(null);

  const [showExportMenu, setShowExportMenu] = useState(false);

  const exportCSV = () => {
    const rows = [["Factura","Cliente","Estado","Pago","Total","Saldo","OV","Fecha"],...filtradas.map(f=>[f.numero, f.cliente_nombre, f.estado_factura, f.estado_pago, f.total, f.saldo, f.orden_numero, f.created_date?.slice(0,10)])];
    const csv = rows.map(r => r.join(",")).join("\n");
    const a = document.createElement("a"); a.href = "data:text/csv;charset=utf-8," + encodeURIComponent(csv); a.download = "facturas.csv"; a.click();
  };

  const exportXLS = () => {
    const headers = ["Factura","Cliente","Estado","Pago","Total","Saldo","OV","Fecha"];
    const dataRows = filtradas.map(f=>[f.numero, f.cliente_nombre, f.estado_factura, f.estado_pago, f.total, f.saldo, f.orden_numero, f.created_date?.slice(0,10)]);
    const tableRows = [headers, ...dataRows].map(r => `<tr>${r.map(v => `<td>${v}</td>`).join("")}</tr>`).join("");
    const html = `<html><head><meta charset="utf-8"></head><body><table>${tableRows}</table></body></html>`;
    const blob = new Blob([html], { type: "application/vnd.ms-excel;charset=utf-8;" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "facturas.xls"; a.click();
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-4 flex-wrap">
          <h2 className="text-lg font-bold text-slate-800">{archivadas ? "📦 Facturas Archivadas" : "🧾 Facturas"}</h2>
          {filtradas.length > 0 && (
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span>Facturado: <span className="font-semibold text-slate-700">{fmt(filtradas.reduce((s,f) => s+(f.total||0), 0))}</span></span>
              <span className="text-slate-300">·</span>
              <span>Abonado: <span className="font-semibold text-green-600">{fmt(filtradas.reduce((s,f) => s+Math.max(0,(f.total||0)-(f.saldo??0)), 0))}</span></span>
              <span className="text-slate-300">·</span>
              <span>Saldo: <span className="font-semibold text-orange-600">{fmt(filtradas.reduce((s,f) => s+Math.max(0,f.saldo??0), 0))}</span></span>
            </div>
          )}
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

      <div className="flex gap-3 flex-wrap">
        <div className="relative flex-1 min-w-48"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" /><Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar..." className="pl-9 rounded-xl" /></div>
        <Select value={filtroEstado} onValueChange={setFiltroEstado}>
          <SelectTrigger className="w-40 rounded-xl"><SelectValue /></SelectTrigger>
          <SelectContent>{["Todos","Facturada","Sin facturar","Cancelada","Reembolsada","Abandonada"].map(e=><SelectItem key={e} value={e}>{e}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={filtroPago} onValueChange={setFiltroPago}>
          <SelectTrigger className="w-44 rounded-xl"><SelectValue /></SelectTrigger>
          <SelectContent>{["Todos","Pendiente","Pagada Parcial","Pagada Total"].map(e=><SelectItem key={e} value={e}>{e}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
        {filtradas.length === 0 ? (
          <div className="text-center py-14 text-slate-400"><div className="text-4xl mb-2">📋</div>No hay facturas {archivadas ? "archivadas" : ""}</div>
        ) : (
          <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[900px]">
            <thead className="bg-slate-50 border-b border-slate-100 sticky top-0 z-10">
              <tr>{["Nº Factura","Cliente","Estado","Pago","Total","Saldo","Orden Venta","Fecha","Acciones"].map(h=><th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {filtradas.map(f => (
                <tr key={f.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <ConsecutivoBtn label={f.numero} id={f.id} tab="facturas" icon={FileText} onOpen={() => setSelected(f)} />
                  </td>
                  <td className="px-4 py-3 text-slate-700">{f.cliente_nombre}</td>
                  <td className="px-4 py-3"><Badge className={ESTADO_F[f.estado_factura] || "bg-slate-100 text-slate-600"}>{f.estado_factura}</Badge></td>
                  <td className="px-4 py-3"><Badge className={ESTADO_P[f.estado_pago] || "bg-slate-100"}>{f.estado_pago}</Badge></td>
                  <td className="px-4 py-3 font-semibold">{fmt(f.total)}</td>
                  <td className="px-4 py-3 text-slate-500">{fmt(f.saldo)}</td>
                  <td className="px-4 py-3 font-mono text-teal-600">{f.orden_numero}</td>
                  <td className="px-4 py-3 text-slate-500">{fmtFechaHora(f.fecha_venta || f.created_date, regionalConfig)}</td>
                  <td className="px-4 py-3 flex gap-1">
                    <button onClick={() => setShowAudit(f)} className="p-1.5 hover:bg-slate-100 rounded-lg" title="Ver auditoría"><FileText className="w-4 h-4 text-slate-400" /></button>
                    {!archivadas && <button onClick={() => archiveMutation.mutate(f.id)} className="p-1.5 hover:bg-orange-100 rounded-lg" title="Archivar"><Archive className="w-4 h-4 text-orange-400" /></button>}
                    {archivadas && <button onClick={() => restoreMutation.mutate(f.id)} className="p-1.5 hover:bg-green-100 rounded-lg" title="Restaurar"><RotateCcw className="w-4 h-4 text-green-500" /></button>}
                    {puedeEliminar && <button onClick={() => setConfirmDelete(f)} className="p-1.5 hover:bg-red-100 rounded-lg" title="Eliminar factura"><Trash2 className="w-4 h-4 text-red-400" /></button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </div>

      <Dialog open={!!selected} onOpenChange={o => !o && setSelected(null)}>
        {selected && <FacturaDetalle factura={selected} onClose={() => setSelected(null)} />}
      </Dialog>

      {/* Confirm Delete Dialog */}
      <Dialog open={!!confirmDelete} onOpenChange={o => !o && setConfirmDelete(null)}>
        {confirmDelete && (
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle className="text-red-600 flex items-center gap-2"><Trash2 className="w-5 h-5" /> Eliminar Factura</DialogTitle>
            </DialogHeader>
            <div className="py-3">
              <p className="text-sm text-slate-600">¿Estás seguro de que deseas <strong>eliminar permanentemente</strong> la factura <span className="font-mono font-semibold text-slate-800">{confirmDelete.numero}</span>?</p>
              <p className="text-xs text-red-500 mt-2">Esta acción no se puede deshacer.</p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setConfirmDelete(null)} className="flex-1 rounded-xl">Cancelar</Button>
              <Button onClick={() => deleteMutation.mutate(confirmDelete.id)} disabled={deleteMutation.isPending} className="flex-1 rounded-xl bg-red-500 hover:bg-red-600 text-white">
                {deleteMutation.isPending ? "Eliminando..." : "Sí, eliminar"}
              </Button>
            </div>
          </DialogContent>
        )}
      </Dialog>

      <Dialog open={!!showAudit} onOpenChange={o => !o && setShowAudit(null)}>
        {showAudit && (
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-teal-700">{showAudit.numero}</DialogTitle>
              <p className="text-sm text-slate-500">{showAudit.cliente_nombre}</p>
            </DialogHeader>
            <div className="mt-4">
              <h4 className="text-sm font-semibold text-slate-700 mb-3">Información de Auditoría</h4>
              <div className="grid grid-cols-2 gap-3 bg-slate-50 rounded-xl p-4">
                <div className="space-y-0.5">
                  <p className="text-xs text-slate-400">Creado por</p>
                  <p className="text-xs font-medium text-slate-700">{showAudit.creado_por || "—"}</p>
                </div>
                <div className="space-y-0.5">
                  <p className="text-xs text-slate-400">Fecha creación</p>
                  <p className="text-xs font-medium text-slate-700">{showAudit.fecha_creacion || "—"}</p>
                </div>
                <div className="space-y-0.5">
                  <p className="text-xs text-slate-400">Modificado por</p>
                  <p className="text-xs font-medium text-slate-700">{showAudit.modificado_por || "—"}</p>
                </div>
                <div className="space-y-0.5">
                  <p className="text-xs text-slate-400">Fecha modificación</p>
                  <p className="text-xs font-medium text-slate-700">{showAudit.fecha_modificacion || "—"}</p>
                </div>
              </div>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}