import { useState, useMemo, useRef, useEffect } from "react";
import { useTenant } from "@/lib/TenantContext";
import { Plus, ChevronLeft, ClipboardList, Play, RefreshCw, CheckSquare, Check, History, X, Loader2, ArrowUp, ArrowDown, Search, AlertCircle, PackageSearch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";

const STATUS_LABELS = {
  borrador: { label: "Borrador", color: "bg-slate-100 text-slate-600" },
  en_conteo: { label: "En Conteo", color: "bg-blue-100 text-blue-700" },
  en_reconteo: { label: "En Reconteo", color: "bg-amber-100 text-amber-700" },
  pendiente_ajuste: { label: "Pendiente Ajuste", color: "bg-orange-100 text-orange-700" },
  finalizado: { label: "Finalizado", color: "bg-green-100 text-green-700" },
};

// active=[] → all; active=null → none; active=[...] → specific values
// Excel-style column filter dropdown
function ColFilter({ values, active, onChange }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const ref = useRef(null);

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const filtered = values.filter(v => v.toLowerCase().includes(search.toLowerCase()));
  const allSelected = active === null ? false : active.length === 0;
  const noneSelected = active === null;

  const isChecked = (v) => allSelected || (Array.isArray(active) && active.includes(v));

  const toggle = (val) => {
    if (noneSelected) {
      // From none: select just this one
      onChange([val]);
      return;
    }
    if (allSelected) {
      // From all: deselect just this one
      onChange(values.filter(v => v !== val));
    } else if (active.includes(val)) {
      const next = active.filter(v => v !== val);
      onChange(next.length === 0 ? null : next); // if nothing left → none
    } else {
      const next = [...active, val];
      onChange(next.length === values.length ? [] : next); // if all selected → all
    }
  };

  return (
    <div ref={ref} className="relative inline-block ml-1">
      <button
        onClick={() => setOpen(o => !o)}
        className={`p-0.5 rounded hover:bg-slate-200 transition-colors ${(active === null || active.length > 0) ? "text-teal-600" : "text-slate-300 hover:text-slate-500"}`}
        title="Filtrar columna"
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3" viewBox="0 0 20 20" fill="currentColor">
          <path fillRule="evenodd" d="M3 3a1 1 0 011-1h12a1 1 0 011 1v2.586a1 1 0 01-.293.707l-4.414 4.414A1 1 0 0012 11v5.382a1 1 0 01-.553.894l-2 1A1 1 0 018 17.382V11a1 1 0 01-.293-.707L3.293 6.293A1 1 0 013 5.586V3z" clipRule="evenodd" />
        </svg>
      </button>
      {open && (
        <div className="absolute z-50 top-full left-0 mt-1 w-52 bg-white border border-slate-200 rounded-xl shadow-xl p-2 text-xs">
          <input
            autoFocus
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar..."
            className="w-full px-2 py-1.5 mb-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-teal-400 text-xs"
          />
          <div className="max-h-44 overflow-y-auto space-y-0.5">
            <label className="flex items-center gap-2 px-1 py-0.5 rounded hover:bg-slate-50 cursor-pointer text-slate-600">
              <input type="checkbox" checked={allSelected} onChange={() => onChange([])} className="accent-teal-600 w-3.5 h-3.5" />
              <span className="font-medium">(Todos)</span>
            </label>
            <label className="flex items-center gap-2 px-1 py-0.5 rounded hover:bg-slate-50 cursor-pointer text-slate-500 border-b border-slate-100 pb-1 mb-0.5">
              <input type="checkbox" checked={noneSelected} onChange={() => onChange(null)} className="accent-teal-600 w-3.5 h-3.5" />
              <span className="font-medium italic">(Ninguno)</span>
            </label>
            {filtered.map(v => (
              <label key={v} className="flex items-center gap-2 px-1 py-0.5 rounded hover:bg-slate-50 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={isChecked(v)}
                  onChange={() => toggle(v)}
                  className="accent-teal-600 w-3.5 h-3.5"
                />
                <span className="truncate">{v || "(vacío)"}</span>
              </label>
            ))}
            {filtered.length === 0 && <p className="text-slate-400 text-center py-2">Sin resultados</p>}
          </div>
          {(active !== null && active.length > 0 || noneSelected) && (
            <button onClick={() => { onChange([]); setSearch(""); }} className="mt-2 w-full text-xs text-red-500 hover:underline">Limpiar filtro</button>
          )}
        </div>
      )}
    </div>
  );
}

function DiffBadge({ diff }) {
  if (diff === undefined || diff === null || diff === 0) return <span className="text-xs font-semibold text-green-600">0</span>;
  if (diff > 0) return <span className="text-xs font-semibold text-blue-600">+{diff}</span>;
  return <span className="text-xs font-semibold text-red-600">{diff}</span>;
}

export default function ConteoFisicoTab() {
  const qc = useQueryClient();
  const { tenant, empresa, sede } = useTenant();
  const tenantScope = { tenant_id: tenant?.id || null, empresa_id: empresa?.id || null, sede_id: sede?.id || null };
  const [view, setView] = useState("list"); // list | detail
  const [selectedCount, setSelectedCount] = useState(null);
  const [showNewCount, setShowNewCount] = useState(null); // null | "new" | object
  const [newCountForm, setNewCountForm] = useState({ sede: "", notes: "" });
  const [showAddProducts, setShowAddProducts] = useState(false);
  const [addMode, setAddMode] = useState("all"); // all | categoria | manual
  const [addCategoria, setAddCategoria] = useState("all");
  const [selectedProducts, setSelectedProducts] = useState([]);
  const [historialProduct, setHistorialProduct] = useState(null);
  const [searchHistorial, setSearchHistorial] = useState("");
  const [searchLines, setSearchLines] = useState("");
  const [filterCategoria, setFilterCategoria] = useState("all");
  const [filterContado, setFilterContado] = useState("all"); // all | contado | sin_contar
  const [filterDiff, setFilterDiff] = useState("all"); // all | correcto | discrepante
  const [colFilters, setColFilters] = useState({}); // { colKey: string[] }

  // --- Queries ---
  const { data: counts = [], isLoading } = useQuery({
    queryKey: ["inventory_counts", tenant?.id],
    queryFn: () => base44.entities.InventoryCount.filter({ tenant_id: tenant.id }, "-created_date"),
    enabled: !!tenant?.id,
  });

  const { data: lines = [], refetch: refetchLines } = useQuery({
    queryKey: ["inventory_count_lines", tenant?.id, selectedCount?.id],
    queryFn: () => base44.entities.InventoryCountLine.filter({ count_id: selectedCount.id, tenant_id: tenant.id }),
    enabled: !!tenant?.id && !!selectedCount?.id,
  });

  const { data: inventario = [] } = useQuery({
    queryKey: ["inventario_conteo"],
    queryFn: () => base44.entities.Inventario.list("nombre"),
  });

  const { data: categorias = [] } = useQuery({
    queryKey: ["categorias_producto"],
    queryFn: () => base44.entities.CategoriaProducto.list("nombre"),
  });

  const { data: txHistorial = [], isLoading: loadingTx } = useQuery({
    queryKey: ["tx_historial_conteo", tenant?.id, historialProduct?.product_id],
    queryFn: () => base44.entities.TransaccionInventario.filter({ inventario_id: historialProduct.product_id, tenant_id: tenant.id }, "-fecha"),
    enabled: !!tenant?.id && !!historialProduct?.product_id,
  });

  const currentCount = counts.find(c => c.id === selectedCount?.id) || selectedCount;

  // --- Mutations ---
  const createCount = useMutation({
    mutationFn: async (d) => {
      if (!tenant?.id) throw new Error("No se pudo validar el tenant activo.");
      const allCounts = await base44.entities.InventoryCount.filter({ tenant_id: tenant.id });
      const num = String(allCounts.length + 1).padStart(4, "0");
      return base44.entities.InventoryCount.create({ ...d, consecutivo: `INVF-${num}`, status: "borrador", start_date: new Date().toISOString().split("T")[0], ...tenantScope });
    },
    onSuccess: (c) => {
      qc.invalidateQueries(["inventory_counts"]);
      setShowNewCount(null);
      setNewCountForm({ sede: "", notes: "" });
      setSelectedCount(c);
      setView("detail");
      toast.success("Conteo creado");
    },
  });

  const updateCount = useMutation({
    mutationFn: ({ id, data }) => { if (!tenant?.id) throw new Error("No se pudo validar el tenant activo."); return base44.entities.InventoryCount.update(id, { ...data, ...tenantScope }); },
    onSuccess: () => { qc.invalidateQueries(["inventory_counts"]); refetchLines(); },
  });

  const updateLine = useMutation({
    mutationFn: ({ id, data }) => { if (!tenant?.id) throw new Error("No se pudo validar el tenant activo."); return base44.entities.InventoryCountLine.update(id, { ...data, ...tenantScope }); },
    onSuccess: () => refetchLines(),
  });

  const applyAdjustments = useMutation({
    mutationFn: async (line_ids) => {
      const res = await base44.functions.invoke("aplicarAjusteConteo", { count_id: selectedCount.id, line_ids });
      return res.data;
    },
    onSuccess: (data) => {
      toast.success(`${data.ajustados} ajustes aplicados correctamente`);
      qc.invalidateQueries(["inventario_conteo"]);
      qc.invalidateQueries(["inventario"]);
      refetchLines();
      updateCount.mutate({ id: selectedCount.id, data: { status: "finalizado", end_date: new Date().toISOString().split("T")[0] } });
    },
    onError: (e) => toast.error(e.message),
  });

  // --- Add Products ---
  const filteredInventario = useMemo(() => {
    if (addMode === "all") return inventario;
    if (addMode === "categoria") return inventario.filter(i => i.categoria === addCategoria);
    return inventario;
  }, [inventario, addMode, addCategoria]);

  const handleAddProducts = async () => {
    const toAdd = addMode === "manual" ? inventario.filter(i => selectedProducts.includes(i.id)) : filteredInventario;
    const existingIds = lines.map(l => l.product_id);
    const newOnes = toAdd.filter(i => !existingIds.includes(i.id));
    if (newOnes.length === 0) { toast.info("Todos los productos ya están en el conteo"); setShowAddProducts(false); return; }
    for (const p of newOnes) {
      await base44.entities.InventoryCountLine.create({
        count_id: selectedCount.id,
        product_id: p.id,
        product_codigo: p.codigo || "",
        product_nombre: p.nombre || "",
        system_quantity: Number(p.stock_actual || 0),
        physical_quantity: null,
        recount_quantity: null,
        difference_quantity: 0,
        final_quantity: null,
        final_difference: 0,
        discrepancy_flag: false,
        adjustment_required: false,
        apply_adjustment: false,
        adjustment_applied: false,
        ...tenantScope,
      });
    }
    refetchLines();
    setShowAddProducts(false);
    setSelectedProducts([]);
    toast.success(`${newOnes.length} productos agregados`);
  };

  const handlePhysicalChange = async (line, value) => {
    const pq = value === "" ? null : Number(value);
    const diff = pq !== null ? pq - line.system_quantity : 0;
    if (!tenant?.id || line.tenant_id !== tenant.id) throw new Error("La línea no pertenece al tenant activo.");
    await base44.entities.InventoryCountLine.update(line.id, {
      physical_quantity: pq,
      difference_quantity: diff,
      discrepancy_flag: diff !== 0,
      final_quantity: pq,
      final_difference: diff,
      adjustment_required: diff !== 0,
    });
    refetchLines();
  };

  const handleRecountChange = async (line, value) => {
    const rq = value === "" ? null : Number(value);
    const fq = rq !== null ? rq : line.physical_quantity;
    const fd = fq !== null ? fq - line.system_quantity : 0;
    if (!tenant?.id || line.tenant_id !== tenant.id) throw new Error("La línea no pertenece al tenant activo.");
    await base44.entities.InventoryCountLine.update(line.id, {
      recount_quantity: rq,
      final_quantity: fq,
      final_difference: fd,
      adjustment_required: fd !== 0,
    });
    refetchLines();
  };

  const handleIniciarConteo = () => {
    if (lines.length === 0) { toast.error("Agregue productos antes de iniciar el conteo"); return; }
    updateCount.mutate({ id: selectedCount.id, data: { status: "en_conteo" } });
    toast.success("Conteo iniciado");
  };

  const handleIniciarReconteo = () => {
    const discrepantes = lines.filter(l => l.discrepancy_flag);
    if (discrepantes.length === 0) { toast.info("No hay discrepancias para recontar"); return; }
    updateCount.mutate({ id: selectedCount.id, data: { status: "en_reconteo" } });
    toast.success("Reconteo iniciado");
  };

  const handlePendienteAjuste = () => {
    const sinRevisar = lines.filter(l => l.discrepancy_flag && l.recount_quantity === null && l.recount_quantity === undefined);
    updateCount.mutate({ id: selectedCount.id, data: { status: "pendiente_ajuste" } });
    toast.success("Conteo listo para ajustes");
  };

  const handleConfirmarAjustes = () => {
    const lineasAjustar = lines.filter(l => l.adjustment_required && l.apply_adjustment && !l.adjustment_applied);
    if (lineasAjustar.length === 0) { toast.error("Seleccione al menos un producto para ajustar"); return; }
    applyAdjustments.mutate(lineasAjustar.map(l => l.id));
  };

  // Categorías presentes en las líneas actuales (para el filtro)
  const categoriasEnLineas = useMemo(() => {
    const cats = new Set();
    lines.forEach(l => {
      const inv = inventario.find(i => i.id === l.product_id);
      if (inv?.categoria) cats.add(inv.categoria);
    });
    return Array.from(cats).sort();
  }, [lines, inventario]);

  // Líneas filtradas por búsqueda + categoría
  // Unique values per column for Excel-style filters
  const colUniqueValues = useMemo(() => {
    const getCodigo = l => l.product_codigo || "(sin código)";
    const getNombre = l => l.product_nombre || "(sin nombre)";
    const getStock = l => String(l.system_quantity ?? "");
    const getFisica = l => l.physical_quantity != null ? String(l.physical_quantity) : "(sin contar)";
    const getDiff = l => l.discrepancy_flag ? "Discrepante" : "Correcto";
    return {
      codigo: [...new Set(lines.map(getCodigo))].sort(),
      nombre: [...new Set(lines.map(getNombre))].sort(),
      stock: [...new Set(lines.map(getStock))].sort((a,b) => Number(a)-Number(b)),
      fisica: [...new Set(lines.map(getFisica))].sort(),
      diff: ["Correcto", "Discrepante"],
    };
  }, [lines]);

  const setColFilter = (key, vals) => setColFilters(prev => ({ ...prev, [key]: vals }));

  const filteredLines = useMemo(() => {
    return lines.filter(l => {
      const matchSearch = !searchLines ||
        l.product_nombre?.toLowerCase().includes(searchLines.toLowerCase()) ||
        l.product_codigo?.toLowerCase().includes(searchLines.toLowerCase());
      if (!matchSearch) return false;
      if (filterCategoria !== "all") {
        const inv = inventario.find(i => i.id === l.product_id);
        if ((inv?.categoria || "") !== filterCategoria) return false;
      }
      if (filterContado === "contado" && (l.physical_quantity === null || l.physical_quantity === undefined)) return false;
      if (filterContado === "sin_contar" && l.physical_quantity !== null && l.physical_quantity !== undefined) return false;
      if (filterDiff === "correcto" && l.discrepancy_flag) return false;
      if (filterDiff === "discrepante" && !l.discrepancy_flag) return false;
      // Column filters (null = ninguno seleccionado = no mostrar nada; [] = todos; [...] = específicos)
      const cf = colFilters;
      if (cf.codigo === null) return false;
      if (cf.codigo?.length && !cf.codigo.includes(l.product_codigo || "(sin código)")) return false;
      if (cf.nombre === null) return false;
      if (cf.nombre?.length && !cf.nombre.includes(l.product_nombre || "(sin nombre)")) return false;
      if (cf.stock === null) return false;
      if (cf.stock?.length && !cf.stock.includes(String(l.system_quantity ?? ""))) return false;
      if (cf.fisica === null) return false;
      if (cf.fisica?.length) {
        const fv = l.physical_quantity != null ? String(l.physical_quantity) : "(sin contar)";
        if (!cf.fisica.includes(fv)) return false;
      }
      if (cf.diff === null) return false;
      if (cf.diff?.length) {
        const dv = l.discrepancy_flag ? "Discrepante" : "Correcto";
        if (!cf.diff.includes(dv)) return false;
      }
      return true;
    });
  }, [lines, searchLines, filterCategoria, filterContado, filterDiff, colFilters, inventario]);

  const contadosCount = lines.filter(l => l.physical_quantity !== null && l.physical_quantity !== undefined).length;
  const discrepantes = lines.filter(l => l.discrepancy_flag);
  const ajustePendiente = lines.filter(l => l.adjustment_required && !l.adjustment_applied);
  const status = currentCount?.status || "borrador";

  // --- LIST VIEW ---
  if (view === "list") {
    return (
      <div className="p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-800">Conteo Físico de Inventario</h2>
            <p className="text-xs text-slate-400 mt-0.5">Control de inventario por sede</p>
          </div>
          <Button onClick={() => setShowNewCount(true)} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl gap-2 text-sm">
            <Plus className="w-4 h-4" /> Nuevo Conteo
          </Button>
        </div>

        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-x-auto">
          {isLoading ? (
            <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-teal-500" /></div>
          ) : counts.length === 0 ? (
            <div className="text-center py-16 text-slate-400">
              <PackageSearch className="w-12 h-12 mx-auto mb-3 text-slate-200" />
              <p>No hay conteos registrados</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-slate-500 uppercase bg-slate-50 border-b border-slate-100">
                  <th className="text-left py-3 px-4">Consecutivo</th>
                  <th className="text-left py-3 px-3">Sede</th>
                  <th className="text-left py-3 px-3">Estado</th>
                  <th className="text-left py-3 px-3">Fecha Inicio</th>
                  <th className="text-left py-3 px-3">Fecha Fin</th>
                  <th className="text-left py-3 px-3">Creado por</th>
                  <th className="py-3 px-3"></th>
                </tr>
              </thead>
              <tbody>
                {counts.map(c => {
                  const s = STATUS_LABELS[c.status] || STATUS_LABELS.borrador;
                  return (
                    <tr key={c.id} className="border-b border-slate-50 hover:bg-slate-50 cursor-pointer" onClick={() => { setSelectedCount(c); setView("detail"); }}>
                      <td className="py-3 px-4 font-mono font-semibold text-teal-700">{c.consecutivo}</td>
                      <td className="py-3 px-3 text-slate-600">{c.sede || "—"}</td>
                      <td className="py-3 px-3"><Badge className={`text-xs ${s.color}`}>{s.label}</Badge></td>
                      <td className="py-3 px-3 text-slate-500 text-xs">{c.start_date || "—"}</td>
                      <td className="py-3 px-3 text-slate-500 text-xs">{c.end_date || "—"}</td>
                      <td className="py-3 px-3 text-slate-400 text-xs">{c.created_by || "—"}</td>
                      <td className="py-3 px-3 text-right">
                        <Button size="sm" variant="outline" className="rounded-xl text-xs h-7" onClick={e => { e.stopPropagation(); setSelectedCount(c); setView("detail"); }}>
                          Ver
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* New Count Dialog */}
        <Dialog open={!!showNewCount} onOpenChange={o => !o && setShowNewCount(null)}>
          <DialogContent className="max-w-md">
            <DialogHeader><DialogTitle>Nuevo Conteo Físico</DialogTitle></DialogHeader>
            <div className="space-y-4 mt-2">
              <div><Label className="text-xs">Sede *</Label><Input value={newCountForm.sede} onChange={e => setNewCountForm(p => ({ ...p, sede: e.target.value }))} className="mt-1 rounded-xl" placeholder="Ej: Sede Principal, Bodega Norte..." /></div>
              <div><Label className="text-xs">Notas</Label><Input value={newCountForm.notes} onChange={e => setNewCountForm(p => ({ ...p, notes: e.target.value }))} className="mt-1 rounded-xl" placeholder="Observaciones opcionales..." /></div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setShowNewCount(null)} className="flex-1 rounded-xl">Cancelar</Button>
                <Button disabled={!newCountForm.sede || createCount.isPending} onClick={() => createCount.mutate(newCountForm)} className="flex-1 rounded-xl bg-teal-500 hover:bg-teal-600 text-white">
                  {createCount.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Crear Conteo"}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  // --- DETAIL VIEW ---
  const statusInfo = STATUS_LABELS[status] || STATUS_LABELS.borrador;

  return (
    <div className="p-4 space-y-4">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button onClick={() => { setView("list"); setSelectedCount(null); }} className="p-1.5 hover:bg-slate-100 rounded-lg">
          <ChevronLeft className="w-5 h-5 text-slate-500" />
        </button>
        <div className="flex-1">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold text-slate-800 font-mono">{currentCount?.consecutivo}</h2>
            <Badge className={`text-xs ${statusInfo.color}`}>{statusInfo.label}</Badge>
            {currentCount?.sede && <span className="text-xs text-slate-500 bg-slate-100 px-2 py-0.5 rounded-lg">{currentCount.sede}</span>}
          </div>
          <p className="text-xs text-slate-400 mt-0.5">Inicio: {currentCount?.start_date || "—"} · Creado por: {currentCount?.created_by || "—"}</p>
        </div>
        {/* Action buttons per status */}
        <div className="flex gap-2">
          {status === "borrador" && (
            <>
              <Button size="sm" variant="outline" onClick={() => setShowAddProducts(true)} className="rounded-xl text-xs gap-1.5 border-teal-200 text-teal-700 hover:bg-teal-50">
                <Plus className="w-3.5 h-3.5" /> Agregar Productos
              </Button>
              <Button size="sm" onClick={handleIniciarConteo} className="rounded-xl text-xs gap-1.5 bg-blue-500 hover:bg-blue-600 text-white">
                <Play className="w-3.5 h-3.5" /> Iniciar Conteo
              </Button>
            </>
          )}
          {status === "en_conteo" && (
            <>
              <Button size="sm" variant="outline" onClick={() => setShowAddProducts(true)} className="rounded-xl text-xs gap-1.5 border-teal-200 text-teal-700 hover:bg-teal-50">
                <Plus className="w-3.5 h-3.5" /> Agregar Productos
              </Button>
              <Button size="sm" onClick={handleIniciarReconteo} disabled={discrepantes.length === 0} className="rounded-xl text-xs gap-1.5 bg-amber-500 hover:bg-amber-600 text-white">
                <RefreshCw className="w-3.5 h-3.5" /> Iniciar Reconteo
              </Button>
              {discrepantes.length === 0 && lines.length > 0 && (
                <Button size="sm" onClick={handlePendienteAjuste} className="rounded-xl text-xs gap-1.5 bg-orange-500 hover:bg-orange-600 text-white">
                  <CheckSquare className="w-3.5 h-3.5" /> Pendiente Ajuste
                </Button>
              )}
            </>
          )}
          {status === "en_reconteo" && (
            <Button size="sm" onClick={handlePendienteAjuste} className="rounded-xl text-xs gap-1.5 bg-orange-500 hover:bg-orange-600 text-white">
              <CheckSquare className="w-3.5 h-3.5" /> Finalizar Reconteo
            </Button>
          )}
          {status === "pendiente_ajuste" && (
            <Button size="sm" onClick={handleConfirmarAjustes} disabled={applyAdjustments.isPending || ajustePendiente.filter(l => l.apply_adjustment).length === 0} className="rounded-xl text-xs gap-1.5 bg-green-600 hover:bg-green-700 text-white">
              {applyAdjustments.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              Confirmar Ajustes
            </Button>
          )}
        </div>
      </div>

      {/* Summary cards */}
      {lines.length > 0 && (
        <div className="grid grid-cols-5 gap-2">
          <div className="bg-white rounded-xl p-3 border border-slate-100 text-center">
            {filteredLines.length < lines.length ? (
              <>
                <p className="text-xl font-bold text-teal-600">
                  {filteredLines.length} <span className="text-slate-400 text-sm font-normal">de {lines.length}</span>
                </p>
                <p className="text-xs text-slate-400">Artículos filtrados</p>
              </>
            ) : (
              <>
                <p className="text-xl font-bold text-slate-700">{lines.length}</p>
                <p className="text-xs text-slate-400">Productos</p>
              </>
            )}
          </div>
          <div className="bg-white rounded-xl p-3 border border-teal-100 text-center">
            <p className="text-xl font-bold text-teal-600">{contadosCount}</p>
            <p className="text-xs text-slate-400">Contados</p>
          </div>
          <div className="bg-white rounded-xl p-3 border border-slate-100 text-center">
            <p className="text-xl font-bold text-blue-600">{discrepantes.length}</p>
            <p className="text-xs text-slate-400">Discrepancias</p>
          </div>
          <div className="bg-white rounded-xl p-3 border border-slate-100 text-center">
            <p className="text-xl font-bold text-amber-600">{lines.filter(l => l.adjustment_required && !l.adjustment_applied).length}</p>
            <p className="text-xs text-slate-400">Ajustes Requeridos</p>
          </div>
          <div className="bg-white rounded-xl p-3 border border-slate-100 text-center">
            <p className="text-xl font-bold text-green-600">{lines.filter(l => l.adjustment_applied).length}</p>
            <p className="text-xs text-slate-400">Ajustes Aplicados</p>
          </div>
        </div>
      )}

      {/* Search + category filter */}
      {lines.length > 0 && (
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              value={searchLines}
              onChange={e => setSearchLines(e.target.value)}
              placeholder="Buscar por nombre o código..."
              className="pl-9 rounded-xl h-9 text-sm"
            />
            {searchLines && (
              <button onClick={() => setSearchLines("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {categoriasEnLineas.length > 0 && (
            <Select value={filterCategoria} onValueChange={setFilterCategoria}>
              <SelectTrigger className="w-48 h-9 rounded-xl text-sm">
                <SelectValue placeholder="Todas las categorías" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas las categorías</SelectItem>
                {categoriasEnLineas.map(c => (
                  <SelectItem key={c} value={c}>{c}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Select value={filterContado} onValueChange={setFilterContado}>
            <SelectTrigger className="w-44 h-9 rounded-xl text-sm">
              <SelectValue placeholder="Estado conteo" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              <SelectItem value="contado">Contados</SelectItem>
              <SelectItem value="sin_contar">Sin contar</SelectItem>
            </SelectContent>
          </Select>
          <Select value={filterDiff} onValueChange={setFilterDiff}>
            <SelectTrigger className="w-44 h-9 rounded-xl text-sm">
              <SelectValue placeholder="Diferencia" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas las diferencias</SelectItem>
              <SelectItem value="correcto">Correctos</SelectItem>
              <SelectItem value="discrepante">Discrepantes</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}

      {/* Lines table */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-x-auto flex flex-col min-h-[calc(100vh-320px)]">
        {lines.length === 0 ? (
          <div className="text-center py-14 text-slate-400">
            <ClipboardList className="w-10 h-10 mx-auto mb-2 text-slate-200" />
            <p className="text-sm">No hay productos en este conteo</p>
            {status === "borrador" && (
              <Button size="sm" onClick={() => setShowAddProducts(true)} className="mt-4 rounded-xl bg-teal-500 text-white gap-1.5">
                <Plus className="w-3.5 h-3.5" /> Agregar Productos
              </Button>
            )}
          </div>
        ) : (
          <table className="w-full text-sm h-full">
            <thead>
              <tr className="text-xs text-slate-500 uppercase bg-slate-50 border-b border-slate-100">
                <th className="text-left py-2.5 px-3 whitespace-nowrap">
                  Código <ColFilter values={colUniqueValues.codigo} active={colFilters.codigo || []} onChange={v => setColFilter("codigo", v)} />
                </th>
                <th className="text-left py-2.5 px-3 whitespace-nowrap">
                  Producto <ColFilter values={colUniqueValues.nombre} active={colFilters.nombre || []} onChange={v => setColFilter("nombre", v)} />
                </th>
                <th className="text-right py-2.5 px-3 whitespace-nowrap">
                  Stock Sistema <ColFilter values={colUniqueValues.stock} active={colFilters.stock || []} onChange={v => setColFilter("stock", v)} />
                </th>
                <th className="text-right py-2.5 px-3 whitespace-nowrap">
                  Cant. Física <ColFilter values={colUniqueValues.fisica} active={colFilters.fisica || []} onChange={v => setColFilter("fisica", v)} />
                </th>
                <th className="text-right py-2.5 px-3 whitespace-nowrap">
                  Diferencia <ColFilter values={colUniqueValues.diff} active={colFilters.diff || []} onChange={v => setColFilter("diff", v)} />
                </th>
                {(status === "en_reconteo" || status === "pendiente_ajuste" || status === "finalizado") && (
                  <th className="text-right py-2.5 px-3">Reconteo</th>
                )}
                {(status === "en_reconteo" || status === "pendiente_ajuste" || status === "finalizado") && (
                  <th className="text-right py-2.5 px-3">Dif. Final</th>
                )}
                {status === "pendiente_ajuste" && (
                  <th className="text-center py-2.5 px-3">Aplicar Ajuste</th>
                )}
                <th className="py-2.5 px-3 text-center">Historial</th>
              </tr>
            </thead>
            <tbody>
              {filteredLines.length === 0 && (
                <tr className="h-full"><td colSpan={10} className="text-center py-16 text-slate-400 text-sm">Sin resultados para la búsqueda aplicada</td></tr>
              )}
              {filteredLines.map(line => {
                const isDiscrepant = line.discrepancy_flag;
                const isAdjusted = line.adjustment_applied;
                return (
                  <tr key={line.id} className={`border-b border-slate-50 hover:bg-slate-50 ${isAdjusted ? "opacity-60" : ""}`}>
                    <td className="py-2 px-3 text-xs text-slate-400 font-mono">{line.product_codigo || "—"}</td>
                    <td className="py-2 px-3 font-medium text-slate-800">
                      <div className="flex items-center gap-2">
                        {line.product_nombre}
                        {isDiscrepant && !isAdjusted && <AlertCircle className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                        {isAdjusted && <Check className="w-3.5 h-3.5 text-green-500 shrink-0" />}
                      </div>
                    </td>
                    <td className="py-2 px-3 text-right text-slate-600 font-mono">{line.system_quantity}</td>
                    <td className="py-2 px-3 text-right">
                      {(status === "en_conteo" || status === "borrador") ? (
                        <Input
                          type="number"
                          defaultValue={line.physical_quantity ?? ""}
                          onBlur={e => handlePhysicalChange(line, e.target.value)}
                          className="w-20 h-7 text-xs rounded-lg text-right ml-auto"
                          placeholder="0"
                        />
                      ) : (
                        <span className="font-mono text-slate-700">{line.physical_quantity ?? "—"}</span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right">
                      <DiffBadge diff={line.difference_quantity} />
                    </td>
                    {(status === "en_reconteo" || status === "pendiente_ajuste" || status === "finalizado") && (
                      <td className="py-2 px-3 text-right">
                        {status === "en_reconteo" && isDiscrepant ? (
                          <Input
                            type="number"
                            defaultValue={line.recount_quantity ?? ""}
                            onBlur={e => handleRecountChange(line, e.target.value)}
                            className="w-20 h-7 text-xs rounded-lg text-right ml-auto"
                            placeholder="0"
                          />
                        ) : (
                          <span className="font-mono text-slate-700">{line.recount_quantity ?? "—"}</span>
                        )}
                      </td>
                    )}
                    {(status === "en_reconteo" || status === "pendiente_ajuste" || status === "finalizado") && (
                      <td className="py-2 px-3 text-right">
                        <DiffBadge diff={line.final_difference} />
                      </td>
                    )}
                    {status === "pendiente_ajuste" && (
                      <td className="py-2 px-3 text-center">
                        {line.adjustment_required && !line.adjustment_applied ? (
                          <input
                            type="checkbox"
                            checked={!!line.apply_adjustment}
                            onChange={e => updateLine.mutate({ id: line.id, data: { apply_adjustment: e.target.checked } })}
                            className="w-4 h-4 rounded accent-teal-600 cursor-pointer"
                          />
                        ) : line.adjustment_applied ? (
                          <Check className="w-4 h-4 text-green-500 mx-auto" />
                        ) : (
                          <span className="text-slate-200 text-xs">—</span>
                        )}
                      </td>
                    )}
                    <td className="py-2 px-3 text-center">
                      <button
                        onClick={() => setHistorialProduct(line)}
                        className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-teal-600"
                        title="Ver historial de transacciones"
                      >
                        <History className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Add Products Dialog */}
      <Dialog open={showAddProducts} onOpenChange={o => { if (!o) { setShowAddProducts(false); setSelectedProducts([]); } }}>
        <DialogContent className="max-w-xl max-h-[80vh] flex flex-col">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><Plus className="w-4 h-4 text-teal-600" /> Agregar Productos al Conteo</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="flex gap-2">
              {["all", "categoria", "manual"].map(m => (
                <button key={m} onClick={() => { setAddMode(m); setSelectedProducts([]); }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${addMode === m ? "bg-teal-500 text-white border-teal-500" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
                  {m === "all" ? "Todos" : m === "categoria" ? "Por Categoría" : "Selección Manual"}
                </button>
              ))}
            </div>
            {addMode === "categoria" && (
              <Select value={addCategoria} onValueChange={setAddCategoria}>
                <SelectTrigger className="rounded-xl"><SelectValue placeholder="Seleccionar categoría" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas</SelectItem>
                  {categorias.map(c => <SelectItem key={c.id} value={c.nombre}>{c.nombre}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
            {addMode === "manual" && (
              <div className="overflow-y-auto max-h-60 border border-slate-100 rounded-xl divide-y divide-slate-50">
                {inventario.map(i => (
                  <label key={i.id} className="flex items-center gap-3 px-3 py-2 hover:bg-slate-50 cursor-pointer">
                    <input type="checkbox" checked={selectedProducts.includes(i.id)} onChange={e => setSelectedProducts(prev => e.target.checked ? [...prev, i.id] : prev.filter(id => id !== i.id))} className="accent-teal-600 w-4 h-4" />
                    <span className="text-sm text-slate-700">{i.nombre}</span>
                    <span className="text-xs text-slate-400 ml-auto">{i.codigo || ""}</span>
                  </label>
                ))}
              </div>
            )}
            <div className="flex gap-2 pt-1">
              <Button variant="outline" onClick={() => { setShowAddProducts(false); setSelectedProducts([]); }} className="flex-1 rounded-xl">Cancelar</Button>
              <Button onClick={handleAddProducts} className="flex-1 rounded-xl bg-teal-500 hover:bg-teal-600 text-white">
                Agregar {addMode === "all" ? `(${filteredInventario.length})` : addMode === "categoria" ? `(${filteredInventario.length})` : `(${selectedProducts.length})`}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Historial Transacciones Dialog */}
      <Dialog open={!!historialProduct} onOpenChange={o => !o && setHistorialProduct(null)}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="w-4 h-4 text-teal-600" />
              Historial — {historialProduct?.product_nombre}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input value={searchHistorial} onChange={e => setSearchHistorial(e.target.value)} placeholder="Buscar en transacciones..." className="pl-9 rounded-xl h-8 text-sm" />
            </div>
            {loadingTx ? (
              <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-teal-500" /></div>
            ) : txHistorial.length === 0 ? (
              <div className="text-center py-10 text-slate-400">
                <History className="w-10 h-10 mx-auto mb-2 text-slate-200" />
                <p className="text-sm">Sin transacciones registradas</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-slate-500 uppercase bg-slate-50 border-b">
                      <th className="text-left py-2 px-3">Fecha</th>
                      <th className="text-left py-2 px-3">Documento</th>
                      <th className="text-left py-2 px-3">Movimiento</th>
                      <th className="text-center py-2 px-3">Tipo</th>
                      <th className="text-right py-2 px-3">Cantidad</th>
                      <th className="text-right py-2 px-3">Stock</th>
                    </tr>
                  </thead>
                  <tbody>
                    {txHistorial.filter(t =>
                      !searchHistorial || t.tipo_movimiento?.toLowerCase().includes(searchHistorial.toLowerCase()) || t.documento?.toLowerCase().includes(searchHistorial.toLowerCase())
                    ).map(t => (
                      <tr key={t.id} className="border-b border-slate-50 hover:bg-slate-50">
                        <td className="py-2 px-3 text-xs text-slate-400 whitespace-nowrap">{t.fecha ? new Date(t.fecha).toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" }) : "—"}</td>
                        <td className="py-2 px-3 font-mono text-xs text-slate-500">{t.documento || "—"}</td>
                        <td className="py-2 px-3 text-xs text-slate-700">{t.tipo_movimiento}</td>
                        <td className="py-2 px-3 text-center">
                          {t.tipo === "Ingreso"
                            ? <Badge className="bg-green-100 text-green-700 text-xs gap-1"><ArrowUp className="w-3 h-3" />{t.tipo}</Badge>
                            : <Badge className="bg-red-100 text-red-700 text-xs gap-1"><ArrowDown className="w-3 h-3" />{t.tipo}</Badge>}
                        </td>
                        <td className="py-2 px-3 text-right font-semibold text-slate-700">{t.cantidad ?? 0}</td>
                        <td className="py-2 px-3 text-right text-slate-400 text-xs">{t.nuevo_stock ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}