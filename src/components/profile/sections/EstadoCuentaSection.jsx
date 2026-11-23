import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Plus, Loader2, Receipt } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { fmtMonto } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";
import { calcularSaldoFactura } from "@/lib/saldoFactura";

function useFmt() {
  const { config } = useRegional();
  return (n) => fmtMonto(n, config);
}
const ESTADO_P = { "Pagada Total": "bg-green-100 text-green-700", "Pagada Parcial": "bg-yellow-100 text-yellow-700", Pendiente: "bg-orange-100 text-orange-700" };

function AbonoRow({ factura, patientId, devoluciones = [] }) {
  const fmt = useFmt();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [monto, setMonto] = useState("");
  const [metodo, setMetodo] = useState("Efectivo");
  const [referencia, setReferencia] = useState("");
  const [fechaHora, setFechaHora] = useState(() => new Date().toISOString().slice(0, 16));

  const { data: transacciones = [] } = useQuery({
    queryKey: ["transacciones_factura", factura.id],
    queryFn: () => base44.entities.TransaccionPago.filter({ factura_id: factura.id })
  });

  const { data: metodosList = [] } = useQuery({
    queryKey: ["metodos_pago_fac"],
    queryFn: () => base44.entities.MetodoPago.list()
  });

  const metodosOptions = metodosList.length > 0
    ? metodosList.map(m => m.nombre)
    : ["Efectivo", "Tarjeta Débito", "Tarjeta Crédito", "Transferencia Bancaria", "Nequi", "Daviplata"];

  const { saldo: saldoPendiente } = calcularSaldoFactura({
    total: factura.total,
    pagos: transacciones,
    devoluciones,
  });
  const canAbono = factura.estado_factura === "Facturada" && factura.estado_pago === "Pagada Parcial";

  const abonoMutation = useMutation({
    mutationFn: async () => {
      const hoy = new Date().toISOString().split("T")[0];
      const montoNum = parseFloat(monto);
      const fechaPago = fechaHora ? fechaHora.slice(0, 10) : hoy;
      const horaPago = fechaHora ? fechaHora.slice(11, 16) : "";
      if (!factura.tenant_id || !factura.empresa_id || !factura.sede_id) {
        throw new Error("La factura no tiene ámbito completo. No es posible registrar el abono.");
      }
      await base44.entities.TransaccionPago.create({
        orden_id: factura.orden_id, factura_id: factura.id,
        factura_numero: factura.numero || "",
        orden_numero: factura.orden_numero || "",
        cliente_id: factura.cliente_id || null,
        cliente_nombre: factura.cliente_nombre || "",
        metodo: metodo, monto: montoNum, referencia, fecha: fechaPago, hora: horaPago,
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
      await base44.entities.Factura.update(factura.id, { saldo: nuevoSaldo, estado_pago: nuevoEstadoPago });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["transacciones_factura", factura.id] });
      qc.invalidateQueries({ queryKey: ["facturas_paciente", patientId] });
      qc.invalidateQueries({ queryKey: ["facturas_todas"] });
      setMonto(""); setReferencia(""); setOpen(false);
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
    <div className="border border-slate-100 rounded-xl overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 bg-white">
        <div>
          <span className="font-mono font-bold text-teal-700 text-sm">{factura.numero}</span>
          <span className="text-slate-400 text-xs ml-2">{factura.fecha || factura.created_date?.slice(0, 10)}</span>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <p className="text-sm font-bold text-slate-800">{fmt(factura.total)}</p>
            {saldoPendiente > 0 && <p className="text-xs text-orange-600 font-medium">Saldo: {fmt(saldoPendiente)}</p>}
          </div>
          <Badge className={ESTADO_P[factura.estado_pago] || "bg-slate-100"}>{factura.estado_pago}</Badge>
          {canAbono && (
            <Button size="sm" variant="outline" onClick={() => setOpen(o => !o)} className="rounded-lg gap-1 border-teal-300 text-teal-700 hover:bg-teal-50">
              <Plus className="w-3.5 h-3.5" /> Abonar
            </Button>
          )}
        </div>
      </div>

      {/* Historial pagos */}
      {transacciones.length > 0 && (
        <div className="border-t border-slate-100 bg-slate-50">
          {transacciones.map((t, i) => (
            <div key={i} className="flex justify-between items-start px-4 py-2 text-xs border-b border-slate-100 last:border-0 gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-700 bg-slate-200 rounded px-1.5 py-0.5">{t.metodo}</span>
                  {t.referencia && <span className="text-slate-400">Ref: {t.referencia}</span>}
                </div>
                {(t.fecha || t.hora) && (
                  <p className="text-slate-500">
                    <span className="font-medium">Fecha pago:</span> {t.fecha || "—"}{t.hora ? ` ${t.hora}` : ""}
                  </p>
                )}
                {t.created_date && (
                  <p className="text-slate-400">
                    <span className="font-medium">Registrado:</span> {t.created_date.slice(0, 10)} {t.created_date.slice(11, 16)}
                  </p>
                )}
              </div>
              <span className="font-bold text-green-600 shrink-0">{fmt(t.monto)}</span>
            </div>
          ))}
        </div>
      )}

      {/* Formulario abono */}
      {open && canAbono && (
        <div className="border-t border-teal-200 bg-teal-50/40 px-4 py-3 space-y-2">
          <p className="text-xs font-semibold text-teal-800">Registrar abono — Saldo pendiente: {fmt(saldoPendiente)}</p>
          <div className="flex gap-2 flex-wrap">
            <select value={metodo} onChange={e => setMetodo(e.target.value)} className="border border-slate-200 rounded-lg px-3 py-1.5 text-sm bg-white w-44">
              {metodosOptions.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
            <input type="number" value={monto} onChange={e => setMonto(e.target.value)} placeholder={`Monto máx. ${fmt(saldoPendiente)}`} className="border border-slate-200 rounded-lg px-3 py-1.5 text-sm w-40" />
            <input type="datetime-local" value={fechaHora} onChange={e => setFechaHora(e.target.value)} className="border border-slate-200 rounded-lg px-3 py-1.5 text-sm" />
            <input value={referencia} onChange={e => setReferencia(e.target.value)} placeholder="Referencia (opcional)" className="border border-slate-200 rounded-lg px-3 py-1.5 text-sm flex-1" />
            <Button onClick={handleAbono} disabled={abonoMutation.isPending} size="sm" className="bg-teal-600 hover:bg-teal-700 text-white rounded-lg gap-1">
              {abonoMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />} Abonar
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function EstadoCuentaSection({ patientId }) {
  const fmt = useFmt();
  const { data: rawFacturas = [], isLoading } = useQuery({
    queryKey: ["facturas_paciente", patientId],
    queryFn: () => base44.entities.Factura.filter({ cliente_id: patientId }, "-created_date"),
    enabled: !!patientId
  });

  // Deduplicar por id para evitar facturas repetidas
  const facturas = rawFacturas.filter((f, idx, arr) => arr.findIndex(x => x.id === f.id) === idx);
  const facturaIds = facturas.map(f => f.id);

  const { data: devoluciones = [] } = useQuery({
    queryKey: ["devoluciones_paciente", patientId, facturaIds.length],
    queryFn: () => base44.entities.DevolucionVenta.filter({ factura_id: { $in: facturaIds } }),
    enabled: facturaIds.length > 0
  });

  const totalDeuda = facturas.filter(f => f.estado_pago !== "Pagada Total").reduce((s, f) => {
    return s + Math.max(0, f.saldo || 0);
  }, 0);

  const parciales = facturas.filter(f => f.estado_pago === "Pagada Parcial" && f.estado_factura === "Facturada");
  const otras = facturas.filter(f => !(f.estado_pago === "Pagada Parcial" && f.estado_factura === "Facturada"));

  if (isLoading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-teal-500" /></div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="p-2 bg-teal-50 rounded-xl"><Receipt className="w-5 h-5 text-teal-600" /></div>
        <div>
          <h2 className="text-xl font-bold text-slate-800">Estado de Cuenta</h2>
          <p className="text-sm text-slate-500">Historial de facturas y abonos del paciente</p>
        </div>
      </div>

      {totalDeuda > 0 && (
        <div className="bg-orange-50 border border-orange-200 rounded-xl px-5 py-4 flex justify-between items-center">
          <span className="text-orange-700 font-semibold">Saldo total pendiente</span>
          <span className="text-2xl font-bold text-orange-700">{fmt(totalDeuda)}</span>
        </div>
      )}

      {parciales.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-orange-600 uppercase tracking-wide">Pagos Pendientes</h3>
          {parciales.map(f => <AbonoRow key={f.id} factura={f} patientId={patientId} devoluciones={devoluciones.filter(d => d.factura_id === f.id)} />)}
        </div>
      )}

      {otras.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide">Historial</h3>
          {otras.map(f => <AbonoRow key={f.id} factura={f} patientId={patientId} devoluciones={devoluciones.filter(d => d.factura_id === f.id)} />)}
        </div>
      )}

      {facturas.length === 0 && (
        <div className="text-center py-16 text-slate-400">
          <Receipt className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p>Este paciente no tiene facturas registradas</p>
        </div>
      )}
    </div>
  );
}