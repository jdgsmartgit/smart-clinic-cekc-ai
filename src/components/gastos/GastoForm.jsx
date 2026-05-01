import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Paperclip, Loader2, ChevronDown, X } from "lucide-react";
import { toast } from "sonner";

function SearchableSelect({ value, onChange, options, placeholder, displayKey = "label", valueKey = "value" }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  const selected = options.find(o => o[valueKey] === value);

  useEffect(() => {
    const handleClick = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const filtered = options.filter(o => (o[displayKey] || "").toLowerCase().includes(query.toLowerCase()));

  const handleSelect = (opt) => {
    onChange(opt[valueKey], opt);
    setQuery("");
    setOpen(false);
  };

  const handleClear = (e) => {
    e.stopPropagation();
    onChange("", null);
    setQuery("");
  };

  return (
    <div className="relative" ref={ref}>
      <div
        className="flex h-9 w-full items-center justify-between rounded-xl border border-input bg-transparent px-3 py-2 text-sm shadow-sm cursor-pointer"
        onClick={() => { setOpen(o => !o); }}
      >
        <span className={selected ? "text-foreground" : "text-muted-foreground"}>
          {selected ? selected[displayKey] : placeholder}
        </span>
        <div className="flex items-center gap-1">
          {value && <X className="w-3.5 h-3.5 text-slate-400 hover:text-slate-600" onClick={handleClear} />}
          <ChevronDown className="w-4 h-4 opacity-50" />
        </div>
      </div>
      {open && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
          <div className="p-2 border-b border-slate-100">
            <input
              autoFocus
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Buscar..."
              className="w-full text-sm px-2 py-1 outline-none bg-transparent placeholder:text-slate-400"
            />
          </div>
          <div className="max-h-48 overflow-y-auto">
            {filtered.length === 0 ? (
              <div className="px-3 py-2 text-sm text-slate-400">Sin resultados</div>
            ) : (
              filtered.map((opt, i) => (
                <div
                  key={i}
                  onClick={() => handleSelect(opt)}
                  className={`px-3 py-2 text-sm cursor-pointer hover:bg-slate-50 ${opt[valueKey] === value ? "bg-teal-50 text-teal-700 font-medium" : "text-slate-700"}`}
                >
                  {opt[displayKey]}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function GastoForm({ open, onClose, gasto = null, onSaved, ordenCompraId = null, ordenCompraNumero = null }) {
  const qc = useQueryClient();
  const isEdit = !!gasto;

  const { data: categorias = [] } = useQuery({ queryKey: ["categorias_gasto"], queryFn: () => base44.entities.CategoriaGasto.list() });
  const { data: proveedores = [] } = useQuery({ queryKey: ["proveedores"], queryFn: () => base44.entities.Proveedor.list() });
  const { data: gastosCount = [] } = useQuery({ queryKey: ["gastos_count"], queryFn: () => base44.entities.Gasto.list() });

  const [form, setForm] = useState({
    fecha: gasto?.fecha || new Date().toISOString().split("T")[0],
    categoria: gasto?.categoria || "",
    proveedor_id: gasto?.proveedor_id || "",
    proveedor_nombre: gasto?.proveedor_nombre || "",
    descripcion: gasto?.descripcion || "",
    observaciones: gasto?.observaciones || "",
    valor: gasto?.valor || "",
    metodo_pago: gasto?.metodo_pago || "Efectivo",
    estado: gasto?.estado || "Pagado",
    sede: gasto?.sede || "",
  });
  const [uploadingFile, setUploadingFile] = useState(false);
  const [comprobanteUrl, setComprobanteUrl] = useState(gasto?.comprobante_url || "");

  useEffect(() => {
    setForm({
      fecha: gasto?.fecha || new Date().toISOString().split("T")[0],
      categoria: gasto?.categoria || "",
      proveedor_id: gasto?.proveedor_id || "",
      proveedor_nombre: gasto?.proveedor_nombre || "",
      descripcion: gasto?.descripcion || "",
      observaciones: gasto?.observaciones || "",
      valor: gasto?.valor || "",
      metodo_pago: gasto?.metodo_pago || "Efectivo",
      estado: gasto?.estado || "Pagado",
      sede: gasto?.sede || "",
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
      return base44.entities.Gasto.create(data);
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
            <SearchableSelect
              value={form.categoria}
              onChange={(v) => set("categoria", v)}
              options={categorias.filter(c => c.activa !== false).map(c => ({ label: c.nombre, value: c.nombre }))}
              placeholder="Seleccionar categoría"
            />
          </div>

          <div>
            <Label className="text-xs">Proveedor</Label>
            <SearchableSelect
              value={form.proveedor_id}
              onChange={(v, opt) => { set("proveedor_id", v || ""); set("proveedor_nombre", opt?.nombre || ""); }}
              options={[{ label: "Sin proveedor", value: "", nombre: "" }, ...proveedores.filter(p => p.activo !== false).map(p => ({ label: p.nombre, value: p.id, nombre: p.nombre }))]}
              placeholder="Seleccionar proveedor"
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