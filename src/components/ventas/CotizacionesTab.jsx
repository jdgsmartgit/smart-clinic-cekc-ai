import { useState, useRef, useEffect } from "react";
import { fmtFechaHora, fmtMonto } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Pencil, Trash2, Download, ArrowRight, FileText, Save, Plus, X, Loader2, ChevronDown, Search, Eye } from "lucide-react";
import ConsecutivoBtn from "./ConsecutivoBtn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import CotizacionVistaPrevia from "./CotizacionVistaPrevia";
import { toast } from "sonner";
import { useTenant } from "@/lib/TenantContext";
import { filtrarServiciosElegibles, evaluarElegibilidadServicio } from "@/lib/elegibilidadServicio";

// fmt se define por componente usando useRegional (ver dentro de cada función)

const DEFAULT_METODOS = ["Efectivo", "Tarjeta Débito", "Tarjeta Crédito", "Transferencia Bancaria", "Nequi", "Daviplata"];

const ESTADO_COLORS = {
  Cotizado: "bg-blue-100 text-blue-700",
  Convertido_OV: "bg-teal-100 text-teal-700",
  Cancelada: "bg-red-100 text-red-700",
};

const ESTADO_LABELS = {
  Cotizado: "Cotizado",
  Convertido_OV: "Convertido en OV",
  Cancelada: "Cancelada",
};

function calcDescLinea(item) {
  if (item.descuento_tipo === "Porcentaje") return (item.precio_unitario * item.cantidad) * (item.descuento_valor || 0) / 100;
  if (item.descuento_tipo === "Monto fijo") return item.descuento_valor || 0;
  return 0;
}

function exportCSV(rows) {
  const headers = ["Número", "Cliente", "Fecha", "Estado", "Total", "OV Relacionada"];
  const csv = [headers, ...rows.map(c => [c.numero_cotizacion, c.cliente_nombre || "", c.fecha || "", c.estado, c.total, c.orden_venta_numero || ""])].map(r => r.join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "cotizaciones.csv"; a.click();
}

function exportXLS(rows) {
  const headers = ["Número", "Cliente", "Fecha", "Estado", "Total", "OV Relacionada"];
  const dataRows = rows.map(c => [c.numero_cotizacion, c.cliente_nombre || "", c.fecha || "", c.estado, c.total || 0, c.orden_venta_numero || ""]);
  const tableRows = [headers, ...dataRows].map(r => `<tr>${r.map(v => `<td>${v}</td>`).join("")}</tr>`).join("");
  const html = `<html><head><meta charset="utf-8"></head><body><table>${tableRows}</table></body></html>`;
  const blob = new Blob([html], { type: "application/vnd.ms-excel;charset=utf-8;" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "cotizaciones.xls"; a.click();
}

// ─── Detalle de cotización ───────────────────────────────────────────────────
function CotizacionDetalle({ cotizacion, onClose, onConvertirOV, onSave, saving, converting, servicios = [], productos = [], membresias = [], tarjetasRegalo = [], metodosPago = DEFAULT_METODOS }) {
  const { config: regionalConfig } = useRegional();
  const fmt = (n) => fmtMonto(n, regionalConfig);
  // Estado local que puede actualizarse si se detecta que ya fue convertida
  const [estadoLocal, setEstadoLocal] = useState(cotizacion.estado);
  const yaConvertida = estadoLocal === "Convertido_OV";
  const canEdit = estadoLocal === "Cotizado";

  const { data: lineasDB = [], isLoading: loadingLineas } = useQuery({
    queryKey: ["lineas_cotizacion", cotizacion.id],
    queryFn: () => base44.entities.LineaCotizacion.filter({ cotizacion_id: cotizacion.id }, "numero_linea")
  });

  const [campos, setCampos] = useState({ cliente_nombre: cotizacion.cliente_nombre || "", fecha: cotizacion.fecha || "", notas: cotizacion.notas || "" });
  const [lineas, setLineas] = useState(null); // null = aún no inicializado desde DB
  const [pickerTipo, setPickerTipo] = useState("Servicio");
  const [pickerSearch, setPickerSearch] = useState("");
  const [showPicker, setShowPicker] = useState(false);
  const [showResumen, setShowResumen] = useState(false);
  const [showConfirmFinal, setShowConfirmFinal] = useState(false);
  const [pagos, setPagos] = useState([]);
  const [pagoError, setPagoError] = useState("");
  const convertingRef = useRef(false);

  // Inicializar líneas desde DB una vez cargadas
  useEffect(() => {
    if (!loadingLineas && lineas === null) {
      setLineas(lineasDB);
    }
  }, [loadingLineas, lineasDB]);

  const lineasActuales = lineas ?? lineasDB;

  const calcTotal = () => lineasActuales.reduce((s, l) => {
    const desc = calcDescLinea(l);
    return s + (l.precio_unitario || 0) * (l.cantidad || 1) - desc + (l.cargos_linea || 0);
  }, 0);

  const updateLinea = (idx, field, val) => setLineas(prev => prev.map((l, i) => {
    if (i !== idx) return l;
    const updated = { ...l, [field]: ["articulo_nombre", "articulo_tipo", "nota_linea"].includes(field) ? val : parseFloat(val) || 0 };
    const desc = calcDescLinea(updated);
    updated.subtotal_linea = (updated.precio_unitario || 0) * (updated.cantidad || 1) - desc + (updated.cargos_linea || 0);
    updated.precio_total = updated.subtotal_linea;
    return updated;
  }));

  const removeLinea = (idx) => setLineas(prev => prev.filter((_, i) => i !== idx));

  const addFromPicker = (item) => {
    const precio = pickerTipo === "Servicio" ? (item.precio || 0)
      : pickerTipo === "Producto" ? (item.precio_venta || 0)
      : (item.precio || 0);
    const nuevaLinea = {
      cotizacion_id: cotizacion.id,
      numero_linea: lineasActuales.length + 1,
      articulo_id: item.id,
      articulo_nombre: item.nombre,
      articulo_tipo: pickerTipo,
      descripcion: item.descripcion || "",
      cantidad: 1,
      precio_unitario: precio,
      descuento_tipo: "Sin descuento",
      descuento_valor: 0,
      cargos_linea: 0,
      subtotal_linea: precio,
      precio_total: precio,
      nota_linea: ""
    };
    setLineas(prev => [...(prev ?? []), nuevaLinea]);
    setShowPicker(false);
    setPickerSearch("");
  };

  const getPickerItems = () => {
    const q = pickerSearch.toLowerCase();
    if (pickerTipo === "Servicio") return servicios.filter(s => !q || s.nombre.toLowerCase().includes(q));
    if (pickerTipo === "Producto") return productos.filter(p => !q || p.nombre.toLowerCase().includes(q));
    if (pickerTipo === "Membresía") return membresias.filter(m => !q || m.nombre.toLowerCase().includes(q));
    if (pickerTipo === "Tarjeta Regalo") return tarjetasRegalo.filter(t => !q || t.nombre.toLowerCase().includes(q));
    return [];
  };

  const handleSave = () => {
    const total = calcTotal();
    onSave({ campos, lineas: lineasActuales, total });
  };

  const handleConvertir = () => {
    const total = calcTotal();
    setPagos([{ metodo: metodosPago[0] || "Efectivo", monto: total, referencia: "" }]);
    setPagoError("");
    setShowResumen(true);
  };

  const handleCompletarVenta = () => {
    const totalPagado = pagos.reduce((s, p) => s + (p.monto || 0), 0);
    if (totalPagado <= 0) {
      setPagoError("Debes registrar al menos un método de pago con monto mayor a cero.");
      return;
    }
    setPagoError("");
    setShowConfirmFinal(true);
  };

  const confirmarConvertir = async () => {
    if (convertingRef.current) return;
    convertingRef.current = true;
    setShowConfirmFinal(false);
    setShowResumen(false);
    try {
      await onConvertirOV({ ...cotizacion, ...campos, lineas: lineasActuales, total: calcTotal() }, pagos);
    } catch (err) {
      if (err?.message === "YA_CONVERTIDA") {
        setEstadoLocal("Convertido_OV");
      }
      convertingRef.current = false;
    }
  };

  const totalPagado = pagos.reduce((s, p) => s + (p.monto || 0), 0);

  if (loadingLineas && lineas === null) {
    return (
      <DialogContent className="max-w-3xl">
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-6 h-6 animate-spin text-teal-500" />
        </div>
      </DialogContent>
    );
  }

  // Pantalla bloqueada: ya convertida
  if (yaConvertida && !converting) {
    return (
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold text-teal-700">{cotizacion.numero_cotizacion}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col items-center gap-4 py-8 text-center">
          <div className="w-16 h-16 rounded-full bg-teal-100 flex items-center justify-center">
            <ArrowRight className="w-8 h-8 text-teal-600" />
          </div>
          <div>
            <p className="text-lg font-bold text-slate-800">Cotización ya convertida</p>
            <p className="text-sm text-slate-500 mt-1">Esta cotización ya fue convertida en una Orden de Venta y no puede volver a procesarse.</p>
            {cotizacion.orden_venta_numero && (
              <p className="mt-2 text-sm font-mono font-bold text-teal-600">OV vinculada: {cotizacion.orden_venta_numero}</p>
            )}
          </div>
          <Button onClick={onClose} className="rounded-xl mt-2">Cerrar</Button>
        </div>
      </DialogContent>
    );
  }

  return (
    <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <div className="flex items-center justify-between pr-6 flex-wrap gap-2">
          <div>
            <DialogTitle className="text-xl font-bold text-teal-700">{cotizacion.numero_cotizacion}</DialogTitle>
            {canEdit ? (
              <div className="flex gap-2 mt-1 flex-wrap">
                <input value={campos.cliente_nombre} onChange={e => setCampos(p => ({ ...p, cliente_nombre: e.target.value }))} placeholder="Cliente" className="text-sm border border-slate-200 rounded-lg px-2 py-1 w-40" />
                <input value={campos.fecha} onChange={e => setCampos(p => ({ ...p, fecha: e.target.value }))} placeholder="YYYY-MM-DD HH:MM" className="text-sm border border-slate-200 rounded-lg px-2 py-1 w-40" />
              </div>
            ) : (
              <p className="text-sm text-slate-500">{cotizacion.cliente_nombre || "Sin cliente"} · {cotizacion.fecha}</p>
            )}
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Badge className={ESTADO_COLORS[cotizacion.estado]}>{ESTADO_LABELS[cotizacion.estado] || cotizacion.estado}</Badge>
            {canEdit && (
              <Button onClick={handleSave} disabled={saving} variant="outline" className="rounded-xl gap-1 text-teal-700 border-teal-300">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Guardar
              </Button>
            )}
            {canEdit && (
              <Button onClick={handleConvertir} disabled={converting || lineasActuales.length === 0} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl gap-2">
                {converting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />} Convertir en OV
              </Button>
            )}
          </div>
        </div>
      </DialogHeader>

      {/* Resumen con métodos de pago */}
      {showResumen && (
        <div className="mx-0 mt-2 rounded-xl border border-teal-200 bg-white shadow-sm p-5 space-y-4">
          <h3 className="font-bold text-slate-800 text-base border-b pb-2">Resumen de Venta</h3>
          <div className="space-y-1.5">
            {lineasActuales.map((l, i) => {
              const desc = calcDescLinea(l);
              const lt = (l.precio_unitario || 0) * (l.cantidad || 1) - desc + (l.cargos_linea || 0);
              return (
                <div key={i} className="flex justify-between text-sm">
                  <span className="text-slate-600">{l.articulo_nombre} ×{l.cantidad}</span>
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
              <div key={i} className="flex gap-2 items-center flex-wrap">
                <select value={pago.metodo} onChange={e => setPagos(prev => prev.map((pg, idx) => idx === i ? { ...pg, metodo: e.target.value } : pg))}
                  className="border border-slate-200 rounded-xl px-3 py-1.5 text-sm w-44 bg-white">
                  {metodosPago.map(m => <option key={m} value={m}>{m}</option>)}
                </select>
                <input type="number" value={pago.monto || ""} onChange={e => setPagos(prev => prev.map((pg, idx) => idx === i ? { ...pg, monto: +e.target.value } : pg))}
                  className="border border-slate-200 rounded-xl px-3 py-1.5 text-sm w-28" placeholder="Monto" />
                <input value={pago.referencia || ""} onChange={e => setPagos(prev => prev.map((pg, idx) => idx === i ? { ...pg, referencia: e.target.value } : pg))}
                  className="border border-slate-200 rounded-xl px-3 py-1.5 text-sm flex-1 min-w-[100px]" placeholder="Referencia (opcional)" />
                {pagos.length > 1 && (
                  <button onClick={() => setPagos(prev => prev.filter((_, idx) => idx !== i))} className="p-1 hover:bg-red-50 rounded">
                    <X className="w-3.5 h-3.5 text-red-400" />
                  </button>
                )}
              </div>
            ))}
            <button onClick={() => setPagos(prev => [...prev, { metodo: metodosPago[0] || "Efectivo", monto: Math.max(0, calcTotal() - totalPagado), referencia: "" }])}
              className="flex items-center gap-1 text-xs text-teal-600 hover:text-teal-800">
              <Plus className="w-3.5 h-3.5" /> Agregar Método de Pago
            </button>
          </div>

          {pagoError && <p className="text-xs text-red-600 bg-red-50 rounded-lg px-3 py-2">{pagoError}</p>}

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

      {/* Tabla de líneas */}
      <div className="mt-4 space-y-4">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
            <tr>
              <th className="text-left px-3 py-2">#</th>
              <th className="text-left px-3 py-2">Artículo</th>
              <th className="text-left px-3 py-2">Tipo</th>
              <th className="text-right px-3 py-2">Cant.</th>
              <th className="text-right px-3 py-2">Precio Unit.</th>
              <th className="text-right px-3 py-2">Total</th>
              {canEdit && <th className="px-2 py-2 w-8"></th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {lineasActuales.map((l, i) => {
              const desc = calcDescLinea(l);
              const lineTotal = (l.precio_unitario || 0) * (l.cantidad || 1) - desc + (l.cargos_linea || 0);
              return (
                <tr key={l.id || i} className="hover:bg-slate-50">
                  <td className="px-3 py-2 text-slate-400 text-xs">{l.numero_linea || i + 1}</td>
                  <td className="px-3 py-2">
                    {canEdit
                      ? <input value={l.articulo_nombre} onChange={e => updateLinea(i, "articulo_nombre", e.target.value)} className="border border-slate-200 rounded-lg px-2 py-1 w-full text-sm" />
                      : <span className="font-medium text-slate-800">{l.articulo_nombre}</span>}
                  </td>
                  <td className="px-3 py-2 text-slate-500 text-xs">{l.articulo_tipo}</td>
                  <td className="px-3 py-2 text-right">
                    {canEdit
                      ? <input type="number" min="1" value={l.cantidad} onChange={e => updateLinea(i, "cantidad", e.target.value)} className="border border-slate-200 rounded-lg px-2 py-1 w-16 text-right text-sm" />
                      : l.cantidad}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {canEdit
                      ? <input type="number" min="0" value={l.precio_unitario} onChange={e => updateLinea(i, "precio_unitario", e.target.value)} className="border border-slate-200 rounded-lg px-2 py-1 w-24 text-right text-sm" />
                      : fmt(l.precio_unitario)}
                  </td>
                  <td className="px-3 py-2 text-right font-bold text-slate-800">{fmt(lineTotal)}</td>
                  {canEdit && (
                    <td className="px-2 py-2">
                      <button onClick={() => removeLinea(i)} className="p-1 hover:bg-red-50 rounded"><X className="w-3.5 h-3.5 text-red-400" /></button>
                    </td>
                  )}
                </tr>
              );
            })}
            {lineasActuales.length === 0 && (
              <tr><td colSpan={canEdit ? 7 : 6} className="text-center py-6 text-slate-400 text-xs">Sin artículos</td></tr>
            )}
          </tbody>
        </table>

        {/* Picker de artículos */}
        {canEdit && (
          <div className="px-3 space-y-2">
            {!showPicker ? (
              <button onClick={() => setShowPicker(true)} className="flex items-center gap-1 text-sm text-teal-600 hover:text-teal-800">
                <Plus className="w-4 h-4" /> Agregar artículo
              </button>
            ) : (
              <div className="border border-slate-200 rounded-xl p-3 space-y-2 bg-slate-50">
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="flex rounded-lg border border-slate-200 overflow-hidden text-xs">
                    {["Servicio", "Producto", "Membresía", "Tarjeta Regalo"].map(t => (
                      <button key={t} onClick={() => { setPickerTipo(t); setPickerSearch(""); }}
                        className={`px-2 py-1.5 font-medium transition-colors ${pickerTipo === t ? "bg-teal-500 text-white" : "bg-white text-slate-600 hover:bg-slate-100"}`}>
                        {t}
                      </button>
                    ))}
                  </div>
                  <input value={pickerSearch} onChange={e => setPickerSearch(e.target.value)} placeholder={`Buscar ${pickerTipo.toLowerCase()}...`}
                    className="flex-1 border border-slate-200 rounded-lg px-2 py-1 text-sm min-w-[120px]" autoFocus />
                  <button onClick={() => { setShowPicker(false); setPickerSearch(""); }} className="p-1 hover:bg-slate-200 rounded">
                    <X className="w-4 h-4 text-slate-400" />
                  </button>
                </div>
                <div className="max-h-40 overflow-y-auto space-y-1">
                  {getPickerItems().length === 0 && <p className="text-xs text-slate-400 py-2 text-center">No hay resultados</p>}
                  {getPickerItems().map(item => (
                    <button key={item.id} onClick={() => addFromPicker(item)}
                      className="w-full text-left px-3 py-2 text-sm hover:bg-white rounded-lg flex items-center justify-between">
                      <span className="font-medium text-slate-700">{item.nombre}</span>
                      <span className="text-xs text-teal-600">{fmt(pickerTipo === "Producto" ? item.precio_venta : item.precio)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Total */}
        <div className="flex justify-end border-t pt-3">
          <div className="text-right">
            <p className="text-sm text-slate-500">Total</p>
            <p className="text-2xl font-bold text-teal-700">{fmt(calcTotal())}</p>
          </div>
        </div>

        {/* Notas */}
        {canEdit ? (
          <textarea value={campos.notas} onChange={e => setCampos(p => ({ ...p, notas: e.target.value }))} placeholder="Notas..." rows={2}
            className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm resize-none" />
        ) : (
          cotizacion.notas && <div className="p-3 bg-slate-50 rounded-xl text-sm text-slate-600"><strong>Notas:</strong> {cotizacion.notas}</div>
        )}

        {/* Footer de auditoría */}
        <div className="border-t border-slate-100 pt-4 mt-2">
          <h4 className="text-sm font-semibold text-slate-700 mb-3">Información de Auditoría</h4>
          <div className="grid grid-cols-2 gap-3 bg-slate-50 rounded-xl p-3">
            <div className="space-y-0.5">
              <p className="text-xs text-slate-400">Creado por</p>
              <p className="text-xs font-medium text-slate-700">{cotizacion.creado_por || "—"}</p>
            </div>
            <div className="space-y-0.5">
              <p className="text-xs text-slate-400">Fecha creación</p>
              <p className="text-xs font-medium text-slate-700">{cotizacion.fecha_creacion || "—"}</p>
            </div>
            <div className="space-y-0.5">
              <p className="text-xs text-slate-400">Modificado por</p>
              <p className="text-xs font-medium text-slate-700">{cotizacion.modificado_por || "—"}</p>
            </div>
            <div className="space-y-0.5">
              <p className="text-xs text-slate-400">Fecha modificación</p>
              <p className="text-xs font-medium text-slate-700">{cotizacion.fecha_modificacion || "—"}</p>
            </div>
          </div>
        </div>
      </div>
    </DialogContent>
  );
}

// ─── Tab principal ────────────────────────────────────────────────────────────
export default function CotizacionesTab() {
  const { config: regionalConfig } = useRegional();
  const fmt = (n) => fmtMonto(n, regionalConfig);
  const qc = useQueryClient();
  const { scopeData, tenant, usuarioTenant } = useTenant();
  const tenantId = tenant?.id || usuarioTenant?.tenant_id || null;
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const [preview, setPreview] = useState(null);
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
  const { data: serviciosList = [] } = useQuery({ queryKey: ["servicios_cot", tenantId], queryFn: () => base44.entities.Servicio.filter({ tenant_id: tenantId }, "nombre", 500), enabled: !!tenantId });
  const { data: configServiciosRows = [] } = useQuery({ queryKey: ["configuracion_servicios", tenantId], queryFn: () => base44.entities.ConfiguracionServicios.filter({ tenant_id: tenantId }, "-fecha_modificacion", 1), enabled: !!tenantId });
  const configServicios = configServiciosRows[0] || { disponibilidad_comercial_activa: true };
  const serviciosElegibles = filtrarServiciosElegibles(serviciosList, configServicios, "COTIZACION");
  const { data: productosList = [] } = useQuery({
    queryKey: ["inventario_cot_venta"],
    queryFn: () => base44.entities.Inventario.filter({ venta_publica: true })
  });
  const { data: membresiasList = [] } = useQuery({
    queryKey: ["membresias_cot"],
    queryFn: () => base44.entities.Membresia.list()
  });
  const { data: metodosDB = [] } = useQuery({ queryKey: ["metodos_pago_cot"], queryFn: () => base44.entities.MetodoPago.list() });
  const metodosPago = metodosDB.length > 0 ? metodosDB.map(m => m.nombre) : DEFAULT_METODOS;
  const { data: ordenesCount = [] } = useQuery({ queryKey: ["ordenes_count_cot"], queryFn: () => base44.entities.OrdenVenta.list() });
  const { data: facturasCount = [] } = useQuery({ queryKey: ["facturas_count_cot"], queryFn: () => base44.entities.Factura.list() });

  const deleteCot = useMutation({
    mutationFn: async (cot) => {
      // Eliminar líneas primero
      const lineas = await base44.entities.LineaCotizacion.filter({ cotizacion_id: cot.id });
      for (const l of lineas) await base44.entities.LineaCotizacion.delete(l.id);
      await base44.entities.Cotizacion.delete(cot.id);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["cotizaciones"] }); toast.success("Cotización eliminada"); }
  });

  const saveCot = useMutation({
    mutationFn: async ({ id, campos, lineas, total }) => {
      const usuarioActual = currentUser?.full_name || currentUser?.email || "Desconocido";
      const now = new Date();
      const fechaHoraLocal = now.toLocaleDateString("en-CA", { timeZone: "America/Bogota" }) + " " + now.toLocaleTimeString("es-CO", { timeZone: "America/Bogota", hour: "2-digit", minute: "2-digit", hour12: false });
      // Actualizar encabezado
      await base44.entities.Cotizacion.update(id, {
        cliente_nombre: campos.cliente_nombre,
        fecha: campos.fecha,
        notas: campos.notas,
        total,
        fecha_modificacion: fechaHoraLocal,
        modificado_por: usuarioActual,
        ...scopeData()
      });
      // Sincronizar líneas: borrar las existentes y recrear
      const lineasExistentes = await base44.entities.LineaCotizacion.filter({ cotizacion_id: id });
      for (const l of lineasExistentes) await base44.entities.LineaCotizacion.delete(l.id);
      for (let i = 0; i < lineas.length; i++) {
        const l = lineas[i];
        await base44.entities.LineaCotizacion.create({
          cotizacion_id: id,
          numero_linea: i + 1,
          articulo_id: l.articulo_id || "",
          articulo_nombre: l.articulo_nombre,
          articulo_tipo: l.articulo_tipo || "Servicio",
          descripcion: l.descripcion || "",
          cantidad: l.cantidad || 1,
          precio_unitario: l.precio_unitario || 0,
          descuento_tipo: l.descuento_tipo || "Sin descuento",
          descuento_valor: l.descuento_valor || 0,
          cargos_linea: l.cargos_linea || 0,
          subtotal_linea: l.subtotal_linea || 0,
          precio_total: l.precio_total || 0,
          nota_linea: l.nota_linea || "",
          ...scopeData()
        });
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cotizaciones"] });
      qc.invalidateQueries({ queryKey: ["lineas_cotizacion"] });
      toast.success("Cotización actualizada");
      setSelected(null);
    }
  });

  const convertirOV = useMutation({
    mutationFn: async ({ cot, pagosData }) => {
      // PASO 0: Verificar estado FRESCO desde la DB antes de proceder
      const cotFresh = await base44.entities.Cotizacion.list().then(list => list.find(c => c.id === cot.id));
      const lineasServicio = (cot.lineas || []).filter(l => ["Servicio", "Sesión Individual"].includes(l.articulo_tipo));
      const serviciosFrescos = await base44.entities.Servicio.filter({ tenant_id: tenantId }, "nombre", 500);
      const idsServicio = new Set(serviciosFrescos.filter(s => evaluarElegibilidadServicio(s, configServicios, "COTIZACION").elegible).map(s => s.id));
      const noElegibles = lineasServicio.filter(l => l.articulo_id && !idsServicio.has(l.articulo_id));
      if (noElegibles.length) throw new Error("La cotización contiene servicios que ya no son elegibles comercialmente. Actualiza sus líneas antes de convertirla.");
      if (!cotFresh || cotFresh.estado === "Convertido_OV") {
        const err = new Error("YA_CONVERTIDA");
        throw err;
      }

      const lineas = cot.lineas || [];
      const subtotalSinDesc = lineas.reduce((s, l) => s + (l.precio_unitario || 0) * (l.cantidad || 1), 0);
      const descLineas = lineas.reduce((s, l) => {
        if (l.descuento_tipo === "Porcentaje") return s + (l.precio_unitario * l.cantidad) * (l.descuento_valor || 0) / 100;
        if (l.descuento_tipo === "Monto fijo") return s + (l.descuento_valor || 0);
        return s;
      }, 0);
      const subtotal = subtotalSinDesc - descLineas;
      const total = cot.total ?? subtotal;
      const ovNumero = `OV-${String((ordenesCount.length || 0) + 1).padStart(6, "0")}`;
      const facNumero = `FAC-${String((facturasCount.length || 0) + 1).padStart(4, "0")}`;
      const hoy = new Date().toISOString().split("T")[0];
      const totalPagadoInicial = pagosData ? pagosData.reduce((s, p) => s + (p.monto || 0), 0) : total;
      const estadoPago = totalPagadoInicial >= total ? "Pagada Total" : "Pagada Parcial";

      // PASO 1: Crear Orden de Venta
      const ov = await base44.entities.OrdenVenta.create({
        numero: ovNumero,
        cotizacion_id: cot.id,
        cotizacion_numero: cot.numero_cotizacion,
        cliente_id: cot.cliente_id || null,
        cliente_nombre: cot.cliente_nombre || "Cliente de Paso",
        subtotal_sin_descuento: subtotalSinDesc,
        descuento_lineas: descLineas,
        cargos_lineas: 0,
        descuento_global: 0,
        cargos_global: 0,
        propina: 0,
        subtotal,
        iva: 0,
        total,
        comentarios: cot.notas,
        estado: "Completada",
        ...scopeData()
      });

      // PASO 2: INMEDIATAMENTE marcar cotización como Convertido_OV (antes de cualquier otra operación)
      await base44.entities.Cotizacion.update(cot.id, {
        estado: "Convertido_OV",
        orden_venta_id: ov.id,
        orden_venta_numero: ovNumero
      });

      // PASO 3: Crear líneas de la OV (si falla, la cotización ya quedó protegida)
      for (const l of lineas) {
        await base44.entities.LineaOrden.create({
          orden_id: ov.id,
          nombre: l.articulo_nombre,
          tipo: l.articulo_tipo,
          precio: l.precio_unitario,
          cantidad: l.cantidad,
          descuento_tipo: l.descuento_tipo,
          descuento_valor: l.descuento_valor,
          cargos_linea: l.cargos_linea,
          notas: l.nota_linea,
          subtotal: (l.precio_unitario || 0) * (l.cantidad || 1),
          ...scopeData()
        });
      }

      // PASO 4: Crear Factura
      const saldoInicial = Math.max(0, total - totalPagadoInicial);
      const factura = await base44.entities.Factura.create({
        numero: facNumero,
        orden_id: ov.id,
        orden_numero: ovNumero,
        cliente_id: cot.cliente_id || null,
        cliente_nombre: cot.cliente_nombre || "Cliente de Paso",
        fecha: hoy,
        subtotal,
        descuento_total: descLineas,
        iva: 0,
        total,
        estado_factura: "Facturada",
        estado_pago: estadoPago,
        saldo: saldoInicial,
        notas: cot.notas || "",
        ...scopeData()
      });

      // PASO 5: Registrar transacciones de pago
      if (pagosData) {
        const nowPago = new Date();
        const fechaHoraLocal = nowPago.toLocaleDateString("en-CA", { timeZone: "America/Bogota" }) + " " + nowPago.toLocaleTimeString("es-CO", { timeZone: "America/Bogota", hour: "2-digit", minute: "2-digit", hour12: false });
        for (const [idx, pago] of pagosData.entries()) {
          if (pago.monto > 0) {
            await base44.entities.TransaccionPago.create({
              orden_id: ov.id,
              orden_numero: ovNumero,
              factura_id: factura.id,
              factura_numero: facNumero,
              cliente_id: cot.cliente_id || null,
              cliente_nombre: cot.cliente_nombre || "Cliente de Paso",
              metodo: pago.metodo,
              monto: pago.monto,
              referencia: pago.referencia || "",
              fecha: fechaHoraLocal,
              secuencia: idx + 1,
              ...scopeData()
            });
          }
        }
      }

      return { ov, factura };
    },
    onSuccess: () => {
      setSelected(null);
      qc.invalidateQueries({ queryKey: ["cotizaciones"] });
      qc.invalidateQueries({ queryKey: ["ordenes_count_cot"] });
      qc.invalidateQueries({ queryKey: ["facturas_count_cot"] });
      qc.invalidateQueries({ queryKey: ["ordenes_venta"] });
      toast.success("Orden de Venta y Factura creadas exitosamente");
    },
    onError: (err) => {
      if (err?.message === "YA_CONVERTIDA") {
        toast.error("Esta cotización ya fue convertida en una Orden de Venta.");
        qc.invalidateQueries({ queryKey: ["cotizaciones"] });
      } else {
        toast.error("Error al convertir: " + err.message);
      }
    }
  });

  const filtered = cotizaciones.filter(c =>
    !search || c.numero_cotizacion?.toLowerCase().includes(search.toLowerCase()) || (c.cliente_nombre || "").toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <h2 className="text-lg font-semibold text-slate-800">Cotizaciones</h2>
        <div className="flex gap-2 items-center">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar..." className="rounded-xl pl-9 w-52" />
          </div>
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
          <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[700px]">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase sticky top-0 z-10">
              <tr>
                <th className="text-left px-4 py-3">Número</th>
                <th className="text-left px-4 py-3">Cliente</th>
                <th className="text-left px-4 py-3">Fecha</th>
                <th className="text-left px-4 py-3">Estado</th>
                <th className="text-left px-4 py-3">OV Relacionada</th>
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
                  <td className="px-4 py-3 text-slate-500">{fmtFechaHora(c.fecha || c.created_date, regionalConfig)}</td>
                  <td className="px-4 py-3">
                    <Badge className={ESTADO_COLORS[c.estado] || "bg-slate-100 text-slate-600"}>{ESTADO_LABELS[c.estado] || c.estado}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    {c.orden_venta_numero
                      ? <span className="font-mono text-teal-600 font-semibold text-xs">{c.orden_venta_numero}</span>
                      : <span className="text-slate-300">—</span>}
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-slate-800">{fmt(c.total)}</td>
                  <td className="px-4 py-3 text-right">
                   <div className="flex items-center justify-end gap-1">
                     <button onClick={() => setPreview(c)} className="p-1.5 hover:bg-blue-50 rounded-lg" title="Ver documento">
                       <Eye className="w-3.5 h-3.5 text-blue-400" />
                     </button>
                     <button onClick={() => setSelected(c)} className="p-1.5 hover:bg-teal-50 rounded-lg" title="Editar">
                       <Pencil className="w-3.5 h-3.5 text-slate-400" />
                     </button>
                      {c.estado !== "Convertido_OV" && (
                        <button onClick={() => { if (confirm("¿Eliminar cotización?")) deleteCot.mutate(c); }} className="p-1.5 hover:bg-red-50 rounded-lg">
                          <Trash2 className="w-3.5 h-3.5 text-red-400" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={7} className="text-center py-12 text-slate-400">No hay cotizaciones</td></tr>
              )}
            </tbody>
          </table>
          </div>
        </div>
      )}

      <Dialog open={!!preview} onOpenChange={o => !o && setPreview(null)}>
        {preview && <CotizacionVistaPrevia cotizacion={preview} />}
      </Dialog>

      <Dialog open={!!selected} onOpenChange={o => !o && setSelected(null)}>
        {selected && (
          <CotizacionDetalle
            cotizacion={selected}
            onClose={() => setSelected(null)}
            saving={saveCot.isPending}
            converting={convertirOV.isPending}
            servicios={serviciosElegibles}
            productos={productosList}
            membresias={membresiasList}
            tarjetasRegalo={[]}
            metodosPago={metodosPago}
            onSave={({ campos, lineas, total }) => saveCot.mutate({ id: selected.id, campos, lineas, total })}
            onConvertirOV={(cot, pagosData) => convertirOV.mutate({ cot, pagosData })}
          />
        )}
      </Dialog>
    </div>
  );
}