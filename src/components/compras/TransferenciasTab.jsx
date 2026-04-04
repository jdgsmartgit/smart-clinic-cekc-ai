import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Plus, ArrowLeft, Trash2, CheckCircle, PackageOpen, Search, ArrowRightLeft, Save, Loader2 } from "lucide-react";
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
  CANCELADA: "bg-red-100 text-red-700",
};

function TransferenciaDetalle({ trfId, isNew, userRole, inventario, nextNumero, onBack }) {
  const qc = useQueryClient();
  const [trf, setTrf] = useState(null);
  const [lineas, setLineas] = useState([]);
  const [form, setForm] = useState({ fecha: new Date().toISOString().split("T")[0], sede_origen: "", sede_destino: "", notas: "" });
  const [receiving, setReceiving] = useState(false);
  const [recQtys, setRecQtys] = useState({});
  const [saving, setSaving] = useState(false);
  const [selectedProductoId, setSelectedProductoId] = useState("");

  useEffect(() => {
    if (trfId) {
      base44.entities.Transferencia.filter({ id: trfId }).then(r => { if (r[0]) { setTrf(r[0]); setForm(r[0]); } });
      base44.entities.LineaTransferencia.filter({ transferencia_id: trfId }).then(setLineas);
    }
  }, [trfId]);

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
    if (!form.sede_origen || !form.sede_destino) return toast.error("Sede origen y destino requeridas");
    if (lineas.length === 0) return toast.error("Agrega al menos un producto");
    setSaving(true);
    const nueva = await base44.entities.Transferencia.create({ ...form, numero: nextNumero, estado: "BORRADOR" });
    for (const l of lineas) await base44.entities.LineaTransferencia.create({ transferencia_id: nueva.id, producto_id: l.producto_id, producto_nombre: l.producto_nombre, producto_codigo: l.producto_codigo, cantidad_enviada: l.cantidad_enviada, cantidad_recibida: 0, cantidad_pendiente: l.cantidad_enviada });
    qc.invalidateQueries({ queryKey: ["transferencias"] });
    toast.success("Transferencia creada");
    setSaving(false);
    onBack();
  };

  const handleConfirmar = async () => {
    // Descontar stock en sede origen
    for (const l of lineas) {
      const prod = inventario.find(p => p.id === l.producto_id);
      if (prod) await base44.entities.Inventario.update(prod.id, { stock_actual: Math.max(0, (prod.stock_actual || 0) - l.cantidad_enviada) });
    }
    await base44.entities.Transferencia.update(trf.id, { estado: "POR_RECIBIR" });
    qc.invalidateQueries({ queryKey: ["transferencias", "inventario"] });
    toast.success("Transferencia confirmada. Stock descontado de sede origen.");
    setTrf(p => ({ ...p, estado: "POR_RECIBIR" }));
  };

  const handleRecibir = async () => {
    setSaving(true);
    const updated = [];
    for (const l of lineas) {
      const recibida = +(recQtys[l.id] ?? 0);
      const totalRecibida = (l.cantidad_recibida || 0) + recibida;
      const pendiente = l.cantidad_enviada - totalRecibida;
      await base44.entities.LineaTransferencia.update(l.id, { cantidad_recibida: totalRecibida, cantidad_pendiente: Math.max(0, pendiente) });
      if (recibida > 0) {
        const prod = inventario.find(p => p.id === l.producto_id);
        if (prod) await base44.entities.Inventario.update(prod.id, { stock_actual: (prod.stock_actual || 0) + recibida });
      }
      updated.push({ ...l, cantidad_recibida: totalRecibida, cantidad_pendiente: Math.max(0, pendiente) });
    }
    const total = updated.filter(l => l.cantidad_recibida >= l.cantidad_enviada).length;
    const nuevoEstado = total === updated.length ? "RECIBIDA_TOTAL" : "RECIBIDA_PARCIAL";
    await base44.entities.Transferencia.update(trf.id, { estado: nuevoEstado });
    qc.invalidateQueries({ queryKey: ["transferencias", "inventario"] });
    toast.success(`Recepción registrada. Estado: ${nuevoEstado}`);
    setTrf(p => ({ ...p, estado: nuevoEstado }));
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

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={onBack}><ArrowLeft className="w-5 h-5" /></Button>
          <div>
            <h2 className="font-bold text-slate-800 text-lg">{isNew ? `Nueva Transferencia · ${nextNumero}` : trf?.numero}</h2>
            {!isNew && <Badge className={`text-xs mt-0.5 ${ESTADO_STYLE[estado]}`}>{estado}</Badge>}
          </div>
        </div>
        <div className="flex gap-2">
          {isNew && <Button onClick={handleSave} disabled={saving} className="rounded-xl bg-teal-500 text-white gap-2">{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Crear</Button>}
          {!isNew && estado === "BORRADOR" && userRole === "admin" && <Button onClick={handleConfirmar} className="rounded-xl bg-blue-500 text-white gap-2"><CheckCircle className="w-4 h-4" /> Confirmar</Button>}
          {!isNew && estado === "BORRADOR" && userRole === "admin" && <Button variant="outline" onClick={handleCancelar} className="rounded-xl text-red-600 border-red-200">Cancelar</Button>}
          {!isNew && estado === "POR_RECIBIR" && (userRole === "admin" || userRole === "user") && !receiving && <Button onClick={() => setReceiving(true)} className="rounded-xl bg-green-500 text-white gap-2"><PackageOpen className="w-4 h-4" /> Recibir</Button>}
          {receiving && <>
            <Button variant="outline" onClick={() => { setReceiving(false); setRecQtys({}); }} className="rounded-xl">Cancelar</Button>
            <Button onClick={handleRecibir} disabled={saving} className="rounded-xl bg-green-500 text-white">{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Confirmar Recepción"}</Button>
          </>}
        </div>
      </div>

      {isNew && (
        <div className="bg-white rounded-2xl border border-slate-100 p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div><Label className="text-xs">Fecha *</Label><Input type="date" value={form.fecha} onChange={e => setForm(f => ({ ...f, fecha: e.target.value }))} className="rounded-xl" /></div>
          <div><Label className="text-xs">Sede Origen *</Label><Input value={form.sede_origen} onChange={e => setForm(f => ({ ...f, sede_origen: e.target.value }))} placeholder="Ej: Sede Norte" className="rounded-xl" /></div>
          <div><Label className="text-xs">Sede Destino *</Label><Input value={form.sede_destino} onChange={e => setForm(f => ({ ...f, sede_destino: e.target.value }))} placeholder="Ej: Sede Sur" className="rounded-xl" /></div>
          <div className="md:col-span-3"><Label className="text-xs">Notas</Label><Textarea value={form.notas} onChange={e => setForm(f => ({ ...f, notas: e.target.value }))} className="rounded-xl resize-none" rows={2} /></div>
        </div>
      )}

      {!isNew && (
        <div className="bg-white rounded-2xl border border-slate-100 p-5 grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
          <div><p className="text-xs text-slate-400">Fecha</p><p className="font-medium">{trf?.fecha}</p></div>
          <div><p className="text-xs text-slate-400">Origen → Destino</p><p className="font-medium">{trf?.sede_origen} → {trf?.sede_destino}</p></div>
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
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 border-b text-xs text-slate-500 uppercase">
              <th className="text-left px-4 py-3">Producto</th>
              <th className="text-center px-3 py-3">Enviada</th>
              {!isNew && <th className="text-center px-3 py-3">Recibida</th>}
              {!isNew && <th className="text-center px-3 py-3">Pendiente</th>}
              {receiving && <th className="text-center px-3 py-3">A Recibir</th>}
              {canEdit && <th className="px-3 py-3"></th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {lineas.length === 0 && <tr><td colSpan={7} className="text-center text-slate-400 py-10">Sin productos</td></tr>}
            {lineas.map((l, idx) => (
              <tr key={l.id || l._tempId} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-medium">{l.producto_nombre}</td>
                <td className="px-3 py-3 text-center">
                  {canEdit
                    ? <Input type="number" min={1} value={l.cantidad_enviada} onChange={e => updateLinea(idx, e.target.value)} className="rounded-lg w-20 text-center mx-auto h-8 text-xs" />
                    : l.cantidad_enviada}
                </td>
                {!isNew && <td className="px-3 py-3 text-center text-green-700">{l.cantidad_recibida || 0}</td>}
                {!isNew && <td className="px-3 py-3 text-center text-orange-600">{l.cantidad_pendiente ?? l.cantidad_enviada}</td>}
                {receiving && <td className="px-3 py-3 text-center"><Input type="number" min={0} max={l.cantidad_pendiente} value={recQtys[l.id] ?? ""} onChange={e => setRecQtys(p => ({ ...p, [l.id]: e.target.value }))} placeholder="0" className="rounded-lg w-20 text-center mx-auto h-8 text-xs" /></td>}
                {canEdit && <td className="px-3 py-3 text-center"><button onClick={() => eliminarLinea(idx)} className="p-1.5 hover:bg-red-50 rounded-lg"><Trash2 className="w-3.5 h-3.5 text-red-400" /></button></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function TransferenciasTab({ userRole }) {
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [showCreate, setShowCreate] = useState(false);

  const { data: transferencias = [] } = useQuery({ queryKey: ["transferencias"], queryFn: () => base44.entities.Transferencia.list("-created_date") });
  const { data: inventario = [] } = useQuery({ queryKey: ["inventario"], queryFn: () => base44.entities.Inventario.list() });

  const nextNumero = `TRF-${String((transferencias.length || 0) + 1).padStart(5, "0")}`;
  const filtered = transferencias.filter(t => (t.numero || "").toLowerCase().includes(search.toLowerCase()) || (t.sede_origen || "").toLowerCase().includes(search.toLowerCase()) || (t.sede_destino || "").toLowerCase().includes(search.toLowerCase()));

  if (showCreate || selectedId) {
    return <TransferenciaDetalle trfId={selectedId} isNew={showCreate} userRole={userRole} inventario={inventario} nextNumero={nextNumero} onBack={() => { setSelectedId(null); setShowCreate(false); }} />;
  }

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-4">
      <div className="flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar transferencia..." className="pl-9 rounded-xl" />
        </div>
        {(userRole === "admin" || userRole === "user") && (
          <Button onClick={() => setShowCreate(true)} className="rounded-xl bg-teal-500 hover:bg-teal-600 text-white gap-2">
            <Plus className="w-4 h-4" /> Nueva Transferencia
          </Button>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm divide-y divide-slate-50">
        {filtered.length === 0 && <p className="text-center text-slate-400 py-12">No hay transferencias registradas</p>}
        {filtered.map(t => (
          <div key={t.id} className="flex items-center justify-between px-5 py-4 hover:bg-slate-50 cursor-pointer" onClick={() => setSelectedId(t.id)}>
            <div className="flex items-center gap-4">
              <ArrowRightLeft className="w-8 h-8 text-blue-500 bg-blue-50 rounded-xl p-1.5 shrink-0" />
              <div>
                <p className="font-semibold text-slate-800">{t.numero}</p>
                <p className="text-xs text-slate-500">{t.sede_origen} → {t.sede_destino} · {t.fecha}</p>
              </div>
            </div>
            <Badge className={`text-xs ${ESTADO_STYLE[t.estado]}`}>{t.estado}</Badge>
          </div>
        ))}
      </div>
    </div>
  );
}