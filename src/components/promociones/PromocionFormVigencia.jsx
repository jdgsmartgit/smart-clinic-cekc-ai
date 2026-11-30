import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

export default function PromocionFormVigencia({ form, set }) {
  return (
    <section className="space-y-3">
      <h4 className="text-sm font-semibold text-sage-600">Vigencia</h4>
      <div className="grid grid-cols-2 gap-2">
        <div><label className="text-[11px] text-slate-500">Fecha de inicio</label>
          <Input type="date" value={form.fecha_inicio} onChange={(e) => set("fecha_inicio", e.target.value)} className="rounded-lg h-9 text-xs" /></div>
        <div><label className="text-[11px] text-slate-500">Hora de inicio (inclusiva)</label>
          <Input type="time" step="1" value={form.hora_inicio} onChange={(e) => set("hora_inicio", e.target.value)} className="rounded-lg h-9 text-xs" /></div>
        <div><label className="text-[11px] text-slate-500">Fecha de finalización</label>
          <Input type="date" value={form.fecha_fin} onChange={(e) => set("fecha_fin", e.target.value)} className="rounded-lg h-9 text-xs" /></div>
        <div><label className="text-[11px] text-slate-500">Hora de finalización (inclusiva)</label>
          <Input type="time" step="1" value={form.hora_fin} onChange={(e) => set("hora_fin", e.target.value)} className="rounded-lg h-9 text-xs" /></div>
      </div>
      <div>
        <label className="text-[11px] text-slate-500">Zona horaria</label>
        <Input value={form.zona_horaria} onChange={(e) => set("zona_horaria", e.target.value)} className="rounded-lg h-9 text-xs" />
        <p className="text-[10px] text-slate-400 mt-1">Por defecto, la de Configuración regional. El servidor evalúa la vigencia con esta zona.</p>
      </div>
      <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
        <span className="text-xs text-slate-700">Activar automáticamente al inicio</span>
        <Switch checked={form.activar_automaticamente} onCheckedChange={(v) => set("activar_automaticamente", v)} />
      </div>
      <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
        <span className="text-xs text-slate-700">Finalizar automáticamente al vencer</span>
        <Switch checked={form.finalizar_automaticamente} onCheckedChange={(v) => set("finalizar_automaticamente", v)} />
      </div>
    </section>
  );
}