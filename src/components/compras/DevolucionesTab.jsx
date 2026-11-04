import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Plus, ArrowLeft, Search, Undo2, Loader2, ChevronRight, Settings2, ChevronUp, ChevronDown } from "lucide-react";
import ExportButton from "./ExportButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { fmtMonto } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";

function NuevaDevolucion({ ordenes, nextNumero, acciones, onBack }) {
  const { config: regionalConfig } = useRegional();
  const fmt = (n) => fmtMonto(n, regionalConfig);
  const qc = useQueryClient();
  const [ocId, setOcId] = useState("");
  const [oc, setOc] = useState(null);
  const [lineasOC, setLineasOC] = useState([]);
  const [loadingLineas, setLoadingLineas] = useState(false);
  const [errorLineas, setErrorLineas] = useState("");
  const [seleccionadas, setSeleccionadas] = useState({});
  const [cantidades, setCantidades] = useState({});
  const [notasLinea, setNotasLinea] = useState({});
  const [notaDoc, setNotaDoc] = useState("");
  const [fechaDevolucion, setFechaDevolucion] = useState("");
  const [devueltoPor, setDevueltoPor] = useState("");
  const [estadoProducto, setEstadoProducto] = useState("");
  const [accionId, setAccionId] = useState("");
  const [costoDevolucion, setCostoDevolucion] = useState("");
  const [costoAsumidoPor, setCostoAsumidoPor] = useState("");
  const [saving, setSaving] = useState(false);
  const [operationId] = useState(() => crypto.randomUUID());

  useEffect(() => {
    let active = true;
    if (!ocId) {
      setOc(null);
      setLineasOC([]);
      setErrorLineas("");
      setLoadingLineas(false);
      setSeleccionadas({});
      setCantidades({});
      setNotasLinea({});
      return () => { active = false; };
    }

    const found = ordenes.find(o => o.id === ocId);
    setOc(found || null);
    setLineasOC([]);
    setErrorLineas("");
    setSeleccionadas({});
    setCantidades({});
    setNotasLinea({});

    if (!found) {
      setErrorLineas("No fue posible identificar la orden seleccionada.");
      return () => { active = false; };
    }

    setLoadingLineas(true);
    base44.functions.invoke("obtenerLineasOrdenCompra", { orden_compra_id: ocId })
      .then(response => {
        if (!active) return;
        const result = response?.data ?? response;
        if (!result?.success) throw new Error(result?.error || "No fue posible cargar los productos de la orden.");
        setLineasOC(Array.isArray(result.lineas) ? result.lineas : []);
      })
      .catch(error => {
        if (!active) return;
        const details = error?.response?.data || error?.data || error?.response?.body || {};
        const message = details?.error || details?.message || error?.message || "Error consultando los productos recibidos.";
        const code = details?.code ? ` [${details.code}]` : "";
        const reason = details?.reason ? ` · Motivo: ${details.reason}` : "";
        const role = details?.membership_role ? ` · Rol: ${details.membership_role}` : "";
        setErrorLineas(`${message}${code}${reason}${role}`);
      })
      .finally(() => {
        if (active) setLoadingLineas(false);
      });

    return () => { active = false; };
  }, [ocId, ordenes]);

  const toggleLinea = (id) => setSeleccionadas(p => ({ ...p, [id]: !p[id] }));
  const inventarioBloqueado = lineasOC.some(l =>
    !l.inventario_diagnostico?.exists ||
    (l.inventario_diagnostico?.missing_scope_fields?.length || 0) > 0 ||
    (l.inventario_diagnostico?.conflicting_scope_fields?.length || 0) > 0
  );

  const completarAmbitoInventario = async (linea) => {
    if (!ocId || !linea?.producto_id) return;
    setLoadingLineas(true);
    try {
      const response = await base44.functions.invoke("obtenerLineasOrdenCompra", {
        orden_compra_id: ocId,
        reparar_producto_id: linea.producto_id
      });
      const result = response?.data ?? response;
      if (!result?.success) throw new Error(result?.error || "No fue posible completar el ámbito del inventario.");
      toast.success(result.message || "Ámbito del inventario verificado.");
      const refreshed = await base44.functions.invoke("obtenerLineasOrdenCompra", { orden_compra_id: ocId });
      const refreshedData = refreshed?.data ?? refreshed;
      if (!refreshedData?.success) throw new Error(refreshedData?.error || "No fue posible verificar nuevamente las líneas.");
      setLineasOC(Array.isArray(refreshedData.lineas) ? refreshedData.lineas : []);
    } catch (error) {
      toast.error(error?.message || "Error al completar el ámbito del inventario.");
    } finally {
      setLoadingLineas(false);
    }
  };

  const handleGuardar = async () => {
    const lineasSel = lineasOC.filter(l => seleccionadas[l.id] && +(cantidades[l.id] || 0) > 0);
    if (!oc) return toast.error("Selecciona una orden de compra");
    if (lineasSel.length === 0) return toast.error("Selecciona al menos un producto con cantidad > 0");
    for (const l of lineasSel) {
      const qty = +(cantidades[l.id] || 0);
      if (!Number.isFinite(qty) || qty <= 0 || qty > (l.cantidad_recibida || 0)) {
        return toast.error(`${l.producto_nombre}: cantidad inválida o superior a lo recibido.`);
      }
    }

    setSaving(true);
    try {
      const accionSel = acciones.find(a => a.id === accionId);
      const response = await base44.functions.invoke("procesarDevolucionesInventario", {
        action: "registrar_devolucion_compra",
        operacion_id: operationId,
        numero: nextNumero,
        orden_compra_id: oc.id,
        fecha_devolucion: fechaDevolucion || new Date().toISOString().slice(0, 10),
        nota_devolucion: notaDoc,
        devuelto_por: devueltoPor,
        estado_producto: estadoProducto || undefined,
        accion_requerida_id: accionId,
        accion_requerida_nombre: accionSel?.accion || "",
        costo_devolucion: costoDevolucion !== "" ? Number(costoDevolucion) : 0,
        costo_asumido_por: costoAsumidoPor || undefined,
        lineas: lineasSel.map(l => ({
          linea_oc_id: l.id,
          cantidad: Number(cantidades[l.id]),
          nota_linea: notasLinea[l.id] || ""
        }))
      });
      const result = response?.data ?? response;
      if (!result?.success) throw new Error(result?.error || "No fue posible registrar la devolución.");
      qc.invalidateQueries({ queryKey: ["devoluciones"] });
      qc.invalidateQueries({ queryKey: ["ordenes_compra"] });
      qc.invalidateQueries({ queryKey: ["inventario"] });
      qc.invalidateQueries({ queryKey: ["transacciones_inventario"] });
      toast.success(result.duplicate ? "La devolución ya estaba registrada." : "Devolución registrada y salida de inventario procesada.");
      onBack();
    } catch (error) {
      toast.error(error?.message || "Error al registrar devolución");
    } finally {
      setSaving(false);
    }
  };

  // Allow devolution from OC that has received quantities (any state except BORRADOR and DEVOLUCION total)
  const ocOptions = ordenes.filter(o => ["RECIBIDA_PARCIAL", "RECIBIDA_TOTAL"].includes(o.estado) && o.estado_devolucion !== "TOTAL");

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-5">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={onBack}><ArrowLeft className="w-5 h-5" /></Button>
        <h2 className="font-bold text-slate-800 text-lg">Nueva Devolución · {nextNumero}</h2>
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 p-5 space-y-4">
        <div>
          <Label className="text-xs">Orden de Compra *</Label>
          <Select value={ocId} onValueChange={setOcId}>
            <SelectTrigger className="rounded-xl mt-1"><SelectValue placeholder="Seleccionar OC..." /></SelectTrigger>
            <SelectContent>
              {ocOptions.map(o => <SelectItem key={o.id} value={o.id}>{o.numero} · {o.proveedor_nombre || "Sin proveedor"} · {fmt(o.subtotal)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {loadingLineas && (
          <div className="rounded-xl border border-slate-100 p-4 text-sm text-slate-500 flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Consultando productos recibidos...
          </div>
        )}
        {errorLineas && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
            {errorLineas}
          </div>
        )}
        {!loadingLineas && !errorLineas && ocId && lineasOC.length === 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            La orden no tiene líneas visibles para devolución. No registres la operación; verifica sus líneas y ámbito de seguridad.
          </div>
        )}
        {lineasOC.length > 0 && (
          <div className="space-y-2">
            <Label className="text-xs">Selecciona los productos a devolver</Label>
            {lineasOC.map(l => (
              <div key={l.id} className={`border rounded-xl p-3 transition-colors ${seleccionadas[l.id] ? "border-red-300 bg-red-50" : "border-slate-100"}`}>
                <div className="flex items-center gap-3 mb-2">
                  <input type="checkbox" checked={!!seleccionadas[l.id]} onChange={() => toggleLinea(l.id)} className="w-4 h-4 accent-red-500 cursor-pointer" disabled={(l.cantidad_recibida || 0) === 0} />
                  <p className="font-medium text-slate-800">{l.producto_nombre}</p>
                  <p className="text-xs text-slate-400 ml-auto">Recibido: {l.cantidad_recibida || 0} · Pendiente: {l.cantidad_pendiente || 0}</p>
                </div>
                {(l.cantidad_recibida || 0) === 0 && <p className="text-xs text-slate-400 pl-7">Sin cantidad recibida, no se puede devolver</p>}
                {l.inventario_diagnostico && !l.inventario_diagnostico.exists && (
                  <p className="text-xs text-red-700 pl-7 mt-1">El producto no existe en Inventario. No se puede completar el ámbito automáticamente.</p>
                )}
                {l.inventario_diagnostico?.conflicting_scope_fields?.length > 0 && (
                  <p className="text-xs text-red-700 pl-7 mt-1">El inventario tiene identificadores de tenant, empresa o sede que contradicen la orden. Requiere revisión.</p>
                )}
                {l.inventario_diagnostico?.exists && l.inventario_diagnostico?.missing_scope_fields?.length > 0 && !l.inventario_diagnostico?.conflicting_scope_fields?.length && (
                  <div className="pl-7 mt-2 flex flex-wrap items-center gap-2">
                    <p className="text-xs text-amber-700">Faltan datos de ámbito: {l.inventario_diagnostico.missing_scope_fields.join(", ")}</p>
                    <Button type="button" size="sm" variant="outline" disabled={loadingLineas || saving} onClick={() => completarAmbitoInventario(l)}>
                      Completar ámbito desde OC
                    </Button>
                  </div>
                )}
                {seleccionadas[l.id] && (
                  <div className="grid grid-cols-2 gap-2 mt-2 pl-7">
                    <div>
                      <Label className="text-xs">Cantidad a devolver (máx. {l.cantidad_recibida || 0})</Label>
                      <Input type="number" min={1} max={l.cantidad_recibida || 0} value={cantidades[l.id] || ""} onChange={e => setCantidades(p => ({ ...p, [l.id]: Math.min(+e.target.value, l.cantidad_recibida || 0) }))} className="rounded-lg h-8 text-xs" />
                    </div>
                    <div>
                      <Label className="text-xs">Nota línea</Label>
                      <Input value={notasLinea[l.id] || ""} onChange={e => setNotasLinea(p => ({ ...p, [l.id]: e.target.value }))} placeholder="Motivo..." className="rounded-lg h-8 text-xs" />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label className="text-xs">Fecha Devolución</Label>
            <Input type="date" value={fechaDevolucion} onChange={e => setFechaDevolucion(e.target.value)} className="mt-1 rounded-xl" />
          </div>
          <div>
            <Label className="text-xs">Devuelto por</Label>
            <Input value={devueltoPor} onChange={e => setDevueltoPor(e.target.value)} className="mt-1 rounded-xl" placeholder="Nombre de quien devuelve" />
          </div>
          <div>
            <Label className="text-xs">Estado del producto</Label>
            <Select value={estadoProducto} onValueChange={setEstadoProducto}>
              <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar..." /></SelectTrigger>
              <SelectContent>
                {["Bueno","Dañado","Vencido","Incompleto","Otro"].map(e => <SelectItem key={e} value={e}>{e}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Acción Requerida</Label>
            <Select value={accionId} onValueChange={setAccionId}>
              <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar..." /></SelectTrigger>
              <SelectContent>
                {acciones.map(a => <SelectItem key={a.id} value={a.id}>{a.accion}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Costo de Devolución</Label>
            <Input type="number" min={0} value={costoDevolucion} onChange={e => setCostoDevolucion(e.target.value)} className="mt-1 rounded-xl" placeholder="0" />
          </div>
          <div>
            <Label className="text-xs">Costo asumido por</Label>
            <Select value={costoAsumidoPor} onValueChange={setCostoAsumidoPor}>
              <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar..." /></SelectTrigger>
              <SelectContent>
                {["Empresa","Proveedor","Cliente","Compartido"].map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div>
          <Label className="text-xs">Nota de Devolución (documento)</Label>
          <Textarea value={notaDoc} onChange={e => setNotaDoc(e.target.value)} placeholder="Motivo general de la devolución..." className="rounded-xl resize-none mt-1" rows={2} />
        </div>

        <div className="flex gap-2 pt-2">
          <Button variant="outline" onClick={onBack} className="flex-1 rounded-xl">Cancelar</Button>
          <Button onClick={handleGuardar} disabled={saving || loadingLineas || !!errorLineas || (!!ocId && lineasOC.length === 0) || inventarioBloqueado} className="flex-1 rounded-xl bg-red-500 hover:bg-red-600 text-white gap-2">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Undo2 className="w-4 h-4" />} Registrar Devolución
          </Button>
        </div>
      </div>
    </div>
  );
}

function DetalleDevolucion({ devId, onBack }) {
  const { config: regionalConfig } = useRegional();
  const fmt = (n) => fmtMonto(n, regionalConfig);
  const [dev, setDev] = useState(null);
  const [lineas, setLineas] = useState([]);

  useEffect(() => {
    base44.entities.Devolucion.filter({ id: devId }).then(r => { if (r[0]) setDev(r[0]); });
    base44.entities.LineaDevolucion.filter({ devolucion_id: devId }).then(setLineas);
  }, [devId]);

  if (!dev) return <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-teal-500" /></div>;

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-5">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={onBack}><ArrowLeft className="w-5 h-5" /></Button>
        <div>
          <h2 className="font-bold text-slate-800 text-lg">{dev.numero}</h2>
          <p className="text-xs text-slate-500">OC: {dev.orden_compra_numero} · {dev.fecha}</p>
        </div>
      </div>

      {/* Metadata */}
      <div className="bg-white rounded-2xl border border-slate-100 p-4 grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
        <div><p className="text-xs text-slate-400">Fecha</p><p className="font-medium">{dev.fecha}</p></div>
        <div><p className="text-xs text-slate-400">Fecha Devolución</p><p className="font-medium">{dev.fecha_devolucion || "—"}</p></div>
        <div><p className="text-xs text-slate-400">Fecha Modificación</p><p className="font-medium">{dev.fecha_modificacion || "—"}</p></div>
        <div><p className="text-xs text-slate-400">OC Relacionada</p><p className="font-medium">{dev.orden_compra_numero}</p></div>
        <div><p className="text-xs text-slate-400">Proveedor</p><p className="font-medium">{dev.proveedor_nombre || "—"}</p></div>
        <div><p className="text-xs text-slate-400">Creado por</p><p className="font-medium">{dev.creado_por || "—"}</p></div>
        <div><p className="text-xs text-slate-400">Modificado por</p><p className="font-medium">{dev.modificado_por || "—"}</p></div>
        <div><p className="text-xs text-slate-400">Devuelto por</p><p className="font-medium">{dev.devuelto_por || "—"}</p></div>
        <div><p className="text-xs text-slate-400">Estado producto</p><p className="font-medium">{dev.estado_producto || "—"}</p></div>
        <div><p className="text-xs text-slate-400">Acción requerida</p><p className="font-medium">{dev.accion_requerida_nombre || "—"}</p></div>
        <div><p className="text-xs text-slate-400">Costo devolución</p><p className="font-medium text-orange-600">{dev.costo_devolucion != null ? fmt(dev.costo_devolucion) : "—"}</p></div>
        <div><p className="text-xs text-slate-400">Costo asumido por</p><p className="font-medium">{dev.costo_asumido_por || "—"}</p></div>
        {dev.nota_devolucion && <div className="col-span-3"><p className="text-xs text-slate-400">Nota</p><p className="text-red-700">{dev.nota_devolucion}</p></div>}
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead><tr className="bg-slate-50 border-b text-xs text-slate-500 uppercase">
            <th className="text-left px-4 py-3">Producto</th>
            <th className="text-center px-3 py-3">Cantidad</th>
            <th className="text-right px-3 py-3">Costo Unit.</th>
            <th className="text-right px-4 py-3">Subtotal</th>
            <th className="text-left px-3 py-3">Nota</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-50">
            {lineas.map(l => (
              <tr key={l.id}><td className="px-4 py-3 font-medium">{l.producto_nombre}</td><td className="px-3 py-3 text-center">{l.cantidad_devuelta}</td><td className="px-3 py-3 text-right">{fmt(l.costo_unitario)}</td><td className="px-4 py-3 text-right font-semibold">{fmt(l.subtotal)}</td><td className="px-3 py-3 text-xs text-slate-400">{l.nota_linea || "—"}</td></tr>
            ))}
          </tbody>
          <tfoot><tr className="bg-slate-50 border-t"><td colSpan={3} className="px-4 py-3 text-right font-bold">TOTAL DEVUELTO</td><td className="px-4 py-3 text-right font-bold text-red-600">{fmt(dev.total_devuelto)}</td><td /></tr></tfoot>
        </table>
      </div>
    </div>
  );
}

const ALL_COLUMNS = [
  { key: "numero", label: "Número", required: true },
  { key: "estado", label: "Estado" },
  { key: "orden_compra_numero", label: "OC Relacionada" },
  { key: "proveedor_nombre", label: "Proveedor" },
  { key: "fecha", label: "Fecha" },
  { key: "fecha_devolucion", label: "Fecha Devolución" },
  { key: "fecha_modificacion", label: "Fecha Modificación" },
  { key: "creado_por", label: "Creado por" },
  { key: "modificado_por", label: "Modificado por" },
  { key: "devuelto_por", label: "Devuelto por" },
  { key: "estado_producto", label: "Estado producto" },
  { key: "accion_requerida_nombre", label: "Acción requerida" },
  { key: "costo_devolucion", label: "Costo devolución" },
  { key: "costo_asumido_por", label: "Costo asumido por" },
  { key: "total_devuelto", label: "Total Devuelto" },
  { key: "nota_devolucion", label: "Nota" },
];

export default function DevolucionesTab() {
  const { config: regionalConfig } = useRegional();
  const fmt = (n) => fmtMonto(n, regionalConfig);
  const [search, setSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [showColConfig, setShowColConfig] = useState(false);
  const { data: acciones = [] } = useQuery({ queryKey: ["acciones_devolucion"], queryFn: () => base44.entities.AccionDevolucion.list() });
  const [columns, setColumns] = useState(ALL_COLUMNS.map(c => ({ ...c, visible: ["numero","estado","orden_compra_numero","proveedor_nombre","fecha","fecha_devolucion","creado_por","estado_producto","accion_requerida_nombre","total_devuelto"].includes(c.key) })));

  const { data: devoluciones = [] } = useQuery({ queryKey: ["devoluciones"], queryFn: () => base44.entities.Devolucion.list("-created_date") });
  const { data: ordenes = [] } = useQuery({ queryKey: ["ordenes_compra"], queryFn: () => base44.entities.OrdenCompra.list() });

  const nextNumero = `DEV-${String((devoluciones.length || 0) + 1).padStart(5, "0")}`;
  const filtered = devoluciones.filter(d => (d.numero || "").toLowerCase().includes(search.toLowerCase()) || (d.orden_compra_numero || "").toLowerCase().includes(search.toLowerCase()));

  const toggleCol = (key) => setColumns(cols => cols.map(c => c.key === key ? { ...c, visible: !c.visible } : c));
  const moveCol = (key, dir) => setColumns(cols => {
    const idx = cols.findIndex(c => c.key === key);
    const newIdx = idx + dir;
    if (newIdx < 0 || newIdx >= cols.length) return cols;
    const next = [...cols];
    [next[idx], next[newIdx]] = [next[newIdx], next[idx]];
    return next;
  });
  const visibleCols = columns.filter(c => c.visible);

  if (showCreate) return <NuevaDevolucion ordenes={ordenes} nextNumero={nextNumero} acciones={acciones} onBack={() => setShowCreate(false)} />;
  if (selectedId) return <DetalleDevolucion devId={selectedId} onBack={() => setSelectedId(null)} />;

  return (
    <div className="p-4 space-y-3">
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar devolución..." className="pl-9 rounded-xl" />
        </div>
        <Button variant="outline" onClick={() => setShowColConfig(v => !v)} className="rounded-xl gap-2 text-xs h-9 border-slate-200">
          <Settings2 className="w-3.5 h-3.5" /> Columnas
        </Button>
        <ExportButton
          data={filtered}
          filename="devoluciones"
          headers={visibleCols.map(c => ({ key: c.key, label: c.label }))}
        />
        <Button onClick={() => setShowCreate(true)} className="rounded-xl bg-red-500 hover:bg-red-600 text-white gap-2">
          <Plus className="w-4 h-4" /> Nueva Devolución
        </Button>
      </div>

      {showColConfig && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-md p-4 space-y-1">
          <p className="text-xs font-semibold text-slate-500 uppercase mb-2">Personalizar columnas</p>
          {columns.map((col, idx) => (
            <div key={col.key} className="flex items-center gap-2 py-1">
              <input
                type="checkbox"
                checked={col.visible}
                disabled={col.required}
                onChange={() => toggleCol(col.key)}
                className="w-4 h-4 accent-teal-500 cursor-pointer disabled:opacity-40"
              />
              <span className={`flex-1 text-sm ${col.visible ? "text-slate-800" : "text-slate-400"}`}>{col.label}</span>
              <button onClick={() => moveCol(col.key, -1)} disabled={idx === 0} className="p-1 rounded hover:bg-slate-100 disabled:opacity-30"><ChevronUp className="w-3.5 h-3.5" /></button>
              <button onClick={() => moveCol(col.key, 1)} disabled={idx === columns.length - 1} className="p-1 rounded hover:bg-slate-100 disabled:opacity-30"><ChevronDown className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10">
            <tr className="bg-slate-50 border-b text-xs text-slate-500 uppercase">
              {visibleCols.map(col => (
                <th key={col.key} className={`px-3 py-3 whitespace-nowrap ${
                  col.key === "numero" ? "text-left px-4" :
                  col.key === "total_devuelto" ? "text-right px-4" :
                  col.key === "fecha" ? "text-center" : "text-left"
                }`}>{col.label}</th>
              ))}
              <th className="px-3 py-3 w-8"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {filtered.length === 0 && <tr><td colSpan={visibleCols.length + 1} className="text-center text-slate-400 py-12">No hay devoluciones registradas</td></tr>}
            {filtered.map(d => (
              <tr key={d.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => setSelectedId(d.id)}>
                {visibleCols.map(col => {
                  if (col.key === "numero") return (
                    <td key={col.key} className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <Undo2 className="w-4 h-4 text-red-500 shrink-0" />
                        <span className="font-semibold text-slate-800 whitespace-nowrap">{d.numero}</span>
                      </div>
                    </td>
                  );
                  if (col.key === "estado") return <td key={col.key} className="px-3 py-2.5"><span className={`text-xs px-2 py-0.5 rounded-lg ${d.estado === "Procesando" ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"}`}>{d.estado || "Histórica"}</span></td>;
                  if (col.key === "orden_compra_numero") return <td key={col.key} className="px-3 py-2.5 text-slate-600 whitespace-nowrap">{d.orden_compra_numero || "—"}</td>;
                  if (col.key === "proveedor_nombre") return <td key={col.key} className="px-3 py-2.5 text-slate-600 whitespace-nowrap">{d.proveedor_nombre || "—"}</td>;
                  if (col.key === "fecha") return <td key={col.key} className="px-3 py-2.5 text-center text-slate-500 text-xs whitespace-nowrap">{d.fecha}</td>;
                  if (col.key === "fecha_devolucion") return <td key={col.key} className="px-3 py-2.5 text-center text-slate-500 text-xs whitespace-nowrap">{d.fecha_devolucion || "—"}</td>;
                  if (col.key === "fecha_modificacion") return <td key={col.key} className="px-3 py-2.5 text-center text-slate-500 text-xs whitespace-nowrap">{d.fecha_modificacion || "—"}</td>;
                  if (col.key === "creado_por") return <td key={col.key} className="px-3 py-2.5 text-slate-500 text-xs whitespace-nowrap">{d.creado_por || "—"}</td>;
                  if (col.key === "modificado_por") return <td key={col.key} className="px-3 py-2.5 text-slate-500 text-xs whitespace-nowrap">{d.modificado_por || "—"}</td>;
                  if (col.key === "devuelto_por") return <td key={col.key} className="px-3 py-2.5 text-slate-500 text-xs whitespace-nowrap">{d.devuelto_por || "—"}</td>;
                  if (col.key === "estado_producto") return <td key={col.key} className="px-3 py-2.5"><span className="text-xs px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600">{d.estado_producto || "—"}</span></td>;
                  if (col.key === "accion_requerida_nombre") return <td key={col.key} className="px-3 py-2.5 text-slate-600 text-xs whitespace-nowrap">{d.accion_requerida_nombre || "—"}</td>;
                  if (col.key === "costo_devolucion") return <td key={col.key} className="px-3 py-2.5 text-right text-slate-600 text-xs whitespace-nowrap">{d.costo_devolucion != null ? fmt(d.costo_devolucion) : "—"}</td>;
                  if (col.key === "costo_asumido_por") return <td key={col.key} className="px-3 py-2.5 text-slate-500 text-xs whitespace-nowrap">{d.costo_asumido_por || "—"}</td>;
                  if (col.key === "total_devuelto") return <td key={col.key} className="px-4 py-2.5 text-right font-bold text-red-600 whitespace-nowrap">{fmt(d.total_devuelto)}</td>;
                  if (col.key === "nota_devolucion") return <td key={col.key} className="px-3 py-2.5 text-slate-500 text-xs whitespace-nowrap max-w-[200px] truncate">{d.nota_devolucion || "—"}</td>;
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