import { useState } from "react";
import { CheckCircle2, Mail, MessageCircle, Printer, FileDown, ArrowLeft, PartyPopper } from "lucide-react";
import { Button } from "@/components/ui/button";
import AvisoCosteoIncompleto from "./AvisoCosteoIncompleto";

const fmt = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0 }).format(n || 0);

const OPCIONES = [
  { key: "email", label: "Enviar por Email", icon: Mail, color: "text-blue-600 bg-blue-50 border-blue-200" },
  { key: "whatsapp", label: "Enviar por WhatsApp", icon: MessageCircle, color: "text-green-600 bg-green-50 border-green-200" },
  { key: "imprimir", label: "Imprimir", icon: Printer, color: "text-slate-600 bg-slate-50 border-slate-200" },
  { key: "pdf", label: "Descargar PDF", icon: FileDown, color: "text-purple-600 bg-purple-50 border-purple-200" },
];

export default function Paso3Factura({ factura, orden, cliente, totales, onFinish, resultadoCosto, costeando, onReintentarCosto }) {
  const [seleccionados, setSeleccionados] = useState([]);
  const toggle = (key) => setSeleccionados(p => p.includes(key) ? p.filter(k => k !== key) : [...p, key]);

  return (
    <div className="max-w-md mx-auto py-8 px-4 space-y-6">
      {/* Success */}
      <div className="text-center space-y-3">
        <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-8 h-8 text-green-500" />
        </div>
        <h2 className="text-xl font-bold text-slate-800">¡Venta Completada!</h2>
        <p className="text-slate-500 text-sm">Orden <strong className="text-teal-600">{orden?.numero}</strong> · Factura <strong className="text-teal-600">{factura?.numero}</strong></p>
        <p className="text-2xl font-bold text-teal-700">{fmt(totales?.total)}</p>
      </div>

      <AvisoCosteoIncompleto resultadoCosto={resultadoCosto} costeando={costeando} onReintentar={onReintentarCosto} />

      {/* Resumen */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
        <h3 className="font-semibold text-slate-700 mb-3">Resumen de Orden</h3>
        <div className="text-sm text-slate-600">Cliente: <strong>{cliente ? `${cliente.first_name} ${cliente.last_name}` : "Cliente de Paso"}</strong></div>
        <div className="mt-3 space-y-1.5 text-sm border-t pt-3">
          <div className="flex justify-between text-slate-500"><span>Subtotal</span><span>{fmt(totales?.subtotal)}</span></div>
          <div className="flex justify-between text-slate-500"><span>IVA 19%</span><span>{fmt(totales?.iva)}</span></div>
          <div className="flex justify-between font-bold text-slate-800 border-t pt-2"><span>Total</span><span className="text-teal-700">{fmt(totales?.total)}</span></div>
        </div>
      </div>

      {/* Envío */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
        <h3 className="font-semibold text-slate-700 mb-1">Enviar Factura</h3>
        <p className="text-xs text-slate-400 mb-4">Selecciona cómo deseas enviar la factura al cliente.</p>
        <div className="space-y-2">
          {OPCIONES.map(({ key, label, icon: Icon, color }) => (
            <button key={key} onClick={() => toggle(key)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border text-sm font-medium transition-all ${seleccionados.includes(key) ? color + " ring-1 ring-offset-1" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
              <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${seleccionados.includes(key) ? "" : "bg-slate-100"}`}>
                <Icon className="w-4 h-4" />
              </div>
              {label}
              {seleccionados.includes(key) && <CheckCircle2 className="w-4 h-4 ml-auto text-green-500" />}
            </button>
          ))}
        </div>
      </div>

      <div className="flex gap-3">
        <Button variant="outline" onClick={() => onFinish()} className="flex-1 rounded-xl">Omitir</Button>
        <Button onClick={() => onFinish(seleccionados)} className="flex-1 rounded-xl bg-teal-500 hover:bg-teal-600 text-white">
          {seleccionados.length > 0 ? `Enviar (${seleccionados.length})` : "Cerrar"}
        </Button>
      </div>
    </div>
  );
}