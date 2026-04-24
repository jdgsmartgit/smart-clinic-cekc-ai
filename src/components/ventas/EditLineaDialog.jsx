import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Badge } from "@/components/ui/badge";

const fmt = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0 }).format(n || 0);

function calcDesc(item) {
  if (item.descuento_tipo === "Porcentaje") return (item.precio * item.cantidad) * (item.descuento_valor || 0) / 100;
  if (item.descuento_tipo === "Monto fijo") return item.descuento_valor || 0;
  return 0;
}

export default function EditLineaDialog({ linea, open, onClose, onSave }) {
  const [f, setF] = useState({});
  useEffect(() => { if (linea) setF({ ...linea }); }, [linea]);

  const { data: empleados = [] } = useQuery({ queryKey: ["empleados"], queryFn: () => base44.entities.Empleado.filter({ estado: "Activo" }) });
  const { data: impuestosDB = [] } = useQuery({ queryKey: ["impuestos"], queryFn: () => base44.entities.Impuesto.list() });
  const impuestosActivos = impuestosDB.filter(i => i.activo && (!i.aplica_a?.length || i.aplica_a.includes(linea?.tipo)));

  const descuento = calcDesc(f);
  const baseLinea = (f.precio || 0) * (f.cantidad || 1) - descuento + (f.cargos_linea || 0);
  const impuestoSeleccionado = impuestosActivos.find(i => i.id === f.impuesto_id);
  const montoImpuesto = impuestoSeleccionado ? baseLinea * (impuestoSeleccionado.porcentaje / 100) : 0;
  const totalLinea = baseLinea + montoImpuesto;

  if (!linea) return null;

  return (
    <Dialog open={open} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Editar Artículo</DialogTitle></DialogHeader>
        <div className="space-y-4 pt-2">
          <div><Label className="text-xs text-slate-500">Código de Artículo</Label><p className="text-sm text-slate-400 mt-1 font-mono">{f.codigo || "—"}</p></div>
          <div><Label className="text-xs text-slate-500">Nombre del Artículo</Label><p className="text-sm font-medium text-slate-700 mt-1">{f.nombre}</p></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label className="text-xs">Precio</Label><Input type="number" value={f.precio || ""} onChange={e => setF(p=>({...p, precio: +e.target.value}))} className="mt-1 rounded-xl" /></div>
            <div>
               <Label className="text-xs">Cantidad</Label>
               <Input
                 type="number" min={1}
                 max={f.stock !== undefined && f.stock !== null ? f.stock : undefined}
                 value={f.cantidad || 1}
                 onChange={e => {
                   const val = +e.target.value;
                   const maxStock = f.stock !== undefined && f.stock !== null ? f.stock : Infinity;
                   setF(p => ({...p, cantidad: Math.min(Math.max(1, val), maxStock)}));
                 }}
                 className="mt-1 rounded-xl"
               />
               {f.stock !== undefined && f.stock !== null && (
                 <p className={`text-xs mt-1 ${(f.cantidad || 1) >= f.stock ? "text-orange-500 font-medium" : "text-slate-400"}`}>
                   Stock disponible: {f.stock}
                 </p>
               )}
             </div>
          </div>
          <div>
            <Label className="text-xs">Descuento de Línea</Label>
            <Select value={f.descuento_tipo || "Sin descuento"} onValueChange={v => setF(p=>({...p, descuento_tipo: v, descuento_valor: 0}))}>
              <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
              <SelectContent>{["Sin descuento","Porcentaje","Monto fijo"].map(t=><SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
            </Select>
            {f.descuento_tipo && f.descuento_tipo !== "Sin descuento" && (
              <>
                <Input type="number" min={0} value={f.descuento_valor || ""} onChange={e => setF(p=>({...p, descuento_valor: +e.target.value}))} placeholder={f.descuento_tipo === "Porcentaje" ? "%" : "Valor"} className="mt-2 rounded-xl" />
                {descuento > 0 && <p className="text-sm text-red-500 font-medium mt-1">Descuento: -{fmt(descuento)}</p>}
              </>
            )}
          </div>
          <div><Label className="text-xs">Descuento autorizado por</Label><Input value={f.descuento_autorizado || ""} onChange={e => setF(p=>({...p, descuento_autorizado: e.target.value}))} className="mt-1 rounded-xl" /></div>
          <div><Label className="text-xs">Cargos de Línea</Label><Input type="number" min={0} value={f.cargos_linea || ""} onChange={e => setF(p=>({...p, cargos_linea: +e.target.value}))} className="mt-1 rounded-xl" /></div>
          <div>
            <Label className="text-xs">Vendedor</Label>
            <Select value={f.vendedor || ""} onValueChange={v => setF(p=>({...p, vendedor: v}))}>
              <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar..." /></SelectTrigger>
              <SelectContent>{empleados.map(e=><SelectItem key={e.id} value={`${e.nombre} ${e.apellido}`}>{e.nombre} {e.apellido}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Impuesto</Label>
            <Select value={f.impuesto_id || "ninguno"} onValueChange={v => setF(p=>({...p, impuesto_id: v === "ninguno" ? null : v}))}>
              <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Sin impuesto" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ninguno">Sin impuesto</SelectItem>
                {impuestosActivos.map(i => <SelectItem key={i.id} value={i.id}>{i.nombre} ({i.porcentaje}%)</SelectItem>)}
              </SelectContent>
            </Select>
            {impuestoSeleccionado && <p className="text-xs text-teal-600 mt-1">+{fmt(montoImpuesto)} impuesto</p>}
          </div>
          <div><Label className="text-xs">Notas de Línea</Label><Textarea value={f.notas || ""} onChange={e => setF(p=>({...p, notas: e.target.value}))} className="mt-1 rounded-xl text-sm" rows={2} /></div>
          <div className="flex justify-between items-center pt-2 border-t">
            <span className="text-sm text-slate-500">Total de línea</span>
            <span className="text-lg font-bold text-teal-700">{fmt(totalLinea)}</span>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose} className="flex-1 rounded-xl">Cancelar</Button>
            <Button onClick={() => onSave({ ...f, subtotal: totalLinea })} className="flex-1 rounded-xl bg-teal-500 hover:bg-teal-600 text-white">Guardar</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}