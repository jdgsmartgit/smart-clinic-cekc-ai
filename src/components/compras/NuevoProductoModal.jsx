import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { base44 } from "@/api/base44Client";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

const CATEGORIAS = ["Insumo", "Producto cosméticos", "Producto venta", "Equipamiento menor", "Otro"];

export default function NuevoProductoModal({ open, onClose, onCreated }) {
  const qc = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ nombre: "", codigo: "", categoria: "", unidad: "", precio_compra: "", precio_venta: "", stock_actual: "0", stock_minimo: "0", stock_maximo: "0", origen: "Compra", inventariable: true });

  const f = (k) => (v) => setForm(p => ({ ...p, [k]: v }));

  const handleSave = async () => {
    if (!form.nombre) return toast.error("Nombre requerido");
    setSaving(true);
    const prod = await base44.entities.Inventario.create({
      ...form,
      precio_compra: Number(form.precio_compra) || 0,
      precio_venta: Number(form.precio_venta) || 0,
      stock_actual: Number(form.stock_actual) || 0,
      stock_minimo: Number(form.stock_minimo) || 0,
      stock_maximo: Number(form.stock_maximo) || 0,
    });
    qc.invalidateQueries({ queryKey: ["inventario"] });
    toast.success("Producto creado");
    setSaving(false);
    onCreated?.(prod);
    onClose();
    setForm({ nombre: "", codigo: "", categoria: "", unidad: "", precio_compra: "", precio_venta: "", stock_actual: "0", stock_minimo: "0", stock_maximo: "0", origen: "Compra", inventariable: true });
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
          <div><Label className="text-xs">Precio Venta</Label><Input type="number" value={form.precio_venta} onChange={e => setForm(p => ({ ...p, precio_venta: e.target.value }))} className="mt-1 rounded-xl" /></div>
          <div><Label className="text-xs">Stock Mínimo</Label><Input type="number" value={form.stock_minimo} onChange={e => setForm(p => ({ ...p, stock_minimo: e.target.value }))} className="mt-1 rounded-xl" /></div>
          <div><Label className="text-xs">Stock Máximo</Label><Input type="number" value={form.stock_maximo} onChange={e => setForm(p => ({ ...p, stock_maximo: e.target.value }))} className="mt-1 rounded-xl" /></div>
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