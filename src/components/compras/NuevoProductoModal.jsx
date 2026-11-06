import { useState } from "react";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { base44 } from "@/api/base44Client";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useTenant } from "@/lib/TenantContext";

const CATEGORIAS = ["Insumo", "Producto cosméticos", "Producto venta", "Equipamiento menor", "Otro"];

export default function NuevoProductoModal({ open, onClose, onCreated }) {
  const qc = useQueryClient();
  const { tenant, empresa, sede } = useTenant();
  const [saving, setSaving] = useState(false);
  const initialForm = { nombre: "", codigo: "", categoria: "", unidad: "", precio_compra: "", precio_venta: "", stock_minimo: "0", stock_maximo: "0", origen: "Compra", inventariable: true, venta_publica: false, comision_venta: false };
  const [form, setForm] = useState(initialForm);

  const f = (k) => (v) => setForm(p => ({ ...p, [k]: v }));

  const handleSave = async () => {
    if (!form.nombre) return toast.error("Nombre requerido");
    setSaving(true);
    try {
      const response = await base44.functions.invoke("crearProductoInventario", {
        producto: {
          ...form,
          precio_compra: Number(form.precio_compra) || 0,
          precio_venta: Number(form.precio_venta) || 0,
          stock_minimo: Number(form.stock_minimo) || 0,
          stock_maximo: Number(form.stock_maximo) || 0,
        },
        scope: { tenant_id: tenant?.id, empresa_id: empresa?.id, sede_id: sede?.id }
      });
      const result = response?.data ?? response;
      if (!result?.success || !result?.producto) throw new Error(result?.error || "No fue posible crear el producto.");
      qc.invalidateQueries({ queryKey: ["inventario"] });
      toast.success("Producto creado");
      onCreated?.(result.producto);
      onClose();
      setForm(initialForm);
    } catch (error) {
      toast.error(error?.message || "No fue posible crear el producto.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Crear Nuevo Producto</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3 mt-2">
          <div className="col-span-2"><Label className="text-xs">Nombre *</Label><Input value={form.nombre} onChange={e => setForm(p => ({ ...p, nombre: e.target.value }))} className="mt-1 rounded-xl" /></div>
          <div><Label className="text-xs">Código</Label><Input value={form.codigo} onChange={e => setForm(p => ({ ...p, codigo: e.target.value }))} className="mt-1 rounded-xl" /></div>
          <div><Label className="text-xs">Categoría</Label>
            <Select value={form.categoria} onValueChange={f("categoria")}>
              <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
              <SelectContent>{CATEGORIAS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div><Label className="text-xs">Unidad</Label><Input value={form.unidad} onChange={e => setForm(p => ({ ...p, unidad: e.target.value }))} placeholder="ml, unidad..." className="mt-1 rounded-xl" /></div>
          <div><Label className="text-xs">Precio Compra</Label><Input type="number" value={form.precio_compra} onChange={e => setForm(p => ({ ...p, precio_compra: e.target.value }))} className="mt-1 rounded-xl" /></div>
          <div><Label className={`text-xs ${!form.venta_publica ? "text-slate-300" : ""}`}>Precio Venta</Label><Input type="number" disabled={!form.venta_publica} value={form.precio_venta} onChange={e => setForm(p => ({ ...p, precio_venta: e.target.value }))} className="mt-1 rounded-xl disabled:opacity-40" /></div>
          <div><Label className="text-xs">Stock Mínimo</Label><Input type="number" value={form.stock_minimo} onChange={e => setForm(p => ({ ...p, stock_minimo: e.target.value }))} className="mt-1 rounded-xl" /></div>
          <div><Label className="text-xs">Stock Máximo</Label><Input type="number" value={form.stock_maximo} onChange={e => setForm(p => ({ ...p, stock_maximo: e.target.value }))} className="mt-1 rounded-xl" /></div>
        </div>
        <div className="flex flex-wrap gap-6 mt-3 mb-1">
          <div className="flex items-center gap-2">
            <Switch id="nm-inventariable" checked={form.inventariable} onCheckedChange={v => setForm(p => ({ ...p, inventariable: v }))} />
            <Label htmlFor="nm-inventariable" className="text-xs cursor-pointer">Inventariable</Label>
          </div>
          <div className="flex items-center gap-2">
            <Switch id="nm-venta-publica" checked={form.venta_publica} onCheckedChange={v => setForm(p => ({ ...p, venta_publica: v, precio_venta: v ? p.precio_venta : "" }))} />
            <Label htmlFor="nm-venta-publica" className="text-xs cursor-pointer">Venta Público</Label>
          </div>
          <div className="flex items-center gap-2">
            <Switch id="nm-comision" checked={form.comision_venta} onCheckedChange={v => setForm(p => ({ ...p, comision_venta: v }))} />
            <Label htmlFor="nm-comision" className="text-xs cursor-pointer">Comisión por venta</Label>
          </div>
        </div>
        <div className="flex justify-end gap-2 mt-3">
          <Button variant="outline" onClick={onClose} className="rounded-xl">Cancelar</Button>
          <Button onClick={handleSave} disabled={saving} className="rounded-xl bg-teal-500 text-white">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Crear Producto"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}