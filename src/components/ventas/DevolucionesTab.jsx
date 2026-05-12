import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { fmtMonto } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";
import { base44 } from "@/api/base44Client";
import { Plus, Search, Loader2, ChevronRight, ArrowLeft, Trash2, CheckCircle, Package, RefreshCcw, XCircle, AlertTriangle, Download, FileText, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { format } from "date-fns";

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

  const { data: facturas = [] } = useQuery({ queryKey: ["facturas_todas"], queryFn: () => base44.entities.Factura.list("-created_date") });
  const { data: metodosPago = [] } = useQuery({ queryKey: ["metodos_pago"], queryFn: () => base44.entities.MetodoPago.filter({ activo: true }) });
  const { data: inventarios = [] } = useQuery({ queryKey: ["inventarios"], queryFn: () => base44.entities.Inventario.list() });

  const facturasFiltradas = facturas.filter(f =>
    !f.archivada && (f.estado_factura === "Facturada" || f.estado_factura === "Sin facturar") &&
    (!facturaSearch || (f.numero || "").toLowerCase().includes(facturaSearch.toLowerCase()) ||
      (f.cliente_nombre || "").toLowerCase().includes(facturaSearch.toLowerCase()))
  );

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
      // Buscar inventario si es producto
      const invItem = inventarios.find(i => i.nombre === linea.nombre || i.codigo === linea.codigo);
      setSeleccionadas(prev => [...prev, {
        lineaOrdenId: linea.id,
        nombre: linea.nombre,
        tipo: linea.tipo,
        precio: linea.precio,
        cantidad: linea.cantidad,
        cantDevolver: 1,
        subtotal: linea.precio,
        inventario_id: invItem?.id || null,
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
      const today = format(new Date(), "yyyy-MM-dd");
      const numero = `DEV-${Date.now().toString().slice(-6)}`;
      const tiposUnicos = [...new Set(seleccionadas.map(s => s.tipo))];
      const tipo = tiposUnicos.includes("Producto") && tiposUnicos.length > 1 ? "Mixto"
        : tiposUnicos[0] === "Producto" ? "Producto" : "Servicio";

      // Crear encabezado de devolución
      const dev = await base44.entities.DevolucionVenta.create({
        numero,
        factura_id: facturaSeleccionada.id,
        factura_numero: facturaSeleccionada.numero,
        orden_id: facturaSeleccionada.orden_id || "",
        cliente_nombre: facturaSeleccionada.cliente_nombre || "",
        fecha: today,
        estado: "Borrador",
        tipo,
        monto_reembolso: montoReembolso,
        metodo_reembolso_id: metodoPagoId,
        metodo_reembolso_nombre: metodoPagoNombre,
        motivo,
        notas,
      });

      // Crear líneas
      for (const s of seleccionadas) {
        await base44.entities.LineaDevolucionVenta.create({
          devolucion_venta_id: dev.id,
          linea_orden_id: s.lineaOrdenId,
          nombre: s.nombre,
          tipo: s.tipo,
          codigo: s.codigo,
          precio_unitario: s.precio,
          cantidad: s.cantDevolver,
          subtotal: s.subtotal,
          inventario_id: s.inventario_id || "",
        });
      }

      return dev;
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
    setMontoReembolso(0); setMetodoPagoId(""); setMetodoPagoNombre("");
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
              {facturasFiltradas.length === 0 && <p className="text-center py-8 text-slate-400 text-sm">No hay facturas disponibles</p>}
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
                  <span className="text-slate-700">{s.nombre} x{s.cantDevolver}</span>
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

  const { data: inventarios = [] } = useQuery({ queryKey: ["inventarios"], queryFn: () => base44.entities.Inventario.list() });
  const { data: categoriasGasto = [] } = useQuery({ queryKey: ["categorias_gasto"], queryFn: () => base44.entities.CategoriaGasto.list() });

  const confirmarMutation = useMutation({
    mutationFn: async () => {
      // 1. Actualizar estado de la devolución
      await base44.entities.DevolucionVenta.update(devolucionId, { estado: "Confirmado" });

      // 2. Actualizar estado de pago de la factura
      if (dev.factura_id) {
        const facturas = await base44.entities.Factura.filter({ id: dev.factura_id });
        const factura = facturas[0];
        if (factura) {
          const estadoPago = dev.monto_reembolso >= (factura.total || 0)
            ? "Reembolsada total"
            : "Reembolsada parcial";
          await base44.entities.Factura.update(dev.factura_id, { estado_pago: estadoPago });
        }
      }

      // 3. Crear gasto automático con categoría "Devolución"
      // Mapear tipo de método de pago al enum del Gasto
      const mapMetodoPago = (tipo) => {
        if (!tipo) return "Otro";
        const t = tipo.toLowerCase();
        if (t.includes("efectivo")) return "Efectivo";
        if (t.includes("transferencia")) return "Transferencia";
        if (t.includes("tarjeta")) return "Tarjeta";
        if (t.includes("cheque")) return "Cheque";
        return "Otro";
      };

      // Obtener tipo del método de pago seleccionado
      let metodoPagoTipo = "Otro";
      if (dev.metodo_reembolso_id) {
        const metodos = await base44.entities.MetodoPago.filter({ id: dev.metodo_reembolso_id });
        const metodo = metodos[0];
        metodoPagoTipo = mapMetodoPago(metodo?.tipo || metodo?.nombre || "");
      }

      const today = new Date().toISOString().slice(0, 10);
      const numeroGasto = `GDV-${Date.now().toString().slice(-6)}`;
      const gasto = await base44.entities.Gasto.create({
        numero: numeroGasto,
        fecha: today,
        categoria: "Devolución",
        descripcion: `Reembolso devolución ${dev.numero} - ${dev.cliente_nombre || ""} (Factura ${dev.factura_numero || ""})`,
        valor: dev.monto_reembolso || 0,
        metodo_pago: metodoPagoTipo,
        estado: "Pagado",
        origen: "Manual",
      });

      // 4. Guardar referencia del gasto en la devolución
      await base44.entities.DevolucionVenta.update(devolucionId, { gasto_id: gasto.id });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["devolucion_venta", devolucionId] });
      queryClient.invalidateQueries({ queryKey: ["devoluciones_venta"] });
      queryClient.invalidateQueries({ queryKey: ["inventarios"] });
      queryClient.invalidateQueries({ queryKey: ["gastos"] });
      toast.success("Devolución confirmada y gasto registrado automáticamente");
    },
    onError: () => toast.error("Error al confirmar devolución"),
  });

  const recibirMutation = useMutation({
    mutationFn: async () => {
      const lineasProducto = lineas.filter(l => l.tipo === "Producto" || (!l.tipo && l.inventario_id));
      for (const linea of lineasProducto) {
        if (linea.inventario_id) {
          const freshList = await base44.entities.Inventario.filter({ id: linea.inventario_id });
          const inv = freshList[0];
          if (inv) {
            const nuevoStock = (inv.stock_actual || 0) + linea.cantidad;
            await base44.entities.Inventario.update(linea.inventario_id, { stock_actual: nuevoStock });
            await base44.entities.TransaccionInventario.create({
              fecha: new Date().toISOString(),
              tipo_movimiento: "Devolución de OV",
              tipo: "Ingreso",
              documento: dev?.numero || "",
              documento_id: devolucionId,
              inventario_id: inv.id,
              producto_codigo: inv.codigo || "",
              producto_nombre: inv.nombre || "",
              cantidad: linea.cantidad,
              nuevo_stock: nuevoStock,
              precio_unitario: linea.precio_unitario || 0,
              precio_total: linea.subtotal || 0,
              creado_por: "",
            });
          }
        }
      }
      await base44.entities.DevolucionVenta.update(devolucionId, { estado: "Devuelto" });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["devolucion_venta", devolucionId] });
      queryClient.invalidateQueries({ queryKey: ["devoluciones_venta"] });
      queryClient.invalidateQueries({ queryKey: ["inventarios"] });
      queryClient.invalidateQueries({ queryKey: ["transacciones_inventario"] });
      toast.success("Artículos recibidos en inventario");
    },
    onError: () => toast.error("Error al procesar recepción"),
  });

  const cancelarMutation = useMutation({
    mutationFn: () => base44.entities.DevolucionVenta.update(devolucionId, { estado: "Cancelada" }),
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
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-100">
              <tr>
                {["Número", "Cliente", "Factura", "Fecha", "Tipo", "Monto Reembolso", "Estado", ""].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">{h}</th>
                ))}
              </tr>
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
        )}
      </div>

      <NuevaDevolucionDialog open={showNueva} onClose={() => setShowNueva(false)} onCreated={(id) => { setShowNueva(false); setSelectedId(id); }} />
    </div>
  );
}