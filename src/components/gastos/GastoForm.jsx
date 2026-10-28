import { useState, useEffect, useRef } from "react";
import { useTenant } from "@/lib/TenantContext";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Paperclip, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useRegional } from "@/lib/RegionalContext";

function getTodayInTz(tz) {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    return parts; // en-CA gives YYYY-MM-DD directly
  } catch {
    return new Date().toISOString().split("T")[0];
  }
}

function SearchableInput({ value, onChange, options, placeholder, displayKey = "nombre" }) {
  const [query, setQuery] = useState(value || "");
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => { setQuery(value || ""); }, [value]);

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const filtered = options.filter(o =>
    (typeof o === "string" ? o : o[displayKey] || "").toLowerCase().includes(query.toLowerCase())
  );

  const handleSelect = (opt) => {
    const label = typeof opt === "string" ? opt : opt[displayKey];
    setQuery(label);
    onChange(opt);
    setOpen(false);
  };

  return (
    <div ref={ref} className="relative">
      <Input
        value={query}
        onChange={e => { setQuery(e.target.value); onChange(null); setOpen(true); }}
        onFocus={() => setOpen(true)}
        placeholder={placeholder}
        className="rounded-xl"
      />
      {open && filtered.length > 0 && (
        <ul className="absolute z-50 mt-1 w-full bg-white border border-slate-200 rounded-xl shadow-lg max-h-48 overflow-y-auto text-sm">
          {filtered.map((opt, i) => {
            const label = typeof opt === "string" ? opt : opt[displayKey];
            return (
              <li key={i} onMouseDown={() => handleSelect(opt)} className="px-3 py-2 cursor-pointer hover:bg-slate-50">
                {label}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function GastoForm({ open, onClose, gasto = null, onSaved, ordenCompraId = null, ordenCompraNumero = null }) {
  const qc = useQueryClient();
  const isEdit = !!gasto;
  const { config: regionalConfig } = useRegional();
  const { tenant, empresa, sede } = useTenant();
  const tenantScope = { tenant_id: tenant?.id || null, empresa_id: empresa?.id || null, sede_id: sede?.id || null };
  const todayLocal = getTodayInTz(regionalConfig?.zona_horaria || "America/Bogota");

  const { data: categorias = [] } = useQuery({ queryKey: ["categorias_gasto"], queryFn: () => base44.entities.CategoriaGasto.list() });
  const { data: proveedores = [] } = useQuery({ queryKey: ["proveedores"], queryFn: () => base44.entities.Proveedor.list() });
  const { data: gastosCount = [] } = useQuery({ queryKey: ["gastos_count"], queryFn: () => base44.entities.Gasto.list() });
  const areaFiltro = { tenant_id: tenant?.id, empresa_id: empresa?.id, sede_id: sede?.id };
  const scopeCosteoReady = Object.values(areaFiltro).every(Boolean);
  const { data: areasCosteo = [] } = useQuery({
    queryKey: ["areas_costeo_gastos", areaFiltro],
    queryFn: async () => { const r = await base44.entities.ConfiguracionAreaCosteo.filter({ ...areaFiltro, activo: true }); return r.items ?? r; },
    enabled: scopeCosteoReady,
  });
  const { data: reglasCosteoGasto = [] } = useQuery({
    queryKey: ["config_costeo_gastos_form", areaFiltro],
    queryFn: async () => { const r = await base44.entities.ConfiguracionCosteoGasto.filter({ ...areaFiltro, activo: true }, { limit: 20 }); return r.items ?? r; },
    enabled: scopeCosteoReady,
  });
  const reglasCosteo = reglasCosteoGasto[0] || {};
  const estadosCosteo = reglasCosteo.estados_costeo?.length ? reglasCosteo.estados_costeo : [{codigo:"PENDIENTE_CLASIFICAR",nombre:"Pendiente de clasificar"},{codigo:"INCLUIR",nombre:"Incluir en costeo"},{codigo:"EXCLUIR",nombre:"Excluir del costeo"}];
  const naturalezasCosteo = reglasCosteo.naturalezas?.length ? reglasCosteo.naturalezas : [{codigo:"DIRECTO",nombre:"Costo directo"},{codigo:"INDIRECTO_COMPARTIDO",nombre:"Indirecto compartido"},{codigo:"OTRO",nombre:"Otro / requiere revisión"}];
  const metodosCosteo = reglasCosteo.metodos_distribucion?.length ? reglasCosteo.metodos_distribucion : [{codigo:"DIRECTO_AREA",nombre:"Asignación directa a área"},{codigo:"AREA_M2",nombre:"Por metros cuadrados"},{codigo:"MINUTOS_PRODUCTIVOS",nombre:"Por minutos productivos"}];

  const [form, setForm] = useState({
    fecha: gasto?.fecha || todayLocal,
    categoria: gasto?.categoria || "",
    proveedor_id: gasto?.proveedor_id || "",
    proveedor_nombre: gasto?.proveedor_nombre || "",
    descripcion: gasto?.descripcion || "",
    observaciones: gasto?.observaciones || "",
    valor: gasto?.valor || "",
    metodo_pago: gasto?.metodo_pago || "Efectivo",
    estado: gasto?.estado || "Pagado",
    sede: gasto?.sede || "",
    costeo_estado: gasto?.costeo_estado || "PENDIENTE_CLASIFICAR",
    costeo_naturaleza: gasto?.costeo_naturaleza || "",
    costeo_metodo_distribucion: gasto?.costeo_metodo_distribucion || "",
    costeo_area_id: gasto?.costeo_area_id || "",
    costeo_periodo: gasto?.costeo_periodo || "",
  });
  const [uploadingFile, setUploadingFile] = useState(false);
  const [comprobanteUrl, setComprobanteUrl] = useState(gasto?.comprobante_url || "");

  useEffect(() => {
    setForm({
      fecha: gasto?.fecha || todayLocal,
      categoria: gasto?.categoria || "",
      proveedor_id: gasto?.proveedor_id || "",
      proveedor_nombre: gasto?.proveedor_nombre || "",
      descripcion: gasto?.descripcion || "",
      observaciones: gasto?.observaciones || "",
      valor: gasto?.valor || "",
      metodo_pago: gasto?.metodo_pago || "Efectivo",
      estado: gasto?.estado || "Pagado",
      sede: gasto?.sede || "",
      costeo_estado: gasto?.costeo_estado || "PENDIENTE_CLASIFICAR",
      costeo_naturaleza: gasto?.costeo_naturaleza || "",
      costeo_metodo_distribucion: gasto?.costeo_metodo_distribucion || "",
      costeo_area_id: gasto?.costeo_area_id || "",
      costeo_periodo: gasto?.costeo_periodo || "",
    });
    setComprobanteUrl(gasto?.comprobante_url || "");
  }, [gasto, open]);

  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));

  const handleProveedorChange = (pid) => {
    const prov = proveedores.find(p => p.id === pid);
    set("proveedor_id", pid);
    set("proveedor_nombre", prov ? prov.nombre : "");
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploadingFile(true);
    const { file_url } = await base44.integrations.Core.UploadFile({ file });
    setComprobanteUrl(file_url);
    setUploadingFile(false);
    toast.success("Comprobante adjuntado");
  };

  const mutation = useMutation({
    mutationFn: async () => {
      if (!form.categoria) throw new Error("La categoría es obligatoria");
      if (!form.valor || +form.valor <= 0) throw new Error("El valor debe ser mayor a 0");
      let nextNum = 1;
      if (!isEdit) {
        gastosCount.forEach(g => {
          const match = (g.numero || "").match(/GAS-(\d+)/);
          if (match) nextNum = Math.max(nextNum, parseInt(match[1]) + 1);
        });
      }
      const numero = isEdit ? gasto.numero : `GAS-${String(nextNum).padStart(5, "0")}`;
      const origen = ordenCompraId ? "Compra" : "Manual";
      const data = { ...form, valor: +form.valor, origen, numero, comprobante_url: comprobanteUrl };
      if (ordenCompraId && !isEdit) {
        data.compra_id = ordenCompraId;
        if (!data.descripcion && ordenCompraNumero) data.descripcion = `Gasto asociado a OC ${ordenCompraNumero}`;
      }
      if (isEdit) return base44.entities.Gasto.update(gasto.id, data);
      return base44.entities.Gasto.create({ ...data, ...tenantScope });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["gastos"] });
      qc.invalidateQueries({ queryKey: ["gastos_count"] });
      toast.success(isEdit ? "Gasto actualizado" : "Gasto registrado");
      onSaved?.();
      onClose();
    },
    onError: (err) => toast.error(err.message),
  });

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Editar Gasto" : "Registrar Gasto"}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Fecha *</Label>
              <Input type="date" value={form.fecha} onChange={e => set("fecha", e.target.value)} className="rounded-xl" />
            </div>
            <div>
              <Label className="text-xs">Valor (COP) *</Label>
              <Input type="number" min={1} value={form.valor} onChange={e => set("valor", e.target.value)} placeholder="0" className="rounded-xl" />
            </div>
          </div>

          <div>
            <Label className="text-xs">Categoría *</Label>
            <SearchableInput
              value={form.categoria}
              onChange={opt => set("categoria", typeof opt === "string" ? opt : opt?.nombre || "")}
              options={categorias.filter(c => c.activa !== false).map(c => c.nombre)}
              placeholder="Buscar categoría..."
            />
          </div>

          <div>
            <Label className="text-xs">Proveedor</Label>
            <SearchableInput
              value={form.proveedor_nombre}
              onChange={opt => {
                if (!opt) { set("proveedor_id", ""); set("proveedor_nombre", ""); return; }
                if (typeof opt === "object" && opt.id) {
                  set("proveedor_id", opt.id);
                  set("proveedor_nombre", opt.nombre);
                } else {
                  set("proveedor_id", "");
                  set("proveedor_nombre", typeof opt === "string" ? opt : "");
                }
              }}
              options={proveedores.filter(p => p.activo !== false)}
              placeholder="Buscar proveedor..."
            />
          </div>

          <div>
            <Label className="text-xs">Descripción</Label>
            <Input value={form.descripcion} onChange={e => set("descripcion", e.target.value)} placeholder="Descripción del gasto..." className="rounded-xl" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Método de Pago</Label>
              <Select value={form.metodo_pago} onValueChange={v => set("metodo_pago", v)}>
                <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["Efectivo", "Transferencia", "Tarjeta", "Cheque", "Otro"].map(m => (
                    <SelectItem key={m} value={m}>{m}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Estado</Label>
              <Select value={form.estado} onValueChange={v => set("estado", v)}>
                <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["Pagado", "Pendiente", "Anulado"].map(e => (
                    <SelectItem key={e} value={e}>{e}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="rounded-xl border border-teal-100 bg-teal-50/50 p-4 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-800">Clasificación para costeo</h3>
              <p className="text-xs text-slate-500 mt-1">No modifica el registro contable. Solo los gastos clasificados como incluidos podrán considerarse en la distribución futura.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Estado de costeo</Label>
                <Select value={form.costeo_estado} onValueChange={v => set("costeo_estado", v)}>
                  <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {estadosCosteo.map(o => <SelectItem key={o.codigo} value={o.codigo}>{o.nombre}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Naturaleza</Label>
                <Select value={form.costeo_naturaleza || "sin_clasificar"} onValueChange={v => set("costeo_naturaleza", v === "sin_clasificar" ? "" : v)}>
                  <SelectTrigger className="rounded-xl"><SelectValue placeholder="Sin clasificar" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sin_clasificar">Sin clasificar</SelectItem>
                    {naturalezasCosteo.map(o => <SelectItem key={o.codigo} value={o.codigo}>{o.nombre}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Método de distribución</Label>
                <Select value={form.costeo_metodo_distribucion || "sin_metodo"} onValueChange={v => set("costeo_metodo_distribucion", v === "sin_metodo" ? "" : v)}>
                  <SelectTrigger className="rounded-xl"><SelectValue placeholder="Sin definir" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sin_metodo">Sin definir</SelectItem>
                    {metodosCosteo.map(o => <SelectItem key={o.codigo} value={o.codigo}>{o.nombre}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Área directa (si aplica)</Label>
                <Select value={form.costeo_area_id || "sin_area"} onValueChange={v => set("costeo_area_id", v === "sin_area" ? "" : v)}>
                  <SelectTrigger className="rounded-xl"><SelectValue placeholder="Sin asignar" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sin_area">Sin asignar</SelectItem>
                    {areasCosteo.map(a => <SelectItem key={a.id} value={a.id}>{a.nombre_area}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Período de costeo</Label>
                <Input type="month" value={form.costeo_periodo} onChange={e => set("costeo_periodo", e.target.value)} className="rounded-xl" />
              </div>
            </div>
          </div>

          <div>
            <Label className="text-xs">Observaciones</Label>
            <Textarea value={form.observaciones} onChange={e => set("observaciones", e.target.value)} placeholder="Notas adicionales..." className="rounded-xl resize-none" rows={2} />
          </div>

          {/* Comprobante */}
          <div>
            <Label className="text-xs">Comprobante</Label>
            <div className="mt-1 flex items-center gap-3">
              <label className="flex items-center gap-2 cursor-pointer px-4 py-2 border border-dashed border-slate-300 rounded-xl hover:bg-slate-50 text-sm text-slate-600 transition-colors">
                {uploadingFile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Paperclip className="w-4 h-4" />}
                {uploadingFile ? "Subiendo..." : "Adjuntar archivo"}
                <input type="file" className="hidden" onChange={handleFileUpload} accept="image/*,.pdf" />
              </label>
              {comprobanteUrl && (
                <a href={comprobanteUrl} target="_blank" rel="noreferrer" className="text-xs text-teal-600 underline">Ver comprobante</a>
              )}
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <Button variant="outline" onClick={onClose} className="flex-1 rounded-xl">Cancelar</Button>
            <Button onClick={() => mutation.mutate()} disabled={mutation.isPending} className="flex-1 rounded-xl bg-teal-500 hover:bg-teal-600 text-white">
              {mutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : isEdit ? "Actualizar" : "Registrar"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}