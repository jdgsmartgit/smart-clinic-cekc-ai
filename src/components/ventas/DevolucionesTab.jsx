import { useState } from "react";
import { useQuery, useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { fmtMonto } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";
import { base44 } from "@/api/base44Client";
import { Plus, Search, Loader2, ChevronRight, ArrowLeft, CheckCircle, Package, RefreshCcw, XCircle, AlertTriangle, Download, FileText, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { useTenant } from "@/lib/TenantContext";

const ESTADO_COLOR = {
  Borrador: "bg-slate-100 text-slate-600",
  Confirmado: "bg-blue-100 text-blue-700",
  Devuelto: "bg-green-100 text-green-700",
  Cancelada: "bg-red-100 text-red-700",
};

// ─── Formulario de nueva devolución ──────────────────────────────────────────
function NuevaDevolucionDialog({ open, onClose, onCreated }) {
  const { config: regionalConfig } = useRegional();
  const fmt = (n) => fmtMonto(n, regionalConfig);
  const queryClient = useQueryClient();
  const { tenant, usuarioTenant } = useTenant();
  const tenantId = tenant?.id || usuarioTenant?.tenant_id || null;
  const [step, setStep] = useState(1); // 1: seleccionar factura, 2: seleccionar artículos
  const [facturaSearch, setFacturaSearch] = useState("");
  const [facturaSeleccionada, setFacturaSeleccionada] = useState(null);
  const [lineasFactura, setLineasFactura] = useState([]);
  const [seleccionadas, setSeleccionadas] = useState([]); // {lineaOrdenId, nombre, tipo, precio, cantidad, cantDevolver, inventario_id}
  const [motivo, setMotivo] = useState("");
  const [notas, setNotas] = useState("");
  const [montoReembolso, setMontoReembolso] = useState(0);
  const [metodoPagoId, setMetodoPagoId] = useState("");
  const [metodoPagoNombre, setMetodoPagoNombre] = useState("");
  const [loadingLineas, setLoadingLineas] = useState(false);
  const [createOperationId, setCreateOperationId] = useState(() => crypto.randomUUID());

  const normalizedSearch = facturaSearch.trim();
  const facturasQuery = useInfiniteQuery({
    queryKey: ["facturas_devolucion", normalizedSearch],
    enabled: open,
    initialPageParam: null,
    queryFn: ({ pageParam }) => {
      const query = normalizedSearch
        ? { estado_factura: "Facturada", $or: [{ numero: { $regex: normalizedSearch } }, { cliente_nombre: { $regex: normalizedSearch } }] }
        : { estado_factura: "Facturada" };
      return base44.entities.Factura.filter(query, {
        sort: "-created_date",
        limit: 50,
        ...(pageParam ? { cursor: pageParam } : {})
      });
    },
    getNextPageParam: (lastPage) => lastPage.has_more && lastPage.next_cursor ? lastPage.next_cursor : undefined,
  });
  const facturas = Array.from(new Map(
    (facturasQuery.data?.pages.flatMap(page => page.items || []) || []).map(factura => [factura.id, factura])
  ).values());
  const { data: metodosPago = [] } = useQuery({
    queryKey: ["metodos_pago", tenantId, "devoluciones"],
    enabled: open && !!tenantId,
    queryFn: () => base44.entities.MetodoPago.filter({ tenant_id: tenantId, activo: true }),
  });

  const facturasFiltradas = facturas.filter(f => !f.archivada);

  const cargarLineas = async (factura) => {
    setFacturaSeleccionada(factura);
    setLoadingLineas(true);
    try {
      // Buscar orden de venta vinculada a la factura para obtener lineas
      const lineas = await base44.entities.LineaOrden.filter({ orden_id: factura.orden_id });
      setLineasFactura(lineas);
    } catch {
      toast.error("Error al cargar artículos de la factura");
    } finally {
      setLoadingLineas(false);
    }
    setStep(2);
  };

  const toggleLinea = (linea) => {
    const idx = seleccionadas.findIndex(s => s.lineaOrdenId === linea.id);
    if (idx >= 0) {
      setSeleccionadas(prev => prev.filter(s => s.lineaOrdenId !== linea.id));
    } else {
      setSeleccionadas(prev => [...prev, {
        lineaOrdenId: linea.id,
        nombre: linea.nombre,
        tipo: linea.tipo,
        precio: linea.precio,
        cantidad: linea.cantidad,
        cantDevolver: 1,
        subtotal: linea.precio,
        condicionReingreso: "Apto",
        codigo: linea.codigo || "",
      }]);
    }
  };

  const updateCantidad = (lineaOrdenId, val) => {
    setSeleccionadas(prev => prev.map(s => {
      if (s.lineaOrdenId !== lineaOrdenId) return s;
      const cant = Math.max(1, Math.min(val, s.cantidad));
      return { ...s, cantDevolver: cant, subtotal: s.precio * cant };
    }));
  };

  const totalCalculado = seleccionadas.reduce((acc, s) => acc + s.subtotal, 0);

  const handleNext = () => {
    if (seleccionadas.length === 0) { toast.error("Selecciona al menos un artículo"); return; }
    setMontoReembolso(totalCalculado);
    setStep(3);
  };

  const crearMutation = useMutation({
    mutationFn: async () => {
      if (!metodoPagoId) throw new Error("Selecciona el método de reembolso");
      const response = await base44.functions.invoke("procesarDevolucionesInventario", {
        action: "crear_devolucion_venta",
        operacion_id: createOperationId,
        numero: `DEV-${Date.now().toString().slice(-6)}`,
        factura_id: facturaSeleccionada.id,
        monto_reembolso: Number(montoReembolso),
        metodo_reembolso_id: metodoPagoId,
        metodo_reembolso_nombre: metodoPagoNombre,
        motivo,
        notas,
        lineas: seleccionadas.map(s => ({
          linea_orden_id: s.lineaOrdenId,
          cantidad: Number(s.cantDevolver),
          condicion_reingreso: s.condicionReingreso || "Apto"
        }))
      });
      const result = response?.data ?? response;
      if (!result?.success || !result?.devolucion_id) throw new Error(result?.error || "No fue posible crear la devolución.");
      return { id: result.devolucion_id };
    },
    onSuccess: (dev) => {
      queryClient.invalidateQueries({ queryKey: ["devoluciones_venta"] });
      toast.success("Devolución creada en borrador");
      resetForm();
      onCreated(dev.id);
    },
    onError: (e) => toast.error(e.message || "Error al crear devolución"),
  });

  const resetForm = () => {
    setStep(1); setFacturaSearch(""); setFacturaSeleccionada(null);
    setLineasFactura([]); setSeleccionadas([]); setMotivo(""); setNotas("");
    setMontoReembolso(0); setMetodoPagoId(""); setMetodoPagoNombre(""); setCreateOperationId(crypto.randomUUID());
  };

  return (
    <Dialog open={open} onOpenChange={o => { if (!o) { resetForm(); onClose(); } }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <RefreshCcw className="w-5 h-5 text-purple-600" />
            Nueva Devolución de Venta
          </DialogTitle>
        </DialogHeader>

        {/* Paso 1: Seleccionar factura */}
        {step === 1 && (
          <div className="space-y-4 mt-2">
            <p className="text-sm text-slate-500">Selecciona la factura sobre la cual se realizará la devolución.</p>
            <Input value={facturaSearch} onChange={e => setFacturaSearch(e.target.value)} placeholder="Buscar por número o cliente..." className="rounded-xl" />
            <div className="max-h-96 overflow-y-auto space-y-1">
              {facturasQuery.isLoading && <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-teal-500" /></div>}
              {!facturasQuery.isLoading && facturasFiltradas.length === 0 && <p className="text-center py-8 text-slate-400 text-sm">No hay facturas disponibles</p>}
              {facturasFiltradas.map(f => (
                <button key={f.id} onClick={() => cargarLineas(f)}
                  className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-slate-100 hover:border-purple-200 hover:bg-purple-50/30 transition-all text-left">
                  <div>
                    <p className="font-mono font-bold text-teal-700">{f.numero}</p>
                    <p className="text-sm text-slate-600">{f.cliente_nombre || "Sin cliente"}</p>
                    <p className="text-xs text-slate-400">{f.created_date?.slice(0, 10)}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-slate-800">{fmt(f.total)}</p>
                    <ChevronRight className="w-4 h-4 text-slate-300 mt-1 ml-auto" />
                  </div>
                </button>
              ))}
              {facturasQuery.hasNextPage && (
                <Button type="button" variant="outline" className="w-full rounded-xl" onClick={() => facturasQuery.fetchNextPage()} disabled={facturasQuery.isFetchingNextPage}>
                  {facturasQuery.isFetchingNextPage ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                  Cargar más facturas
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Paso 2: Seleccionar artículos */}
        {step === 2 && (
          <div className="space-y-4 mt-2">
            <div className="flex items-center gap-2">
              <button onClick={() => setStep(1)} className="text-slate-400 hover:text-slate-600"><ArrowLeft className="w-4 h-4" /></button>
              <p className="text-sm font-medium text-slate-700">
                Factura: <span className="text-teal-700 font-mono">{facturaSeleccionada?.numero}</span> — {facturaSeleccionada?.cliente_nombre}
              </p>
            </div>
            <p className="text-sm text-slate-500">Selecciona los artículos a devolver y especifica la cantidad.</p>
            {loadingLineas ? <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-teal-500" /></div> : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {lineasFactura.length === 0 && (
                  <div className="text-center py-8 text-slate-400 text-sm">
                    <AlertTriangle className="w-8 h-8 mx-auto mb-2 opacity-40" />
                    No se encontraron artículos en la factura
                  </div>
                )}
                {lineasFactura.map(linea => {
                  const sel = seleccionadas.find(s => s.lineaOrdenId === linea.id);
                  return (
                    <div key={linea.id} onClick={() => toggleLinea(linea)}
                      className={`p-3 rounded-xl border cursor-pointer transition-all ${sel ? "border-purple-300 bg-purple-50" : "border-slate-100 hover:border-slate-200"}`}>
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-medium text-slate-800 text-sm">{linea.nombre}</p>
                          <p className="text-xs text-slate-500">{linea.tipo} · Cant: {linea.cantidad} · {fmt(linea.precio)}</p>
                        </div>
                        {sel && <CheckCircle className="w-5 h-5 text-purple-600 shrink-0" />}
                      </div>
                      {sel && (
                        <div className="mt-2 flex items-center gap-2" onClick={e => e.stopPropagation()}>
                          <Label className="text-xs text-slate-500">Cant. a devolver:</Label>
                          <Input type="number" min={1} max={linea.cantidad} value={sel.cantDevolver}
                            onChange={e => updateCantidad(linea.id, parseInt(e.target.value) || 1)}
                            className="w-20 h-7 rounded-lg text-center text-sm" />
                          <span className="text-xs text-slate-400">Subtotal: {fmt(sel.subtotal)}</span>
                        </div>
                      )}
                      {sel && sel.tipo === "Producto" && (
                        <div className="mt-2 flex items-center gap-2" onClick={e => e.stopPropagation()}>
                          <Label className="text-xs text-slate-500">Condición de reingreso:</Label>
                          <Select value={sel.condicionReingreso || "Apto"} onValueChange={value => setSeleccionadas(prev => prev.map(item => item.lineaOrdenId === linea.id ? { ...item, condicionReingreso: value } : item))}>
                            <SelectTrigger className="h-8 w-44 rounded-lg text-xs"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Apto">Apto para inventario</SelectItem>
                              <SelectItem value="No apto">No apto (no sumar stock)</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {seleccionadas.length > 0 && (
              <div className="bg-slate-50 rounded-xl p-3 flex justify-between text-sm">
                <span className="text-slate-600">{seleccionadas.length} artículo(s) seleccionado(s)</span>
                <span className="font-bold text-slate-800">{fmt(totalCalculado)}</span>
              </div>
            )}
            <div className="space-y-3 border-t border-slate-100 pt-3">
              <div><Label>Motivo de devolución</Label><Input value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Ej: Producto defectuoso, servicio no prestado..." className="mt-1 rounded-xl" /></div>
              <div><Label>Notas adicionales</Label><Textarea value={notas} onChange={e => setNotas(e.target.value)} className="mt-1 rounded-xl" rows={2} /></div>
            </div>
            <Button onClick={handleNext} disabled={seleccionadas.length === 0} className="w-full bg-purple-600 hover:bg-purple-700 text-white rounded-xl">
              Continuar
            </Button>
          </div>
        )}

        {/* Paso 3: Reembolso y confirmación */}
        {step === 3 && (
          <div className="space-y-4 mt-2">
            <div className="flex items-center gap-2">
              <button onClick={() => setStep(2)} className="text-slate-400 hover:text-slate-600"><ArrowLeft className="w-4 h-4" /></button>
              <p className="text-sm font-medium text-slate-700">Confirmar reembolso</p>
            </div>
            <div className="bg-slate-50 rounded-xl p-4 space-y-2">
              <p className="text-xs text-slate-500 uppercase font-semibold">Artículos seleccionados</p>
              {seleccionadas.map(s => (
                <div key={s.lineaOrdenId} className="flex justify-between text-sm">
                  <span className="text-slate-700">{s.nombre} x{s.cantDevolver}{s.tipo === "Producto" ? ` · ${s.condicionReingreso === "No apto" ? "No reingresa a stock" : "Apto para stock"}` : ""}</span>
                  <span className="font-medium">{fmt(s.subtotal)}</span>
                </div>
              ))}
            </div>
            <div className="space-y-3">
              <div>
                <Label>Monto a reembolsar *</Label>
                <Input type="number" value={montoReembolso} onChange={e => setMontoReembolso(parseFloat(e.target.value) || 0)}
                  className="mt-1 rounded-xl text-lg font-bold" />
                <p className="text-xs text-slate-400 mt-1">Puedes modificar el monto antes de confirmar.</p>
              </div>
              <div>
                <Label>Método de reembolso *</Label>
                <Select value={metodoPagoId} onValueChange={v => {
                  setMetodoPagoId(v);
                  const mp = metodosPago.find(m => m.id === v);
                  setMetodoPagoNombre(mp?.nombre || "");
                }}>
                  <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar método..." /></SelectTrigger>
                  <SelectContent>
                    {metodosPago.map(m => <SelectItem key={m.id} value={m.id}>{m.nombre}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={() => { resetForm(); onClose(); }} className="rounded-xl">Cancelar</Button>
              <Button onClick={() => crearMutation.mutate()} disabled={crearMutation.isPending || !metodoPagoId}
                className="bg-purple-600 hover:bg-purple-700 text-white rounded-xl">
                {crearMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <RefreshCcw className="w-4 h-4 mr-2" />}
                Crear Borrador
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ─── Detalle de devolución ────────────────────────────────────────────────────
function DevolucionDetalle({ devolucionId, onBack }) {
  const { config: regionalConfig } = useRegional();
  const fmt = (n) => fmtMonto(n, regionalConfig);
  const queryClient = useQueryClient();

  const { data: dev, isLoading } = useQuery({
    queryKey: ["devolucion_venta", devolucionId],
    queryFn: () => base44.entities.DevolucionVenta.filter({ id: devolucionId }).then(r => r[0]),
  });

  const { data: lineas = [] } = useQuery({
    queryKey: ["lineas_dev_venta", devolucionId],
    queryFn: () => base44.entities.LineaDevolucionVenta.filter({ devolucion_venta_id: devolucionId }),
  });

  const confirmarMutation = useMutation({
    mutationFn: async () => {
      const operationId = dev.operacion_confirmacion_pendiente_id || crypto.randomUUID();
      const response = await base44.functions.invoke("procesarDevolucionesInventario", {
        action: "confirmar_devolucion_venta",
        operacion_id: operationId,
        devolucion_venta_id: devolucionId
      });
      const result = response?.data ?? response;
      if (!result?.success) throw new Error(result?.error || "No fue posible confirmar la devolución.");
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["devolucion_venta", devolucionId] });
      queryClient.invalidateQueries({ queryKey: ["devoluciones_venta"] });
      queryClient.invalidateQueries({ queryKey: ["inventarios"] });
      queryClient.invalidateQueries({ queryKey: ["gastos"] });
      queryClient.invalidateQueries({ queryKey: ["facturas_todas"] });
      queryClient.invalidateQueries({ queryKey: ["facturas_paciente"] });
      queryClient.invalidateQueries({ queryKey: ["facturas_devolucion"] });
      queryClient.invalidateQueries({ queryKey: ["devoluciones_factura"] });
      queryClient.invalidateQueries({ queryKey: ["devoluciones_paciente"] });
      toast.success("Devolución confirmada y gasto registrado automáticamente");
    },
    onError: (error) => {
      queryClient.invalidateQueries({ queryKey: ["devolucion_venta", devolucionId] });
      toast.error(error?.message || "Error al confirmar devolución");
    },
  });

  const recibirMutation = useMutation({
    mutationFn: async () => {
      const operationId = dev.operacion_recepcion_pendiente_id || crypto.randomUUID();
      const response = await base44.functions.invoke("procesarDevolucionesInventario", {
        action: "recibir_devolucion_venta",
        operacion_id: operationId,
        devolucion_venta_id: devolucionId
      });
      const result = response?.data ?? response;
      if (!result?.success) throw new Error(result?.error || "No fue posible recibir los productos.");
      return result;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["devolucion_venta", devolucionId] });
      queryClient.invalidateQueries({ queryKey: ["devoluciones_venta"] });
      queryClient.invalidateQueries({ queryKey: ["inventarios"] });
      queryClient.invalidateQueries({ queryKey: ["transacciones_inventario"] });
      toast.success(result?.no_reingresados
        ? `Recepción registrada. ${result.no_reingresados} producto(s) no aptos excluidos del stock.`
        : "Artículos recibidos en inventario");
    },
    onError: (error) => {
      queryClient.invalidateQueries({ queryKey: ["devolucion_venta", devolucionId] });
      toast.error(error?.message || "Error al procesar recepción");
    },
  });

  const cancelarMutation = useMutation({
    mutationFn: async () => {
      const response = await base44.functions.invoke("procesarDevolucionesInventario", {
        action: "cancelar_devolucion_venta",
        operacion_id: crypto.randomUUID(),
        devolucion_venta_id: devolucionId
      });
      const result = response?.data ?? response;
      if (!result?.success) throw new Error(result?.error || "No fue posible cancelar la devolución.");
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["devolucion_venta", devolucionId] });
      queryClient.invalidateQueries({ queryKey: ["devoluciones_venta"] });
      toast.success("Devolución cancelada");
    },
    onError: () => toast.error("Error al cancelar"),
  });

  if (isLoading) return <div className="flex justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-teal-500" /></div>;
  if (!dev) return null;

  const hasProducts = lineas.some(l => l.tipo === "Producto");

  return (
    <div className="p-6 space-y-5 max-w-3xl">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={onBack} className="rounded-xl text-slate-500">
          <ArrowLeft className="w-4 h-4 mr-1" /> Volver
        </Button>
        <h2 className="text-lg font-bold text-slate-800 flex-1">{dev.numero}</h2>
        <Badge className={ESTADO_COLOR[dev.estado]}>{dev.estado}</Badge>
      </div>

      {/* Info */}
      <div className="bg-white rounded-2xl border border-slate-100 p-5 space-y-3">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
          <div><p className="text-xs text-slate-400">Cliente</p><p className="font-medium text-slate-700">{dev.cliente_nombre || "—"}</p></div>
          <div><p className="text-xs text-slate-400">Factura</p><p className="font-mono font-bold text-teal-700">{dev.factura_numero}</p></div>
          <div><p className="text-xs text-slate-400">Fecha</p><p className="text-slate-600">{dev.fecha}</p></div>
          <div><p className="text-xs text-slate-400">Tipo</p><p className="text-slate-600">{dev.tipo}</p></div>
        </div>
        {dev.motivo && <div className="border-t border-slate-50 pt-3"><p className="text-xs text-slate-400">Motivo</p><p className="text-sm text-slate-700">{dev.motivo}</p></div>}
      </div>

      {/* Líneas */}
      <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-50 flex items-center gap-2">
          <Package className="w-4 h-4 text-slate-400" />
          <h3 className="font-semibold text-slate-700 text-sm">Artículos</h3>
        </div>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
            <tr>
              <th className="text-left px-4 py-2">Artículo</th>
              <th className="text-left px-4 py-2">Tipo</th>
              <th className="text-left px-4 py-2">Reingreso</th>
              <th className="text-right px-4 py-2">Cant.</th>
              <th className="text-right px-4 py-2">Precio</th>
              <th className="text-right px-4 py-2">Subtotal</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {lineas.map(l => (
              <tr key={l.id} className="hover:bg-slate-50">
                <td className="px-4 py-2 font-medium text-slate-700">{l.nombre}</td>
                <td className="px-4 py-2 text-slate-500">{l.tipo}</td>
                <td className="px-4 py-2 text-xs">{l.tipo === "Producto" ? (l.condicion_reingreso === "No apto" ? <span className="text-amber-700">No apto · excluido de stock</span> : <span className="text-green-700">Apto para inventario</span>) : "—"}</td>
                <td className="px-4 py-2 text-right">{l.cantidad}</td>
                <td className="px-4 py-2 text-right">{fmt(l.precio_unitario)}</td>
                <td className="px-4 py-2 text-right font-semibold">{fmt(l.subtotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Reembolso */}
      <div className="bg-purple-50 rounded-2xl border border-purple-100 p-5 space-y-2">
        <div className="flex justify-between items-center">
          <span className="font-semibold text-purple-800">Monto a Reembolsar</span>
          <span className="text-2xl font-bold text-purple-700">{fmt(dev.monto_reembolso)}</span>
        </div>
        {dev.metodo_reembolso_nombre && (
          <p className="text-sm text-purple-600">Método: {dev.metodo_reembolso_nombre}</p>
        )}
        {dev.gasto_id && (
          <p className="text-xs text-green-600 flex items-center gap-1"><CheckCircle className="w-3 h-3" /> Gasto registrado automáticamente</p>
        )}
      </div>

      {/* Auditoría */}
      <div className="border-t border-slate-100 pt-4 mt-2">
        <h4 className="text-sm font-semibold text-slate-700 mb-3">Información de Auditoría</h4>
        <div className="grid grid-cols-2 gap-3 bg-slate-50 rounded-xl p-3">
          <div className="space-y-0.5">
            <p className="text-xs text-slate-400">Creado por</p>
            <p className="text-xs font-medium text-slate-700">{dev.creado_por || "—"}</p>
          </div>
          <div className="space-y-0.5">
            <p className="text-xs text-slate-400">Fecha creación</p>
            <p className="text-xs font-medium text-slate-700">{dev.fecha_creacion || "—"}</p>
          </div>
          <div className="space-y-0.5">
            <p className="text-xs text-slate-400">Modificado por</p>
            <p className="text-xs font-medium text-slate-700">{dev.modificado_por || "—"}</p>
          </div>
          <div className="space-y-0.5">
            <p className="text-xs text-slate-400">Fecha modificación</p>
            <p className="text-xs font-medium text-slate-700">{dev.fecha_modificacion || "—"}</p>
          </div>
        </div>
      </div>

      {/* Acciones */}
      <div className="flex gap-3 flex-wrap">
        {dev.estado === "Borrador" && (
          <>
            <Button onClick={() => confirmarMutation.mutate()} disabled={confirmarMutation.isPending}
              className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl">
              {confirmarMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <CheckCircle className="w-4 h-4 mr-2" />}
              Confirmar Devolución
            </Button>
            <Button variant="outline" onClick={() => cancelarMutation.mutate()} disabled={cancelarMutation.isPending}
              className="rounded-xl border-red-200 text-red-600 hover:bg-red-50">
              {cancelarMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <XCircle className="w-4 h-4 mr-2" />}
              Cancelar
            </Button>
          </>
        )}
        {dev.estado === "Confirmado" && hasProducts && (
          <Button onClick={() => recibirMutation.mutate()} disabled={recibirMutation.isPending}
            className="bg-green-600 hover:bg-green-700 text-white rounded-xl">
            {recibirMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Package className="w-4 h-4 mr-2" />}
            Recibir en Inventario
          </Button>
        )}
        {dev.estado === "Confirmado" && !hasProducts && (
          <div className="flex items-center gap-2 text-sm text-green-600 bg-green-50 rounded-xl px-4 py-2">
            <CheckCircle className="w-4 h-4" /> Devolución de servicio confirmada
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Tab principal ─────────────────────────────────────────────────────────────
export default function DevolucionesVentaTab() {
  const { config: regionalConfig } = useRegional();
  const fmt = (n) => fmtMonto(n, regionalConfig);
  const [search, setSearch] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("Todos");
  const [showNueva, setShowNueva] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [showExportMenu, setShowExportMenu] = useState(false);

  const { data: devoluciones = [], isLoading } = useQuery({
    queryKey: ["devoluciones_venta"],
    queryFn: () => base44.entities.DevolucionVenta.list("-created_date"),
  });

  if (selectedId) return <DevolucionDetalle devolucionId={selectedId} onBack={() => setSelectedId(null)} />;

  const filtradas = devoluciones.filter(d => {
    const matchSearch = !search || (d.numero || "").toLowerCase().includes(search.toLowerCase()) ||
      (d.cliente_nombre || "").toLowerCase().includes(search.toLowerCase()) ||
      (d.factura_numero || "").toLowerCase().includes(search.toLowerCase());
    const matchEstado = filtroEstado === "Todos" || d.estado === filtroEstado;
    return matchSearch && matchEstado;
  });

  const exportCSV = () => {
    const rows = [["Número","Cliente","Factura","Fecha","Tipo","Monto Reembolso","Estado"],...filtradas.map(d=>[d.numero, d.cliente_nombre, d.factura_numero, d.fecha, d.tipo, d.monto_reembolso, d.estado])];
    const csv = rows.map(r=>r.join(",")).join("\n");
    const a = document.createElement("a"); a.href = "data:text/csv;charset=utf-8,"+encodeURIComponent(csv); a.download = "devoluciones.csv"; a.click();
  };

  const exportXLS = () => {
    const headers = ["Número","Cliente","Factura","Fecha","Tipo","Monto Reembolso","Estado"];
    const dataRows = filtradas.map(d=>[d.numero, d.cliente_nombre, d.factura_numero, d.fecha, d.tipo, d.monto_reembolso, d.estado]);
    const tableRows = [headers, ...dataRows].map(r => `<tr>${r.map(v => `<td>${v}</td>`).join("")}</tr>`).join("");
    const html = `<html><head><meta charset="utf-8"></head><body><table>${tableRows}</table></body></html>`;
    const blob = new Blob([html], { type: "application/vnd.ms-excel;charset=utf-8;" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "devoluciones.xls"; a.click();
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
            <RefreshCcw className="w-5 h-5 text-purple-600" /> Devoluciones de Venta
          </h2>
          <p className="text-sm text-slate-500">{filtradas.length} devolución(es)</p>
        </div>
        <div className="flex gap-2">
          <div className="relative">
            <Button variant="outline" size="sm" onClick={() => setShowExportMenu(p => !p)} className="rounded-xl gap-2"><Download className="w-4 h-4" /> Exportar <ChevronDown className="w-3.5 h-3.5" /></Button>
            {showExportMenu && (
              <div className="absolute right-0 top-9 z-50 bg-white border border-slate-200 rounded-xl shadow-lg py-1 min-w-[160px]">
                <button onClick={() => { exportCSV(); setShowExportMenu(false); }} className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"><FileText className="w-4 h-4 text-slate-400" /> CSV (.csv)</button>
                <button onClick={() => { exportXLS(); setShowExportMenu(false); }} className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"><FileText className="w-4 h-4 text-green-600" /> Excel (.xls)</button>
              </div>
            )}
          </div>
          <Button onClick={() => setShowNueva(true)} className="bg-purple-600 hover:bg-purple-700 text-white rounded-xl gap-2">
            <Plus className="w-4 h-4" /> Nueva Devolución
          </Button>
        </div>
      </div>

      <div className="flex gap-3 flex-wrap">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por número, cliente, factura..." className="pl-9 rounded-xl" />
        </div>
        <Select value={filtroEstado} onValueChange={setFiltroEstado}>
          <SelectTrigger className="w-44 rounded-xl"><SelectValue /></SelectTrigger>
          <SelectContent>
            {["Todos", "Borrador", "Confirmado", "Devuelto", "Cancelada"].map(e => (
              <SelectItem key={e} value={e}>{e}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
        {isLoading ? (
          <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-teal-500" /></div>
        ) : filtradas.length === 0 ? (
          <div className="text-center py-14 text-slate-400">
            <RefreshCcw className="w-10 h-10 mx-auto mb-2 opacity-20" />
            <p>No hay devoluciones registradas</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[750px]">
            <thead className="bg-slate-50 border-b border-slate-100 sticky top-0 z-10">
            </thead>
            <tbody className="divide-y divide-slate-50">
              {filtradas.map(d => (
                <tr key={d.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => setSelectedId(d.id)}>
                  <td className="px-4 py-3 font-mono font-bold text-purple-700">{d.numero}</td>
                  <td className="px-4 py-3 text-slate-700">{d.cliente_nombre || "—"}</td>
                  <td className="px-4 py-3 font-mono text-teal-600">{d.factura_numero}</td>
                  <td className="px-4 py-3 text-slate-500">{d.fecha}</td>
                  <td className="px-4 py-3 text-slate-500">{d.tipo}</td>
                  <td className="px-4 py-3 font-semibold">{fmt(d.monto_reembolso)}</td>
                  <td className="px-4 py-3"><Badge className={ESTADO_COLOR[d.estado]}>{d.estado}</Badge></td>
                  <td className="px-4 py-3"><ChevronRight className="w-4 h-4 text-slate-300" /></td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </div>

      <NuevaDevolucionDialog open={showNueva} onClose={() => setShowNueva(false)} onCreated={(id) => { setShowNueva(false); setSelectedId(id); }} />
    </div>
  );
}