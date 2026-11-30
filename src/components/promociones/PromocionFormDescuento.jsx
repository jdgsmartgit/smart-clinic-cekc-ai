import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TIPOS_DESCUENTO } from "@/lib/promociones";

export default function PromocionFormDescuento({ form, set }) {
  const t = form.tipo_descuento;
  const cond = form.condiciones_comerciales;
  const setCond = (campo, valor) => set("condiciones_comerciales", { ...cond, [campo]: valor });
  return (
    <section className="space-y-3">
      <h4 className="text-sm font-semibold text-sage-600">Descuento</h4>
      <Select value={t} onValueChange={(v) => set("tipo_descuento", v)}>
        <SelectTrigger className="rounded-lg h-9 text-xs"><SelectValue /></SelectTrigger>
        <SelectContent>{TIPOS_DESCUENTO.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
      </Select>
      <div className="grid grid-cols-2 gap-2">
        {t === "PRECIO_FIJO" ? (
          <div><label className="text-[11px] text-slate-500">Precio promocional</label>
            <Input type="number" min={0} value={form.precio_promocional} onChange={(e) => set("precio_promocional", e.target.value)} className="rounded-lg h-9 text-xs" /></div>
        ) : (
          <div><label className="text-[11px] text-slate-500">{t === "PORCENTAJE" ? "Porcentaje (%)" : "Valor del descuento"}</label>
            <Input type="number" min={0} value={form.valor_descuento} onChange={(e) => set("valor_descuento", e.target.value)} className="rounded-lg h-9 text-xs" /></div>
        )}
        <div><label className="text-[11px] text-slate-500">Tope de descuento (opcional)</label>
          <Input type="number" min={0} value={form.limite_descuento} onChange={(e) => set("limite_descuento", e.target.value)} className="rounded-lg h-9 text-xs" /></div>
        <div><label className="text-[11px] text-slate-500">Precio mínimo permitido</label>
          <Input type="number" min={0} value={form.precio_minimo_permitido} onChange={(e) => set("precio_minimo_permitido", e.target.value)} className="rounded-lg h-9 text-xs" /></div>
        <div className="flex items-end justify-between rounded-lg border border-slate-200 px-3 py-2">
          <span className="text-[11px] text-slate-700">Permitir precio final en cero</span>
          <Switch checked={form.permitir_precio_cero} onCheckedChange={(v) => set("permitir_precio_cero", v)} />
        </div>
      </div>
      <div className="rounded-lg border border-slate-200 p-3 space-y-2">
        <p className="text-xs font-medium text-slate-700">Condiciones de pago (no alteran el descuento)</p>
        <div className="grid grid-cols-3 gap-2">
          <div><label className="text-[10px] text-slate-500">Pago inicial %</label>
            <Input type="number" min={0} max={100} value={cond.pago_inicial_porcentaje} onChange={(e) => setCond("pago_inicial_porcentaje", e.target.value)} className="rounded-lg h-8 text-xs" /></div>
          <div><label className="text-[10px] text-slate-500">Saldo %</label>
            <Input type="number" min={0} max={100} value={cond.saldo_porcentaje} onChange={(e) => setCond("saldo_porcentaje", e.target.value)} className="rounded-lg h-8 text-xs" /></div>
          <div><label className="text-[10px] text-slate-500">Saldo hasta sesión N°</label>
            <Input type="number" min={0} value={cond.saldo_maximo_sesion} onChange={(e) => setCond("saldo_maximo_sesion", e.target.value)} className="rounded-lg h-8 text-xs" /></div>
        </div>
        <Input value={cond.texto} onChange={(e) => setCond("texto", e.target.value)} placeholder="Nota comercial adicional (opcional)" className="rounded-lg h-8 text-xs" />
      </div>
    </section>
  );
}