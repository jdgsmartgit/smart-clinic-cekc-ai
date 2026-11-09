import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { ArrowLeft, Plus, Trash2, CheckCircle, PackageOpen, Save, Loader2, Package, Receipt } from "lucide-react";
import { base44 as b44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import NuevoProductoModal from "./NuevoProductoModal";
import GastoForm from "@/components/gastos/GastoForm";
import { fmtMonto } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";
import { useTenant } from "@/lib/TenantContext";

const ESTADO_STYLE = {
  BORRADOR: "bg-slate-100 text-slate-600",
  POR_RECIBIR: "bg-blue-100 text-blue-700",
  RECIBIDA_PARCIAL: "bg-yellow-100 text-yellow-700",
  RECIBIDA_TOTAL: "bg-green-100 text-green-700",
  DEVOLUCION: "bg-red-100 text-red-700",
};

const DEV_STYLE = { PARCIAL: "bg-orange-100 text-orange-700", TOTAL: "bg-red-100 text-red-700" };

export default function OrdenCompraDetalle({ ocId, isNew, userRole, proveedores, inventario: inventarioProp, nextNumero, onBack }) {
  const { config: regionalConfig } = useRegional();
  const fmt = (n) => fmtMonto(n, regionalConfig);
  const qc = useQueryClient();
  const { scopeData } = useTenant();
  const [oc, setOc] = useState(null);
  const [lineas, setLineas] = useState([]);
  const [form, setForm] = useState({ fecha: new Date().toISOString().split("T")[0], proveedor_id: "", proveedor_nombre: "", notas: "" });
  const [receiving, setReceiving] = useState(false);
  const [recQtys, setRecQtys] = useState({});
  const [receiptOperationId, setReceiptOperationId] = useState("");
  const [recErrors, setRecErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [selectedProductoId, setSelectedProductoId] = useState("");
  const [showNuevoProd, setShowNuevoProd] = useState(false);
  const [showGastoForm, setShowGastoForm] = useState(false);
  const [busquedaProd, setBusquedaProd] = useState("");
  const [showDropdown, setShowDropdown] = useState(false);
  const [inventario, setInventario] = useState(inventarioProp || []);
  const [user, setUser] = useState(null);

  const { data: gastosCount = [] } = useQuery({ queryKey: ["gastos_count"], queryFn: () => base44.entities.Gasto.list() });

  const { data: gastosOC = [], refetch: refetchGastosOC } = useQuery({
    queryKey: ["gastos_oc", ocId],
    queryFn: () => base44.entities.Gasto.filter({ compra_id: ocId }),
    enabled: !!ocId,
  });

  useEffect(() => {
    base44.auth.me().then(setUser).catch(() => {});
  }, []);

  useEffect(() => { setInventario(inventarioProp || []); }, [inventarioProp]);

  useEffect(() => {
    if (ocId) {
      base44.entities.OrdenCompra.filter({ id: ocId }).then(r => { if (r[0]) { setOc(r[0]); } });
      base44.entities.LineaOrdenCompra.filter({ orden_compra_id: ocId }).then(setLineas);
    }
  }, [ocId]);

  const subtotal = lineas.reduce((s, l) => s + (l.subtotal || 0), 0);
  const totalPedido = lineas.reduce((s, l) => s + (l.cantidad_pedida || 0), 0);
  const totalRecibido = lineas.reduce((s, l) => s + (l.cantidad_recibida || 0), 0);
  const pctLlenado = totalPedido > 0 ? Math.round((totalRecibido / totalPedido) * 100) : 0;

  const refreshInventario = () => base44.entities.Inventario.list().then(setInventario);

  const prodsFiltrados = busquedaProd.trim()
    ? inventario.filter(p =>
        p.nombre?.toLowerCase().includes(busquedaProd.toLowerCase()) ||
        p.codigo?.toLowerCase().includes(busquedaProd.toLowerCase())
      )
    : inventario;

  const seleccionarProducto = (prod) => {
    setSelectedProductoId(prod.id);
    setBusquedaProd(`${prod.nombre}${prod.codigo ? ` (${prod.codigo})` : ""}`);
    setShowDropdown(false);
  };

  const agregarLinea = () => {
    if (!selectedProductoId) return;
    const prod = inventario.find(p => p.id === selectedProductoId);
    if (!prod) return;
    if (lineas.find(l => l.producto_id === selectedProductoId)) return toast.error("Producto ya agregado");
    const nueva = { producto_id: prod.id, producto_nombre: prod.nombre, producto_codigo: prod.codigo || "", cantidad_pedida: 1, cantidad_recibida: 0, cantidad_pendiente: 1, costo_unitario: prod.precio_compra || 0, subtotal: prod.precio_compra || 0, _tempId: Date.now() };
    setLineas(p => [...p, nueva]);
    setSelectedProductoId("");
    setBusquedaProd("");
  };

  const updateLinea = (idx, field, val) => {
    setLineas(p => p.map((l, i) => {
      if (i !== idx) return l;
      const updated = { ...l, [field]: +val };
      if (field === "cantidad_pedida" || field === "costo_unitario") {
        updated.subtotal = (field === "cantidad_pedida" ? +val : l.cantidad_pedida) * (field === "costo_unitario" ? +val : l.costo_unitario);
        updated.cantidad_pendiente = updated.cantidad_pedida - (updated.cantidad_recibida || 0);
      }
      return updated;
    }));
  };

  const eliminarLinea = (idx) => setLineas(p => p.filter((_, i) => i !== idx));

  const handleSave = async () => {
    if (!form.fecha) return toast.error("Fecha requerida");
    if (lineas.length === 0) return toast.error("Agrega al menos un producto");
    if (saving) return;
    setSaving(true);
    let nuevaOC = null;
    let lineasCreadas = 0;
    try {
      const prov = proveedores.find(p => p.id === form.proveedor_id);
      const creado_por = user?.full_name || user?.email || "";
      const ocData = { numero: nextNumero, fecha: form.fecha, proveedor_id: form.proveedor_id, proveedor_nombre: prov?.nombre || "", notas: form.notas, subtotal, estado: "BORRADOR", estado_devolucion: "NINGUNA", creado_por, ...scopeData() };
      nuevaOC = await base44.entities.OrdenCompra.create(ocData);
      for (const l of lineas) {
        await base44.entities.LineaOrdenCompra.create({ orden_compra_id: nuevaOC.id, producto_id: l.producto_id, producto_nombre: l.producto_nombre, producto_codigo: l.producto_codigo, cantidad_pedida: l.cantidad_pedida, cantidad_recibida: 0, cantidad_pendiente: l.cantidad_pedida, costo_unitario: l.costo_unitario, subtotal: l.subtotal, creado_por, ...scopeData() });
        lineasCreadas += 1;
      }
      await b44.functions.invoke("recalcularOrdenado", scopeData());
      await qc.invalidateQueries({ queryKey: ["ordenes_compra", "oc_count", "inventario"] });
      toast.success("OC creada");
      onBack();
    } catch (error) {
      console.error("Error creando orden de compra:", error);
      if (nuevaOC) {
        toast.error(`La OC ${nuevaOC.numero || nextNumero} quedó creada parcialmente (${lineasCreadas}/${lineas.length} líneas). No reintentes; verifica la orden antes de continuar.`, { duration: 10000 });
      } else {
        toast.error(error?.message || "No fue posible crear la orden de compra.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAndConfirm = async () => {
    if (!form.fecha) return toast.error("Fecha requerida");
    if (lineas.length === 0) return toast.error("Agrega al menos un producto");
    if (saving) return;
    setSaving(true);
    let nuevaOC = null;
    let lineasCreadas = 0;
    try {
      const prov = proveedores.find(p => p.id === form.proveedor_id);
      const creado_por = user?.full_name || user?.email || "";
      const ocData = { numero: nextNumero, fecha: form.fecha, proveedor_id: form.proveedor_id, proveedor_nombre: prov?.nombre || "", notas: form.notas, subtotal, estado: "POR_RECIBIR", estado_devolucion: "NINGUNA", creado_por, ...scopeData() };
      nuevaOC = await base44.entities.OrdenCompra.create(ocData);
      for (const l of lineas) {
        await base44.entities.LineaOrdenCompra.create({ orden_compra_id: nuevaOC.id, producto_id: l.producto_id, producto_nombre: l.producto_nombre, producto_codigo: l.producto_codigo, cantidad_pedida: l.cantidad_pedida, cantidad_recibida: 0, cantidad_pendiente: l.cantidad_pedida, costo_unitario: l.costo_unitario, subtotal: l.subtotal, creado_por, ...scopeData() });
        lineasCreadas += 1;
      }
      await b44.functions.invoke("recalcularOrdenado", scopeData());
      await qc.invalidateQueries({ queryKey: ["ordenes_compra", "oc_count", "inventario"] });
      toast.success("OC confirmada");
      onBack();
    } catch (error) {
      console.error("Error confirmando orden de compra:", error);
      if (nuevaOC) {
        toast.error(`La OC ${nuevaOC.numero || nextNumero} quedó creada parcialmente (${lineasCreadas}/${lineas.length} líneas). No reintentes; verifica la orden antes de continuar.`, { duration: 10000 });
      } else {
        toast.error(error?.message || "No fue posible crear la orden de compra.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmar = async () => {
    const mod = user?.full_name || user?.email || "";
    await base44.entities.OrdenCompra.update(oc.id, { estado: "POR_RECIBIR", subtotal, modificado_por: mod });
    await b44.functions.invoke("recalcularOrdenado", scopeData());
    qc.invalidateQueries({ queryKey: ["ordenes_compra", "inventario"] });
    toast.success("OC confirmada");
    setOc(p => ({ ...p, estado: "POR_RECIBIR", modificado_por: mod }));
  };

  const handleRecibir = async () => {
    for (const l of lineas) {
      const pendiente = l.cantidad_pendiente ?? (l.cantidad_pedida - (l.cantidad_recibida || 0));
      const aRecibir = Number(recQtys[l.id] ?? 0);
      if (!Number.isFinite(aRecibir) || aRecibir < 0) return toast.error(`${l.producto_nombre}: cantidad inválida`);
      if (aRecibir > pendiente) return toast.error(`${l.producto_nombre}: no puede recibir más de ${pendiente} unidades pendientes`);
    }

    const recepciones = lineas.map(l => ({ linea_id: l.id, cantidad: Number(recQtys[l.id] ?? 0) }));
    if (!recepciones.some(r => r.cantidad > 0)) return toast.error("Ingresa al menos una cantidad para recibir.");

    setSaving(true);
    try {
      const operationId = receiptOperationId || oc?.operacion_recepcion_pendiente_id || crypto.randomUUID();
      setReceiptOperationId(operationId);
      const result = await b44.functions.invoke("procesarRecepcionCompra", {
        orden_compra_id: oc.id,
        operacion_id: operationId,
        recepciones
      });
      if (!result?.success) throw new Error(result?.error || "No fue posible confirmar la recepción.");

      await b44.functions.invoke("recalcularOrdenado", scopeData());
      await qc.invalidateQueries({ queryKey: ["ordenes_compra"] });
      await qc.invalidateQueries({ queryKey: ["inventario"] });

      const refreshedLines = await base44.entities.LineaOrdenCompra.filter({ orden_compra_id: oc.id });
      const refreshedOrder = (await base44.entities.OrdenCompra.filter({ id: oc.id }))[0];
      setLineas(refreshedLines);
      if (refreshedOrder) setOc(refreshedOrder);
      setReceiving(false);
      setRecQtys({});
      setReceiptOperationId("");
      toast.success(result.duplicate ? "Esta recepción ya había sido procesada." : "Recepción registrada correctamente.");
    } catch (error) {
      toast.error(error?.message || "Error al registrar la recepción.");
    } finally {
      setSaving(false);
    }
  };

  if (!isNew && !oc) return <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-teal-500" /></div>;

  function NotasEditor({ oc, onSaved }) {
    const [nota, setNota] = useState(oc?.notas || "");
    const [guardando, setGuardando] = useState(false);
    const handleGuardar = async () => {
      setGuardando(true);
      await base44.entities.OrdenCompra.update(oc.id, { notas: nota });
      onSaved(nota);
      toast.success("Nota guardada");
      setGuardando(false);
    };
    return (
      <div className="bg-white rounded-2xl border border-slate-100 p-5 space-y-2">
        <Label className="text-xs">Notas</Label>
        <Textarea value={nota} onChange={e => setNota(e.target.value)} className="rounded-xl resize-none mt-1" rows={3} placeholder="Agrega notas a esta orden..." />
        <div className="flex justify-end">
          <Button onClick={handleGuardar} disabled={guardando} size="sm" className="rounded-xl bg-teal-500 hover:bg-teal-600 text-white gap-2">
            {guardando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Guardar nota
          </Button>
        </div>
      </div>
    );
  }

  const estado = isNew ? "BORRADOR" : oc?.estado;
  const canEdit = (userRole === "admin" || userRole === "user") && estado === "BORRADOR";
  const canReceive = !isNew && ["POR_RECIBIR", "RECIBIDA_PARCIAL"].includes(estado) && (userRole === "admin" || userRole === "user");

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-5">
      <NuevoProductoModal open={showNuevoProd} onClose={() => setShowNuevoProd(false)} onCreated={(p) => { refreshInventario(); setSelectedProductoId(p.id); }} />
      <GastoForm
        open={showGastoForm}
        onClose={() => setShowGastoForm(false)}
        ordenCompraId={ocId}
        ordenCompraNumero={oc?.numero}
        onSaved={() => refetchGastosOC()}
      />

      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={onBack}><ArrowLeft className="w-5 h-5" /></Button>
          <div>
            <h2 className="font-bold text-slate-800 text-lg">{isNew ? `Nueva OC · ${nextNumero}` : oc?.numero}</h2>
            <div className="flex items-center gap-2 mt-0.5 flex-wrap">
              {!isNew && <Badge className={`text-xs ${ESTADO_STYLE[estado]}`}>{estado}</Badge>}
              {!isNew && oc?.estado_devolucion && oc.estado_devolucion !== "NINGUNA" && (
                <Badge className={`text-xs ${DEV_STYLE[oc.estado_devolucion]}`}>Dev. {oc.estado_devolucion}</Badge>
              )}
            </div>
          </div>
        </div>
        <div className="flex gap-2 flex-wrap">
          {isNew && <>
            <Button onClick={handleSave} disabled={saving} variant="outline" className="rounded-xl border-slate-300 text-slate-700 gap-2">{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Guardar Borrador</Button>
            <Button onClick={handleSaveAndConfirm} disabled={saving} className="rounded-xl bg-blue-500 text-white gap-2">{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />} Confirmar OC</Button>
          </>}
          {!isNew && estado === "BORRADOR" && (userRole === "admin" || userRole === "user") && <Button onClick={handleConfirmar} className="rounded-xl bg-blue-500 text-white gap-2"><CheckCircle className="w-4 h-4" /> Confirmar OC</Button>}
          {!isNew && ["POR_RECIBIR", "RECIBIDA_PARCIAL", "RECIBIDA_TOTAL"].includes(estado) && (
            <Button onClick={() => setShowGastoForm(true)} variant="outline" className="rounded-xl gap-2 border-orange-200 text-orange-700 hover:bg-orange-50"><Receipt className="w-4 h-4" /> Registrar Gasto</Button>
          )}
          {canReceive && !receiving && <Button onClick={() => setReceiving(true)} className="rounded-xl bg-green-500 text-white gap-2"><PackageOpen className="w-4 h-4" /> Recibir Productos</Button>}
          {receiving && <>
            <Button variant="outline" onClick={() => { setReceiving(false); setRecQtys({}); setRecErrors({}); setReceiptOperationId(""); }} className="rounded-xl">Cancelar</Button>
            <Button onClick={handleRecibir} disabled={saving || Object.values(recErrors).some(Boolean)} className="rounded-xl bg-green-500 text-white gap-2">{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />} Confirmar Recepción</Button>
          </>}
        </div>
      </div>

      {/* Metadata */}
      {isNew ? (
        <div className="bg-white rounded-2xl border border-slate-100 p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div><Label className="text-xs">Fecha *</Label><Input type="date" value={form.fecha} onChange={e => setForm(p => ({ ...p, fecha: e.target.value }))} className="rounded-xl mt-1" /></div>
          <div className="md:col-span-2"><Label className="text-xs">Proveedor</Label>
            <Select value={form.proveedor_id} onValueChange={v => { const p = proveedores.find(x => x.id === v); setForm(f => ({ ...f, proveedor_id: v, proveedor_nombre: p?.nombre || "" })); }}>
              <SelectTrigger className="rounded-xl mt-1"><SelectValue placeholder="Seleccionar proveedor" /></SelectTrigger>
              <SelectContent>{proveedores.filter(p => p.activo !== false).map(p => <SelectItem key={p.id} value={p.id}>{p.nombre}</SelectItem>)}</SelectContent>
            </Select>
          </div>

        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-100 p-5 grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
          <div><p className="text-xs text-slate-400">Fecha OC</p><p className="font-medium">{oc?.fecha}</p></div>
          <div><p className="text-xs text-slate-400">Fecha Recibo</p><p className="font-medium">{oc?.fecha_recibo || "—"}</p></div>
          <div><p className="text-xs text-slate-400">Creado por</p><p className="font-medium">{oc?.creado_por || "—"}</p></div>
          <div><p className="text-xs text-slate-400">Modificado por</p><p className="font-medium">{oc?.modificado_por || "—"}</p></div>
          <div><p className="text-xs text-slate-400">Recibido por</p><p className="font-medium">{oc?.recibido_por || "—"}</p></div>
          <div>
            <p className="text-xs text-slate-400 mb-1">Proveedor</p>
            {canEdit ? (
              <Select value={oc?.proveedor_id || ""} onValueChange={async v => {
                const p = proveedores.find(x => x.id === v);
                await base44.entities.OrdenCompra.update(oc.id, { proveedor_id: v, proveedor_nombre: p?.nombre || "" });
                setOc(prev => ({ ...prev, proveedor_id: v, proveedor_nombre: p?.nombre || "" }));
              }}>
                <SelectTrigger className="rounded-xl h-8 text-sm"><SelectValue placeholder="Seleccionar proveedor" /></SelectTrigger>
                <SelectContent>{proveedores.filter(p => p.activo !== false).map(p => <SelectItem key={p.id} value={p.id}>{p.nombre}</SelectItem>)}</SelectContent>
              </Select>
            ) : (
              <p className="font-medium">{oc?.proveedor_nombre || "—"}</p>
            )}
          </div>
          <div><p className="text-xs text-slate-400">Total</p><p className="font-bold text-teal-700">{fmt(oc?.subtotal)}</p></div>
          <div className="col-span-2">
            <p className="text-xs text-slate-400 mb-1">% Llenado ({pctLlenado}%)</p>
            <div className="w-full bg-slate-100 rounded-full h-2"><div className="bg-teal-500 h-2 rounded-full transition-all" style={{ width: `${pctLlenado}%` }} /></div>
            <p className="text-xs text-slate-400 mt-1">{totalRecibido} de {totalPedido} unidades recibidas</p>
          </div>
          {oc?.notas && <div className="col-span-4"><p className="text-xs text-slate-400">Notas</p><p>{oc.notas}</p></div>}
        </div>
      )}

      {/* Agregar producto */}
      {(isNew || canEdit) && (
        <div className="flex gap-2 flex-wrap">
          <div className="relative flex-1 min-w-48">
            <Input
              value={busquedaProd}
              onChange={e => { setBusquedaProd(e.target.value); setSelectedProductoId(""); setShowDropdown(true); }}
              onFocus={() => setShowDropdown(true)}
              onBlur={() => setTimeout(() => setShowDropdown(false), 150)}
              placeholder="Buscar producto del catálogo..."
              className="rounded-xl"
            />
            {showDropdown && prodsFiltrados.length > 0 && (
              <div className="absolute z-50 top-full mt-1 left-0 right-0 bg-white border border-slate-200 rounded-xl shadow-lg max-h-56 overflow-y-auto">
                {prodsFiltrados.map(p => (
                  <button
                    key={p.id}
                    type="button"
                    onMouseDown={() => seleccionarProducto(p)}
                    className="w-full text-left px-4 py-2 text-sm hover:bg-slate-50 flex items-center justify-between"
                  >
                    <span>{p.nombre}{p.codigo ? <span className="text-slate-400 ml-1">({p.codigo})</span> : ""}</span>
                    {p.stock_actual != null && <span className="text-xs text-slate-400 ml-2">Stock: {p.stock_actual}</span>}
                  </button>
                ))}
              </div>
            )}
            {showDropdown && busquedaProd.trim() && prodsFiltrados.length === 0 && (
              <div className="absolute z-50 top-full mt-1 left-0 right-0 bg-white border border-slate-200 rounded-xl shadow-lg px-4 py-3 text-sm text-slate-400">
                Sin resultados
              </div>
            )}
          </div>
          <Button onClick={agregarLinea} variant="outline" className="rounded-xl gap-1"><Plus className="w-4 h-4" /> Agregar</Button>
          <Button onClick={() => setShowNuevoProd(true)} variant="outline" className="rounded-xl gap-1 text-teal-600 border-teal-200 hover:bg-teal-50"><Package className="w-4 h-4" /> Crear Producto</Button>
        </div>
      )}

      {/* Tabla líneas */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 border-b text-xs text-slate-500 uppercase">
              <th className="text-left px-4 py-3">Producto</th>
              <th className="text-center px-3 py-3">Cant. Pedida</th>
              <th className="text-center px-3 py-3">Costo Unit.</th>
              {!isNew && <th className="text-center px-3 py-3">Recibida</th>}
              {!isNew && <th className="text-center px-3 py-3">Pendiente</th>}
              {receiving && <th className="text-center px-3 py-3">A Recibir</th>}
              <th className="text-right px-4 py-3">Subtotal</th>
              {canEdit && <th className="px-3 py-3 w-10"></th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {lineas.length === 0 && <tr><td colSpan={9} className="text-center text-slate-400 py-10">Agrega productos a la orden</td></tr>}
            {lineas.map((l, idx) => (
              <tr key={l.id || l._tempId} className="hover:bg-slate-50">
                <td className="px-4 py-3"><p className="font-medium text-slate-800">{l.producto_nombre}</p>{l.producto_codigo && <p className="text-xs text-slate-400">{l.producto_codigo}</p>}</td>
                <td className="px-3 py-3 text-center">
                  {canEdit ? <Input type="number" min={1} value={l.cantidad_pedida} onChange={e => updateLinea(idx, "cantidad_pedida", e.target.value)} className="rounded-lg w-20 text-center mx-auto h-8 text-xs" /> : l.cantidad_pedida}
                </td>
                <td className="px-3 py-3 text-center">
                  {canEdit ? <Input type="number" min={0} value={l.costo_unitario} onChange={e => updateLinea(idx, "costo_unitario", e.target.value)} className="rounded-lg w-28 text-center mx-auto h-8 text-xs" /> : fmt(l.costo_unitario)}
                </td>
                {!isNew && <td className="px-3 py-3 text-center text-green-700 font-medium">{l.cantidad_recibida || 0}</td>}
                {!isNew && <td className="px-3 py-3 text-center text-orange-600">{l.cantidad_pendiente ?? l.cantidad_pedida}</td>}
                {receiving && (
                  <td className="px-3 py-3 text-center">
                    <Input
                      type="number" min={0}
                      value={recQtys[l.id] ?? ""}
                      onChange={e => {
                        const pendiente = l.cantidad_pendiente ?? (l.cantidad_pedida - (l.cantidad_recibida || 0));
                        const val = +e.target.value;
                        if (val > pendiente) {
                          setRecErrors(p => ({ ...p, [l.id]: `Máx. ${pendiente}` }));
                          setRecQtys(p => ({ ...p, [l.id]: "" }));
                        } else {
                          setRecErrors(p => ({ ...p, [l.id]: null }));
                          setRecQtys(p => ({ ...p, [l.id]: val }));
                        }
                      }}
                      placeholder="0"
                      className={`rounded-lg w-20 text-center mx-auto h-8 text-xs ${recErrors[l.id] ? "border-red-400" : ""}`}
                    />
                    {recErrors[l.id] && <p className="text-red-500 text-xs mt-0.5 whitespace-nowrap">{recErrors[l.id]}</p>}
                  </td>
                )}
                <td className="px-4 py-3 text-right font-semibold">{fmt(l.subtotal)}</td>
                {canEdit && <td className="px-3 py-3 text-center"><button onClick={() => eliminarLinea(idx)} className="p-1.5 hover:bg-red-50 rounded-lg"><Trash2 className="w-3.5 h-3.5 text-red-400" /></button></td>}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-slate-50 border-t">
              <td colSpan={isNew ? 2 : 4} className="px-4 py-3 text-right font-bold text-slate-700">TOTAL</td>
              <td className="px-4 py-3 text-right font-bold text-teal-700">{fmt(subtotal)}</td>
              {canEdit && <td />}
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Notas */}
      {isNew ? (
        <div className="bg-white rounded-2xl border border-slate-100 p-5">
          <Label className="text-xs">Notas</Label>
          <Textarea value={form.notas} onChange={e => setForm(f => ({ ...f, notas: e.target.value }))} className="rounded-xl resize-none mt-1" rows={3} />
        </div>
      ) : ["POR_RECIBIR", "RECIBIDA_PARCIAL", "RECIBIDA_TOTAL"].includes(estado) && (
        <NotasEditor oc={oc} onSaved={(notas) => setOc(p => ({ ...p, notas }))} />
      )}

      {/* Gastos asociados a la OC */}
      {!isNew && gastosOC.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3 border-b border-slate-100 bg-orange-50">
            <div className="flex items-center gap-2">
              <Receipt className="w-4 h-4 text-orange-600" />
              <span className="font-semibold text-sm text-orange-800">Gastos asociados a esta OC</span>
            </div>
            <span className="text-xs text-orange-700 font-medium">
              Total: {fmt(gastosOC.reduce((s, g) => s + (g.valor || 0), 0))}
            </span>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b text-xs text-slate-500 uppercase">
                <th className="text-left px-4 py-2">N°</th>
                <th className="text-left px-3 py-2">Fecha</th>
                <th className="text-left px-3 py-2">Categoría</th>
                <th className="text-left px-3 py-2">Descripción</th>
                <th className="text-left px-3 py-2">Método Pago</th>
                <th className="text-center px-3 py-2">Estado</th>
                <th className="text-right px-4 py-2">Valor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {gastosOC.map(g => (
                <tr key={g.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2 text-xs text-slate-500">{g.numero || "—"}</td>
                  <td className="px-3 py-2 text-slate-600">{g.fecha}</td>
                  <td className="px-3 py-2"><span className="bg-orange-100 text-orange-700 text-xs px-2 py-0.5 rounded-full">{g.categoria}</span></td>
                  <td className="px-3 py-2 text-slate-600 max-w-xs truncate">{g.descripcion || "—"}</td>
                  <td className="px-3 py-2 text-slate-500 text-xs">{g.metodo_pago || "—"}</td>
                  <td className="px-3 py-2 text-center">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${g.estado === "Pagado" ? "bg-green-100 text-green-700" : g.estado === "Pendiente" ? "bg-yellow-100 text-yellow-700" : "bg-red-100 text-red-700"}`}>{g.estado}</span>
                  </td>
                  <td className="px-4 py-2 text-right font-semibold text-orange-700">{fmt(g.valor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}