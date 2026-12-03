import { useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, ArrowLeft, CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Badge } from "@/components/ui/badge";
import { useTenant } from "@/lib/TenantContext";

const fmt = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0 }).format(n || 0);

const DEFAULT_METODOS = ["Efectivo","Tarjeta Débito","Tarjeta Crédito","Transferencia Bancaria","Nequi","Daviplata"];

export default function Paso2Pagos({ orden, cliente, items, totales, onBack, onComplete }) {
  const [pagos, setPagos] = useState([{ metodo: "Efectivo", monto: totales.total, referencia: "" }]);
  const [completando, setCompletando] = useState(false);
  const [errorCompletar, setErrorCompletar] = useState("");
  const { tenant } = useTenant();
  const tenantId = tenant?.id;

  const { data: metodosDB = [] } = useQuery({ queryKey: ["metodos_pago", tenantId], enabled: !!tenantId, queryFn: () => base44.entities.MetodoPago.filter({ tenant_id: tenantId }) });
  const metodos = metodosDB.length > 0 ? metodosDB.map(m => m.nombre) : DEFAULT_METODOS;

  const totalPagado = pagos.reduce((s, p) => s + (p.monto || 0), 0);
  const saldo = totales.total - totalPagado;
  const estadoPago = totalPagado >= totales.total ? "Pagada Total" : totalPagado > 0 ? "Pagada Parcial" : "Pendiente";

  const addPago = () => setPagos(p => [...p, { metodo: metodos[0], monto: Math.max(0, saldo), referencia: "" }]);
  const removePago = (i) => setPagos(p => p.filter((_, idx) => idx !== i));
  const updatePago = (i, field, val) => setPagos(p => p.map((pg, idx) => idx === i ? { ...pg, [field]: val } : pg));

  return (
    <div className="max-w-lg mx-auto py-8 px-4 space-y-6">
      <button onClick={onBack} className="flex items-center gap-2 text-sm text-slate-500 hover:text-slate-700">
        <ArrowLeft className="w-4 h-4" /> Volver al Carrito
      </button>

      {/* Resumen */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 space-y-4">
        <h2 className="font-bold text-slate-800 text-lg">Resumen de Orden</h2>
        <p className="text-sm text-slate-500">{items.length} ítem(s) · Cliente: {cliente ? `${cliente.first_name} ${cliente.last_name}` : "Cliente de Paso"}</p>
        <div className="space-y-1.5">
          {items.map(it => (
            <div key={it._id} className="flex justify-between text-sm">
              <span className="text-slate-600">{it.nombre} ×{it.cantidad}</span>
              <span className="font-medium">{fmt(it.subtotal || it.precio * it.cantidad)}</span>
            </div>
          ))}
        </div>
        <div className="border-t pt-3 space-y-1 text-sm">
          <div className="flex justify-between text-slate-500"><span>Subtotal sin descuento</span><span>{fmt(totales.subtotalSinDesc)}</span></div>
          {totales.descLineas > 0 && <div className="flex justify-between text-red-500"><span>Descuento líneas</span><span>-{fmt(totales.descLineas)}</span></div>}
          {totales.descGlobal > 0 && <div className="flex justify-between text-red-500"><span>Descuento Global</span><span>-{fmt(totales.descGlobal)}</span></div>}
          <div className="flex justify-between text-slate-600"><span>Subtotal</span><span>{fmt(totales.subtotal)}</span></div>
          <div className="flex justify-between text-slate-500"><span>IVA 19%</span><span>{fmt(totales.iva)}</span></div>
          <div className="flex justify-between font-bold text-base text-slate-800 border-t pt-2"><span>Total</span><span className="text-teal-700">{fmt(totales.total)}</span></div>
        </div>
      </div>

      {/* Pagos */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-slate-800">Métodos de Pago</h2>
          <div className="text-sm text-slate-500">Pagado: {fmt(totalPagado)} / {fmt(totales.total)}</div>
        </div>
        <div className="space-y-3">
          {pagos.map((pago, i) => (
            <div key={i} className="flex gap-2 items-center">
              <Select value={pago.metodo} onValueChange={v => updatePago(i, "metodo", v)}>
                <SelectTrigger className="rounded-xl w-44"><SelectValue /></SelectTrigger>
                <SelectContent>{metodos.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
              </Select>
              <Input type="number" value={pago.monto || ""} onChange={e => updatePago(i, "monto", +e.target.value)} className="rounded-xl w-32" placeholder="Monto" />
              <Input value={pago.referencia || ""} onChange={e => updatePago(i, "referencia", e.target.value)} className="rounded-xl flex-1" placeholder="Referencia" />
              {pagos.length > 1 && <button onClick={() => removePago(i)} className="p-1.5 hover:bg-red-100 rounded-lg"><Trash2 className="w-4 h-4 text-red-400" /></button>}
            </div>
          ))}
        </div>
        <button onClick={addPago} className="flex items-center gap-2 text-sm text-teal-600 hover:text-teal-700">
          <Plus className="w-4 h-4" /> Agregar Método de Pago
        </button>

        <div className={`flex justify-between text-sm font-medium px-3 py-2 rounded-xl ${saldo <= 0 ? "bg-green-50 text-green-700" : "bg-yellow-50 text-yellow-700"}`}>
          <span>Estado pago</span>
          <span className="flex items-center gap-2">
            <Badge className={saldo <= 0 ? "bg-green-100 text-green-700" : "bg-yellow-100 text-yellow-700"}>{estadoPago}</Badge>
            {saldo > 0 && <span>Saldo: {fmt(saldo)}</span>}
          </span>
        </div>

        {errorCompletar && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            <p className="font-semibold">No se pudo completar la venta</p>
            <p className="mt-1 break-words">{errorCompletar}</p>
            <p className="mt-1 text-xs text-red-600">Puedes reintentar; se comprobarán los documentos ya existentes para evitar duplicados.</p>
          </div>
        )}
        <Button
          onClick={async () => {
            if (completando) return;
            if (pagos.some(p => !p.metodo || !Number.isFinite(Number(p.monto)) || Number(p.monto) < 0)) {
              setErrorCompletar("Verifica los métodos y montos de pago.");
              return;
            }
            setCompletando(true);
            setErrorCompletar("");
            try {
              await onComplete(pagos);
            } catch (error) {
              const message = error?.response?.data?.error || error?.data?.error || error?.message || "Error inesperado al completar la venta.";
              setErrorCompletar(message);
              toast.error(message);
            } finally {
              setCompletando(false);
            }
          }}
          disabled={completando}
          className="w-full rounded-xl bg-teal-500 hover:bg-teal-600 text-white h-11 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <CheckCircle className="w-4 h-4 mr-2" /> {completando ? "Procesando..." : "Completar Venta"}
        </Button>
      </div>
    </div>
  );
}