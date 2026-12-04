import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { createPageUrl } from "../../utils";
import { fmtFechaHora, fmtMonto } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Loader2, Pencil, Check, X, ContactRound } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import PatientQuickViewSheet from "@/components/ventas/PatientQuickViewSheet";
import { calcularSaldoFactura } from "@/lib/saldoFactura";

const ESTADO_F = { Facturada: "bg-green-100 text-green-700", "Sin facturar": "bg-slate-100 text-slate-600", Cancelada: "bg-red-100 text-red-700", Reembolsada: "bg-purple-100 text-purple-700" };
const ESTADO_P = { "Pagada Total": "bg-green-100 text-green-700", "Pagada Parcial": "bg-yellow-100 text-yellow-700", Pendiente: "bg-orange-100 text-orange-700" };

function TransaccionRow({ transaccion: t, onUpdated }) {
  const { config: regionalConfig } = useRegional();
  const fmt = (n) => fmtMonto(n, regionalConfig);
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
    <div className="flex flex-wrap items-start justify-between px-3 py-2 border-t text-sm gap-2 min-w-0">
      <div className="space-y-0.5 flex-1 min-w-0">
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
              {t.fecha && <span>🗓️ Fecha pago: {fmtFechaHora(t.fecha, regionalConfig)}</span>}
              {t.created_date && <span>⏰ Registrado: {fmtFechaHora(t.created_date, regionalConfig)}</span>}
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

export default function FacturaDetalle({ factura, onClose }) {
  const { config: regionalConfig } = useRegional();
  const fmt = (n) => fmtMonto(n, regionalConfig);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [monto, setMonto] = useState("");
  const [metodo, setMetodo] = useState("Efectivo");
  const [referencia, setReferencia] = useState("");
  const [patientPanelOpen, setPatientPanelOpen] = useState(false);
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

  const { data: ordenVenta } = useQuery({
    queryKey: ["orden_factura", factura.orden_id],
    queryFn: () => base44.entities.OrdenVenta.filter({ id: factura.orden_id }),
    select: (data) => data[0],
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

  const { data: devoluciones = [] } = useQuery({
    queryKey: ["devoluciones_factura", factura.id],
    queryFn: () => base44.entities.DevolucionVenta.filter({ factura_id: factura.id })
  });

  const totalPagado = transacciones.reduce((s, t) => s + (t.monto || 0), 0);
  const { devuelto: totalDevuelto, saldo: saldoPendiente } = calcularSaldoFactura({
    total: factura.total,
    pagos: transacciones,
    devoluciones,
  });

  const abonoMutation = useMutation({
    mutationFn: async () => {
      const now = new Date();
      const pad = n => String(n).padStart(2, "0");
      const montoNum = parseFloat(monto);
      const fechaLocal = fechaHora
        ? fechaHora.slice(0, 10) + " " + fechaHora.slice(11, 16)
        : new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" }) + " " + new Date().toLocaleTimeString("es-CO", { timeZone: "America/Bogota", hour: "2-digit", minute: "2-digit", hour12: false });
      const secuencia = transacciones.length + 1;
      if (!factura.tenant_id || !factura.empresa_id || !factura.sede_id) {
        throw new Error("La factura no tiene ámbito completo. No es posible registrar el abono.");
      }
      await base44.entities.TransaccionPago.create({
        factura_id: factura.id,
        factura_numero: factura.numero,
        orden_id: factura.orden_id || null,
        orden_numero: factura.orden_numero || null,
        cliente_id: factura.cliente_id || null,
        cliente_nombre: factura.cliente_nombre || null,
        metodo, monto: montoNum, referencia, fecha: fechaLocal,
        secuencia,
        tenant_id: factura.tenant_id,
        empresa_id: factura.empresa_id,
        sede_id: factura.sede_id
      });
      const { saldo: nuevoSaldo } = calcularSaldoFactura({
        total: factura.total,
        pagos: [...transacciones, { monto: montoNum }],
        devoluciones,
      });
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
    <DialogContent className="fixed left-2 right-2 top-2 translate-x-0 translate-y-0 w-auto max-w-none max-h-[calc(100dvh-1rem)] overflow-y-auto overflow-x-hidden p-3 box-border min-w-0 sm:left-1/2 sm:right-auto sm:top-1/2 sm:w-[calc(100vw-2rem)] sm:max-w-xl sm:max-h-[90dvh] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:p-6">
      <DialogHeader>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pr-6 min-w-0">
          <div>
            <DialogTitle className="text-xl font-bold text-teal-700">{factura.numero}</DialogTitle>
            <div className="flex items-center gap-2 text-sm text-slate-500 flex-wrap">
              {factura.cliente_id ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose?.();
                    navigate(createPageUrl(`PatientProfile?id=${factura.cliente_id}`));
                  }}
                  className="text-teal-700 hover:text-teal-900 hover:underline underline-offset-2 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 rounded-sm"
                  title="Consultar perfil del paciente"
                >
                  {factura.cliente_nombre || "Ver paciente"}
                </button>
              ) : (
                <span>{factura.cliente_nombre || "Sin cliente"}</span>
              )}
              {factura.cliente_id && (
                <button
                  type="button"
                  onClick={() => setPatientPanelOpen(true)}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-teal-700 transition-colors hover:bg-teal-50 hover:text-teal-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
                  aria-label="Abrir panel de información del paciente"
                  title="Consulta rápida del paciente"
                >
                  <ContactRound className="h-4 w-4" />
                </button>
              )}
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
                  <span>{fmtFechaHora(factura.fecha_venta || factura.created_date)}</span>
                  <Pencil className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                </button>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2 min-w-0">
            <Badge className={ESTADO_F[facturaViva.estado_factura] || "bg-slate-100"}>{facturaViva.estado_factura}</Badge>
            <Badge className={ESTADO_P[facturaViva.estado_pago] || "bg-slate-100"}>{facturaViva.estado_pago}</Badge>
          </div>
        </div>
      </DialogHeader>
      <div className="mt-4 w-full min-w-0 space-y-3 text-sm">
        {lineasOrden.length > 0 && (
          <div className="border rounded-xl overflow-hidden">
            <div className="bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500 uppercase">Artículos facturados</div>
            <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[520px]">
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
                {lineasOrden.map((l, i) => {
                  const subtotal = l.subtotal ?? (l.precio || 0) * (l.cantidad || 1);
                  const precioEfectivo = subtotal / (l.cantidad || 1);
                  return (
                    <tr key={i} className="border-t">
                      <td className="px-3 py-2 font-medium text-slate-700">{l.nombre}</td>
                      <td className="px-3 py-2 text-slate-400 text-xs">{l.tipo}</td>
                      <td className="px-3 py-2 text-right">{l.cantidad}</td>
                      <td className="px-3 py-2 text-right">{fmt(precioEfectivo)}</td>
                      <td className="px-3 py-2 text-right font-semibold text-slate-800">{fmt(subtotal)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-2 sm:gap-3">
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

        {(() => {
          const descLineas = ordenVenta?.descuento_lineas || 0;
          const descGlobal = ordenVenta?.descuento_global || 0;
          const totalDesc = descLineas + descGlobal;
          if (totalDesc <= 0) return null;
          return (
            <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-red-50 border border-red-100">
              <div>
                <p className="text-xs text-red-400 uppercase font-semibold">Total Descuentos</p>
                <p className="text-xs text-red-300 mt-0.5">
                  {[descLineas > 0 && `Líneas: ${fmt(descLineas)}`, descGlobal > 0 && `Global: ${fmt(descGlobal)}`].filter(Boolean).join(" · ")}
                </p>
              </div>
              <span className="font-bold text-red-600 text-lg">-{fmt(totalDesc)}</span>
            </div>
          );
        })()}

        {transacciones.length > 0 && (
          <div className="border rounded-xl overflow-hidden">
            <div className="bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500 uppercase">Pagos registrados</div>
            {transacciones.map((t, i) => (
              <TransaccionRow key={t.id || i} transaccion={t} onUpdated={() => {
                qc.invalidateQueries({ queryKey: ["transacciones_factura", factura.id] });
              }} />
            ))}
            <div className="flex flex-wrap justify-between gap-2 px-3 py-2 border-t bg-slate-50 min-w-0">
              <span className="font-semibold text-slate-600 text-sm">Total pagado</span>
              <span className="font-bold text-slate-800">{fmt(totalPagado)}</span>
            </div>
          </div>
        )}

        {totalDevuelto > 0 && (
          <div className="flex flex-wrap justify-between items-center gap-2 px-4 py-3 rounded-xl bg-purple-50 min-w-0">
            <span className="font-medium text-purple-700">Reembolsado por devoluciones</span>
            <span className="font-bold text-purple-700">-{fmt(totalDevuelto)}</span>
          </div>
        )}

        <div className={`flex flex-wrap justify-between items-center gap-2 px-4 py-3 rounded-xl min-w-0 ${saldoPendiente <= 0 ? "bg-green-50" : "bg-orange-50"}`}>
          <span className={`font-medium ${saldoPendiente <= 0 ? "text-green-700" : "text-orange-700"}`}>Saldo pendiente</span>
          <span className={`font-bold ${saldoPendiente <= 0 ? "text-green-700" : "text-orange-700"}`}>
            {saldoPendiente <= 0 ? "✓ Pagado" : fmt(saldoPendiente)}
          </span>
        </div>

        <div className="border border-teal-200 rounded-xl p-4 space-y-3 bg-teal-50/30">
          <p className="text-sm font-semibold text-teal-800">Registrar Abono</p>
          <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2 min-w-0">
            <select value={metodo} onChange={e => setMetodo(e.target.value)} className="border border-slate-200 rounded-lg px-3 py-1.5 text-sm bg-white w-full sm:w-44 min-w-0">
              {metodosOptions.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
            <input type="number" value={monto} onChange={e => setMonto(e.target.value)} placeholder={`Monto (máx ${fmt(saldoPendiente)})`} className="border border-slate-200 rounded-lg px-3 py-1.5 text-sm w-full sm:w-44 min-w-0" />
            <input type="datetime-local" value={fechaHora} onChange={e => setFechaHora(e.target.value)} className="border border-slate-200 rounded-lg px-3 py-1.5 text-sm w-full sm:w-auto min-w-0 max-w-full" />
            <input value={referencia} onChange={e => setReferencia(e.target.value)} placeholder="Referencia (opcional)" className="border border-slate-200 rounded-lg px-3 py-1.5 text-sm w-full sm:flex-1 min-w-0" />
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

        <div className="border-t pt-3 grid grid-cols-1 min-[480px]:grid-cols-2 gap-2 text-xs text-slate-500 min-w-0 break-words">
          {factura.fecha_creacion && (
            <div><span className="font-semibold text-slate-600">Creado:</span> {fmtFechaHora(factura.fecha_creacion)}</div>
          )}
          {factura.creado_por && (
            <div><span className="font-semibold text-slate-600">Por:</span> {factura.creado_por}</div>
          )}
          {factura.fecha_modificacion && factura.fecha_modificacion !== factura.fecha_creacion && (
            <div><span className="font-semibold text-slate-600">Modificado:</span> {fmtFechaHora(factura.fecha_modificacion)}</div>
          )}
          {factura.modificado_por && factura.fecha_modificacion !== factura.fecha_creacion && (
            <div><span className="font-semibold text-slate-600">Por:</span> {factura.modificado_por}</div>
          )}
        </div>
      </div>
      <PatientQuickViewSheet
        open={patientPanelOpen}
        onOpenChange={setPatientPanelOpen}
        patientId={factura.cliente_id}
        patientName={factura.cliente_nombre}
        invoice={factura}
      />
    </DialogContent>
  );
}