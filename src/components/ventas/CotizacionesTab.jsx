import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Pencil, Trash2, Download, ArrowRight, FileText, Save, Plus, X, Loader2, ChevronDown } from "lucide-react";
import ConsecutivoBtn from "./ConsecutivoBtn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";

const fmt = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0 }).format(n || 0);

const DEFAULT_METODOS = ["Efectivo","Tarjeta Débito","Tarjeta Crédito","Transferencia Bancaria","Nequi","Daviplata"];

const ESTADO_COLORS = {
  Borrador: "bg-slate-100 text-slate-600",
  Cotizado: "bg-blue-100 text-blue-700",
  Convertido_OV: "bg-teal-100 text-teal-700",
  Facturado: "bg-green-100 text-green-700",
};

const ESTADO_LABELS = {
  Borrador: "Borrador",
  Cotizado: "Cotizado",
  Convertido_OV: "Convertido en OV",
  Facturado: "Facturado",
};

function calcDescLinea(item) {
  if (item.descuento_tipo === "Porcentaje") return (item.precio * item.cantidad) * (item.descuento_valor || 0) / 100;
  if (item.descuento_tipo === "Monto fijo") return item.descuento_valor || 0;
  return 0;
}

function exportCSV(rows) {
  const headers = ["Número","Cliente","Fecha","Estado","Total","Notas"];
  const csv = [headers, ...rows.map(c => [c.numero_cotizacion, c.cliente_nombre || "", c.fecha || "", c.estado, c.total, c.notas || ""])].map(r => r.join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "cotizaciones.csv"; a.click();
}

function exportXLS(rows) {
  const headers = ["Número", "Cliente", "Fecha", "Estado", "Total", "Notas"];
  const dataRows = rows.map(c => [c.numero_cotizacion, c.cliente_nombre || "", c.fecha || "", c.estado, c.total || 0, c.notas || ""]);
  const tableRows = [headers, ...dataRows].map(r => `<tr>${r.map(v => `<td>${v}</td>`).join("")}</tr>`).join("");
  const html = `<html><head><meta charset="utf-8"><style>table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:6px 10px;font-size:12px}</style></head><body><table>${tableRows}</table></body></html>`;
  const blob = new Blob([html], { type: "application/vnd.ms-excel;charset=utf-8;" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "cotizaciones.xls"; a.click();
}

function CotizacionDetalle({ cotizacion, onClose, onConvertirOV, onSave, saving, converting, servicios = [], productos = [], metodosPago = DEFAULT_METODOS }) {
  const convertingRef = useRef(false);
  const canEdit = cotizacion.estado === "Cotizado" || cotizacion.estado === "Borrador";
  const [campos, setCampos] = useState({ cliente_nombre: cotizacion.cliente_nombre || "", fecha: cotizacion.fecha || "", notas: cotizacion.notas || "" });
  const [lineas, setLineas] = useState(cotizacion.lineas || []);
  const [pickerTipo, setPickerTipo] = useState("Servicio");
  const [pickerSearch, setPickerSearch] = useState("");
  const [showPicker, setShowPicker] = useState(false);
  const [showResumen, setShowResumen] = useState(false);
  const [showConfirmFinal, setShowConfirmFinal] = useState(false);
  const [pagos, setPagos] = useState([]);
  const [pagoError, setPagoError] = useState("");

  const totalPagado = pagos.reduce((s, p) => s + (p.monto || 0), 0);

  const calcTotal = () => lineas.reduce((s, l) => {
    const desc = calcDescLinea(l);
    return s + (l.precio || 0) * (l.cantidad || 1) - desc + (l.cargos_linea || 0);
  }, 0);

  const updateLinea = (idx, field, val) => setLineas(prev => prev.map((l, i) => i !== idx ? l : { ...l, [field]: field === "nombre" || field === "tipo" ? val : parseFloat(val) || 0 }));
  const removeLinea = (idx) => setLineas(prev => prev.filter((_, i) => i !== idx));

  const addFromPicker = (item) => {
    setLineas(prev => [...prev, { nombre: item.nombre, tipo: pickerTipo, cantidad: 1, precio: pickerTipo === "Servicio" ? (item.precio || 0) : (item.precio_venta || 0), descuento_tipo: "", descuento_valor: 0, cargos_linea: 0 }]);
    setShowPicker(false);
    setPickerSearch("");
  };

  const pickerItems = pickerTipo === "Servicio"
    ? servicios.filter(s => !pickerSearch || s.nombre.toLowerCase().includes(pickerSearch.toLowerCase()))
    : productos.filter(p => !pickerSearch || p.nombre.toLowerCase().includes(pickerSearch.toLowerCase()));

  const handleSave = () => {
    const total = calcTotal();
    onSave({ ...campos, lineas, total });
  };

  const handleConvertir = () => {
    const total = calcTotal();
    setPagos([{ metodo: metodosPago[0] || "Efectivo", monto: total, referencia: "" }]);
    setPagoError("");
    setShowResumen(true);
  };

  const handleCompletarVenta = () => {
    if (totalPagado <= 0) {
      setPagoError("Debes registrar al menos un método de pago con monto mayor a cero.");
      return;
    }
    setPagoError("");
    setShowConfirmFinal(true);
  };

  const confirmarConvertir = () => {
    if (convertingRef.current) return;
    convertingRef.current = true;
    const total = calcTotal();
    setShowConfirmFinal(false);
    setShowResumen(false);
    onConvertirOV({ ...cotizacion, ...campos, lineas, total }, pagos);
  };

  return (
    <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <div className="flex items-center justify-between pr-6">
          <div>
            <DialogTitle className="text-xl font-bold text-teal-700">{cotizacion.numero_cotizacion}</DialogTitle>
            {canEdit ? (
              <div className="flex gap-2 mt-1">
                <input value={campos.cliente_nombre} onChange={e => setCampos(p => ({ ...p, cliente_nombre: e.target.value }))} placeholder="Cliente" className="text-sm border border-slate-200 rounded-lg px-2 py-1 w-40" />
                <input type="date" value={campos.fecha} onChange={e => setCampos(p => ({ ...p, fecha: e.target.value }))} className="text-sm border border-slate-200 rounded-lg px-2 py-1" />
              </div>
            ) : (
              <p className="text-sm text-slate-500">{cotizacion.cliente_nombre || "Sin cliente"} · {cotizacion.fecha}</p>
            )}
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {(() => { const est = cotizacion.estado; return <Badge className={ESTADO_COLORS[est]}>{ESTADO_LABELS[est] || est}</Badge>; })()}
            {canEdit && (
              <Button onClick={handleSave} disabled={saving} variant="outline" className="rounded-xl gap-1 text-teal-700 border-teal-300">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Guardar
              </Button>
            )}
            {cotizacion.estado !== "Convertido_OV" && cotizacion.estado !== "Facturado" && (
              <Button onClick={handleConvertir} disabled={converting} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl gap-2">
                {converting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />} Convertir en OV
              </Button>
            )}
          </div>
        </div>
      </DialogHeader>

      {/* Resumen de venta con métodos de pago */}
      {showResumen && (
        <div className="mx-6 mt-2 rounded-xl border border-teal-200 bg-white shadow-sm p-5 space-y-4">
          <h3 className="font-bold text-slate-800 text-base border-b pb-2">Resumen de Venta</h3>

          {/* Líneas */}
          <div className="space-y-1.5">
            {lineas.map((l, i) => {
              const desc = calcDescLinea(l);
              const lt = (l.precio || 0) * (l.cantidad || 1) - desc + (l.cargos_linea || 0);
              return (
                <div key={i} className="flex justify-between text-sm">
                  <span className="text-slate-600">{l.nombre} ×{l.cantidad}</span>
                  <span className="font-medium text-slate-800">{fmt(lt)}</span>
                </div>
              );
            })}
          </div>
          <div className="flex justify-between font-bold text-base text-slate-800 border-t pt-2">
            <span>Total</span>
            <span className="text-teal-700">{fmt(calcTotal())}</span>
          </div>

          {/* Métodos de Pago */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-slate-700">Métodos de Pago</p>
              <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${totalPagado >= calcTotal() ? "bg-green-100 text-green-700" : "bg-yellow-100 text-yellow-700"}`}>
                Pagado: {fmt(totalPagado)} / {fmt(calcTotal())}
              </span>
            </div>
            {pagos.map((pago, i) => (
              <div key={i} className="flex gap-2 items-center">
                <select
                  value={pago.metodo}
                  onChange={e => setPagos(prev => prev.map((pg, idx) => idx === i ? { ...pg, metodo: e.target.value } : pg))}
                  className="border border-slate-200 rounded-xl px-3 py-1.5 text-sm w-44 bg-white"
                >
                  {metodosPago.map(m => <option key={m} value={m}>{m}</option>)}
                </select>
                <input
                  type="number"
                  value={pago.monto || ""}
                  onChange={e => setPagos(prev => prev.map((pg, idx) => idx === i ? { ...pg, monto: +e.target.value } : pg))}
                  className="border border-slate-200 rounded-xl px-3 py-1.5 text-sm w-28"
                  placeholder="Monto"
                />
                <input
                  value={pago.referencia || ""}
                  onChange={e => setPagos(prev => prev.map((pg, idx) => idx === i ? { ...pg, referencia: e.target.value } : pg))}
                  className="border border-slate-200 rounded-xl px-3 py-1.5 text-sm flex-1"
                  placeholder="Referencia (opcional)"
                />
                {pagos.length > 1 && (
                  <button onClick={() => setPagos(prev => prev.filter((_, idx) => idx !== i))} className="p-1 hover:bg-red-50 rounded">
                    <X className="w-3.5 h-3.5 text-red-400" />
                  </button>
                )}
              </div>
            ))}
            <button
              onClick={() => setPagos(prev => [...prev, { metodo: metodosPago[0] || "Efectivo", monto: Math.max(0, calcTotal() - totalPagado), referencia: "" }])}
              className="flex items-center gap-1 text-xs text-teal-600 hover:text-teal-800"
            >
              <Plus className="w-3.5 h-3.5" /> Agregar Método de Pago
            </button>
          </div>

          {pagoError && (
            <p className="text-xs text-red-600 bg-red-50 rounded-lg px-3 py-2">{pagoError}</p>
          )}

          {/* Confirmación final */}
          {showConfirmFinal ? (
            <div className="rounded-xl border border-teal-200 bg-teal-50 p-4 space-y-3">
              <p className="text-sm font-semibold text-teal-800">¿Confirmar la conversión a Orden de Venta y Factura?</p>
              <p className="text-xs text-teal-600">Se creará una <strong>Orden de Venta</strong> y una <strong>Factura</strong> con los datos y pagos registrados. Esta acción no se puede deshacer.</p>
              <div className="flex gap-2 justify-end">
                <Button variant="outline" size="sm" onClick={() => setShowConfirmFinal(false)} className="rounded-lg">Volver</Button>
                <Button size="sm" onClick={confirmarConvertir} disabled={converting} className="bg-teal-600 hover:bg-teal-700 text-white rounded-lg gap-1">
                  {converting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowRight className="w-3.5 h-3.5" />} Sí, confirmar
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex gap-2 justify-end pt-1">
              <Button variant="outline" size="sm" onClick={() => setShowResumen(false)} className="rounded-lg">Cancelar</Button>
              <Button size="sm" onClick={handleCompletarVenta} disabled={converting} className="bg-teal-500 hover:bg-teal-600 text-white rounded-lg gap-1">
                <ArrowRight className="w-3.5 h-3.5" /> Completar Venta
              </Button>
            </div>
          )}
        </div>
      )}

      <div className="mt-4 space-y-4">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
            <tr>
              <th className="text-left px-3 py-2">Artículo</th>
              <th className="text-left px-3 py-2">Tipo</th>
              <th className="text-right px-3 py-2">Cant.</th>
              <th className="text-right px-3 py-2">Precio Unit.</th>
              <th className="text-right px-3 py-2">Total</th>
              {canEdit && <th className="px-2 py-2 w-8"></th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {lineas.map((l, i) => {
              const desc = calcDescLinea(l);
              const lineTotal = (l.precio || 0) * (l.cantidad || 1) - desc + (l.cargos_linea || 0);
              return (
                <tr key={i} className="hover:bg-slate-50">
                  <td className="px-3 py-2">
                    {canEdit ? <input value={l.nombre} onChange={e => updateLinea(i, "nombre", e.target.value)} className="border border-slate-200 rounded-lg px-2 py-1 w-full text-sm" /> : <span className="font-medium text-slate-800">{l.nombre}</span>}
                  </td>
                  <td className="px-3 py-2 text-slate-500">{l.tipo}</td>
                  <td className="px-3 py-2 text-right">
                    {canEdit ? <input type="number" min="1" value={l.cantidad} onChange={e => updateLinea(i, "cantidad", e.target.value)} className="border border-slate-200 rounded-lg px-2 py-1 w-16 text-right text-sm" /> : l.cantidad}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {canEdit ? <input type="number" min="0" value={l.precio} onChange={e => updateLinea(i, "precio", e.target.value)} className="border border-slate-200 rounded-lg px-2 py-1 w-24 text-right text-sm" /> : fmt(l.precio)}
                  </td>
                  <td className="px-3 py-2 text-right font-bold text-slate-800">{fmt(lineTotal)}</td>
                  {canEdit && <td className="px-2 py-2"><button onClick={() => removeLinea(i)} className="p-1 hover:bg-red-50 rounded"><X className="w-3.5 h-3.5 text-red-400" /></button></td>}
                </tr>
              );
            })}
          </tbody>
        </table>

        {canEdit && (
          <div className="px-3 space-y-2">
            {!showPicker ? (
              <button onClick={() => setShowPicker(true)} className="flex items-center gap-1 text-sm text-teal-600 hover:text-teal-800">
                <Plus className="w-4 h-4" /> Agregar línea
              </button>
            ) : (
              <div className="border border-slate-200 rounded-xl p-3 space-y-2 bg-slate-50">
                <div className="flex items-center gap-2">
                  <div className="flex rounded-lg border border-slate-200 overflow-hidden text-xs">
                    {["Servicio", "Producto"].map(t => (
                      <button key={t} onClick={() => { setPickerTipo(t); setPickerSearch(""); }}
                        className={`px-3 py-1.5 font-medium transition-colors ${pickerTipo === t ? "bg-teal-500 text-white" : "bg-white text-slate-600 hover:bg-slate-100"}`}>
                        {t}
                      </button>
                    ))}
                  </div>
                  <input value={pickerSearch} onChange={e => setPickerSearch(e.target.value)} placeholder={`Buscar ${pickerTipo.toLowerCase()}...`} className="flex-1 border border-slate-200 rounded-lg px-2 py-1 text-sm" autoFocus />
                  <button onClick={() => { setShowPicker(false); setPickerSearch(""); }} className="p-1 hover:bg-slate-200 rounded">
                    <X className="w-4 h-4 text-slate-400" />
                  </button>
                </div>
                <div className="max-h-40 overflow-y-auto space-y-1">
                  {pickerItems.length === 0 && <p className="text-xs text-slate-400 py-2 text-center">No hay resultados</p>}
                  {pickerItems.map(item => (
                    <button key={item.id} onClick={() => addFromPicker(item)}
                      className="w-full text-left px-3 py-2 text-sm hover:bg-white rounded-lg flex items-center justify-between group">
                      <span className="font-medium text-slate-700">{item.nombre}</span>
                      <span className="text-xs text-teal-600">{fmt(pickerTipo === "Servicio" ? item.precio : item.precio_venta)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end border-t pt-3">
          <div className="text-right">
            <p className="text-sm text-slate-500">Total</p>
            <p className="text-2xl font-bold text-teal-700">{fmt(calcTotal())}</p>
          </div>
        </div>

        {canEdit ? (
          <textarea value={campos.notas} onChange={e => setCampos(p => ({ ...p, notas: e.target.value }))} placeholder="Notas..." rows={2} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm resize-none" />
        ) : (
          cotizacion.notas && <div className="p-3 bg-slate-50 rounded-xl text-sm text-slate-600"><strong>Notas:</strong> {cotizacion.notas}</div>
        )}
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-400 pt-2 border-t border-slate-100">
          {cotizacion.creado_por && <span>Creado por: <span className="font-medium text-slate-600">{cotizacion.creado_por}</span></span>}
          {cotizacion.modificado_por && <span>Modificado por: <span className="font-medium text-slate-600">{cotizacion.modificado_por}</span></span>}
          {cotizacion.orden_venta_id && <span className="text-teal-600 font-mono">OV vinculada: {cotizacion.orden_venta_id}</span>}
        </div>
      </div>
    </DialogContent>
  );
}

export default function CotizacionesTab() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportRef = useRef(null);
  const [currentUser, setCurrentUser] = useState(null);

  useEffect(() => {
    base44.auth.me().then(u => setCurrentUser(u)).catch(() => {});
  }, []);

  const { data: cotizaciones = [], isLoading } = useQuery({
    queryKey: ["cotizaciones"],
    queryFn: () => base44.entities.Cotizacion.list("-created_date")
  });
  const { data: serviciosList = [] } = useQuery({ queryKey: ["servicios_cot"], queryFn: () => base44.entities.Servicio.list() });
  const { data: productosList = [] } = useQuery({ queryKey: ["inventario_cot"], queryFn: () => base44.entities.Inventario.list() });
  const { data: metodosDB = [] } = useQuery({ queryKey: ["metodos_pago_cot"], queryFn: () => base44.entities.MetodoPago.list() });
  const metodosPago = metodosDB.length > 0 ? metodosDB.map(m => m.nombre) : DEFAULT_METODOS;
  const { data: ordenesCount = [] } = useQuery({ queryKey: ["ordenes_count_cot"], queryFn: () => base44.entities.OrdenVenta.list() });
  const { data: facturasCount = [] } = useQuery({
    queryKey: ["facturas_count_cot"],
    queryFn: () => base44.entities.Factura.list()
  });

  const deleteCot = useMutation({
    mutationFn: id => base44.entities.Cotizacion.delete(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["cotizaciones"] }); toast.success("Cotización eliminada"); }
  });

  const saveCot = useMutation({
    mutationFn: async ({ id, data }) => base44.entities.Cotizacion.update(id, {
      ...data,
      modificado_por: currentUser?.full_name || currentUser?.email || "Desconocido"
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cotizaciones"] });
      toast.success("Cotización actualizada");
      setSelected(null);
    }
  });

  const convertirOV = useMutation({
    mutationFn: async ({ cot, pagosData }) => {
      const lineas = cot.lineas || [];
      const subtotalSinDesc = lineas.reduce((s, l) => s + (l.precio || 0) * (l.cantidad || 1), 0);
      const descLineas = lineas.reduce((s, l) => s + calcDescLinea(l), 0);
      const subtotal = subtotalSinDesc - descLineas;
      const total = cot.total ?? subtotal;
      const ovNumero = `OV-${String((ordenesCount.length || 0) + 1).padStart(6, "0")}`;
      const facNumero = `FAC-${String((facturasCount.length || 0) + 1).padStart(4, "0")}`;
      const hoy = new Date().toISOString().split("T")[0];
      const estadoPago = pagosData
        ? (pagosData.reduce((s, p) => s + (p.monto || 0), 0) >= total ? "Pagada Total" : "Pagada Parcial")
        : "Pagada Total";
      // 1. Crear Orden de Venta
      const ov = await base44.entities.OrdenVenta.create({
        numero: ovNumero, cliente_id: cot.cliente_id || null, cliente_nombre: cot.cliente_nombre || "Cliente de Paso",
        subtotal_sin_descuento: subtotalSinDesc, descuento_lineas: descLineas, cargos_lineas: 0,
        descuento_global: 0, cargos_global: 0, propina: 0, subtotal, iva: 0, total,
        comentarios: cot.notas, estado: "Completada", cotizacion_id: cot.id
      });
      for (const l of lineas) {
        await base44.entities.LineaOrden.create({ orden_id: ov.id, nombre: l.nombre, tipo: l.tipo, precio: l.precio, cantidad: l.cantidad, descuento_tipo: l.descuento_tipo, descuento_valor: l.descuento_valor, cargos_linea: l.cargos_linea, notas: l.notas, subtotal: (l.precio || 0) * (l.cantidad || 1) });
      }
      // 2. Crear Factura
      const totalPagadoInicial = pagosData ? pagosData.reduce((s, p) => s + (p.monto || 0), 0) : total;
      const saldoInicial = Math.max(0, total - totalPagadoInicial);
      const factura = await base44.entities.Factura.create({
        numero: facNumero, orden_id: ov.id, cliente_id: cot.cliente_id || null, cliente_nombre: cot.cliente_nombre || "Cliente de Paso",
        fecha: hoy, subtotal, descuento_total: descLineas, iva: 0, total,
        estado_factura: "Facturada", estado_pago: estadoPago,
        saldo: saldoInicial,
        notas: cot.notas || ""
      });
      // 3. Registrar transacciones de pago (si vienen de borrador)
      if (pagosData) {
        for (const pago of pagosData) {
          if (pago.monto > 0) {
            await base44.entities.TransaccionPago.create({
              orden_id: ov.id, factura_id: factura.id,
              metodo_pago: pago.metodo, monto: pago.monto,
              referencia: pago.referencia || "", fecha: hoy
            });
          }
        }
      }
      // 4. Actualizar cotización
      await base44.entities.Cotizacion.update(cot.id, { estado: "Convertido_OV", orden_venta_id: ov.id, factura_id: factura.id });
      return { ov, factura };
    },
    onSuccess: () => {
      setSelected(null);
      qc.invalidateQueries({ queryKey: ["cotizaciones"] });
      qc.invalidateQueries({ queryKey: ["ordenes_count_cot"] });
      qc.invalidateQueries({ queryKey: ["facturas_count_cot"] });
      toast.success("Orden de Venta y Factura creadas exitosamente");
    },
    onError: (err) => toast.error("Error: " + err.message)
  });

  const filtered = cotizaciones.filter(c =>
    !search || c.numero_cotizacion?.includes(search) || (c.cliente_nombre || "").toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <h2 className="text-lg font-semibold text-slate-800">Cotizaciones</h2>
        <div className="flex gap-2 items-center">
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar..." className="rounded-xl w-52" />
          <div className="relative" ref={exportRef}>
            <Button variant="outline" onClick={() => setShowExportMenu(p => !p)} className="rounded-xl gap-2">
              <Download className="w-4 h-4" /> Exportar <ChevronDown className="w-3.5 h-3.5" />
            </Button>
            {showExportMenu && (
              <div className="absolute right-0 top-10 z-50 bg-white border border-slate-200 rounded-xl shadow-lg py-1 min-w-[160px]">
                <button onClick={() => { exportCSV(filtered); setShowExportMenu(false); }} className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-slate-400" /> CSV (.csv)
                </button>
                <button onClick={() => { exportXLS(filtered); setShowExportMenu(false); }} className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-green-600" /> Excel (.xls)
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {isLoading ? <p className="text-slate-400 text-sm">Cargando...</p> : (
        <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="text-left px-4 py-3">Número</th>
                <th className="text-left px-4 py-3">Cliente</th>
                <th className="text-left px-4 py-3">Fecha</th>
                <th className="text-left px-4 py-3">Estado</th>
                <th className="text-right px-4 py-3">Total</th>
                <th className="text-right px-4 py-3">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {filtered.map(c => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <ConsecutivoBtn label={c.numero_cotizacion} id={c.id} tab="cotizaciones" icon={FileText} onOpen={() => setSelected(c)} />
                  </td>
                  <td className="px-4 py-3 text-slate-700">{c.cliente_nombre || "—"}</td>
                  <td className="px-4 py-3 text-slate-500">{c.fecha || c.created_date?.split("T")[0] || "—"}</td>
                  <td className="px-4 py-3"><Badge className={ESTADO_COLORS[c.estado]}>{c.estado}</Badge></td>
                  <td className="px-4 py-3 text-right font-bold text-slate-800">{fmt(c.total)}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button onClick={() => setSelected(c)} className="p-1.5 hover:bg-teal-50 rounded-lg" title="Ver detalle"><Pencil className="w-3.5 h-3.5 text-slate-400" /></button>
                      <button onClick={() => { if (confirm("¿Eliminar cotización?")) deleteCot.mutate(c.id); }} className="p-1.5 hover:bg-red-50 rounded-lg"><Trash2 className="w-3.5 h-3.5 text-red-400" /></button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={6} className="text-center py-12 text-slate-400">No hay cotizaciones</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={!!selected} onOpenChange={o => !o && setSelected(null)}>
        {selected && (
          <CotizacionDetalle
            cotizacion={selected}
            onClose={() => setSelected(null)}
            saving={saveCot.isPending}
            converting={convertirOV.isPending}
            servicios={serviciosList}
            productos={productosList}
            metodosPago={metodosPago}
            onSave={(data) => saveCot.mutate({ id: selected.id, data })}
            onConvertirOV={(cot, pagosData) => convertirOV.mutate({ cot, pagosData })}
          />
        )}
      </Dialog>
    </div>
  );
}