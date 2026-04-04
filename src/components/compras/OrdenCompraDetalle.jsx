import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { ArrowLeft, Plus, Trash2, CheckCircle, PackageOpen, Save, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

const fmt = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0 }).format(n || 0);

const ESTADO_STYLE = {
  BORRADOR: "bg-slate-100 text-slate-600",
  POR_RECIBIR: "bg-blue-100 text-blue-700",
  RECIBIDA_PARCIAL: "bg-yellow-100 text-yellow-700",
  RECIBIDA_TOTAL: "bg-green-100 text-green-700",
  DEVOLUCION: "bg-red-100 text-red-700",
};

export default function OrdenCompraDetalle({ ocId, isNew, userRole, proveedores, inventario, nextNumero, onBack }) {
  const qc = useQueryClient();
  const [oc, setOc] = useState(null);
  const [lineas, setLineas] = useState([]);
  const [form, setForm] = useState({ fecha: new Date().toISOString().split("T")[0], proveedor_id: "", proveedor_nombre: "", notas: "" });
  const [receiving, setReceiving] = useState(false);
  const [recQtys, setRecQtys] = useState({});
  const [saving, setSaving] = useState(false);
  const [selectedProductoId, setSelectedProductoId] = useState("");

  const { data: gastosCount = [] } = useQuery({ queryKey: ["gastos_count"], queryFn: () => base44.entities.Gasto.list() });

  useEffect(() => {
    if (ocId) {
      base44.entities.OrdenCompra.filter({ id: ocId }).then(r => { if (r[0]) { setOc(r[0]); setForm(r[0]); } });
      base44.entities.LineaOrdenCompra.filter({ orden_compra_id: ocId }).then(setLineas);
    }
  }, [ocId]);

  const subtotal = lineas.reduce((s, l) => s + (l.subtotal || 0), 0);

  const agregarLinea = () => {
    if (!selectedProductoId) return;
    const prod = inventario.find(p => p.id === selectedProductoId);
    if (!prod) return;
    if (lineas.find(l => l.producto_id === selectedProductoId)) return toast.error("Producto ya agregado");
    const nueva = { producto_id: prod.id, producto_nombre: prod.nombre, producto_codigo: prod.codigo || "", cantidad_pedida: 1, cantidad_recibida: 0, cantidad_pendiente: 1, costo_unitario: prod.precio_compra || 0, subtotal: prod.precio_compra || 0, _temp: true, _tempId: Date.now() };
    setLineas(p => [...p, nueva]);
    setSelectedProductoId("");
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
    setSaving(true);
    const prov = proveedores.find(p => p.id === form.proveedor_id);
    const ocData = { numero: nextNumero, fecha: form.fecha, proveedor_id: form.proveedor_id, proveedor_nombre: prov?.nombre || form.proveedor_nombre || "", notas: form.notas, subtotal, estado: "BORRADOR" };
    const nuevaOC = await base44.entities.OrdenCompra.create(ocData);
    for (const l of lineas) {
      await base44.entities.LineaOrdenCompra.create({ orden_compra_id: nuevaOC.id, producto_id: l.producto_id, producto_nombre: l.producto_nombre, producto_codigo: l.producto_codigo, cantidad_pedida: l.cantidad_pedida, cantidad_recibida: 0, cantidad_pendiente: l.cantidad_pedida, costo_unitario: l.costo_unitario, subtotal: l.subtotal });
    }
    qc.invalidateQueries({ queryKey: ["ordenes_compra", "oc_count"] });
    toast.success("OC creada");
    setSaving(false);
    onBack();
  };

  const handleConfirmar = async () => {
    await base44.entities.OrdenCompra.update(oc.id, { estado: "POR_RECIBIR", subtotal });
    qc.invalidateQueries({ queryKey: ["ordenes_compra"] });
    toast.success("OC confirmada");
    setOc(p => ({ ...p, estado: "POR_RECIBIR" }));
  };

  const handleRecibir = async () => {
    setSaving(true);
    const updatedLineas = [];
    for (const l of lineas) {
      const recibida = +(recQtys[l.id] ?? 0);
      const totalRecibida = (l.cantidad_recibida || 0) + recibida;
      const pendiente = l.cantidad_pedida - totalRecibida;
      await base44.entities.LineaOrdenCompra.update(l.id, { cantidad_recibida: totalRecibida, cantidad_pendiente: Math.max(0, pendiente) });

      // Actualizar inventario
      if (recibida > 0) {
        const prod = inventario.find(p => p.id === l.producto_id);
        if (prod) {
          const stockActual = prod.stock_actual || 0;
          const costoActual = prod.precio_compra || 0;
          const nuevoStock = stockActual + recibida;
          const costoProm = (stockActual * costoActual + recibida * l.costo_unitario) / nuevoStock;
          await base44.entities.Inventario.update(prod.id, { stock_actual: nuevoStock, precio_compra: Math.round(costoProm) });
        }
      }
      updatedLineas.push({ ...l, cantidad_recibida: totalRecibida, cantidad_pendiente: Math.max(0, pendiente) });
    }

    const totalRecibidas = updatedLineas.filter(l => l.cantidad_recibida >= l.cantidad_pedida).length;
    const nuevoEstado = totalRecibidas === updatedLineas.length ? "RECIBIDA_TOTAL" : "RECIBIDA_PARCIAL";
    await base44.entities.OrdenCompra.update(oc.id, { estado: nuevoEstado });

    // Crear gasto automático
    const numGasto = `GAS-${String((gastosCount.length || 0) + 1).padStart(5, "0")}`;
    await base44.entities.Gasto.create({
      numero: numGasto, fecha: new Date().toISOString().split("T")[0],
      categoria: "Compras", proveedor_id: oc.proveedor_id, proveedor_nombre: oc.proveedor_nombre,
      descripcion: `Recepción ${oc.numero}`, valor: subtotal,
      metodo_pago: "Transferencia", estado: "Pagado", origen: "Compra", compra_id: oc.id,
    });

    qc.invalidateQueries({ queryKey: ["ordenes_compra", "gastos", "gastos_count", "inventario"] });
    toast.success(`Productos recibidos. Estado: ${nuevoEstado}`);
    setOc(p => ({ ...p, estado: nuevoEstado }));
    setLineas(updatedLineas);
    setReceiving(false);
    setRecQtys({});
    setSaving(false);
  };

  if (!isNew && !oc) return <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-teal-500" /></div>;

  const estado = isNew ? "BORRADOR" : oc?.estado;
  const canEdit = (userRole === "admin") && estado === "BORRADOR";

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={onBack}><ArrowLeft className="w-5 h-5" /></Button>
          <div>
            <h2 className="font-bold text-slate-800 text-lg">{isNew ? `Nueva OC · ${nextNumero}` : oc?.numero}</h2>
            {!isNew && <Badge className={`text-xs mt-0.5 ${ESTADO_STYLE[estado]}`}>{estado}</Badge>}
          </div>
        </div>
        <div className="flex gap-2">
          {isNew && (
            <Button onClick={handleSave} disabled={saving} className="rounded-xl bg-teal-500 text-white gap-2">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Crear OC
            </Button>
          )}
          {!isNew && estado === "BORRADOR" && userRole === "admin" && (
            <Button onClick={handleConfirmar} className="rounded-xl bg-blue-500 text-white gap-2">
              <CheckCircle className="w-4 h-4" /> Confirmar OC
            </Button>
          )}
          {!isNew && estado === "POR_RECIBIR" && (userRole === "admin" || userRole === "user") && !receiving && (
            <Button onClick={() => setReceiving(true)} className="rounded-xl bg-green-500 text-white gap-2">
              <PackageOpen className="w-4 h-4" /> Recibir Productos
            </Button>
          )}
          {receiving && (
            <>
              <Button variant="outline" onClick={() => { setReceiving(false); setRecQtys({}); }} className="rounded-xl">Cancelar</Button>
              <Button onClick={handleRecibir} disabled={saving} className="rounded-xl bg-green-500 text-white gap-2">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />} Confirmar Recepción
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Form fields (only for new) */}
      {isNew && (
        <div className="bg-white rounded-2xl border border-slate-100 p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <Label className="text-xs">Fecha *</Label>
            <Input type="date" value={form.fecha} onChange={e => setForm(p => ({ ...p, fecha: e.target.value }))} className="rounded-xl" />
          </div>
          <div className="md:col-span-2">
            <Label className="text-xs">Proveedor</Label>
            <Select value={form.proveedor_id} onValueChange={v => { const p = proveedores.find(x => x.id === v); setForm(f => ({ ...f, proveedor_id: v, proveedor_nombre: p?.nombre || "" })); }}>
              <SelectTrigger className="rounded-xl"><SelectValue placeholder="Seleccionar proveedor" /></SelectTrigger>
              <SelectContent>
                <SelectItem value={null}>Sin proveedor</SelectItem>
                {proveedores.filter(p => p.activo !== false).map(p => <SelectItem key={p.id} value={p.id}>{p.nombre}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="md:col-span-3">
            <Label className="text-xs">Notas</Label>
            <Textarea value={form.notas} onChange={e => setForm(f => ({ ...f, notas: e.target.value }))} className="rounded-xl resize-none" rows={2} />
          </div>
        </div>
      )}

      {/* OC info for view mode */}
      {!isNew && (
        <div className="bg-white rounded-2xl border border-slate-100 p-5 grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
          <div><p className="text-xs text-slate-400">Fecha</p><p className="font-medium">{oc?.fecha}</p></div>
          <div><p className="text-xs text-slate-400">Proveedor</p><p className="font-medium">{oc?.proveedor_nombre || "—"}</p></div>
          <div><p className="text-xs text-slate-400">Total</p><p className="font-bold text-teal-700">{fmt(oc?.subtotal)}</p></div>
          {oc?.notas && <div className="col-span-2 md:col-span-4"><p className="text-xs text-slate-400">Notas</p><p>{oc.notas}</p></div>}
        </div>
      )}

      {/* Agregar producto (solo BORRADOR + admin) */}
      {(isNew || (estado === "BORRADOR" && userRole === "admin")) && (
        <div className="flex gap-2">
          <Select value={selectedProductoId} onValueChange={setSelectedProductoId}>
            <SelectTrigger className="rounded-xl flex-1"><SelectValue placeholder="Agregar producto del catálogo..." /></SelectTrigger>
            <SelectContent>
              {inventario.map(p => <SelectItem key={p.id} value={p.id}>{p.nombre}{p.codigo ? ` (${p.codigo})` : ""}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button onClick={agregarLinea} variant="outline" className="rounded-xl gap-1"><Plus className="w-4 h-4" /> Agregar</Button>
        </div>
      )}

      {/* Líneas */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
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
              {(isNew || estado === "BORRADOR") && userRole === "admin" && <th className="px-3 py-3"></th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {lineas.length === 0 && <tr><td colSpan={8} className="text-center text-slate-400 py-10">Agrega productos a la orden</td></tr>}
            {lineas.map((l, idx) => (
              <tr key={l.id || l._tempId} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <p className="font-medium text-slate-800">{l.producto_nombre}</p>
                  {l.producto_codigo && <p className="text-xs text-slate-400">{l.producto_codigo}</p>}
                </td>
                <td className="px-3 py-3 text-center">
                  {(isNew || estado === "BORRADOR") && userRole === "admin"
                    ? <Input type="number" min={1} value={l.cantidad_pedida} onChange={e => updateLinea(idx, "cantidad_pedida", e.target.value)} className="rounded-lg w-20 text-center mx-auto h-8 text-xs" />
                    : l.cantidad_pedida}
                </td>
                <td className="px-3 py-3 text-center">
                  {(isNew || estado === "BORRADOR") && userRole === "admin"
                    ? <Input type="number" min={0} value={l.costo_unitario} onChange={e => updateLinea(idx, "costo_unitario", e.target.value)} className="rounded-lg w-28 text-center mx-auto h-8 text-xs" />
                    : fmt(l.costo_unitario)}
                </td>
                {!isNew && <td className="px-3 py-3 text-center text-green-700 font-medium">{l.cantidad_recibida || 0}</td>}
                {!isNew && <td className="px-3 py-3 text-center text-orange-600">{l.cantidad_pendiente ?? l.cantidad_pedida}</td>}
                {receiving && (
                  <td className="px-3 py-3 text-center">
                    <Input type="number" min={0} max={l.cantidad_pendiente} value={recQtys[l.id] ?? ""} onChange={e => setRecQtys(p => ({ ...p, [l.id]: e.target.value }))} placeholder="0" className="rounded-lg w-20 text-center mx-auto h-8 text-xs" />
                  </td>
                )}
                <td className="px-4 py-3 text-right font-semibold">{fmt(l.subtotal)}</td>
                {(isNew || estado === "BORRADOR") && userRole === "admin" && (
                  <td className="px-3 py-3 text-center">
                    <button onClick={() => eliminarLinea(idx)} className="p-1.5 hover:bg-red-50 rounded-lg"><Trash2 className="w-3.5 h-3.5 text-red-400" /></button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-slate-50 border-t">
              <td colSpan={isNew ? 2 : 4} className="px-4 py-3 text-right font-bold text-slate-700">TOTAL</td>
              <td className="px-4 py-3 text-right font-bold text-teal-700">{fmt(subtotal)}</td>
              {(isNew || estado === "BORRADOR") && userRole === "admin" && <td />}
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}