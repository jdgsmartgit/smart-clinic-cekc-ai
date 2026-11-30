import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import SelectorBuscable from "@/components/integraciones/zernio/SelectorBuscable";
import { CANALES, TIPOS_APLICACION } from "@/lib/promociones";
import ListaSeleccion from "./ListaSeleccion";

export default function PromocionFormAlcance({ form, set, catalogo, puedeElegirEmpresa }) {
  const t = form.tipo_aplicacion;
  const sedesEmpresa = catalogo.sedes.filter((s) => !form.empresa_id || s.empresa_id === form.empresa_id);
  const alternarCanal = (c) => set("canales_aplicables", form.canales_aplicables.includes(c)
    ? form.canales_aplicables.filter((x) => x !== c) : [...form.canales_aplicables, c]);
  return (
    <section className="space-y-3">
      <h4 className="text-sm font-semibold text-sage-600">Alcance</h4>
      <div>
        <label className="text-xs font-medium text-slate-600">Aplica a</label>
        <Select value={t} onValueChange={(v) => set("tipo_aplicacion", v)}>
          <SelectTrigger className="rounded-lg h-9 text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>{TIPOS_APLICACION.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      {["SERVICIO", "COMBO"].includes(t) && (
        <ListaSeleccion etiqueta="Servicios" opciones={catalogo.servicios} valores={form.servicios_ids} onChange={(v) => set("servicios_ids", v)} placeholder="Buscar servicio" />
      )}
      {["PRODUCTO", "COMBO"].includes(t) && (
        <ListaSeleccion etiqueta="Productos" opciones={catalogo.productos} valores={form.productos_ids} onChange={(v) => set("productos_ids", v)} placeholder="Buscar producto" />
      )}
      {t === "CATEGORIA" && (
        <ListaSeleccion etiqueta="Categorías" opciones={catalogo.categorias} valores={form.categorias_ids} onChange={(v) => set("categorias_ids", v)} placeholder="Buscar categoría" />
      )}
      {puedeElegirEmpresa && (
        <div>
          <label className="text-xs font-medium text-slate-600">Empresa</label>
          <SelectorBuscable value={form.empresa_id} onChange={(v) => { set("empresa_id", v); set("sedes_ids", []); }} options={catalogo.empresas} placeholder="Todas las empresas" vacioLabel="Todas las empresas" />
        </div>
      )}
      <ListaSeleccion etiqueta="Sedes (vacío = todas las de la empresa)" opciones={sedesEmpresa.map((s) => ({ value: s.id, label: s.nombre }))}
        valores={form.sedes_ids} onChange={(v) => set("sedes_ids", v)} placeholder="Buscar sede" />
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-slate-600">Canales aplicables</label>
        <div className="flex flex-wrap gap-1.5">
          {CANALES.map((c) => (
            <button key={c.value} type="button" onClick={() => alternarCanal(c.value)}
              className={`rounded-full border px-3 py-1 text-xs ${form.canales_aplicables.includes(c.value) ? "bg-sage-600 border-sage-600 text-white" : "bg-white border-sage-200 text-slate-600"}`}>
              {c.label}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div><label className="text-[11px] text-slate-500">Cantidad mínima</label>
          <Input type="number" min={0} value={form.cantidad_minima} onChange={(e) => set("cantidad_minima", e.target.value)} className="rounded-lg h-9 text-xs" /></div>
        <div><label className="text-[11px] text-slate-500">Prioridad (mayor gana)</label>
          <Input type="number" value={form.prioridad} onChange={(e) => set("prioridad", e.target.value)} className="rounded-lg h-9 text-xs" /></div>
      </div>
      <div><label className="text-[11px] text-slate-500">Tipo de cliente (TODOS o uno específico)</label>
        <Input value={form.clientes_tipo} onChange={(e) => set("clientes_tipo", e.target.value)} className="rounded-lg h-9 text-xs" /></div>
      <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
        <div>
          <p className="text-xs text-slate-700">Acumulable con otras promociones</p>
          <p className="text-[10px] text-slate-400">Si no, solo se aplica una. En empate de prioridad gana el mayor beneficio.</p>
        </div>
        <Switch checked={form.acumulable} onCheckedChange={(v) => set("acumulable", v)} />
      </div>
    </section>
  );
}