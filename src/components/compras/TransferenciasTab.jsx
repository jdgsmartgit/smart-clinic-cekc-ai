import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTenant } from "@/lib/TenantContext";
import { base44 } from "@/api/base44Client";
import { Plus, ArrowLeft, Trash2, CheckCircle, PackageOpen, Search, ArrowRightLeft, Save, Loader2, ChevronRight, Package } from "lucide-react";
import ExportButton from "./ExportButton";
import ColumnCustomizer from "./ColumnCustomizer";
import { base44 as b44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import NuevoProductoModal from "./NuevoProductoModal";

const ESTADO_STYLE = {
  BORRADOR: "bg-slate-100 text-slate-600",
  POR_RECIBIR: "bg-blue-100 text-blue-700",
  RECIBIDA_PARCIAL: "bg-yellow-100 text-yellow-700",
  RECIBIDA_TOTAL: "bg-green-100 text-green-700",
  CANCELADA: "bg-red-100 text-red-700",
};

function TransferenciaDetalle({ trfId, isNew, userRole, inventario: inventarioProp, nextNumero, onBack }) {
  const qc = useQueryClient();
  const { scopeData, empresa, sede, usuarioTenant } = useTenant();
  const { data: sedes = [] } = useQuery({ queryKey: ["sedes_transferencia", empresa?.id], queryFn: () => empresa?.id ? base44.entities.Sede.filter({ empresa_id: empresa.id }, "nombre", 200) : [], enabled: !!empresa?.id });
  const [trf, setTrf] = useState(null);
  const [lineas, setLineas] = useState([]);
  const [form, setForm] = useState({ fecha: new Date().toISOString().split("T")[0], sede_origen: "", sede_destino: "", sede_origen_id: "", sede_destino_id: "", notas: "" });
  const [receiving, setReceiving] = useState(false);
  const [recQtys, setRecQtys] = useState({});
  const [sendOperationId, setSendOperationId] = useState("");
  const [receiveOperationId, setReceiveOperationId] = useState("");
  const [recErrors, setRecErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [selectedProductoId, setSelectedProductoId] = useState("");
  const [showNuevoProd, setShowNuevoProd] = useState(false);
  const [inventario, setInventario] = useState(inventarioProp || []);
  const [user, setUser] = useState(null);

  useEffect(() => { base44.auth.me().then(setUser).catch(() => {}); }, []);
  useEffect(() => { setInventario(inventarioProp || []); }, [inventarioProp]);
  useEffect(() => {
    if (isNew && sedes.length && !form.sede_origen_id) {
      const currentId = sede?.id || usuarioTenant?.sede_id || "";
      const current = sedes.find(s => s.id === currentId);
      if (current) setForm(p => ({ ...p, sede_origen_id: current.id, sede_origen: current.nombre }));
    }
  }, [isNew, sedes, sede?.id, usuarioTenant?.sede_id, form.sede_origen_id]);

  useEffect(() => {
    if (trfId) {
      base44.entities.Transferencia.filter({ id: trfId }).then(r => { if (r[0]) { setTrf(r[0]); setForm(r[0]); } });
      base44.entities.LineaTransferencia.filter({ transferencia_id: trfId }).then(setLineas);
    }
  }, [trfId]);

  const refreshInventario = () => base44.entities.Inventario.list().then(setInventario);
  const inventarioOrigen = inventario.filter(p => p.sede_id === form.sede_origen_id);

  const totalEnviado = lineas.reduce((s, l) => s + (l.cantidad_enviada || 0), 0);
  const totalRecibido = lineas.reduce((s, l) => s + (l.cantidad_recibida || 0), 0);
  const pctLlenado = totalEnviado > 0 ? Math.round((totalRecibido / totalEnviado) * 100) : 0;

  const agregarLinea = () => {
    if (!selectedProductoId) return;
    const prod = inventario.find(p => p.id === selectedProductoId);
    if (!prod) return;
    if (lineas.find(l => l.producto_id === selectedProductoId)) return toast.error("Producto ya agregado");
    setLineas(p => [...p, { producto_id: prod.id, producto_nombre: prod.nombre, producto_codigo: prod.codigo || "", cantidad_enviada: 1, cantidad_recibida: 0, cantidad_pendiente: 1, _tempId: Date.now() }]);
    setSelectedProductoId("");
  };

  const updateLinea = (idx, val) => setLineas(p => p.map((l, i) => i !== idx ? l : { ...l, cantidad_enviada: +val, cantidad_pendiente: +val }));
  const eliminarLinea = (idx) => setLineas(p => p.filter((_, i) => i !== idx));

  const handleSave = async () => {
    if (!form.sede_origen_id || !form.sede_destino_id) return toast.error("Sede origen y destino requeridas");
    if (form.sede_origen_id === form.sede_destino_id) return toast.error("Las sedes deben ser diferentes");
    if (lineas.length === 0) return toast.error("Agrega al menos un producto");
    setSaving(true);
    const creado_por = user?.full_name || user?.email || "";
    const origin = sedes.find(s => s.id === form.sede_origen_id);
    const destination = sedes.find(s => s.id === form.sede_destino_id);
    if (!origin || !destination) { setSaving(false); return toast.error("No fue posible validar las sedes seleccionadas"); }
    const scope = scopeData();
    const nueva = await base44.entities.Transferencia.create({ ...form, sede_origen: origin.nombre, sede_destino: destination.nombre, numero: nextNumero, estado: "BORRADOR", creado_por, ...scope });
    for (const l of lineas) await base44.entities.LineaTransferencia.create({ transferencia_id: nueva.id, producto_id: l.producto_id, producto_nombre: l.producto_nombre, producto_codigo: l.producto_codigo, cantidad_enviada: l.cantidad_enviada, cantidad_recibida: 0, cantidad_pendiente: l.cantidad_enviada, tenant_id: scope.tenant_id, empresa_id: scope.empresa_id, sede_id: origin.id });
    await b44.functions.invoke("recalcularOrdenado", {});
    qc.invalidateQueries({ queryKey: ["transferencias", "inventario"] });
    toast.success("Transferencia creada");
    setSaving(false);
    onBack();
  };

  const handleConfirmar = async () => {
    const mod = user?.full_name || user?.email || "";
    for (const l of lineas) {
      const freshList = await base44.entities.Inventario.filter({ id: l.producto_id });
      const prod = freshList[0];
      if (prod) {
        const nuevoStock = Math.max(0, (prod.stock_actual || 0) - l.cantidad_enviada);
        await base44.entities.Inventario.update(prod.id, { stock_actual: nuevoStock });
        await base44.entities.TransaccionInventario.create({
          fecha: new Date().toISOString(),
          tipo_movimiento: "Transferencia Envío",
          tipo: "Salida",
          documento: trf?.numero || "",
          documento_id: trf?.id || "",
          inventario_id: prod.id,
          producto_codigo: prod.codigo || "",
          producto_nombre: prod.nombre || "",
          cantidad: l.cantidad_enviada,
          nuevo_stock: nuevoStock,
          precio_unitario: prod.precio_compra || 0,
          precio_total: l.cantidad_enviada * (prod.precio_compra || 0),
          creado_por: mod,
        });
      }
    }
    await base44.entities.Transferencia.update(trf.id, { estado: "POR_RECIBIR", modificado_por: mod });
    await b44.functions.invoke("recalcularOrdenado", {});
    qc.invalidateQueries({ queryKey: ["transferencias", "inventario"] });
    toast.success("Transferencia confirmada. Stock descontado de sede origen.");
    setTrf(p => ({ ...p, estado: "POR_RECIBIR", modificado_por: mod }));
  };

  const handleRecibir = async () => {
    for (const l of lineas) {
      const pendiente = l.cantidad_pendiente ?? (l.cantidad_enviada - (l.cantidad_recibida || 0));
      const aRecibir = +(recQtys[l.id] ?? 0);
      if (aRecibir > pendiente) return toast.error(`${l.producto_nombre}: no puede recibir más de ${pendiente}`);
    }
    setSaving(true);
    const mod = user?.full_name || user?.email || "";
    const updated = [];
    for (const l of lineas) {
      const recibida = +(recQtys[l.id] ?? 0);
      const totalRecibida = (l.cantidad_recibida || 0) + recibida;
      const pendiente = l.cantidad_enviada - totalRecibida;
      await base44.entities.LineaTransferencia.update(l.id, { cantidad_recibida: totalRecibida, cantidad_pendiente: Math.max(0, pendiente) });
      if (recibida > 0) {
        const freshList = await base44.entities.Inventario.filter({ id: l.producto_id });
        const prod = freshList[0];
        if (prod) {
          const nuevoStock = (prod.stock_actual || 0) + recibida;
          await base44.entities.Inventario.update(prod.id, { stock_actual: nuevoStock });
          await base44.entities.TransaccionInventario.create({
            fecha: new Date().toISOString(),
            tipo_movimiento: "Transferencia Recibo",
            tipo: "Ingreso",
            documento: trf?.numero || "",
            documento_id: trf?.id || "",
            inventario_id: prod.id,
            producto_codigo: prod.codigo || "",
            producto_nombre: prod.nombre || "",
            cantidad: recibida,
            nuevo_stock: nuevoStock,
            precio_unitario: prod.precio_compra || 0,
            precio_total: recibida * (prod.precio_compra || 0),
            creado_por: mod,
          });
        }
      }
      updated.push({ ...l, cantidad_recibida: totalRecibida, cantidad_pendiente: Math.max(0, pendiente) });
    }
    const allDone = updated.every(l => l.cantidad_recibida >= l.cantidad_enviada);
    const nuevoEstado = allDone ? "RECIBIDA_TOTAL" : "RECIBIDA_PARCIAL";
    const hoy = new Date().toISOString().split("T")[0];
    const recibido_por = user?.full_name || user?.email || "";
    await base44.entities.Transferencia.update(trf.id, { estado: nuevoEstado, fecha_recibo: hoy, modificado_por: mod, recibido_por });
    await b44.functions.invoke("recalcularOrdenado", {});
    setTrf(p => ({ ...p, estado: nuevoEstado, fecha_recibo: hoy, modificado_por: mod, recibido_por }));
    setLineas(updated); setReceiving(false); setRecQtys({});
    setSaving(false);
  };

  const handleCancelar = async () => {
    await base44.entities.Transferencia.update(trf.id, { estado: "CANCELADA" });
    qc.invalidateQueries({ queryKey: ["transferencias"] });
    toast.success("Transferencia cancelada");
    setTrf(p => ({ ...p, estado: "CANCELADA" }));
  };

  if (!isNew && !trf) return <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-teal-500" /></div>;

  const estado = isNew ? "BORRADOR" : trf?.estado;
  const canEdit = estado === "BORRADOR" && (userRole === "admin" || userRole === "user");
  const canReceive = !isNew && ["POR_RECIBIR", "RECIBIDA_PARCIAL"].includes(estado) && (userRole === "admin" || userRole === "user");

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-5">
      <NuevoProductoModal open={showNuevoProd} onClose={() => setShowNuevoProd(false)} onCreated={(p) => { refreshInventario(); setSelectedProductoId(p.id); }} />

      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={onBack}><ArrowLeft className="w-5 h-5" /></Button>
          <div>
            <h2 className="font-bold text-slate-800 text-lg">{isNew ? `Nueva Transferencia · ${nextNumero}` : trf?.numero}</h2>
            {!isNew && <Badge className={`text-xs mt-0.5 ${ESTADO_STYLE[estado]}`}>{estado}</Badge>}
          </div>
        </div>
        <div className="flex gap-2 flex-wrap">
          {isNew && <Button onClick={handleSave} disabled={saving} className="rounded-xl bg-teal-500 text-white gap-2">{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Crear</Button>}
          {!isNew && estado === "BORRADOR" && userRole === "admin" && <Button onClick={handleConfirmar} className="rounded-xl bg-blue-500 text-white gap-2"><CheckCircle className="w-4 h-4" /> Confirmar</Button>}
          {!isNew && estado === "BORRADOR" && userRole === "admin" && <Button variant="outline" onClick={handleCancelar} className="rounded-xl text-red-600 border-red-200">Cancelar</Button>}
          {canReceive && !receiving && <Button onClick={() => setReceiving(true)} className="rounded-xl bg-green-500 text-white gap-2"><PackageOpen className="w-4 h-4" /> Recibir</Button>}
          {receiving && <>
            <Button variant="outline" onClick={() => { setReceiving(false); setRecQtys({}); setRecErrors({}); }} className="rounded-xl">Cancelar</Button>
            <Button onClick={handleRecibir} disabled={saving || Object.values(recErrors).some(Boolean)} className="rounded-xl bg-green-500 text-white">{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Confirmar Recepción"}</Button>
          </>}
        </div>
      </div>

      {isNew ? (
        <div className="bg-white rounded-2xl border border-slate-100 p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div><Label className="text-xs">Fecha *</Label><Input type="date" value={form.fecha} onChange={e => setForm(f => ({ ...f, fecha: e.target.value }))} className="rounded-xl mt-1" /></div>
          <div><Label className="text-xs">Sede Origen *</Label><Input value={form.sede_origen} onChange={e => setForm(f => ({ ...f, sede_origen: e.target.value }))} placeholder="Ej: Sede Norte" className="rounded-xl mt-1" /></div>
          <div><Label className="text-xs">Sede Destino *</Label><Input value={form.sede_destino} onChange={e => setForm(f => ({ ...f, sede_destino: e.target.value }))} placeholder="Ej: Sede Sur" className="rounded-xl mt-1" /></div>
          <div className="md:col-span-3"><Label className="text-xs">Notas</Label><Textarea value={form.notas} onChange={e => setForm(f => ({ ...f, notas: e.target.value }))} className="rounded-xl resize-none mt-1" rows={2} /></div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-100 p-5 grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
          <div><p className="text-xs text-slate-400">Fecha TRF</p><p className="font-medium">{trf?.fecha}</p></div>
          <div><p className="text-xs text-slate-400">Fecha Recibo</p><p className="font-medium">{trf?.fecha_recibo || "—"}</p></div>
          <div><p className="text-xs text-slate-400">Creado por</p><p className="font-medium">{trf?.creado_por || "—"}</p></div>
          <div><p className="text-xs text-slate-400">Modificado por</p><p className="font-medium">{trf?.modificado_por || "—"}</p></div>
          <div><p className="text-xs text-slate-400">Recibido por</p><p className="font-medium">{trf?.recibido_por || "—"}</p></div>
          <div className="col-span-2"><p className="text-xs text-slate-400">Origen → Destino</p><p className="font-medium">{trf?.sede_origen} → {trf?.sede_destino}</p></div>
          <div className="col-span-2">
            <p className="text-xs text-slate-400 mb-1">% Llenado ({pctLlenado}%)</p>
            <div className="w-full bg-slate-100 rounded-full h-2"><div className="bg-blue-500 h-2 rounded-full transition-all" style={{ width: `${pctLlenado}%` }} /></div>
            <p className="text-xs text-slate-400 mt-1">{totalRecibido} de {totalEnviado} unidades recibidas</p>
          </div>
          {trf?.notas && <div className="col-span-4"><p className="text-xs text-slate-400">Notas</p><p>{trf.notas}</p></div>}
        </div>
      )}

      {canEdit && (
        <div className="flex gap-2">
          <Select value={selectedProductoId} onValueChange={setSelectedProductoId}>
            <SelectTrigger className="rounded-xl flex-1"><SelectValue placeholder="Agregar producto..." /></SelectTrigger>
            <SelectContent>{inventario.map(p => <SelectItem key={p.id} value={p.id}>{p.nombre}</SelectItem>)}</SelectContent>
          </Select>
          <Button onClick={agregarLinea} variant="outline" className="rounded-xl gap-1"><Plus className="w-4 h-4" /> Agregar</Button>
          <Button onClick={() => setShowNuevoProd(true)} variant="outline" className="rounded-xl gap-1 text-teal-600 border-teal-200 hover:bg-teal-50"><Package className="w-4 h-4" /> Crear Producto</Button>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 border-b text-xs text-slate-500 uppercase">
              <th className="text-left px-4 py-3">Producto</th>
              <th className="text-center px-3 py-3">Enviada</th>
              {!isNew && <th className="text-center px-3 py-3">Recibida</th>}
              {!isNew && <th className="text-center px-3 py-3">Pendiente</th>}
              {receiving && <th className="text-center px-3 py-3">A Recibir</th>}
              {canEdit && <th className="px-3 py-3 w-10"></th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {lineas.length === 0 && <tr><td colSpan={7} className="text-center text-slate-400 py-10">Sin productos</td></tr>}
            {lineas.map((l, idx) => (
              <tr key={l.id || l._tempId} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-medium">{l.producto_nombre}</td>
                <td className="px-3 py-3 text-center">
                  {canEdit ? <Input type="number" min={1} value={l.cantidad_enviada} onChange={e => updateLinea(idx, e.target.value)} className="rounded-lg w-20 text-center mx-auto h-8 text-xs" /> : l.cantidad_enviada}
                </td>
                {!isNew && <td className="px-3 py-3 text-center text-green-700">{l.cantidad_recibida || 0}</td>}
                {!isNew && <td className="px-3 py-3 text-center text-orange-600">{l.cantidad_pendiente ?? l.cantidad_enviada}</td>}
                {receiving && (
                  <td className="px-3 py-3 text-center">
                    <Input
                      type="number" min={0}
                      value={recQtys[l.id] ?? ""}
                      onChange={e => {
                        const pendiente = l.cantidad_pendiente ?? (l.cantidad_enviada - (l.cantidad_recibida || 0));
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
                {canEdit && <td className="px-3 py-3 text-center"><button onClick={() => eliminarLinea(idx)} className="p-1.5 hover:bg-red-50 rounded-lg"><Trash2 className="w-3.5 h-3.5 text-red-400" /></button></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const DEFAULT_COLS_TRF = [
  { key: "numero", label: "Número", visible: true },
  { key: "ruta", label: "Origen → Destino", visible: true },
  { key: "fecha", label: "Fecha TRF", visible: true },
  { key: "fecha_recibo", label: "Fecha Recibo", visible: true },
  { key: "creado_por", label: "Creado por", visible: true },
  { key: "recibido_por", label: "Recibido por", visible: true },
  { key: "estado", label: "Estado", visible: true },
];

export default function TransferenciasTab({ userRole }) {
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [cols, setCols] = useState(DEFAULT_COLS_TRF);
  const { filtroSede } = useTenant();
  const filtro = filtroSede();

  const { data: transferencias = [] } = useQuery({ queryKey: ["transferencias", filtro], queryFn: () => Object.keys(filtro).length ? base44.entities.Transferencia.filter(filtro, "-created_date") : base44.entities.Transferencia.list("-created_date") });
  const { data: inventario = [] } = useQuery({ queryKey: ["inventario", filtro], queryFn: () => Object.keys(filtro).length ? base44.entities.Inventario.filter(filtro) : base44.entities.Inventario.list() });

  const nextNumero = `TRF-${String((transferencias.length || 0) + 1).padStart(5, "0")}`;
  const filtered = transferencias.filter(t => (t.numero || "").toLowerCase().includes(search.toLowerCase()) || (t.sede_origen || "").toLowerCase().includes(search.toLowerCase()) || (t.sede_destino || "").toLowerCase().includes(search.toLowerCase()));

  if (showCreate || selectedId) {
    return <TransferenciaDetalle trfId={selectedId} isNew={showCreate} userRole={userRole} inventario={inventario} nextNumero={nextNumero} onBack={() => { setSelectedId(null); setShowCreate(false); }} />;
  }

  return (
    <div className="p-4 space-y-3">
      <div className="flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar transferencia..." className="pl-9 rounded-xl" />
        </div>
        <ColumnCustomizer columns={cols} onChange={setCols} />
        <ExportButton
          data={filtered.map(t => ({ ...t, ruta: `${t.sede_origen} → ${t.sede_destino}` }))}
          filename="transferencias"
          headers={cols.filter(c => c.visible).map(c => ({ key: c.key, label: c.label }))}
        />
        {(userRole === "admin" || userRole === "user") && (
          <Button onClick={() => setShowCreate(true)} className="rounded-xl bg-teal-500 hover:bg-teal-600 text-white gap-2">
            <Plus className="w-4 h-4" /> Nueva Transferencia
          </Button>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10">
            <tr className="bg-slate-50 border-b text-xs text-slate-500 uppercase">
              {cols.filter(c => c.visible).map(c => (
                <th key={c.key} className={`px-3 py-3 ${c.key === "numero" ? "text-left" : "text-center"}`}>{c.label}</th>
              ))}
              <th className="px-3 py-3 w-8"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {filtered.length === 0 && <tr><td colSpan={cols.filter(c=>c.visible).length+1} className="text-center text-slate-400 py-12">No hay transferencias registradas</td></tr>}
            {filtered.map(t => (
              <tr key={t.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => setSelectedId(t.id)}>
                {cols.filter(c => c.visible).map(c => {
                  if (c.key === "numero") return (
                    <td key={c.key} className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <ArrowRightLeft className="w-4 h-4 text-blue-500 shrink-0" />
                        <span className="font-semibold text-slate-800 whitespace-nowrap">{t.numero}</span>
                      </div>
                    </td>
                  );
                  if (c.key === "ruta") return <td key={c.key} className="px-3 py-2.5 text-slate-600 whitespace-nowrap">{t.sede_origen} → {t.sede_destino}</td>;
                  if (c.key === "fecha") return <td key={c.key} className="px-3 py-2.5 text-center text-slate-500 text-xs whitespace-nowrap">{t.fecha || "—"}</td>;
                  if (c.key === "fecha_recibo") return <td key={c.key} className="px-3 py-2.5 text-center text-slate-500 text-xs whitespace-nowrap">{t.fecha_recibo || "—"}</td>;
                  if (c.key === "creado_por") return <td key={c.key} className="px-3 py-2.5 text-slate-500 text-xs whitespace-nowrap">{t.creado_por || "—"}</td>;
                  if (c.key === "recibido_por") return <td key={c.key} className="px-3 py-2.5 text-slate-500 text-xs whitespace-nowrap">{t.recibido_por || "—"}</td>;
                  if (c.key === "estado") return <td key={c.key} className="px-3 py-2.5 text-center"><Badge className={`text-xs ${ESTADO_STYLE[t.estado]}`}>{t.estado}</Badge></td>;
                  return null;
                })}
                <td className="px-3 py-2.5 text-center"><ChevronRight className="w-4 h-4 text-slate-300" /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}