import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2, Printer } from "lucide-react";

const fmt = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0 }).format(n || 0);

function calcDescLinea(l) {
  if (l.descuento_tipo === "Porcentaje") return (l.precio_unitario * l.cantidad) * (l.descuento_valor || 0) / 100;
  if (l.descuento_tipo === "Monto fijo") return l.descuento_valor || 0;
  return 0;
}

const ESTADO_COLORS = {
  Cotizado: { bg: "#EFF6FF", color: "#1D4ED8", border: "#BFDBFE" },
  Convertido_OV: { bg: "#F0FDFA", color: "#0F766E", border: "#99F6E4" },
  Cancelada: { bg: "#FEF2F2", color: "#B91C1C", border: "#FECACA" },
};
const ESTADO_LABELS = { Cotizado: "Cotizado", Convertido_OV: "Convertido en OV", Cancelada: "Cancelada" };

export default function CotizacionVistaPrevia({ cotizacion }) {
  const { data: lineas = [], isLoading } = useQuery({
    queryKey: ["lineas_cotizacion_preview", cotizacion.id],
    queryFn: () => base44.entities.LineaCotizacion.filter({ cotizacion_id: cotizacion.id }, "numero_linea")
  });

  const total = lineas.reduce((s, l) => {
    const desc = calcDescLinea(l);
    return s + (l.precio_unitario || 0) * (l.cantidad || 1) - desc + (l.cargos_linea || 0);
  }, 0);

  const estadoStyle = ESTADO_COLORS[cotizacion.estado] || { bg: "#F8FAFC", color: "#475569", border: "#E2E8F0" };

  const handlePrint = () => window.print();

  return (
    <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto p-0">
      {/* Barra superior */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50 rounded-t-lg print:hidden">
        <DialogTitle className="text-base font-semibold text-slate-700">Vista Previa del Documento</DialogTitle>
        <Button onClick={handlePrint} variant="outline" className="rounded-xl gap-2 text-slate-700">
          <Printer className="w-4 h-4" /> Imprimir
        </Button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-6 h-6 animate-spin text-teal-500" />
        </div>
      ) : (
        <div id="cotizacion-doc" className="p-8 bg-white space-y-6 text-slate-800">
          {/* Encabezado */}
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">COTIZACIÓN</h1>
              <p className="text-3xl font-mono font-bold text-teal-600 mt-1">{cotizacion.numero_cotizacion}</p>
            </div>
            <div className="text-right space-y-1">
              <span
                className="inline-block px-3 py-1 rounded-full text-xs font-semibold border"
                style={{ backgroundColor: estadoStyle.bg, color: estadoStyle.color, borderColor: estadoStyle.border }}
              >
                {ESTADO_LABELS[cotizacion.estado] || cotizacion.estado}
              </span>
              <p className="text-sm text-slate-500 mt-1">Fecha: <span className="font-medium text-slate-700">{cotizacion.fecha || "—"}</span></p>
              {cotizacion.fecha_modificacion && (
                <p className="text-xs text-slate-400">Modificada: {cotizacion.fecha_modificacion}</p>
              )}
            </div>
          </div>

          {/* Divider */}
          <div className="border-t border-slate-200" />

          {/* Cliente */}
          <div className="grid grid-cols-2 gap-6">
            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-1">Cliente</p>
              <p className="font-semibold text-slate-800 text-base">{cotizacion.cliente_nombre || "Cliente de Paso"}</p>
            </div>
            {cotizacion.orden_venta_numero && (
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-1">Orden de Venta</p>
                <p className="font-mono font-bold text-teal-600">{cotizacion.orden_venta_numero}</p>
              </div>
            )}
          </div>

          {/* Tabla de líneas */}
          <div>
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-slate-800 text-white">
                  <th className="text-left px-4 py-2.5 rounded-tl-lg">#</th>
                  <th className="text-left px-4 py-2.5">Artículo</th>
                  <th className="text-center px-4 py-2.5">Tipo</th>
                  <th className="text-right px-4 py-2.5">Cant.</th>
                  <th className="text-right px-4 py-2.5">Precio Unit.</th>
                  <th className="text-right px-4 py-2.5">Desc.</th>
                  <th className="text-right px-4 py-2.5 rounded-tr-lg">Total</th>
                </tr>
              </thead>
              <tbody>
                {lineas.map((l, i) => {
                  const desc = calcDescLinea(l);
                  const lineTotal = (l.precio_unitario || 0) * (l.cantidad || 1) - desc + (l.cargos_linea || 0);
                  return (
                    <tr key={l.id || i} className={i % 2 === 0 ? "bg-white" : "bg-slate-50"}>
                      <td className="px-4 py-2.5 text-slate-400 text-xs border-b border-slate-100">{l.numero_linea || i + 1}</td>
                      <td className="px-4 py-2.5 border-b border-slate-100">
                        <p className="font-medium text-slate-800">{l.articulo_nombre}</p>
                        {l.nota_linea && <p className="text-xs text-slate-400 mt-0.5">{l.nota_linea}</p>}
                      </td>
                      <td className="px-4 py-2.5 text-center border-b border-slate-100">
                        <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">{l.articulo_tipo}</span>
                      </td>
                      <td className="px-4 py-2.5 text-right border-b border-slate-100">{l.cantidad}</td>
                      <td className="px-4 py-2.5 text-right border-b border-slate-100">{fmt(l.precio_unitario)}</td>
                      <td className="px-4 py-2.5 text-right border-b border-slate-100 text-red-500 text-xs">
                        {desc > 0 ? `-${fmt(desc)}` : "—"}
                      </td>
                      <td className="px-4 py-2.5 text-right border-b border-slate-100 font-bold text-slate-800">{fmt(lineTotal)}</td>
                    </tr>
                  );
                })}
                {lineas.length === 0 && (
                  <tr><td colSpan={7} className="text-center py-8 text-slate-400 text-sm">Sin artículos</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Total */}
          <div className="flex justify-end">
            <div className="bg-teal-50 border border-teal-200 rounded-xl px-6 py-4 min-w-[220px] space-y-1">
              <div className="flex justify-between text-sm text-slate-600">
                <span>Subtotal</span>
                <span>{fmt(total)}</span>
              </div>
              <div className="border-t border-teal-200 pt-2 flex justify-between font-bold text-lg text-teal-700">
                <span>Total</span>
                <span>{fmt(cotizacion.total ?? total)}</span>
              </div>
            </div>
          </div>

          {/* Notas */}
          {cotizacion.notas && (
            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50">
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-1">Notas</p>
              <p className="text-sm text-slate-700">{cotizacion.notas}</p>
            </div>
          )}

          {/* Footer auditoría */}
          <div className="border-t border-slate-100 pt-4 flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-400">
            {cotizacion.creado_por && <span>Creado por: <span className="font-medium text-slate-600">{cotizacion.creado_por}</span></span>}
            {cotizacion.modificado_por && <span>Modificado por: <span className="font-medium text-slate-600">{cotizacion.modificado_por}</span></span>}
          </div>
        </div>
      )}
    </DialogContent>
  );
}