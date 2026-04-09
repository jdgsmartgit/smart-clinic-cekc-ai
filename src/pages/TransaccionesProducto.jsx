import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Package, ArrowUp, ArrowDown, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";

const fmt = (n) => n != null && n !== "" ? new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0 }).format(Number(n)) : "-";
const fmtDate = (d) => d ? new Date(d).toLocaleDateString("es-CO", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

export default function TransaccionesProducto() {
  const params = new URLSearchParams(window.location.search);
  const inventarioId = params.get("id");
  const productoNombre = params.get("nombre") || "";

  const { data: transacciones = [], isLoading } = useQuery({
    queryKey: ["transacciones_producto", inventarioId],
    queryFn: () => base44.entities.TransaccionInventario.filter({ inventario_id: inventarioId }, "-fecha"),
    enabled: !!inventarioId
  });

  const totalIngresos = transacciones.filter(t => t.tipo === "Ingreso").reduce((s, t) => s + (t.cantidad || 0), 0);
  const totalSalidas = transacciones.filter(t => t.tipo === "Salida").reduce((s, t) => s + (t.cantidad || 0), 0);

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="bg-white border-b border-slate-200 px-6 py-4 flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-teal-50 flex items-center justify-center">
          <Package className="w-5 h-5 text-teal-600" />
        </div>
        <div>
          <h1 className="font-bold text-slate-800 text-lg leading-tight">Transacciones del Producto</h1>
          {productoNombre && <p className="text-sm text-slate-500">{productoNombre}</p>}
        </div>
      </div>

      <div className="p-6 space-y-4 max-w-5xl mx-auto">
        {/* Summary */}
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-white rounded-xl p-4 border border-slate-100 shadow-sm">
            <p className="text-2xl font-bold text-slate-800">{transacciones.length}</p>
            <p className="text-xs text-slate-500 mt-1">Total Movimientos</p>
          </div>
          <div className="bg-white rounded-xl p-4 border border-green-100 shadow-sm">
            <p className="text-2xl font-bold text-green-600">{totalIngresos}</p>
            <p className="text-xs text-slate-500 mt-1">Total Ingresos</p>
          </div>
          <div className="bg-white rounded-xl p-4 border border-red-100 shadow-sm">
            <p className="text-2xl font-bold text-red-600">{totalSalidas}</p>
            <p className="text-xs text-slate-500 mt-1">Total Salidas</p>
          </div>
        </div>

        {/* Table */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-x-auto">
          {isLoading ? (
            <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-teal-500" /></div>
          ) : transacciones.length === 0 ? (
            <div className="text-center py-16 text-slate-400">
              <Package className="w-12 h-12 mx-auto mb-3 text-slate-200" />
              <p>No hay transacciones para este producto</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-slate-500 uppercase bg-slate-50 border-b border-slate-100">
                  <th className="text-left py-3 px-4">Fecha</th>
                  <th className="text-left py-3 px-3">Documento</th>
                  <th className="text-left py-3 px-3">Movimiento</th>
                  <th className="text-center py-3 px-3">Tipo</th>
                  <th className="text-right py-3 px-3">Cantidad</th>
                  <th className="text-right py-3 px-3">Nuevo Stock</th>
                  <th className="text-right py-3 px-3">Total</th>
                  <th className="text-left py-3 px-3">Autorizado por</th>
                  <th className="text-left py-3 px-3">Creado por</th>
                </tr>
              </thead>
              <tbody>
                {transacciones.map(t => (
                  <tr key={t.id} className="border-b border-slate-50 hover:bg-slate-50">
                    <td className="py-2.5 px-4 text-xs text-slate-500 whitespace-nowrap">{fmtDate(t.fecha)}</td>
                    <td className="py-2.5 px-3 font-mono text-xs text-slate-600">{t.documento || "—"}</td>
                    <td className="py-2.5 px-3 text-xs text-slate-700">{t.tipo_movimiento}</td>
                    <td className="py-2.5 px-3 text-center">
                      {t.tipo === "Ingreso"
                        ? <Badge className="bg-green-100 text-green-700 text-xs gap-1"><ArrowUp className="w-3 h-3" />{t.tipo}</Badge>
                        : <Badge className="bg-red-100 text-red-700 text-xs gap-1"><ArrowDown className="w-3 h-3" />{t.tipo}</Badge>}
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold">{t.cantidad ?? 0}</td>
                    <td className="py-2.5 px-3 text-right text-slate-600">{t.nuevo_stock ?? "—"}</td>
                    <td className="py-2.5 px-3 text-right text-slate-600">{fmt(t.precio_total)}</td>
                    <td className="py-2.5 px-3 text-xs text-slate-500">{t.autorizado_por || "—"}</td>
                    <td className="py-2.5 px-3 text-xs text-slate-500">{t.creado_por || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}