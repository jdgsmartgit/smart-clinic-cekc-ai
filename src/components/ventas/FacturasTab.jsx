import { useState } from "react";
import moment from "moment";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Loader2, Pencil, Check, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Search, Download, Archive, RotateCcw, FileText, ChevronDown } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import ConsecutivoBtn from "./ConsecutivoBtn";

const fmt = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0 }).format(n || 0);
const ESTADO_F = { Facturada: "bg-green-100 text-green-700", "Sin facturar": "bg-slate-100 text-slate-600", Cancelada: "bg-red-100 text-red-700", Reembolsada: "bg-purple-100 text-purple-700" };
const ESTADO_P = { "Pagada Total": "bg-green-100 text-green-700", "Pagada Parcial": "bg-yellow-100 text-yellow-700", Pendiente: "bg-orange-100 text-orange-700", "Reembolsada Total": "bg-red-600 text-white", "Reembolsada Parcial": "bg-red-500 text-white" };

function TransaccionRow({ transaccion: t, onUpdated }) {
  const [editing, setEditing] = useState(false);
  const [fechaHoraEdit, setFechaHoraEdit] = useState(() => {
    if (t.fecha && t.fecha.length >= 16) return t.fecha.replace(" ", "T");
    if (t.fecha) return `${t.fecha.slice(0, 10)}T00:00`;
    return "";
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const fechaLocal = fechaHoraEdit
        ? fechaHoraEdit.slice(0, 10) + " " + fechaHoraEdit.slice(11, 16)
        : (t.fecha || "");
      await base44.entities.TransaccionPago.update(t.id, { fecha: fechaLocal });
    },
    onSuccess: () => { setEditing(false); onUpdated(); toast.success("Pago actualizado"); },
    onError: (e) => toast.error("Error: " + e.message)
  });

  return (
    <div className="flex items-start justify-between px-3 py-2 border-t text-sm gap-2">
      <div className="space-y-0.5 flex-1">
        <div className="flex items-center gap-2">
          {t.secuencia && (
            <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-teal-100 text-teal-700 text-xs font-bold shrink-0">
              {t.secuencia}
            </span>
          )}
          <span className="font-medium text-slate-700">{t.metodo}</span>
          {t.referencia && <span className="text-slate-400 text-xs">· {t.referencia}</span>}
        </div>
        <div className="text-xs text-slate-400 flex flex-col gap-0.5">
          {editing ? (
            <div className="flex items-center gap-2 mt-1">
              <input type="datetime-local" value={fechaHoraEdit} onChange={e => setFechaHoraEdit(e.target.value)}
                className="border border-teal-300 rounded-lg px-2 py-1 text-xs bg-white" />
              <button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}
                className="p-1 bg-teal-600 text-white rounded-lg hover:bg-teal-700">
                {saveMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
              </button>
              <button onClick={() => setEditing(false)} className="p-1 bg-slate-200 rounded-lg hover:bg-slate-300">
                <X className="w-3 h-3 text-slate-600" />
              </button>
            </div>
          ) : (
            <>
              {t.fecha && <span>🗓️ Fecha pago: {(() => {
              const [datePart, timePart] = t.fecha.split(" ");
              if (!datePart) return t.fecha;
              const [y, m, d] = datePart.split("-");
              const meses = ["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
              const fechaFmt = `${d} ${meses[parseInt(m,10)-1]} ${y}`;
              if (!timePart) return fechaFmt;
              const [hh, mm] = timePart.split(":");
              const h = parseInt(hh, 10);
              const ampm = h >= 12 ? "pm" : "am";
              const h12 = h % 12 || 12;
              return `${fechaFmt} · ${h12}:${mm} ${ampm}`;
            })()}</span>}
              {t.created_date && <span>⏰ Registrado: {t.created_date.slice(0, 10)} {t.created_date.slice(11, 16)}</span>}
            </>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <span className="font-bold text-green-600">{fmt(t.monto)}</span>
        {!editing && (
          <button onClick={() => setEditing(true)} className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-teal-600">
            <Pencil className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}

function FacturaDetalle({ factura, onClose }) {
  const qc = useQueryClient();
  const [monto, setMonto] = useState("");
  const [metodo, setMetodo] = useState("Efectivo");
  const [referencia, setReferencia] = useState("");
  const [editandoFechaRegistro, setEditandoFechaRegistro] = useState(false);
  const [fechaRegistroEdit, setFechaRegistroEdit] = useState(factura.fecha_venta || factura.created_date?.slice(0, 10) || "");

  const fechaRegistroMutation = useMutation({
    mutationFn: () => base44.entities.Factura.update(factura.id, { fecha_venta: fechaRegistroEdit }),
    onSuccess: () => {
      setEditandoFechaRegistro(false);
      qc.invalidateQueries({ queryKey: ["facturas_todas"] });
      qc.invalidateQueries({ queryKey: ["factura_detalle", factura.id] });
      toast.success("Fecha de registro actualizada");
    },
    onError: (e) => toast.error("Error: " + e.message)
  });

  const [fechaHora, setFechaHora] = useState(() => {
    const now = new Date();
    const pad = n => String(n).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
  });

  const { data: currentUser } = useQuery({ queryKey: ["me_factura"], queryFn: () => base44.auth.me() });

  const { data: lineasOrden = [] } = useQuery({
    queryKey: ["lineas_factura", factura.orden_id],
    queryFn: () => base44.entities.LineaOrden.filter({ orden_id: factura.orden_id }),
    enabled: !!factura.orden_id
  });

  const { data: transacciones = [] } = useQuery({
    queryKey: ["transacciones_factura", factura.id],
    queryFn: () => base44.entities.TransaccionPago.filter({ factura_id: factura.id })
  });

  const { data: facturaActualizada } = useQuery({
    queryKey: ["factura_detalle", factura.id],
    queryFn: () => base44.entities.Factura.filter({ id: factura.id }),
    select: (data) => data[0],
  });
  const facturaViva = facturaActualizada || factura;

  const { data: metodosList = [] } = useQuery({
    queryKey: ["metodos_pago_fac"],
    queryFn: () => base44.entities.MetodoPago.list()
  });

  const metodosOptions = metodosList.length > 0 ? metodosList.map(m => m.nombre) : ["Efectivo","Tarjeta Débito","Tarjeta Crédito","Transferencia Bancaria","Nequi","Daviplata"];

  // Siempre recalcular saldo en base a transacciones reales para reflejar abonos inmediatamente
  const totalPagado = transacciones.reduce((s, t) => s + (t.monto || 0), 0);
  const saldoPendiente = Math.max(0, (factura.total || 0) - totalPagado);
  const canAbono = factura.estado_factura === "Facturada" && factura.estado_pago === "Pagada Parcial";

  const abonoMutation = useMutation({
    mutationFn: async () => {
      const now = new Date();
      const pad = n => String(n).padStart(2, "0");
      const hoy = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`;
      const montoNum = parseFloat(monto);
      const fechaLocal = fechaHora
        ? fechaHora.slice(0, 10) + " " + fechaHora.slice(11, 16)
        : new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" }) + " " + new Date().toLocaleTimeString("es-CO", { timeZone: "America/Bogota", hour: "2-digit", minute: "2-digit", hour12: false });
      const secuencia = transacciones.length + 1;
      await base44.entities.TransaccionPago.create({
        factura_id: factura.id,
        factura_numero: factura.numero,
        orden_id: factura.orden_id || null,
        orden_numero: factura.orden_numero || null,
        cliente_id: factura.cliente_id || null,
        cliente_nombre: factura.cliente_nombre || null,
        metodo, monto: montoNum, referencia, fecha: fechaLocal,
        secuencia
      });
      const nuevoTotalPagado = totalPagado + montoNum;
      const nuevoSaldo = Math.max(0, (factura.total || 0) - nuevoTotalPagado);
      const nuevoEstadoPago = nuevoSaldo <= 0 ? "Pagada Total" : "Pagada Parcial";
      const nowLocal = new Date();
      const fechaHoraLocalMod = nowLocal.toLocaleDateString("en-CA", { timeZone: "America/Bogota" }) + " " + nowLocal.toLocaleTimeString("es-CO", { timeZone: "America/Bogota", hour: "2-digit", minute: "2-digit", hour12: false });
      const usuarioMod = currentUser?.full_name || currentUser?.email || "Desconocido";
      await base44.entities.Factura.update(factura.id, { saldo: nuevoSaldo, estado_pago: nuevoEstadoPago, fecha_modificacion: fechaHoraLocalMod, modificado_por: usuarioMod });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["transacciones_factura", factura.id] });
      qc.invalidateQueries({ queryKey: ["facturas_todas"] });
      qc.invalidateQueries({ queryKey: ["facturas_paciente"] });
      // Refrescar también las transacciones de inmediato para actualizar el saldo en pantalla
      qc.refetchQueries({ queryKey: ["transacciones_factura", factura.id] });
      qc.invalidateQueries({ queryKey: ["factura_detalle", factura.id] });
      setMonto(""); setReferencia("");
    },
    onError: (err) => alert("Error: " + err.message)
  });

  const handleAbono = () => {
    const m = parseFloat(monto);
    if (!m || m <= 0) return alert("Ingresa un monto válido");
    if (m > saldoPendiente) return alert(`El monto supera el saldo pendiente (${fmt(saldoPendiente)})`);
    abonoMutation.mutate();
  };

  return (
    <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <div className="flex items-center justify-between pr-6">
          <div>
            <DialogTitle className="text-xl font-bold text-teal-700">{factura.numero}</DialogTitle>
            <div className="flex items-center gap-2 text-sm text-slate-500 flex-wrap">
              <span>{factura.cliente_nombre || "Sin cliente"}</span>
              <span>·</span>
              {editandoFechaRegistro ? (
                <div className="flex items-center gap-1">
                  <input type="date" value={fechaRegistroEdit} onChange={e => setFechaRegistroEdit(e.target.value)}
                    className="border border-teal-300 rounded px-2 py-0.5 text-xs bg-white" />
                  <button onClick={() => fechaRegistroMutation.mutate()} disabled={fechaRegistroMutation.isPending}
                    className="p-0.5 bg-teal-600 text-white rounded hover:bg-teal-700">
                    {fechaRegistroMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                  </button>
                  <button onClick={() => setEditandoFechaRegistro(false)} className="p-0.5 bg-slate-200 rounded hover:bg-slate-300">
                    <X className="w-3 h-3 text-slate-600" />
                  </button>
                </div>
              ) : (
                <button onClick={() => setEditandoFechaRegistro(true)} className="flex items-center gap-1 hover:text-teal-600 group">
                  <span>{factura.fecha_venta || factura.created_date?.slice(0,10)}</span>
                  <Pencil className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                </button>
              )}
            </div>
          </div>
          <div className="flex gap-2">
            <Badge className={ESTADO_F[facturaViva.estado_factura] || "bg-slate-100"}>{facturaViva.estado_factura}</Badge>
            <Badge className={ESTADO_P[facturaViva.estado_pago] || "bg-slate-100"}>{facturaViva.estado_pago}</Badge>
          </div>
        </div>
      </DialogHeader>
      <div className="mt-4 space-y-3 text-sm">
        {/* Artículos facturados */}
        {lineasOrden.length > 0 && (
          <div className="border rounded-xl overflow-hidden">
            <div className="bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500 uppercase">Artículos facturados</div>
            <table className="w-full">
              <thead>
                <tr className="border-t text-xs text-slate-400">
                  <th className="text-left px-3 py-1.5">Artículo</th>
                  <th className="text-left px-3 py-1.5">Tipo</th>
                  <th className="text-right px-3 py-1.5">Cant.</th>
                  <th className="text-right px-3 py-1.5">Precio</th>
                  <th className="text-right px-3 py-1.5">Total</th>
                </tr>
              </thead>
              <tbody>
                {lineasOrden.map((l, i) => (
                  <tr key={i} className="border-t">
                    <td className="px-3 py-2 font-medium text-slate-700">{l.nombre}</td>
                    <td className="px-3 py-2 text-slate-400 text-xs">{l.tipo}</td>
                    <td className="px-3 py-2 text-right">{l.cantidad}</td>
                    <td className="px-3 py-2 text-right">{fmt(l.precio)}</td>
                    <td className="px-3 py-2 text-right font-semibold text-slate-800">{fmt((l.precio || 0) * (l.cantidad || 1))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="grid grid-cols-3 gap-3">
          <div className="bg-slate-50 rounded-xl p-3">
            <p className="text-xs text-slate-400 uppercase">Subtotal</p>
            <p className="text-lg font-bold text-slate-700">{fmt(factura.subtotal)}</p>
          </div>
          <div className="bg-slate-50 rounded-xl p-3">
            <p className="text-xs text-slate-400 uppercase">IVA</p>
            <p className="text-lg font-bold text-slate-700">{fmt(factura.iva)}</p>
          </div>
          <div className="bg-teal-50 rounded-xl p-3">
            <p className="text-xs text-slate-400 uppercase">Total</p>
            <p className="text-lg font-bold text-teal-700">{fmt(factura.total)}</p>
          </div>
        </div>

        {/* Historial de pagos */}
        {transacciones.length > 0 && (
          <div className="border rounded-xl overflow-hidden">
            <div className="bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500 uppercase">Pagos registrados</div>
            {transacciones.map((t, i) => (
              <TransaccionRow key={t.id || i} transaccion={t} onUpdated={() => {
                qc.invalidateQueries({ queryKey: ["transacciones_factura", factura.id] });
              }} />
            ))}
            <div className="flex justify-between px-3 py-2 border-t bg-slate-50">
              <span className="font-semibold text-slate-600 text-sm">Total pagado</span>
              <span className="font-bold text-slate-800">{fmt(totalPagado)}</span>
            </div>
          </div>
        )}

        <div className={`flex justify-between items-center px-4 py-3 rounded-xl ${saldoPendiente <= 0 ? "bg-green-50" : "bg-orange-50"}`}>
          <span className={`font-medium ${saldoPendiente <= 0 ? "text-green-700" : "text-orange-700"}`}>Saldo pendiente</span>
          <span className={`font-bold ${saldoPendiente <= 0 ? "text-green-700" : "text-orange-700"}`}>
            {saldoPendiente <= 0 ? "✓ Pagado" : fmt(saldoPendiente)}
          </span>
        </div>

        {/* Formulario de abono */}
        <div className="border border-teal-200 rounded-xl p-4 space-y-3 bg-teal-50/30">
          <p className="text-sm font-semibold text-teal-800">Registrar Abono</p>
          <div className="flex gap-2 flex-wrap">
            <select value={metodo} onChange={e => setMetodo(e.target.value)} className="border border-slate-200 rounded-lg px-3 py-1.5 text-sm bg-white w-44">
              {metodosOptions.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
            <input type="number" value={monto} onChange={e => setMonto(e.target.value)} placeholder={`Monto (máx ${fmt(saldoPendiente)})`} className="border border-slate-200 rounded-lg px-3 py-1.5 text-sm w-44" />
            <input type="datetime-local" value={fechaHora} onChange={e => setFechaHora(e.target.value)} className="border border-slate-200 rounded-lg px-3 py-1.5 text-sm" />
            <input value={referencia} onChange={e => setReferencia(e.target.value)} placeholder="Referencia (opcional)" className="border border-slate-200 rounded-lg px-3 py-1.5 text-sm flex-1" />
            <Button onClick={handleAbono} disabled={abonoMutation.isPending} size="sm" className="bg-teal-600 hover:bg-teal-700 text-white rounded-lg gap-1">
              {abonoMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />} Abonar
            </Button>
          </div>
        </div>

        {factura.orden_numero && (
          <div className="border-t pt-3">
            <p className="text-xs text-slate-400 uppercase mb-1">Orden de Venta</p>
            <span className="font-mono font-bold text-teal-600">{factura.orden_numero}</span>
          </div>
        )}

        {/* Auditoría */}
        <div className="border-t pt-3 grid grid-cols-2 gap-2 text-xs text-slate-500">
          {factura.fecha_creacion && (
            <div><span className="font-semibold text-slate-600">Creado:</span> {factura.fecha_creacion}</div>
          )}
          {factura.creado_por && (
            <div><span className="font-semibold text-slate-600">Por:</span> {factura.creado_por}</div>
          )}
          {factura.fecha_modificacion && factura.fecha_modificacion !== factura.fecha_creacion && (
            <div><span className="font-semibold text-slate-600">Modificado:</span> {factura.fecha_modificacion}</div>
          )}
          {factura.modificado_por && factura.fecha_modificacion !== factura.fecha_creacion && (
            <div><span className="font-semibold text-slate-600">Por:</span> {factura.modificado_por}</div>
          )}
        </div>
      </div>
    </DialogContent>
  );
}

export default function FacturasTab({ archivadas = false }) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("Todos");
  const [filtroPago, setFiltroPago] = useState("Todos");
  const [selected, setSelected] = useState(null);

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
    const matchPago = filtroPago === "Todos" || f.estado_pago === filtroPago;
    return matchSearch && matchEstado && matchPago;
  });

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
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-100">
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
                  <td className="px-4 py-3 text-slate-500">{f.fecha_venta || (f.created_date ? moment.utc(f.created_date).utcOffset(-5).format("YYYY-MM-DD HH:mm") : "—")}</td>
                  <td className="px-4 py-3 flex gap-1">
                    {!archivadas && <button onClick={() => archiveMutation.mutate(f.id)} className="p-1.5 hover:bg-orange-100 rounded-lg"><Archive className="w-4 h-4 text-orange-400" /></button>}
                    {archivadas && <button onClick={() => restoreMutation.mutate(f.id)} className="p-1.5 hover:bg-green-100 rounded-lg"><RotateCcw className="w-4 h-4 text-green-500" /></button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Dialog open={!!selected} onOpenChange={o => !o && setSelected(null)}>
        {selected && <FacturaDetalle factura={selected} onClose={() => setSelected(null)} />}
      </Dialog>
    </div>
  );
}