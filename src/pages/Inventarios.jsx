import { useState, useRef } from "react";
import { useTenant } from "@/lib/TenantContext";
import { fmtMonto } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";
import { Package, Plus, Pencil, Trash2, Search, Loader2, Upload, Download, SlidersHorizontal, Wand2, Camera, X, ChevronLeft, ChevronRight, ExternalLink, ArrowUp, ArrowDown, List, Cpu, ChevronDown, ChevronUp } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import AjusteInventarioModal from "@/components/inventarios/AjusteInventarioModal";
import MovimientosProductoModal from "@/components/inventarios/MovimientosProductoModal";
import TransaccionesInventarioTab from "@/components/inventarios/TransaccionesInventarioTab";
import ActivosFijosTab from "@/components/inventarios/ActivosFijosTab";
import ConteoFisicoTab from "@/components/inventarios/ConteoFisicoTab";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";

const ORIGENES_DEFAULT = ["Compra", "Transferencia", "Gasto", "Otro"];
const ORIGENES = ["Compra", "Transferencia", "Gasto", "Otro"]; // kept for compatibility



const empty = {
  nombre: "", codigo: "", descripcion: "", marca: "", categoria: "",
  foto_url: "", fotos: [],
  stock_actual: 0, stock_ordenado: "", stock_minimo: "", stock_maximo: "",
  precio_compra: "", precio_venta: "", unidad: "", paquete: "", leadtime: "",
  origen: "Compra", inventariable: true, venta_publica: false, comision_venta: false,
  peso_neto: "", largo: "", ancho: "", alto: "", proveedor: ""
};

function getStockStatus(item) {
  const stock = Number(item.stock_actual || 0);
  const min = Number(item.stock_minimo || 0);
  const max = Number(item.stock_maximo || 0);
  if (stock <= 0) return "out";
  if (min > 0 && stock <= min) return "low";
  if (max > 0 && stock >= max) return "high";
  return "ok";
}

const STATUS_BADGE = {
  out: { label: "Stock Out", className: "bg-red-100 text-red-700 cursor-pointer hover:bg-red-200" },
  low: { label: "Stock Bajo", className: "bg-amber-100 text-amber-700 cursor-pointer hover:bg-amber-200" },
  high: { label: "Stock Alto", className: "bg-blue-100 text-blue-700 cursor-pointer hover:bg-blue-200" },
  ok: null,
};

function exportCSV(items) {
  const headers = ["Nombre", "Código", "Stock", "Ordenado", "Mínimo", "Máximo", "P.Compra", "P.Venta", "Categoría", "Unidad", "Origen", "Inventariable"];
  const rows = items.map(i => [i.nombre, i.codigo || "", i.stock_actual || 0, i.stock_ordenado || 0, i.stock_minimo || 0, i.stock_maximo || 0, i.precio_compra || 0, i.precio_venta || 0, i.categoria || "", i.unidad || "", i.origen || "", i.inventariable ? "Sí" : "No"]);
  const csv = [headers, ...rows].map(r => r.join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = "inventario.csv"; a.click();
}

function parseImportCSV(text) {
  const lines = String(text || "").trim().split("\n");
  const [, ...rows] = lines;
  return rows.map((row) => {
    const cols = row.split(",");
    if (!cols[0]?.trim()) return null;
    const rawOpeningStock = String(cols[2] ?? "").trim();
    const openingStock = rawOpeningStock === "" ? 0 : Number(rawOpeningStock);
    if (!Number.isFinite(openingStock) || openingStock < 0) throw new Error(`Stock inicial inválido para ${cols[0]}`);
    return {
      nombre: cols[0].trim(), codigo: cols[1] || "", openingStock,
      stock_ordenado: Number(cols[3]) || 0, stock_minimo: Number(cols[4]) || 0,
      stock_maximo: Number(cols[5]) || 0, precio_compra: Number(cols[6]) || 0,
      precio_venta: Number(cols[7]) || 0, categoria: cols[8] || "", unidad: cols[9] || "",
      origen: cols[10] || "Compra", inventariable: cols[11] !== "No"
    };
  }).filter(Boolean);
}

export default function Inventarios() {
  const { config: regionalConfig } = useRegional();
  const fmt = (n) => n != null && n !== "" ? fmtMonto(Number(n), regionalConfig) : "-";
  const queryClient = useQueryClient();
  const { tenant, empresa, sede } = useTenant();
  const tenantScope = { tenant_id: tenant?.id || null, empresa_id: empresa?.id || null, sede_id: sede?.id || null };
  const [search, setSearch] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const photoInputRef = useRef(null);
  const [filterCategoria, setFilterCategoria] = useState("all");
  const [filterOrigen, setFilterOrigen] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [showStatsMobile, setShowStatsMobile] = useState(false);
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState(null);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(empty);
  const fileRef = useRef(null);
  const [showAjuste, setShowAjuste] = useState(false);
  const [showTxModal, setShowTxModal] = useState(false);

  const { data: unidadesMedida = [] } = useQuery({
    queryKey: ["unidades_medida"],
    queryFn: () => base44.entities.UnidadMedida.list()
  });

  const { data: categoriasProducto = [] } = useQuery({
    queryKey: ["categorias_producto"],
    queryFn: () => base44.entities.CategoriaProducto.list("nombre")
  });

  const { data: items = [], isLoading } = useQuery({
    queryKey: ["inventario"],
    queryFn: () => base44.entities.Inventario.list("-created_date")
  });

  const saveMutation = useMutation({
    mutationFn: async (d) => {
      if (editId) {
        return base44.entities.Inventario.update(editId, (({ stock_actual, stock_version, stock_last_operation_ref, stock_last_operation_status, stock_last_operation_payload, tenant_id, empresa_id, sede_id, ...safe }) => safe)(d));
      }
      const response = await base44.functions.invoke("crearProductoInventario", { producto: d, scope: tenantScope });
      const result = response?.data ?? response;
      if (!result?.success || !result?.producto) throw new Error(result?.error || "No fue posible crear el producto.");
      return result.producto;
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["inventario"] }); setShowForm(false); setEditId(null); setForm(empty); toast.success(editId ? "Actualizado" : "Producto agregado"); }
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.Inventario.delete(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["inventario"] }); toast.success("Eliminado"); }
  });

  const filtered = items.filter(i => {
    const matchSearch = (i.nombre || "").toLowerCase().includes(search.toLowerCase()) || (i.codigo || "").toLowerCase().includes(search.toLowerCase());
    const matchCat = filterCategoria === "all" || i.categoria === filterCategoria;
    const matchOrigen = filterOrigen === "all" || i.origen === filterOrigen;
    const matchStatus = filterStatus === "all" || getStockStatus(i) === filterStatus;
    return matchSearch && matchCat && matchOrigen && matchStatus;
  });

  const stockOutCount = items.filter(i => getStockStatus(i) === "out").length;
  const stockBajoCount = items.filter(i => getStockStatus(i) === "low").length;
  const valorStock = items.reduce((s, i) => s + (Number(i.stock_actual || 0) * Number(i.precio_compra || 0)), 0);
  const valorOrdenado = items.reduce((s, i) => s + (Number(i.stock_ordenado || 0) * Number(i.precio_compra || 0)), 0);

  const allFotos = (form) => {
    const arr = [];
    if (form.foto_url) arr.push(form.foto_url);
    (form.fotos || []).forEach(f => { if (f && !arr.includes(f)) arr.push(f); });
    return arr;
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const current = allFotos(form);
    if (current.length >= 3) { toast.error("Máximo 3 fotos permitidas"); e.target.value = ""; return; }
    setUploadingPhoto(true);
    const { file_url } = await base44.integrations.Core.UploadFile({ file });
    if (!form.foto_url) {
      setForm(p => ({ ...p, foto_url: file_url }));
    } else {
      setForm(p => ({ ...p, fotos: [...(p.fotos || []), file_url] }));
    }
    setUploadingPhoto(false);
    e.target.value = "";
  };

  const removePhoto = (url) => {
    setForm(p => {
      if (p.foto_url === url) {
        const remaining = (p.fotos || []).filter(f => f !== url);
        return { ...p, foto_url: remaining[0] || "", fotos: remaining.slice(1) };
      }
      return { ...p, fotos: (p.fotos || []).filter(f => f !== url) };
    });
  };

  const openLightbox = (url) => {
    const imgs = allFotos(form);
    setLightboxIndex(imgs.indexOf(url));
    setLightboxUrl(url);
  };

  const openEdit = (item) => {
    setEditId(item.id);
    setForm({ nombre: item.nombre || "", codigo: item.codigo || "", descripcion: item.descripcion || "", marca: item.marca || "", categoria: item.categoria || "", foto_url: item.foto_url || "", fotos: item.fotos || [], stock_actual: item.stock_actual ?? "", stock_ordenado: item.stock_ordenado ?? "", stock_minimo: item.stock_minimo ?? "", stock_maximo: item.stock_maximo ?? "", precio_compra: item.precio_compra ?? "", precio_venta: item.precio_venta ?? "", unidad: item.unidad || "", paquete: item.paquete || "", leadtime: item.leadtime ?? "", origen: item.origen || "Compra", inventariable: item.inventariable !== false, venta_publica: item.venta_publica === true, comision_venta: item.comision_venta === true, peso_neto: item.peso_neto ?? "", largo: item.largo ?? "", ancho: item.ancho ?? "", alto: item.alto ?? "", proveedor: item.proveedor || "" });
    setShowForm(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const numFields = ["stock_ordenado", "stock_minimo", "stock_maximo", "precio_compra", "precio_venta", "peso_neto", "largo", "ancho", "alto", "leadtime"];
    const data = { ...form };
    numFields.forEach(f => { data[f] = data[f] !== "" ? Number(data[f]) : undefined; });
    saveMutation.mutate(data);
  };

  const handleImport = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const rows = parseImportCSV(ev.target.result);
        let created = 0;
        let openings = 0;
        for (const row of rows) {
          const { openingStock, ...productData } = row;
          const response = await base44.functions.invoke("crearProductoInventario", { producto: productData, scope: tenantScope });
          const result = response?.data ?? response;
          if (!result?.success || !result?.producto) throw new Error(result?.error || `No fue posible crear ${productData.nombre}`);
          const product = result.producto;
          created++;
          if (openingStock > 0) {
            const result = await base44.functions.invoke("aplicarAjusteInventario", {
              producto_id: product.id, tipo: "apertura", cantidad: openingStock,
              motivo: "Apertura inicial por importación CSV", autorizado_por: "Importación de inventario",
              request_id: crypto.randomUUID()
            });
            if (result?.success !== true) throw new Error(result?.error || `No se pudo registrar la apertura de ${product.nombre}`);
            openings++;
          }
        }
        await queryClient.invalidateQueries({ queryKey: ["inventario"] });
        toast.success(`${created} productos importados; ${openings} aperturas registradas en kardex.`);
      } catch (error) {
        await queryClient.invalidateQueries({ queryKey: ["inventario"] });
        toast.error(error?.message || "La importación se interrumpió. Revisa los productos y aperturas ya procesados antes de reintentar.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const statsCards = [
    { label: "Total productos", value: items.length, color: "text-slate-700" },
    { label: "Stock Out", value: stockOutCount, color: "text-red-600", status: "out" },
    { label: "Stock Bajo", value: stockBajoCount, color: "text-amber-600", status: "low" },
    { label: "Categorías", value: [...new Set(items.map(i => i.categoria).filter(Boolean))].length, color: "text-teal-600" },
    { label: "Valor en Stock", value: fmt(valorStock), color: "text-green-700", small: true },
    { label: "Valor Ordenado", value: fmt(valorOrdenado), color: "text-blue-700", small: true },
  ];

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-slate-50">
      <Tabs defaultValue="inventarios" className="flex flex-col h-full">
        {/* Tab Bar */}
        <div className="bg-white border-b border-slate-200 px-4 flex items-center justify-between shrink-0 overflow-x-auto">
          <TabsList className="h-auto bg-transparent p-0 gap-0 flex-shrink-0">
            <TabsTrigger
              value="inventarios"
              className="rounded-none border-b-2 border-transparent data-[state=active]:border-teal-500 data-[state=active]:text-teal-700 data-[state=active]:bg-transparent px-5 py-3 text-sm font-medium text-slate-500 hover:text-slate-700"
            >
              <Package className="w-4 h-4 mr-2" />Inventarios
            </TabsTrigger>
            <TabsTrigger
              value="transacciones"
              className="rounded-none border-b-2 border-transparent data-[state=active]:border-teal-500 data-[state=active]:text-teal-700 data-[state=active]:bg-transparent px-5 py-3 text-sm font-medium text-slate-500 hover:text-slate-700"
            >
              <Search className="w-4 h-4 mr-2" />Transacciones
            </TabsTrigger>
            <TabsTrigger
              value="stocktake"
              className="rounded-none border-b-2 border-transparent data-[state=active]:border-teal-500 data-[state=active]:text-teal-700 data-[state=active]:bg-transparent px-5 py-3 text-sm font-medium text-slate-500 hover:text-slate-700"
            >
              <Package className="w-4 h-4 mr-2" />Conteo de Inventario
            </TabsTrigger>
            <TabsTrigger
              value="activos"
              className="rounded-none border-b-2 border-transparent data-[state=active]:border-teal-500 data-[state=active]:text-teal-700 data-[state=active]:bg-transparent px-5 py-3 text-sm font-medium text-slate-500 hover:text-slate-700"
            >
              <Cpu className="w-4 h-4 mr-2" />Activos Fijos
            </TabsTrigger>
          </TabsList>

          {/* Actions */}
          <div className="hidden lg:flex gap-2 py-2 flex-shrink-0 ml-2">

            <Button variant="outline" onClick={() => fileRef.current?.click()} className="rounded-xl gap-2 text-xs h-8"><Upload className="w-3.5 h-3.5" /> Importar CSV</Button>
            <Button variant="outline" onClick={() => exportCSV(filtered)} className="rounded-xl gap-2 text-xs h-8"><Download className="w-3.5 h-3.5" /> Exportar CSV</Button>
            <Button variant="outline" onClick={() => setShowAjuste(true)} className="rounded-xl gap-2 text-xs h-8 border-amber-300 text-amber-700 hover:bg-amber-50"><SlidersHorizontal className="w-3.5 h-3.5" /> Ajuste</Button>
            <Button onClick={() => { setEditId(null); setForm(empty); setShowForm(true); }} className="bg-teal-500 text-white rounded-xl gap-2 text-xs h-8"><Plus className="w-3.5 h-3.5" /> Agregar</Button>
          </div>
        </div>

        {/* Tab Content */}
        <TabsContent value="inventarios" className="flex-1 overflow-auto m-0 p-4 space-y-4">\n          <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={handleImport} />
          {/* Resumen: desplegable en móvil/tablet, visible en escritorio */}
          <div className="hidden lg:grid grid-cols-3 sm:grid-cols-6 gap-2">
            {statsCards.map(s => (
              <div key={s.label} onClick={() => s.status && setFilterStatus(filterStatus === s.status ? "all" : s.status)}
                className={`bg-white rounded-xl p-3 border border-slate-100 shadow-sm ${s.status ? "cursor-pointer hover:border-slate-300" : ""} ${filterStatus === s.status ? "ring-2 ring-teal-400" : ""}`}>
                <p className={`font-bold ${s.small ? "text-sm" : "text-xl"} ${s.color} leading-tight`}>{s.value}</p>
                <p className="text-xs text-slate-500 mt-0.5 leading-tight">{s.label}</p>
              </div>
            ))}
          </div>
          <div className="lg:hidden space-y-2">
            <Button type="button" variant="outline" onClick={() => setShowStatsMobile(v => !v)} className="w-full h-9 justify-between rounded-xl bg-white">
              <span className="text-xs font-medium">Resumen de inventario</span>
              {showStatsMobile ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </Button>
            {showStatsMobile && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {statsCards.map(s => (
                  <div key={s.label} onClick={() => s.status && setFilterStatus(filterStatus === s.status ? "all" : s.status)}
                    className={`bg-white rounded-xl p-3 border border-slate-100 shadow-sm ${s.status ? "cursor-pointer hover:border-slate-300" : ""} ${filterStatus === s.status ? "ring-2 ring-teal-400" : ""}`}>
                    <p className={`font-bold ${s.small ? "text-sm" : "text-xl"} ${s.color} leading-tight`}>{s.value}</p>
                    <p className="text-xs text-slate-500 mt-0.5 leading-tight">{s.label}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Barra y acciones compactas para móvil/tablet */}
          <div className="lg:hidden flex items-center gap-1.5">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar producto..." className="pl-9 rounded-xl h-9 text-sm" />
            </div>
            <Button type="button" variant="outline" size="icon" onClick={() => setShowAjuste(true)} aria-label="Ajuste de inventario" title="Ajuste de inventario" className="h-9 w-9 shrink-0 rounded-xl border-amber-300 text-amber-700"><SlidersHorizontal className="w-4 h-4" /></Button>
            <Button type="button" size="icon" onClick={() => { setEditId(null); setForm(empty); setShowForm(true); }} aria-label="Agregar producto" title="Agregar producto" className="h-9 w-9 shrink-0 rounded-xl bg-teal-500 text-white"><Plus className="w-4 h-4" /></Button>
            <Button type="button" variant="outline" size="icon" onClick={() => setShowMobileFilters(true)} aria-label="Filtros" title="Filtros" className={`h-9 w-9 shrink-0 rounded-xl ${filterCategoria !== "all" || filterOrigen !== "all" || filterStatus !== "all" ? "border-teal-500 bg-teal-50 text-teal-700" : ""}`}><SlidersHorizontal className="w-4 h-4" /></Button>
          </div>

          {/* Filtros en panel para móvil/tablet */}
          <Dialog open={showMobileFilters} onOpenChange={setShowMobileFilters}>
            <DialogContent className="max-w-md">
              <DialogHeader><DialogTitle>Filtros de inventario</DialogTitle></DialogHeader>
              <div className="space-y-4 pt-2">
                <div className="space-y-2">
                  <Label>Categoría</Label>
                  <Select value={filterCategoria} onValueChange={setFilterCategoria}>
                    <SelectTrigger className="rounded-xl"><SelectValue placeholder="Todas las categorías" /></SelectTrigger>
                    <SelectContent><SelectItem value="all">Todas las categorías</SelectItem>{categoriasProducto.map(c => <SelectItem key={c.id} value={c.nombre}>{c.nombre}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Origen</Label>
                  <Select value={filterOrigen} onValueChange={setFilterOrigen}>
                    <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="all">Todos los orígenes</SelectItem>{ORIGENES.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Estado del stock</Label>
                  <Select value={filterStatus} onValueChange={setFilterStatus}>
                    <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos</SelectItem><SelectItem value="out">Stock Out</SelectItem><SelectItem value="low">Stock Bajo</SelectItem><SelectItem value="high">Stock Alto</SelectItem><SelectItem value="ok">Normal</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Button type="button" variant="ghost" onClick={() => { setFilterCategoria("all"); setFilterOrigen("all"); setFilterStatus("all"); setSearch(""); }} className="w-full text-xs">Limpiar filtros y búsqueda</Button>
              </div>
            </DialogContent>
          </Dialog>

          {/* Filtros completos en escritorio */}
          <div className="hidden lg:block bg-white rounded-2xl border border-slate-100 shadow-sm p-3">
            <div className="flex flex-wrap gap-2 items-center">
              <div className="relative flex-1 min-w-[160px]">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por nombre o código..." className="pl-9 rounded-xl h-8 text-sm" />
              </div>
              <Select value={filterCategoria} onValueChange={setFilterCategoria}>
                <SelectTrigger className="rounded-xl h-8 text-xs w-40"><SelectValue placeholder="Categoría" /></SelectTrigger>
                <SelectContent><SelectItem value="all">Todas las categorías</SelectItem>{categoriasProducto.map(c => <SelectItem key={c.id} value={c.nombre}>{c.nombre}</SelectItem>)}</SelectContent>
              </Select>
              <Select value={filterOrigen} onValueChange={setFilterOrigen}>
                <SelectTrigger className="rounded-xl h-8 text-xs w-36"><SelectValue placeholder="Origen" /></SelectTrigger>
                <SelectContent><SelectItem value="all">Todos los orígenes</SelectItem>{ORIGENES.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
              </Select>
              <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger className="rounded-xl h-8 text-xs w-36"><SelectValue placeholder="Estado stock" /></SelectTrigger>
                <SelectContent><SelectItem value="all">Todos</SelectItem><SelectItem value="out">Stock Out</SelectItem><SelectItem value="low">Stock Bajo</SelectItem><SelectItem value="high">Stock Alto</SelectItem><SelectItem value="ok">Normal</SelectItem></SelectContent>
              </Select>
              {(filterCategoria !== "all" || filterOrigen !== "all" || filterStatus !== "all" || search) && (
                <Button variant="ghost" onClick={() => { setSearch(""); setFilterCategoria("all"); setFilterOrigen("all"); setFilterStatus("all"); }} className="h-8 text-xs text-slate-500 rounded-xl">Limpiar filtros</Button>
              )}
            </div>
          </div>

          {/* Separador y sección importar/exportar para móvil/tablet */}
          <div className="lg:hidden border-t border-slate-200 pt-3">
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" onClick={() => fileRef.current?.click()} className="flex-1 h-9 rounded-xl gap-2 text-xs"><Upload className="w-4 h-4" />Importar CSV</Button>
              <Button type="button" variant="outline" onClick={() => exportCSV(filtered)} className="flex-1 h-9 rounded-xl gap-2 text-xs"><Download className="w-4 h-4" />Exportar CSV</Button>
  
            </div>
          </div>

          {/* Table */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-x-auto">
            {isLoading ? (
              <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-teal-500" /></div>
            ) : filtered.length === 0 ? (
              <div className="text-center py-16 text-slate-400"><Package className="w-12 h-12 mx-auto mb-3 text-slate-200" /><p>No hay productos</p></div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs text-slate-500 uppercase bg-slate-50 border-b border-slate-100">
                    <th className="text-left py-3 px-3">Producto</th>
                    <th className="text-left py-3 px-2">Código</th>
                    <th className="text-right py-3 px-2">Stock</th>
                    <th className="text-right py-3 px-2">Ordenado</th>
                    <th className="text-right py-3 px-2">Mínimo</th>
                    <th className="text-right py-3 px-2">Máximo</th>
                    <th className="text-right py-3 px-2">P.Compra</th>
                    <th className="text-right py-3 px-2">P.Venta</th>
                    <th className="text-left py-3 px-2">Categoría</th>
                    <th className="text-left py-3 px-2">Unidad</th>
                    <th className="text-left py-3 px-2">Origen</th>
                    <th className="text-center py-3 px-2">Inventariable</th>
                    <th className="text-center py-3 px-2">Venta Pública</th>
                    <th className="text-center py-3 px-2">Comisión</th>
                    <th className="text-center py-3 px-2">Estado</th>
                    <th className="py-3 px-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(item => {
                    const status = getStockStatus(item);
                    const badge = STATUS_BADGE[status];
                    return (
                      <tr key={item.id} className="border-b border-slate-50 hover:bg-slate-50 cursor-pointer" onClick={() => openEdit(item)}>
                        <td className="py-2.5 px-3 font-medium text-slate-800 whitespace-nowrap">{item.nombre}</td>
                        <td className="py-2.5 px-2 text-slate-400 text-xs">{item.codigo || "—"}</td>
                        <td className="py-2.5 px-2 text-right font-semibold">
                          <span className={status === "out" ? "text-red-600" : status === "low" ? "text-amber-600" : "text-slate-800"}>{item.stock_actual ?? 0}</span>
                        </td>
                        <td className="py-2.5 px-2 text-right text-blue-600">{item.stock_ordenado ?? 0}</td>
                        <td className="py-2.5 px-2 text-right text-slate-500">{item.stock_minimo ?? 0}</td>
                        <td className="py-2.5 px-2 text-right text-slate-500">{item.stock_maximo ?? 0}</td>
                        <td className="py-2.5 px-2 text-right text-slate-600">{fmt(item.precio_compra)}</td>
                        <td className="py-2.5 px-2 text-right text-slate-700">{fmt(item.precio_venta)}</td>
                        <td className="py-2.5 px-2"><Badge className="text-xs bg-slate-100 text-slate-600">{item.categoria || "—"}</Badge></td>
                        <td className="py-2.5 px-2 text-slate-500 text-xs">{item.unidad || "—"}</td>
                        <td className="py-2.5 px-2 text-slate-500 text-xs">{item.origen || "—"}</td>
                        <td className="py-2.5 px-2 text-center">
                          <Badge className={`text-xs ${item.inventariable !== false ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-500"}`}>{item.inventariable !== false ? "Sí" : "No"}</Badge>
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          <Badge className={`text-xs ${item.venta_publica ? "bg-teal-100 text-teal-700" : "bg-slate-100 text-slate-500"}`}>{item.venta_publica ? "Sí" : "No"}</Badge>
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          <Badge className={`text-xs ${item.comision_venta ? "bg-purple-100 text-purple-700" : "bg-slate-100 text-slate-500"}`}>{item.comision_venta ? "Sí" : "No"}</Badge>
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          {badge ? (
                            <Badge onClick={() => setFilterStatus(filterStatus === status ? "all" : status)} className={`text-xs ${badge.className}`}>{badge.label}</Badge>
                          ) : <span className="text-xs text-slate-300">Normal</span>}
                        </td>
                        <td className="py-2.5 px-2">
                          <div className="flex gap-1 justify-end">
                            <button onClick={e => { e.stopPropagation(); openEdit(item); }} className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-teal-600"><Pencil className="w-3.5 h-3.5" /></button>
                            <button onClick={e => { e.stopPropagation(); deleteMutation.mutate(item.id); }} className="p-1.5 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-500"><Trash2 className="w-3.5 h-3.5" /></button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          <AjusteInventarioModal open={showAjuste} onClose={() => setShowAjuste(false)} items={items} />
        </TabsContent>

        <TabsContent value="transacciones" className="flex-1 overflow-auto m-0">
          <TransaccionesInventarioTab />
        </TabsContent>

        <TabsContent value="stocktake" className="flex-1 overflow-auto m-0">
          <ConteoFisicoTab />
        </TabsContent>

        <TabsContent value="activos" className="flex-1 overflow-auto m-0">
          <ActivosFijosTab />
        </TabsContent>
      </Tabs>

      {/* Lightbox */}
      {lightboxUrl && (
        <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center" onClick={() => setLightboxUrl(null)}>
          <div className="relative max-w-3xl max-h-[90vh] flex items-center gap-4" onClick={e => e.stopPropagation()}>
            {allFotos(form).length > 1 && (
              <button onClick={() => { const imgs = allFotos(form); const prev = (lightboxIndex - 1 + imgs.length) % imgs.length; setLightboxIndex(prev); setLightboxUrl(imgs[prev]); }}
                className="w-10 h-10 bg-white/20 hover:bg-white/40 rounded-full flex items-center justify-center text-white">
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            <img src={lightboxUrl} alt="foto ampliada" className="max-h-[85vh] max-w-full rounded-xl shadow-2xl object-contain" />
            {allFotos(form).length > 1 && (
              <button onClick={() => { const imgs = allFotos(form); const next = (lightboxIndex + 1) % imgs.length; setLightboxIndex(next); setLightboxUrl(imgs[next]); }}
                className="w-10 h-10 bg-white/20 hover:bg-white/40 rounded-full flex items-center justify-center text-white">
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
            <button onClick={() => setLightboxUrl(null)} className="absolute top-2 right-2 w-8 h-8 bg-white/20 hover:bg-white/40 rounded-full flex items-center justify-center text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Movimientos del Producto Modal */}
      <MovimientosProductoModal
        open={showTxModal}
        onOpenChange={setShowTxModal}
        inventarioId={editId}
        nombreProducto={form.nombre}
      />

      {/* Form Dialog */}
      <Dialog open={showForm} onOpenChange={o => { if (!o) { setShowForm(false); setEditId(null); setForm(empty); } }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center justify-between">
              <DialogTitle>{editId ? "Editar Producto" : "Nuevo Producto"}</DialogTitle>
              {editId && (
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowTxModal(true)}
                    className="rounded-xl gap-1.5 text-xs h-7 border-teal-200 text-teal-700 hover:bg-teal-50"
                  >
                    <List className="w-3.5 h-3.5" />Transacciones
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => window.open(`/TransaccionesProducto?id=${editId}&nombre=${encodeURIComponent(form.nombre)}`, "_blank")}
                    className="hidden sm:flex rounded-xl gap-1.5 text-xs h-7 border-slate-200 text-slate-600 hover:bg-slate-50"
                  >
                    Transacciones <ExternalLink className="w-3 h-3" />
                  </Button>
                </div>
              )}
            </div>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 mt-2">
            {/* Identificación */}
            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase mb-2">Identificación</p>
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2 flex items-start gap-4">
                  {editId && (
                    <div className="flex-1 bg-slate-50 rounded-xl p-3 border border-slate-100">
                      <div className="grid grid-cols-3 gap-x-4 gap-y-3">
                        <div><p className="text-xs text-slate-400 font-medium">Producto</p><p className="text-base font-bold text-teal-700 leading-tight mt-0.5 truncate">{form.nombre || "—"}</p></div>
                        <div><p className="text-xs text-slate-400 font-medium">Código</p><p className="text-base font-bold text-slate-700 leading-tight mt-0.5">{form.codigo || "—"}</p></div>
                        <div><p className="text-xs text-slate-400 font-medium">UM</p><p className="text-base font-bold text-indigo-600 leading-tight mt-0.5">{form.unidad || "—"}</p></div>
                        <div><p className="text-xs text-slate-400 font-medium">Peso (kg)</p><p className="text-base font-bold text-slate-700 leading-tight mt-0.5">{form.peso_neto !== "" && form.peso_neto != null ? form.peso_neto : "—"}</p></div>
                        <div><p className="text-xs text-slate-400 font-medium">P. Compra</p><p className="text-base font-bold text-amber-700 leading-tight mt-0.5">{form.precio_compra !== "" && form.precio_compra != null ? fmt(form.precio_compra) : "—"}</p></div>
                        <div><p className="text-xs text-slate-400 font-medium">P. Venta</p><p className="text-base font-bold text-green-700 leading-tight mt-0.5">{form.precio_venta !== "" && form.precio_venta != null ? fmt(form.precio_venta) : "—"}</p></div>
                      </div>
                    </div>
                  )}
                  <div className="flex flex-col gap-2 shrink-0">
                    <div className="flex gap-2">
                      {allFotos(form).map((url, i) => (
                        <div key={i} className="relative group w-20 h-20">
                          <img src={url} alt={`foto ${i+1}`} onClick={() => openLightbox(url)}
                            className="w-20 h-20 rounded-xl object-cover border border-slate-200 cursor-pointer hover:opacity-90 transition-opacity" />
                          <button type="button" onClick={() => removePhoto(url)}
                            className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 text-white rounded-full hidden group-hover:flex items-center justify-center shadow">
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                      {allFotos(form).length < 3 && (
                        <div onClick={() => photoInputRef.current?.click()}
                          className="w-20 h-20 rounded-xl border-2 border-dashed border-slate-200 flex flex-col items-center justify-center bg-slate-50 cursor-pointer hover:bg-teal-50 hover:border-teal-300 transition-colors">
                          {uploadingPhoto ? <Loader2 className="w-5 h-5 animate-spin text-teal-500" /> : <Camera className="w-6 h-6 text-slate-300" />}
                          <span className="text-xs text-slate-400 mt-1">{allFotos(form).length}/3</span>
                        </div>
                      )}
                    </div>
                    <input ref={photoInputRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
                    {allFotos(form).length >= 3 && <p className="text-xs text-slate-400 text-center">Máx. 3 fotos</p>}
                  </div>
                </div>
                <div className="col-span-2"><Label className="text-xs">Nombre *</Label><Input required value={form.nombre} onChange={e => setForm(p => ({ ...p, nombre: e.target.value }))} className="mt-1 rounded-xl" /></div>
                <div className="col-span-2"><Label className="text-xs">Descripción</Label><Input value={form.descripcion} onChange={e => setForm(p => ({ ...p, descripcion: e.target.value }))} className="mt-1 rounded-xl" placeholder="Descripción del producto..." /></div>
                <div>
                  <Label className="text-xs">Código</Label>
                  <div className="flex gap-1 mt-1">
                    <Input value={form.codigo} onChange={e => setForm(p => ({ ...p, codigo: e.target.value }))} className="rounded-xl" />
                    <Button type="button" variant="outline" onClick={() => {
                      const prefix = (form.categoria || "PRD").substring(0, 3).toUpperCase();
                      const rand = Math.random().toString(36).substring(2, 7).toUpperCase();
                      setForm(p => ({ ...p, codigo: `${prefix}-${rand}` }));
                    }} className="rounded-xl px-2.5 shrink-0 border-teal-200 text-teal-600 hover:bg-teal-50" title="Generar código automático">
                      <Wand2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
                <div><Label className="text-xs">Categoría</Label>
                  <Select value={form.categoria} onValueChange={v => setForm(p => ({ ...p, categoria: v }))}>
                    <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                    <SelectContent>{categoriasProducto.map(c => <SelectItem key={c.id} value={c.nombre}>{c.nombre}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div><Label className="text-xs">Marca</Label><Input value={form.marca} onChange={e => setForm(p => ({ ...p, marca: e.target.value }))} className="mt-1 rounded-xl" placeholder="Nombre de la marca" /></div>
                <div><Label className="text-xs">Proveedor</Label><Input value={form.proveedor} onChange={e => setForm(p => ({ ...p, proveedor: e.target.value }))} className="mt-1 rounded-xl" placeholder="Proveedor principal" /></div>
                <div><Label className="text-xs">Origen</Label>
                  <Select value={form.origen} onValueChange={v => setForm(p => ({ ...p, origen: v }))}>
                    <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
                    <SelectContent>{ORIGENES.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="col-span-2 flex flex-wrap gap-6 pt-2">
                  <div className="flex items-center gap-2">
                    <Switch id="inventariable" checked={form.inventariable} onCheckedChange={v => setForm(p => ({ ...p, inventariable: v }))} />
                    <Label htmlFor="inventariable" className="text-xs cursor-pointer">Inventariable</Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch id="venta_publica" checked={form.venta_publica} onCheckedChange={v => setForm(p => ({ ...p, venta_publica: v }))} />
                    <Label htmlFor="venta_publica" className="text-xs cursor-pointer">Venta Público</Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch id="comision_venta" checked={form.comision_venta} onCheckedChange={v => setForm(p => ({ ...p, comision_venta: v }))} />
                    <Label htmlFor="comision_venta" className="text-xs cursor-pointer">Comisión por venta</Label>
                  </div>
                </div>
              </div>
            </div>

            {/* Stock y Logística */}
            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase mb-2">Stock y Logística</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div><Label className="text-xs">Stock actual</Label><Input type="number" value={form.stock_actual} readOnly disabled className="mt-1 rounded-xl bg-slate-100 cursor-not-allowed" /></div>
                <div><Label className="text-xs">Ordenado</Label><Input type="number" value={form.stock_ordenado} readOnly disabled className="mt-1 rounded-xl bg-slate-100 cursor-not-allowed" /></div>
                <div><Label className="text-xs">Mínimo</Label><Input type="number" value={form.stock_minimo} onChange={e => setForm(p => ({ ...p, stock_minimo: e.target.value }))} className="mt-1 rounded-xl" /></div>
                <div><Label className="text-xs">Máximo</Label><Input type="number" value={form.stock_maximo} onChange={e => setForm(p => ({ ...p, stock_maximo: e.target.value }))} className="mt-1 rounded-xl" /></div>
                <div>
                  <Label className="text-xs">Unidad de Medida</Label>
                  <Select value={form.unidad} onValueChange={v => setForm(p => ({ ...p, unidad: v }))}>
                    <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar..." /></SelectTrigger>
                    <SelectContent>
                      {unidadesMedida.map(u => <SelectItem key={u.id} value={u.um}>{u.um}{u.descripcion ? ` — ${u.descripcion}` : ""}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div><Label className="text-xs">Paquete</Label><Input value={form.paquete} onChange={e => setForm(p => ({ ...p, paquete: e.target.value }))} className="mt-1 rounded-xl" placeholder="Ej: Caja x 12" /></div>
                <div className="col-span-2"><Label className="text-xs">Lead Time (días)</Label><Input type="number" min="0" value={form.leadtime} onChange={e => setForm(p => ({ ...p, leadtime: e.target.value }))} className="mt-1 rounded-xl" placeholder="Días de entrega" /></div>
              </div>
            </div>

            {/* Precios */}
            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase mb-2">Precios</p>
              <div className="grid grid-cols-2 gap-3">
                <div><Label className="text-xs">Precio compra</Label><Input type="number" value={form.precio_compra} onChange={e => setForm(p => ({ ...p, precio_compra: e.target.value }))} className="mt-1 rounded-xl" /></div>
                <div><Label className={`text-xs ${!form.venta_publica ? "text-slate-300" : ""}`}>Precio venta {!form.venta_publica && <span className="text-slate-300">(activar Venta Público)</span>}</Label><Input type="number" disabled={!form.venta_publica} value={form.precio_venta} onChange={e => setForm(p => ({ ...p, precio_venta: e.target.value }))} className="mt-1 rounded-xl disabled:opacity-40" /></div>
              </div>
            </div>

            {/* Dimensiones */}
            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase mb-2">Dimensiones físicas</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div><Label className="text-xs">Peso neto (kg)</Label><Input type="number" step="0.01" value={form.peso_neto} onChange={e => setForm(p => ({ ...p, peso_neto: e.target.value }))} className="mt-1 rounded-xl" /></div>
                <div><Label className="text-xs">Largo (cm)</Label><Input type="number" step="0.01" value={form.largo} onChange={e => setForm(p => ({ ...p, largo: e.target.value }))} className="mt-1 rounded-xl" /></div>
                <div><Label className="text-xs">Ancho (cm)</Label><Input type="number" step="0.01" value={form.ancho} onChange={e => setForm(p => ({ ...p, ancho: e.target.value }))} className="mt-1 rounded-xl" /></div>
                <div><Label className="text-xs">Alto (cm)</Label><Input type="number" step="0.01" value={form.alto} onChange={e => setForm(p => ({ ...p, alto: e.target.value }))} className="mt-1 rounded-xl" /></div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="outline" onClick={() => setShowForm(false)} className="rounded-xl">Cancelar</Button>
              <Button type="submit" disabled={saveMutation.isPending} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Guardar"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}