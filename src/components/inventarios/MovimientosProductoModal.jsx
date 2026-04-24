import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Loader2, List, ArrowUp, ArrowDown, Package, ExternalLink } from "lucide-react";

const fmt = (n) => n != null && n !== "" ? new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0 }).format(Number(n)) : "—";

const TIPO_COLOR = {
  "Orden de Compra":     "bg-blue-100 text-blue-700",
  "Orden de Venta":      "bg-orange-100 text-orange-700",
  "Cotización":          "bg-purple-100 text-purple-700",
  "Factura":             "bg-teal-100 text-teal-700",
  "Transferencia Recibo":"bg-cyan-100 text-cyan-700",
  "Transferencia Envío": "bg-indigo-100 text-indigo-700",
  "Devolución de OV":    "bg-green-100 text-green-700",
  "Devolución de OC":    "bg-red-100 text-red-700",
  "Ajuste de Inventario":"bg-amber-100 text-amber-700",
  "Conteo Físico":       "bg-slate-100 text-slate-600",
};

const TIPO_LINK = {
  "Orden de Compra":      "/Compras",
  "Transferencia Recibo": "/Compras",
  "Transferencia Envío":  "/Compras",
  "Devolución de OC":     "/Compras",
  "Orden de Venta":       "/Ventas",
  "Cotización":           "/Ventas",
  "Factura":              "/Ventas",
  "Devolución de OV":     "/Ventas",
};

function fmtFecha(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("es-CO", { day: "2-digit", month: "short", year: "numeric" });
}

export default function MovimientosProductoModal({ open, onOpenChange, inventarioId, nombreProducto }) {
  const [tab, setTab] = useState("todos");

  // TransaccionInventario (OC, OV, Ajustes, Transferencias, Devoluciones)
  const { data: txInv = [], isLoading: loadingTx } = useQuery({
    queryKey: ["tx_inv_producto", inventarioId],
    queryFn: () => base44.entities.TransaccionInventario.filter({ inventario_id: inventarioId }, "-fecha"),
    enabled: !!inventarioId && open,
  });

  // Líneas de OC
  const { data: lineasOC = [], isLoading: loadingOC } = useQuery({
    queryKey: ["lineas_oc_producto", inventarioId],
    queryFn: () => base44.entities.LineaOrdenCompra.filter({ producto_id: inventarioId }),
    enabled: !!inventarioId && open,
  });

  // Líneas de Orden de Venta
  const { data: lineasOV = [], isLoading: loadingOV } = useQuery({
    queryKey: ["lineas_ov_producto", inventarioId],
    queryFn: () => base44.entities.LineaOrden.filter({ inventario_id: inventarioId }),
    enabled: !!inventarioId && open,
  });

  // Líneas de Cotización
  const { data: lineasCot = [], isLoading: loadingCot } = useQuery({
    queryKey: ["lineas_cot_producto", inventarioId],
    queryFn: () => base44.entities.LineaCotizacion.filter({ articulo_id: inventarioId }),
    enabled: !!inventarioId && open,
  });

  // Devoluciones de venta
  const { data: devVenta = [], isLoading: loadingDevV } = useQuery({
    queryKey: ["dev_venta_producto", inventarioId],
    queryFn: () => base44.entities.LineaDevolucionVenta.filter({ inventario_id: inventarioId }),
    enabled: !!inventarioId && open,
  });

  // Devoluciones de compra
  const { data: devCompra = [], isLoading: loadingDevC } = useQuery({
    queryKey: ["dev_compra_producto", inventarioId],
    queryFn: () => base44.entities.LineaDevolucion.filter({ producto_id: inventarioId }),
    enabled: !!inventarioId && open,
  });

  const isLoading = loadingTx || loadingOC || loadingOV || loadingCot || loadingDevV || loadingDevC;

  // Normalizar todos los movimientos en una estructura uniforme
  const movimientos = [
    ...txInv.map(t => ({
      id: t.id,
      fecha: t.fecha,
      tipo: t.tipo_movimiento || "Ajuste de Inventario",
      documento: t.documento || "—",
      cantidad: t.cantidad,
      precio_unitario: t.precio_unitario,
      precio_total: t.precio_total,
      nuevo_stock: t.nuevo_stock,
      direccion: t.tipo, // "Ingreso" o "Salida"
      detalle: t.creado_por ? `Por: ${t.creado_por}` : "",
    })),
    ...lineasOC.map(l => ({
      id: "oc_" + l.id,
      fecha: l.created_date,
      tipo: "Orden de Compra",
      documento: l.orden_compra_numero || "OC",
      cantidad: l.cantidad_pedida,
      precio_unitario: l.costo_unitario,
      precio_total: l.subtotal,
      nuevo_stock: null,
      direccion: "Ingreso",
      detalle: `Pedida: ${l.cantidad_pedida} | Recibida: ${l.cantidad_recibida || 0}`,
    })),
    ...lineasOV.map(l => ({
      id: "ov_" + l.id,
      fecha: l.created_date,
      tipo: "Orden de Venta",
      documento: l.orden_numero || "OV",
      cantidad: l.cantidad,
      precio_unitario: l.precio_unitario,
      precio_total: l.precio_total,
      nuevo_stock: null,
      direccion: "Salida",
      detalle: "",
    })),
    ...lineasCot.map(l => ({
      id: "cot_" + l.id,
      fecha: l.created_date,
      tipo: "Cotización",
      documento: l.cotizacion_numero || "COT",
      cantidad: l.cantidad,
      precio_unitario: l.precio_unitario,
      precio_total: l.precio_total,
      nuevo_stock: null,
      direccion: null,
      detalle: "",
    })),
    ...devVenta.map(l => ({
      id: "devv_" + l.id,
      fecha: l.created_date,
      tipo: "Devolución de OV",
      documento: l.devolucion_numero || "DEV-V",
      cantidad: l.cantidad,
      precio_unitario: l.precio_unitario,
      precio_total: l.subtotal,
      nuevo_stock: null,
      direccion: "Ingreso",
      detalle: l.motivo || "",
    })),
    ...devCompra.map(l => ({
      id: "devc_" + l.id,
      fecha: l.created_date,
      tipo: "Devolución de OC",
      documento: l.devolucion_numero || "DEV-C",
      cantidad: l.cantidad,
      precio_unitario: l.costo_unitario,
      precio_total: l.subtotal,
      nuevo_stock: null,
      direccion: "Salida",
      detalle: "",
    })),
  ].sort((a, b) => new Date(b.fecha) - new Date(a.fecha));

  const tabs = [
    { key: "todos", label: "Todos", count: movimientos.length },
    { key: "OC", label: "OC", count: movimientos.filter(m => m.tipo === "Orden de Compra").length },
    { key: "OV", label: "OV", count: movimientos.filter(m => m.tipo === "Orden de Venta").length },
    { key: "Cotización", label: "Cotiz.", count: movimientos.filter(m => m.tipo === "Cotización").length },
    { key: "Devolución de OV", label: "Dev. OV", count: movimientos.filter(m => m.tipo === "Devolución de OV").length },
    { key: "Devolución de OC", label: "Dev. OC", count: movimientos.filter(m => m.tipo === "Devolución de OC").length },
    { key: "ajuste", label: "Ajustes", count: movimientos.filter(m => ["Ajuste de Inventario", "Conteo Físico"].includes(m.tipo)).length },
  ];

  const filtrados = tab === "todos" ? movimientos
    : tab === "OC" ? movimientos.filter(m => m.tipo === "Orden de Compra")
    : tab === "OV" ? movimientos.filter(m => m.tipo === "Orden de Venta")
    : tab === "ajuste" ? movimientos.filter(m => ["Ajuste de Inventario", "Conteo Físico"].includes(m.tipo))
    : movimientos.filter(m => m.tipo === tab);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[88vh] flex flex-col overflow-hidden">
        <DialogHeader className="shrink-0">
          <DialogTitle className="flex items-center gap-2">
            <List className="w-4 h-4 text-teal-600" />
            Movimientos — {nombreProducto}
          </DialogTitle>
        </DialogHeader>

        {/* Tabs */}
        <div className="flex gap-1 flex-wrap shrink-0 border-b border-slate-100 pb-2">
          {tabs.map(t => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                tab === t.key
                  ? "bg-teal-500 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {t.label}
              {t.count > 0 && <span className="ml-1 opacity-75">({t.count})</span>}
            </button>
          ))}
        </div>

        {isLoading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="w-6 h-6 animate-spin text-teal-500" />
          </div>
        ) : filtrados.length === 0 ? (
          <div className="text-center py-12 text-slate-400">
            <Package className="w-10 h-10 mx-auto mb-2 text-slate-200" />
            <p className="text-sm">No hay movimientos registrados</p>
          </div>
        ) : (
          <div className="overflow-y-auto flex-1">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-50 z-10">
                <tr className="text-xs text-slate-500 uppercase border-b border-slate-100">
                  <th className="text-left py-2.5 px-3">Fecha</th>
                  <th className="text-left py-2.5 px-3">Tipo</th>
                  <th className="text-left py-2.5 px-3">Documento</th>
                  <th className="text-center py-2.5 px-3">Dirección</th>
                  <th className="text-right py-2.5 px-3">Cantidad</th>
                  <th className="text-right py-2.5 px-3">P. Unitario</th>
                  <th className="text-right py-2.5 px-3">P. Total</th>
                  <th className="text-right py-2.5 px-3">Stock</th>
                  <th className="text-left py-2.5 px-3">Detalle</th>
                </tr>
              </thead>
              <tbody>
                {filtrados.map(m => (
                  <tr key={m.id} className="border-b border-slate-50 hover:bg-slate-50">
                    <td className="py-2 px-3 text-xs text-slate-500 whitespace-nowrap">{fmtFecha(m.fecha)}</td>
                    <td className="py-2 px-3">
                      <Badge className={`text-xs ${TIPO_COLOR[m.tipo] || "bg-slate-100 text-slate-600"}`}>
                        {m.tipo}
                      </Badge>
                    </td>
                    <td className="py-2 px-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs text-slate-700">{m.documento}</span>
                        {TIPO_LINK[m.tipo] && (
                          <a
                            href={TIPO_LINK[m.tipo]}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={e => e.stopPropagation()}
                            className="shrink-0 text-teal-500 hover:text-teal-700 transition-colors"
                            title={`Ir a ${m.tipo}`}
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-3 text-center">
                      {m.direccion === "Ingreso" && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-green-700">
                          <ArrowDown className="w-3 h-3" /> Ingreso
                        </span>
                      )}
                      {m.direccion === "Salida" && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-red-600">
                          <ArrowUp className="w-3 h-3" /> Salida
                        </span>
                      )}
                      {!m.direccion && <span className="text-slate-300 text-xs">—</span>}
                    </td>
                    <td className="py-2 px-3 text-right font-semibold">
                      <span className={m.direccion === "Ingreso" ? "text-green-700" : m.direccion === "Salida" ? "text-red-600" : "text-slate-700"}>
                        {m.direccion === "Ingreso" ? "+" : m.direccion === "Salida" ? "-" : ""}{m.cantidad ?? 0}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-right text-xs text-slate-500">{fmt(m.precio_unitario)}</td>
                    <td className="py-2 px-3 text-right text-xs font-medium text-slate-700">{fmt(m.precio_total)}</td>
                    <td className="py-2 px-3 text-right text-slate-400 text-xs">{m.nuevo_stock ?? "—"}</td>
                    <td className="py-2 px-3 text-xs text-slate-400 max-w-[160px] truncate">{m.detalle || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}