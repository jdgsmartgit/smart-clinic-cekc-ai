import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTenant } from "@/lib/TenantContext";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Loader2, List, ArrowUp, ArrowDown, Package, X, ChevronRight, ExternalLink } from "lucide-react";

const fmt = (n) => n != null && n !== "" ? new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0 }).format(Number(n)) : "—";

const TIPO_COLOR = {
  "Orden de Compra":      "bg-blue-100 text-blue-700",
  "Orden de Venta":       "bg-orange-100 text-orange-700",
  "Cotización":           "bg-purple-100 text-purple-700",
  "Factura":              "bg-teal-100 text-teal-700",
  "Transferencia Recibo": "bg-cyan-100 text-cyan-700",
  "Transferencia Envío":  "bg-indigo-100 text-indigo-700",
  "Devolución de OV":     "bg-green-100 text-green-700",
  "Devolución de OC":     "bg-red-100 text-red-700",
  "Ajuste de Inventario": "bg-amber-100 text-amber-700",
  "Conteo Físico":        "bg-slate-100 text-slate-600",
};

const ESTADO_COLOR = {
  // OC
  BORRADOR: "bg-slate-100 text-slate-600",
  POR_RECIBIR: "bg-blue-100 text-blue-700",
  RECIBIDA_PARCIAL: "bg-yellow-100 text-yellow-700",
  RECIBIDA_TOTAL: "bg-green-100 text-green-700",
  DEVOLUCION: "bg-red-100 text-red-700",
  // OV
  Borrador: "bg-slate-100 text-slate-600",
  Completada: "bg-green-100 text-green-700",
  Cancelada: "bg-red-100 text-red-700",
  Cancelado: "bg-red-100 text-red-700",
  // COT
  Cotizado: "bg-purple-100 text-purple-700",
  Convertido_OV: "bg-green-100 text-green-700",
  // Factura pago
  Pendiente: "bg-yellow-100 text-yellow-700",
  "Pagada Parcial": "bg-blue-100 text-blue-700",
  "Pagada Total": "bg-green-100 text-green-700",
  // Dev venta
  Confirmado: "bg-blue-100 text-blue-700",
  Devuelto: "bg-green-100 text-green-700",
};

function fmtFecha(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("es-CO", { day: "2-digit", month: "short", year: "numeric" });
}

function InfoRow({ label, value }) {
  return (
    <div className="flex justify-between gap-2 py-1.5 border-b border-slate-50 last:border-0">
      <span className="text-xs text-slate-400 shrink-0">{label}</span>
      <span className="text-xs font-medium text-slate-700 text-right">{value || "—"}</span>
    </div>
  );
}

// Panel de detalle que se carga según el tipo y el id del documento
function DocumentoDetalle({ movimiento, onClose }) {
  const { tenant } = useTenant();
  const tenantId = tenant?.id;
  const tipo = movimiento?.tipo;
  const docId = movimiento?.doc_id;

  const { data: oc } = useQuery({
    queryKey: ["doc_oc", tenantId, docId],
    queryFn: () => base44.entities.OrdenCompra.filter({ id: docId, tenant_id: tenantId }).then(r => r[0]),
    enabled: !!tenantId && tipo === "Orden de Compra" && !!docId,
  });

  const { data: lineasOC = [] } = useQuery({
    queryKey: ["doc_oc_lineas", tenantId, docId],
    queryFn: () => base44.entities.LineaOrdenCompra.filter({ orden_compra_id: docId, tenant_id: tenantId }),
    enabled: !!tenantId && tipo === "Orden de Compra" && !!docId,
  });

  const { data: ov } = useQuery({
    queryKey: ["doc_ov", tenantId, docId],
    queryFn: () => base44.entities.OrdenVenta.filter({ id: docId, tenant_id: tenantId }).then(r => r[0]),
    enabled: !!tenantId && (tipo === "Orden de Venta") && !!docId,
    staleTime: 30000,
  });

  const { data: lineasOV = [] } = useQuery({
    queryKey: ["doc_ov_lineas", tenantId, docId],
    queryFn: () => base44.entities.LineaOrden.filter({ orden_id: docId, tenant_id: tenantId }),
    enabled: !!tenantId && (tipo === "Orden de Venta") && !!ov?.id,
    staleTime: 30000,
  });

  // Factura: cargada si tipo="Factura" O si tipo="Orden de Venta" y no se encontró OV (datos legacy)
  const { data: facturaDirecta } = useQuery({
    queryKey: ["doc_factura", tenantId, docId],
    queryFn: () => base44.entities.Factura.filter({ id: docId, tenant_id: tenantId }).then(r => r[0]),
    enabled: !!tenantId && (tipo === "Factura" || tipo === "Orden de Venta") && !!docId,
    staleTime: 30000,
  });



  const { data: cot } = useQuery({
    queryKey: ["doc_cot", tenantId, docId],
    queryFn: () => base44.entities.Cotizacion.filter({ id: docId, tenant_id: tenantId }).then(r => r[0]),
    enabled: !!tenantId && tipo === "Cotización" && !!docId,
  });

  const { data: lineasCot = [] } = useQuery({
    queryKey: ["doc_cot_lineas", tenantId, docId],
    queryFn: () => base44.entities.LineaCotizacion.filter({ cotizacion_id: docId, tenant_id: tenantId }),
    enabled: !!tenantId && tipo === "Cotización" && !!docId,
  });

  const { data: devOC } = useQuery({
    queryKey: ["doc_devoc", tenantId, docId],
    queryFn: () => base44.entities.Devolucion.filter({ id: docId, tenant_id: tenantId }).then(r => r[0]),
    enabled: !!tenantId && tipo === "Devolución de OC" && !!docId,
  });

  const { data: lineasDevOC = [] } = useQuery({
    queryKey: ["doc_devoc_lineas", tenantId, docId],
    queryFn: () => base44.entities.LineaDevolucion.filter({ devolucion_id: docId, tenant_id: tenantId }),
    enabled: !!tenantId && tipo === "Devolución de OC" && !!docId,
  });

  const { data: devOV } = useQuery({
    queryKey: ["doc_devov", tenantId, docId],
    queryFn: () => base44.entities.DevolucionVenta.filter({ id: docId, tenant_id: tenantId }).then(r => r[0]),
    enabled: !!tenantId && tipo === "Devolución de OV" && !!docId,
  });

  const { data: lineasDevOV = [] } = useQuery({
    queryKey: ["doc_devov_lineas", tenantId, docId],
    queryFn: () => base44.entities.LineaDevolucionVenta.filter({ devolucion_venta_id: docId, tenant_id: tenantId }),
    enabled: !!tenantId && tipo === "Devolución de OV" && !!docId,
  });

  if (!movimiento) return null;

  // ---- Render según tipo ----

  if (tipo === "Orden de Compra") {
    if (!oc) return <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-teal-400" /></div>;
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-bold text-slate-800 text-base">{oc.numero}</p>
            <Badge className={`text-xs mt-1 ${ESTADO_COLOR[oc.estado] || "bg-slate-100 text-slate-600"}`}>{oc.estado}</Badge>
          </div>
        </div>
        <div className="bg-slate-50 rounded-xl p-3 space-y-0.5">
          <InfoRow label="Proveedor" value={oc.proveedor_nombre} />
          <InfoRow label="Fecha OC" value={fmtFecha(oc.fecha)} />
          <InfoRow label="Fecha recibo" value={fmtFecha(oc.fecha_recibo)} />
          <InfoRow label="Creado por" value={oc.creado_por} />
          <InfoRow label="Recibido por" value={oc.recibido_por} />
          <InfoRow label="Total" value={fmt(oc.subtotal)} />
          {oc.notas && <InfoRow label="Notas" value={oc.notas} />}
        </div>
        <div>
          <p className="text-xs font-semibold text-slate-400 uppercase mb-2">Líneas</p>
          <div className="space-y-1">
            {lineasOC.map(l => (
              <div key={l.id} className="flex justify-between items-center bg-white border border-slate-100 rounded-lg px-3 py-2">
                <div>
                  <p className="text-xs font-medium text-slate-700">{l.producto_nombre}</p>
                  <p className="text-xs text-slate-400">{l.producto_codigo}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-semibold text-slate-700">{l.cantidad_pedida} uds · {fmt(l.costo_unitario)}</p>
                  <p className="text-xs text-slate-400">Recibido: {l.cantidad_recibida || 0}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (tipo === "Orden de Venta") {
    // Si hay OV, mostrarla; si no (datos legacy con doc_id=factura), mostrar la factura
    if (ov) {
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-bold text-slate-800 text-base">{ov.numero}</p>
              <Badge className={`text-xs mt-1 ${ESTADO_COLOR[ov.estado] || "bg-slate-100 text-slate-600"}`}>{ov.estado}</Badge>
            </div>
          </div>
          <div className="bg-slate-50 rounded-xl p-3 space-y-0.5">
            <InfoRow label="Cliente" value={ov.cliente_nombre} />
            <InfoRow label="Fecha" value={fmtFecha(ov.fecha_venta)} />
            {ov.cotizacion_numero && <InfoRow label="Cotización" value={ov.cotizacion_numero} />}
            <InfoRow label="Subtotal" value={fmt(ov.subtotal)} />
            <InfoRow label="IVA" value={fmt(ov.iva)} />
            <InfoRow label="Total" value={fmt(ov.total)} />
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-400 uppercase mb-2">Líneas</p>
            <div className="space-y-1">
              {lineasOV.map(l => (
                <div key={l.id} className="flex justify-between items-center bg-white border border-slate-100 rounded-lg px-3 py-2">
                  <div><p className="text-xs font-medium text-slate-700">{l.descripcion || l.nombre}</p></div>
                  <div className="text-right">
                    <p className="text-xs font-semibold text-slate-700">{l.cantidad} uds · {fmt(l.precio_unitario)}</p>
                    <p className="text-xs text-slate-400">{fmt(l.precio_total)}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    }
    // Fallback: mostrar factura si el doc_id apunta a una factura (datos legacy)
    if (!facturaDirecta) return <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-teal-400" /></div>;
    return (
      <div className="space-y-3">
        <div>
          <p className="font-bold text-slate-800 text-base">{facturaDirecta.numero}</p>
          <div className="flex gap-1 mt-1 flex-wrap">
            <Badge className={`text-xs ${ESTADO_COLOR[facturaDirecta.estado_pago] || "bg-slate-100 text-slate-600"}`}>{facturaDirecta.estado_pago}</Badge>
            <Badge className="text-xs bg-slate-100 text-slate-600">{facturaDirecta.estado_factura}</Badge>
          </div>
        </div>
        <div className="bg-slate-50 rounded-xl p-3 space-y-0.5">
          <InfoRow label="Cliente" value={facturaDirecta.cliente_nombre} />
          <InfoRow label="Fecha" value={fmtFecha(facturaDirecta.fecha_venta)} />
          {facturaDirecta.orden_numero && <InfoRow label="OV" value={facturaDirecta.orden_numero} />}
          <InfoRow label="Subtotal" value={fmt(facturaDirecta.subtotal)} />
          <InfoRow label="IVA" value={fmt(facturaDirecta.iva)} />
          <InfoRow label="Total" value={fmt(facturaDirecta.total)} />
          <InfoRow label="Saldo" value={fmt(facturaDirecta.saldo)} />
        </div>
      </div>
    );
  }

  if (tipo === "Cotización") {
    if (!cot) return <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-teal-400" /></div>;
    return (
      <div className="space-y-3">
        <div>
          <p className="font-bold text-slate-800 text-base">{cot.numero_cotizacion}</p>
          <Badge className={`text-xs mt-1 ${ESTADO_COLOR[cot.estado] || "bg-slate-100 text-slate-600"}`}>{cot.estado}</Badge>
        </div>
        <div className="bg-slate-50 rounded-xl p-3 space-y-0.5">
          <InfoRow label="Cliente" value={cot.cliente_nombre} />
          <InfoRow label="Fecha" value={fmtFecha(cot.fecha)} />
          <InfoRow label="Creado por" value={cot.creado_por} />
          {cot.orden_venta_numero && <InfoRow label="OV Generada" value={cot.orden_venta_numero} />}
          <InfoRow label="Subtotal" value={fmt(cot.subtotal)} />
          <InfoRow label="Total" value={fmt(cot.total)} />
          {cot.notas && <InfoRow label="Notas" value={cot.notas} />}
        </div>
        <div>
          <p className="text-xs font-semibold text-slate-400 uppercase mb-2">Líneas</p>
          <div className="space-y-1">
            {lineasCot.map(l => (
              <div key={l.id} className="flex justify-between items-center bg-white border border-slate-100 rounded-lg px-3 py-2">
                <div>
                  <p className="text-xs font-medium text-slate-700">{l.descripcion || l.nombre}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-semibold text-slate-700">{l.cantidad} uds · {fmt(l.precio_unitario)}</p>
                  <p className="text-xs text-slate-400">{fmt(l.precio_total)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (tipo === "Devolución de OC") {
    if (!devOC) return <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-teal-400" /></div>;
    return (
      <div className="space-y-3">
        <div>
          <p className="font-bold text-slate-800 text-base">{devOC.numero}</p>
          <Badge className="text-xs mt-1 bg-red-100 text-red-700">Devolución OC</Badge>
        </div>
        <div className="bg-slate-50 rounded-xl p-3 space-y-0.5">
          <InfoRow label="OC Origen" value={devOC.orden_compra_numero} />
          <InfoRow label="Proveedor" value={devOC.proveedor_nombre} />
          <InfoRow label="Fecha" value={fmtFecha(devOC.fecha)} />
          <InfoRow label="Creado por" value={devOC.creado_por} />
          <InfoRow label="Estado producto" value={devOC.estado_producto} />
          <InfoRow label="Acción requerida" value={devOC.accion_requerida_nombre} />
          <InfoRow label="Total devuelto" value={fmt(devOC.total_devuelto)} />
          {devOC.nota_devolucion && <InfoRow label="Nota" value={devOC.nota_devolucion} />}
        </div>
        <div>
          <p className="text-xs font-semibold text-slate-400 uppercase mb-2">Líneas</p>
          <div className="space-y-1">
            {lineasDevOC.map(l => (
              <div key={l.id} className="flex justify-between items-center bg-white border border-slate-100 rounded-lg px-3 py-2">
                <p className="text-xs font-medium text-slate-700">{l.producto_nombre}</p>
                <p className="text-xs font-semibold text-slate-700">{l.cantidad} uds · {fmt(l.subtotal)}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (tipo === "Devolución de OV") {
    if (!devOV) return <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-teal-400" /></div>;
    return (
      <div className="space-y-3">
        <div>
          <p className="font-bold text-slate-800 text-base">{devOV.numero}</p>
          <Badge className={`text-xs mt-1 ${ESTADO_COLOR[devOV.estado] || "bg-slate-100 text-slate-600"}`}>{devOV.estado}</Badge>
        </div>
        <div className="bg-slate-50 rounded-xl p-3 space-y-0.5">
          <InfoRow label="Factura Origen" value={devOV.factura_numero} />
          <InfoRow label="Cliente" value={devOV.cliente_nombre} />
          <InfoRow label="Fecha" value={fmtFecha(devOV.fecha)} />
          <InfoRow label="Motivo" value={devOV.motivo} />
          <InfoRow label="Tipo" value={devOV.tipo} />
          <InfoRow label="Reembolso" value={fmt(devOV.monto_reembolso)} />
          <InfoRow label="Método reembolso" value={devOV.metodo_reembolso_nombre} />
          {devOV.notas && <InfoRow label="Notas" value={devOV.notas} />}
        </div>
        <div>
          <p className="text-xs font-semibold text-slate-400 uppercase mb-2">Líneas</p>
          <div className="space-y-1">
            {lineasDevOV.map(l => (
              <div key={l.id} className="flex justify-between items-center bg-white border border-slate-100 rounded-lg px-3 py-2">
                <p className="text-xs font-medium text-slate-700">{l.descripcion || l.nombre}</p>
                <p className="text-xs font-semibold text-slate-700">{l.cantidad} uds · {fmt(l.subtotal)}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (tipo === "Factura") {
    if (!facturaDirecta) return <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-teal-400" /></div>;
    return (
      <div className="space-y-3">
        <div>
          <p className="font-bold text-slate-800 text-base">{facturaDirecta.numero}</p>
          <div className="flex gap-1 mt-1 flex-wrap">
            <Badge className={`text-xs ${ESTADO_COLOR[facturaDirecta.estado_pago] || "bg-slate-100 text-slate-600"}`}>{facturaDirecta.estado_pago}</Badge>
            <Badge className="text-xs bg-slate-100 text-slate-600">{facturaDirecta.estado_factura}</Badge>
          </div>
        </div>
        <div className="bg-slate-50 rounded-xl p-3 space-y-0.5">
          <InfoRow label="Cliente" value={facturaDirecta.cliente_nombre} />
          <InfoRow label="Fecha" value={fmtFecha(facturaDirecta.fecha_venta)} />
          {facturaDirecta.orden_numero && <InfoRow label="OV" value={facturaDirecta.orden_numero} />}
          <InfoRow label="Subtotal" value={fmt(facturaDirecta.subtotal)} />
          <InfoRow label="IVA" value={fmt(facturaDirecta.iva)} />
          <InfoRow label="Total" value={fmt(facturaDirecta.total)} />
          <InfoRow label="Saldo" value={fmt(facturaDirecta.saldo)} />
        </div>
      </div>
    );
  }

  // Tipo sin panel de detalle (Ajuste, Transferencia, etc.)
  return (
    <div className="text-center py-10 text-slate-400">
      <Package className="w-8 h-8 mx-auto mb-2 text-slate-200" />
      <p className="text-sm">No hay detalle disponible para este tipo de movimiento</p>
    </div>
  );
}

export default function MovimientosProductoModal({ open, onOpenChange, inventarioId, nombreProducto }) {
  const { tenant } = useTenant();
  const tenantId = tenant?.id;
  const [tab, setTab] = useState("todos");
  const [selectedMov, setSelectedMov] = useState(null);

  // TransaccionInventario
  const { data: txInv = [], isLoading: loadingTx } = useQuery({
    queryKey: ["tx_inv_producto", tenantId, inventarioId],
    queryFn: () => base44.entities.TransaccionInventario.filter({ inventario_id: inventarioId, tenant_id: tenantId }, "-fecha"),
    enabled: !!tenantId && !!inventarioId && open,
  });

  // Líneas de OC
  const { data: lineasOC = [], isLoading: loadingOC } = useQuery({
    queryKey: ["lineas_oc_producto", tenantId, inventarioId],
    queryFn: () => base44.entities.LineaOrdenCompra.filter({ producto_id: inventarioId, tenant_id: tenantId }),
    enabled: !!tenantId && !!inventarioId && open,
  });

  // Líneas de Orden de Venta
  const { data: lineasOV = [], isLoading: loadingOV } = useQuery({
    queryKey: ["lineas_ov_producto", tenantId, inventarioId],
    queryFn: () => base44.entities.LineaOrden.filter({ inventario_id: inventarioId, tenant_id: tenantId }),
    enabled: !!tenantId && !!inventarioId && open,
  });

  // Líneas de Cotización
  const { data: lineasCot = [], isLoading: loadingCot } = useQuery({
    queryKey: ["lineas_cot_producto", tenantId, inventarioId],
    queryFn: () => base44.entities.LineaCotizacion.filter({ articulo_id: inventarioId, tenant_id: tenantId }),
    enabled: !!tenantId && !!inventarioId && open,
  });

  // Devoluciones de venta
  const { data: devVenta = [], isLoading: loadingDevV } = useQuery({
    queryKey: ["dev_venta_producto", tenantId, inventarioId],
    queryFn: () => base44.entities.LineaDevolucionVenta.filter({ inventario_id: inventarioId, tenant_id: tenantId }),
    enabled: !!tenantId && !!inventarioId && open,
  });

  // Devoluciones de compra
  const { data: devCompra = [], isLoading: loadingDevC } = useQuery({
    queryKey: ["dev_compra_producto", tenantId, inventarioId],
    queryFn: () => base44.entities.LineaDevolucion.filter({ producto_id: inventarioId, tenant_id: tenantId }),
    enabled: !!tenantId && !!inventarioId && open,
  });

  const isLoading = loadingTx || loadingOC || loadingOV || loadingCot || loadingDevV || loadingDevC;

  const movimientos = [
    ...txInv.map(t => ({
      id: t.id,
      fecha: t.fecha,
      tipo: t.tipo_movimiento || "Ajuste de Inventario",
      documento: t.documento || "—",
      doc_id: t.documento_id || null,
      cantidad: t.cantidad,
      precio_unitario: t.precio_unitario,
      precio_total: t.precio_total,
      nuevo_stock: t.nuevo_stock,
      direccion: t.tipo,
      detalle: t.creado_por ? `Por: ${t.creado_por}` : "",
      tieneDetalle: ["Orden de Compra", "Orden de Venta", "Factura", "Devolución de OV", "Devolución de OC"].includes(t.tipo_movimiento) && !!t.documento_id,
    })),
    ...lineasOC.map(l => ({
      id: "oc_" + l.id,
      fecha: l.created_date,
      tipo: "Orden de Compra",
      documento: l.orden_compra_numero || "OC",
      doc_id: l.orden_compra_id || null,
      cantidad: l.cantidad_pedida,
      precio_unitario: l.costo_unitario,
      precio_total: l.subtotal,
      nuevo_stock: null,
      direccion: "Ingreso",
      detalle: `Pedida: ${l.cantidad_pedida} | Recibida: ${l.cantidad_recibida || 0}`,
      tieneDetalle: !!l.orden_compra_id,
    })),
    ...lineasOV.map(l => ({
      id: "ov_" + l.id,
      fecha: l.created_date,
      tipo: "Orden de Venta",
      documento: l.orden_numero || "OV",
      doc_id: l.orden_id || null,
      cantidad: l.cantidad,
      precio_unitario: l.precio_unitario,
      precio_total: l.precio_total,
      nuevo_stock: null,
      direccion: "Salida",
      detalle: "",
      tieneDetalle: !!l.orden_id,
    })),
    ...lineasCot.map(l => ({
      id: "cot_" + l.id,
      fecha: l.created_date,
      tipo: "Cotización",
      documento: l.cotizacion_numero || "COT",
      doc_id: l.cotizacion_id || null,
      cantidad: l.cantidad,
      precio_unitario: l.precio_unitario,
      precio_total: l.precio_total,
      nuevo_stock: null,
      direccion: null,
      detalle: "",
      tieneDetalle: !!l.cotizacion_id,
    })),
    ...devVenta.map(l => ({
      id: "devv_" + l.id,
      fecha: l.created_date,
      tipo: "Devolución de OV",
      documento: l.devolucion_numero || "DEV-V",
      doc_id: l.devolucion_id || null,
      cantidad: l.cantidad,
      precio_unitario: l.precio_unitario,
      precio_total: l.subtotal,
      nuevo_stock: null,
      direccion: "Ingreso",
      detalle: l.motivo || "",
      tieneDetalle: !!l.devolucion_id,
    })),
    ...devCompra.map(l => ({
      id: "devc_" + l.id,
      fecha: l.created_date,
      tipo: "Devolución de OC",
      documento: l.devolucion_numero || "DEV-C",
      doc_id: l.devolucion_id || null,
      cantidad: l.cantidad,
      precio_unitario: l.costo_unitario,
      precio_total: l.subtotal,
      nuevo_stock: null,
      direccion: "Salida",
      detalle: "",
      tieneDetalle: !!l.devolucion_id,
    })),
  ].sort((a, b) => new Date(b.fecha) - new Date(a.fecha));

  const tabs = [
    { key: "todos",              label: "Todos",    count: movimientos.length },
    { key: "OC",                 label: "OC",       count: movimientos.filter(m => m.tipo === "Orden de Compra").length },
    { key: "OV",                 label: "OV",       count: movimientos.filter(m => m.tipo === "Orden de Venta" || m.tipo === "Factura").length },
    { key: "Cotización",         label: "Cotiz.",   count: movimientos.filter(m => m.tipo === "Cotización").length },
    { key: "Devolución de OV",   label: "Dev. OV",  count: movimientos.filter(m => m.tipo === "Devolución de OV").length },
    { key: "Devolución de OC",   label: "Dev. OC",  count: movimientos.filter(m => m.tipo === "Devolución de OC").length },
    { key: "ajuste",             label: "Ajustes",  count: movimientos.filter(m => ["Ajuste de Inventario", "Conteo Físico"].includes(m.tipo)).length },
  ];

  const filtrados = tab === "todos" ? movimientos
    : tab === "OC"    ? movimientos.filter(m => m.tipo === "Orden de Compra")
    : tab === "OV"    ? movimientos.filter(m => m.tipo === "Orden de Venta" || m.tipo === "Factura")
    : tab === "ajuste"? movimientos.filter(m => ["Ajuste de Inventario", "Conteo Físico"].includes(m.tipo))
    : movimientos.filter(m => m.tipo === tab);

  const handleClose = () => {
    setSelectedMov(null);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-6xl max-h-[88vh] flex flex-col overflow-hidden p-0">
        {/* Header */}
        <div className="px-5 pt-5 pb-3 shrink-0 border-b border-slate-100">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <List className="w-4 h-4 text-teal-600" />
              Movimientos — {nombreProducto}
            </DialogTitle>
          </DialogHeader>
          {/* Tabs */}
          <div className="flex gap-1 flex-wrap mt-3">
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
        </div>

        {/* Body: tabla + panel lateral */}
        <div className="flex flex-1 overflow-hidden">
          {/* Tabla */}
          <div className={`flex-1 overflow-y-auto transition-all duration-300 ${selectedMov ? "border-r border-slate-100" : ""}`}>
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
                  {filtrados.map(m => {
                    const isSelected = selectedMov?.id === m.id;
                    return (
                      <tr
                        key={m.id}
                        className={`border-b border-slate-50 transition-colors ${
                          isSelected ? "bg-teal-50" : "hover:bg-slate-50"
                        } ${m.tieneDetalle ? "cursor-pointer" : ""}`}
                        onClick={() => m.tieneDetalle && setSelectedMov(isSelected ? null : m)}
                      >
                        <td className="py-2 px-3 text-xs text-slate-500 whitespace-nowrap">{fmtFecha(m.fecha)}</td>
                        <td className="py-2 px-3">
                          <Badge className={`text-xs ${TIPO_COLOR[m.tipo] || "bg-slate-100 text-slate-600"}`}>
                            {m.tipo}
                          </Badge>
                        </td>
                        <td className="py-2 px-3">
                          {m.tieneDetalle ? (
                            <button
                              className="font-mono text-xs text-teal-700 font-semibold hover:underline flex items-center gap-1"
                              onClick={e => { e.stopPropagation(); setSelectedMov(isSelected ? null : m); }}
                            >
                              {m.documento}
                              <ChevronRight className={`w-3 h-3 transition-transform ${isSelected ? "rotate-90" : ""}`} />
                            </button>
                          ) : (
                            <span className="font-mono text-xs text-slate-600">{m.documento}</span>
                          )}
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
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Panel lateral de detalle */}
          {selectedMov && (
            <div className="w-80 shrink-0 flex flex-col overflow-hidden bg-white">
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 shrink-0">
                <div className="flex items-center gap-2">
                  <Badge className={`text-xs ${TIPO_COLOR[selectedMov.tipo] || "bg-slate-100 text-slate-600"}`}>
                    {selectedMov.tipo}
                  </Badge>
                </div>
                <button
                  onClick={() => setSelectedMov(null)}
                  className="p-1 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4">
                <DocumentoDetalle movimiento={selectedMov} onClose={() => setSelectedMov(null)} />
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}