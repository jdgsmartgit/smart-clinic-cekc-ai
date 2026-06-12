import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Loader2 } from "lucide-react";

const CATEGORIAS = ["Equipo facial", "Equipo corporal", "Equipo multifuncional", "Bienestar", "Diagnóstico", "Mobiliario clínico", "Esterilización", "Administrativo", "Tecnología"];
const ESTADOS = ["Operativo", "En mantenimiento", "Fuera de servicio", "Dado de baja", "Pendiente instalación"];
const TIPOS_EQUIPO = ["Radiofrecuencia", "Cavitación", "Ultrasonido", "Vacumterapia", "Electroporación", "Electroestimulación", "LED", "Alta frecuencia", "Crioterapia", "Presoterapia", "Bioimpedancia", "Vapor ozono", "Manual", "Otro"];

export default function ActivoFijoForm({ form, setForm, onSubmit, onCancel, isSaving }) {
  const f = (key) => ({
    value: form[key] || "",
    onChange: e => setForm(p => ({ ...p, [key]: e.target.value }))
  });

  const depreciacionAnual = (() => {
    const valor = Number(form.valor_adquisicion);
    const vida = Number(form.vida_util_años);
    if (!valor || !vida || vida <= 0) return null;
    return valor / vida;
  })();

  return (
    <form onSubmit={onSubmit} className="space-y-4 max-h-[80vh] overflow-y-auto pr-1">

      {/* Información Básica */}
      <div>
        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Información básica</p>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <Label>Nombre *</Label>
            <Input required {...f("nombre")} className="mt-1 rounded-xl" placeholder="Ej: Radiofrecuencia Indiba" />
          </div>
          <div>
            <Label>Categoría</Label>
            <Select value={form.categoria || ""} onValueChange={v => setForm(p => ({ ...p, categoria: v }))}>
              <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
              <SelectContent>{CATEGORIAS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <Label>Tipo de Equipo</Label>
            <Select value={form.tipo_equipo || ""} onValueChange={v => setForm(p => ({ ...p, tipo_equipo: v }))}>
              <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
              <SelectContent>{TIPOS_EQUIPO.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <Label>Estado</Label>
            <Select value={form.estado || "Operativo"} onValueChange={v => setForm(p => ({ ...p, estado: v }))}>
              <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
              <SelectContent>{ESTADOS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div><Label>Marca</Label><Input {...f("marca")} className="mt-1 rounded-xl" /></div>
          <div><Label>Modelo</Label><Input {...f("modelo")} className="mt-1 rounded-xl" /></div>
          <div><Label>Serial</Label><Input {...f("serial")} className="mt-1 rounded-xl" /></div>
          <div><Label>Registro INVIMA</Label><Input {...f("invima")} className="mt-1 rounded-xl" /></div>
          <div className="col-span-2"><Label>Ubicación</Label><Input {...f("ubicacion")} className="mt-1 rounded-xl" placeholder="Ej: Sala 1, Cabina 3" /></div>
          <div className="col-span-2"><Label>Responsable</Label><Input {...f("responsable")} className="mt-1 rounded-xl" placeholder="Nombre del responsable" /></div>
        </div>
      </div>

      <Separator />

      {/* Datos Financieros */}
      <div>
        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Datos financieros</p>
        <div className="grid grid-cols-2 gap-3">
          <div><Label>Fecha adquisición</Label><Input type="date" {...f("fecha_adquisicion")} className="mt-1 rounded-xl" /></div>
          <div><Label>Valor ($)</Label><Input type="number" {...f("valor_adquisicion")} className="mt-1 rounded-xl" /></div>
          <div><Label>Vida útil (años)</Label><Input type="number" {...f("vida_util_años")} className="mt-1 rounded-xl" /></div>
          <div><Label>Garantía (meses)</Label><Input type="number" {...f("meses_garantia")} className="mt-1 rounded-xl" /></div>
        </div>
        {depreciacionAnual !== null && (
          <div className="mt-3 p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-between">
            <div>
              <p className="text-xs text-amber-600 font-medium">Depreciación anual (línea recta)</p>
              <p className="text-base font-bold text-amber-700">${depreciacionAnual.toLocaleString("es-CO", { maximumFractionDigits: 0 })}</p>
            </div>
            <p className="text-xs text-amber-500">${(depreciacionAnual / 12).toLocaleString("es-CO", { maximumFractionDigits: 0 })}/mes</p>
          </div>
        )}
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onCancel} className="rounded-xl">Cancelar</Button>
        <Button type="submit" disabled={isSaving} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
          {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Guardar"}
        </Button>
      </div>
    </form>
  );
}