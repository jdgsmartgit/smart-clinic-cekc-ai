import { useState, useEffect } from "react";
import { useTenant } from "@/lib/TenantContext";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, X, Save, Star, Gift, Award, Target, ChevronDown } from "lucide-react";

// ── helpers ──────────────────────────────────────────────────────────────────
function Toggle({ checked, onChange }) {
  return (
    <label className="relative inline-flex items-center cursor-pointer">
      <input type="checkbox" className="sr-only" checked={!!checked} onChange={e => onChange(e.target.checked)} />
      <div className={`w-10 h-6 rounded-full transition-colors ${checked ? "bg-teal-500" : "bg-slate-200"}`}>
        <div className={`w-4 h-4 bg-white rounded-full shadow mt-1 transition-transform ${checked ? "translate-x-5" : "translate-x-1"}`} />
      </div>
    </label>
  );
}

function CollapsibleSection({ title, icon: IconComp, children, defaultOpen = false }) {
  const Icon = IconComp;
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border border-slate-100 rounded-2xl overflow-hidden">
      <button onClick={() => setOpen(o => !o)} className={`w-full flex items-center justify-between px-5 py-4 text-left transition-colors ${open ? "bg-amber-50" : "hover:bg-slate-50"}`}>
        <div className="flex items-center gap-2">
          {Icon && <Icon className={`w-4 h-4 ${open ? "text-amber-600" : "text-slate-400"}`} />}
          <span className={`font-semibold text-sm ${open ? "text-amber-700" : "text-slate-700"}`}>{title}</span>
        </div>
        <ChevronDown className={`w-4 h-4 transition-transform ${open ? "rotate-180 text-amber-600" : "text-slate-400"}`} />
      </button>
      {open && <div className="px-5 pb-5 pt-4 border-t border-slate-100 space-y-4">{children}</div>}
    </div>
  );
}

// ── Reglas generales ──────────────────────────────────────────────────────────
function ReglasPuntosSection() {
  const qc = useQueryClient();
  const { tenant, empresa, sede } = useTenant();
  const tenantScope = { tenant_id: tenant?.id || null, empresa_id: empresa?.id || null, sede_id: sede?.id || null };
  const { data: configs = [] } = useQuery({
    queryKey: ["config_fidelizacion"],
    queryFn: () => base44.entities.ConfigFidelizacion.list(),
  });

  const config = configs[0];
  const [form, setForm] = useState({
    puntos_por_monto: 1,
    monto_por_punto: 1000,
    mensaje_acumulacion: "Ganas 1 punto por cada $1,000 COP en tratamientos y servicios pagados. ¡Sigue cuidándote!",
    terminos_condiciones: "",
    activo: true,
  });

  useEffect(() => {
    if (config) setForm({
      puntos_por_monto: config.puntos_por_monto ?? 1,
      monto_por_punto: config.monto_por_punto ?? 1000,
      mensaje_acumulacion: config.mensaje_acumulacion ?? form.mensaje_acumulacion,
      terminos_condiciones: config.terminos_condiciones ?? "",
      activo: config.activo !== false,
    });
  }, [config]);

  const saveMut = useMutation({
    mutationFn: () => config
      ? base44.entities.ConfigFidelizacion.update(config.id, form)
      : base44.entities.ConfigFidelizacion.create({ ...form, ...tenantScope }),
    onSuccess: () => { qc.invalidateQueries(["config_fidelizacion"]); toast.success("Configuración guardada"); },
  });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label className="text-xs">Puntos ganados</Label>
          <Input type="number" min={1} value={form.puntos_por_monto} onChange={e => setForm(p => ({ ...p, puntos_por_monto: +e.target.value }))} className="mt-1 rounded-xl" />
          <p className="text-[11px] text-slate-400 mt-1">Puntos por cada unidad de dinero</p>
        </div>
        <div>
          <Label className="text-xs">Dinero por punto (COP)</Label>
          <Input type="number" min={1} value={form.monto_por_punto} onChange={e => setForm(p => ({ ...p, monto_por_punto: +e.target.value }))} className="mt-1 rounded-xl" />
          <p className="text-[11px] text-slate-400 mt-1">Ej: 1000 = 1 pto por cada $1,000</p>
        </div>
      </div>

      <div className="bg-amber-50 border border-amber-100 rounded-xl px-4 py-3 text-xs text-amber-700">
        Con la configuración actual: por cada <strong>${new Intl.NumberFormat("es-CO").format(form.monto_por_punto)} COP</strong> pagados, el paciente gana <strong>{form.puntos_por_monto} punto{form.puntos_por_monto !== 1 ? "s" : ""}</strong>.
      </div>

      <div>
        <Label className="text-xs">Mensaje de cómo se acumulan puntos</Label>
        <Textarea value={form.mensaje_acumulacion} onChange={e => setForm(p => ({ ...p, mensaje_acumulacion: e.target.value }))} className="mt-1 rounded-xl resize-none" rows={2} />
        <p className="text-[11px] text-slate-400 mt-1">Texto informativo del programa para los pacientes</p>
      </div>

      <div>
        <Label className="text-xs">Términos y Condiciones generales del programa</Label>
        <Textarea value={form.terminos_condiciones} onChange={e => setForm(p => ({ ...p, terminos_condiciones: e.target.value }))} className="mt-1 rounded-xl resize-none" rows={4} placeholder="Describe las condiciones generales del programa de fidelización..." />
      </div>

      <div className="flex items-center justify-between">
        <Label className="text-xs text-slate-600">Programa activo</Label>
        <Toggle checked={form.activo} onChange={v => setForm(p => ({ ...p, activo: v }))} />
      </div>

      <Button onClick={() => saveMut.mutate()} className="w-full bg-amber-500 hover:bg-amber-600 text-white rounded-xl gap-2">
        <Save className="w-4 h-4" /> Guardar reglas
      </Button>
    </div>
  );
}

// ── Beneficios ────────────────────────────────────────────────────────────────
const EMPTY_BENEFICIO = { nombre: "", descripcion: "", icono: "🎁", puntos_requeridos: 100, tipo: "Descuento", valor_descuento: 0, terminos: "", activo: true, orden: 0 };
const TIPOS_BENEFICIO = ["Descuento", "Sesión gratis", "Producto", "Otro"];

function BeneficiosSection() {
  const qc = useQueryClient();
  const { tenant, empresa, sede } = useTenant();
  const tenantScope = { tenant_id: tenant?.id || null, empresa_id: empresa?.id || null, sede_id: sede?.id || null };
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_BENEFICIO);

  const { data: beneficios = [] } = useQuery({ queryKey: ["beneficios_fidelizacion"], queryFn: () => base44.entities.BeneficioFidelizacion.list("orden") });
  const createB = useMutation({ mutationFn: d => base44.entities.BeneficioFidelizacion.create({ ...d, ...tenantScope }), onSuccess: () => { qc.invalidateQueries(["beneficios_fidelizacion"]); setEditing(null); toast.success("Beneficio creado"); } });
  const updateB = useMutation({ mutationFn: ({ id, d }) => base44.entities.BeneficioFidelizacion.update(id, d), onSuccess: () => { qc.invalidateQueries(["beneficios_fidelizacion"]); setEditing(null); toast.success("Beneficio actualizado"); } });
  const deleteB = useMutation({ mutationFn: id => base44.entities.BeneficioFidelizacion.delete(id), onSuccess: () => { qc.invalidateQueries(["beneficios_fidelizacion"]); toast.success("Beneficio eliminado"); } });

  const openNew = () => { setForm({ ...EMPTY_BENEFICIO, orden: beneficios.length }); setEditing("new"); };
  const openEdit = b => { setForm({ ...EMPTY_BENEFICIO, ...b }); setEditing(b); };
  const save = () => editing === "new" ? createB.mutate(form) : updateB.mutate({ id: editing.id, d: form });

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-500">Define qué pueden canjear los pacientes con sus puntos</p>
        <Button size="sm" onClick={openNew} className="bg-amber-500 hover:bg-amber-600 text-white rounded-xl gap-1 text-xs"><Plus className="w-3.5 h-3.5" />Nuevo</Button>
      </div>

      {beneficios.map(b => (
        <div key={b.id} className={`flex items-center gap-3 p-3 rounded-xl border ${b.activo ? "bg-slate-50 border-slate-100" : "bg-slate-50/50 border-slate-100 opacity-60"}`}>
          <div className="w-10 h-10 bg-amber-50 rounded-xl flex items-center justify-center text-xl shrink-0">{b.icono || "🎁"}</div>
          <div className="flex-1 min-w-0">
            <p className="font-medium text-slate-800 text-sm">{b.nombre}</p>
            <p className="text-xs text-slate-400">{b.puntos_requeridos} pts · {b.tipo}</p>
          </div>
          <div className="flex gap-1 shrink-0">
            <button onClick={() => openEdit(b)} className="p-1.5 hover:bg-white rounded-lg"><Pencil className="w-3.5 h-3.5 text-slate-400" /></button>
            <button onClick={() => deleteB.mutate(b.id)} className="p-1.5 hover:bg-red-50 rounded-lg"><Trash2 className="w-3.5 h-3.5 text-red-400" /></button>
          </div>
        </div>
      ))}
      {beneficios.length === 0 && <p className="text-sm text-slate-400 text-center py-4">No hay beneficios configurados</p>}

      {editing && (
        <div className="border border-amber-100 rounded-2xl p-4 bg-amber-50/30 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-semibold text-slate-700 text-sm">{editing === "new" ? "Nuevo beneficio" : "Editar beneficio"}</h4>
            <button onClick={() => setEditing(null)}><X className="w-4 h-4 text-slate-400" /></button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label className="text-xs">Nombre *</Label><Input value={form.nombre} onChange={e => setForm(p => ({ ...p, nombre: e.target.value }))} className="mt-1 rounded-xl" placeholder="Ej: Descuento 10%" /></div>
            <div><Label className="text-xs">Icono (emoji)</Label><Input value={form.icono} onChange={e => setForm(p => ({ ...p, icono: e.target.value }))} className="mt-1 rounded-xl" placeholder="🎁" /></div>
            <div><Label className="text-xs">Puntos requeridos *</Label><Input type="number" min={1} value={form.puntos_requeridos} onChange={e => setForm(p => ({ ...p, puntos_requeridos: +e.target.value }))} className="mt-1 rounded-xl" /></div>
            <div>
              <Label className="text-xs">Tipo</Label>
              <select value={form.tipo} onChange={e => setForm(p => ({ ...p, tipo: e.target.value }))} className="mt-1 w-full border border-input rounded-xl px-3 py-2 text-sm bg-white">
                {TIPOS_BENEFICIO.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div className="col-span-2"><Label className="text-xs">Descripción</Label><Input value={form.descripcion} onChange={e => setForm(p => ({ ...p, descripcion: e.target.value }))} className="mt-1 rounded-xl" placeholder="Descripción breve del beneficio" /></div>
            <div className="col-span-2"><Label className="text-xs">Términos y condiciones del beneficio</Label><Textarea value={form.terminos} onChange={e => setForm(p => ({ ...p, terminos: e.target.value }))} className="mt-1 rounded-xl resize-none" rows={2} placeholder="Condiciones específicas de este beneficio..." /></div>
            <div><Label className="text-xs">Orden de visualización</Label><Input type="number" min={0} value={form.orden} onChange={e => setForm(p => ({ ...p, orden: +e.target.value }))} className="mt-1 rounded-xl" /></div>
            <div className="flex items-center justify-between pt-4">
              <Label className="text-xs">Activo</Label>
              <Toggle checked={form.activo} onChange={v => setForm(p => ({ ...p, activo: v }))} />
            </div>
          </div>
          <div className="flex gap-2 pt-1">
            <Button variant="outline" onClick={() => setEditing(null)} className="flex-1 rounded-xl">Cancelar</Button>
            <Button onClick={save} disabled={!form.nombre || !form.puntos_requeridos} className="flex-1 rounded-xl bg-amber-500 hover:bg-amber-600 text-white">Guardar</Button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Rangos ────────────────────────────────────────────────────────────────────
const EMPTY_RANGO = { nombre: "", puntos_minimos: 0, puntos_maximos: 0, color: "#6B7280", icono: "⭐", descripcion: "", activo: true, orden: 0 };

function RangosSection() {
  const qc = useQueryClient();
  const { tenant, empresa, sede } = useTenant();
  const tenantScope = { tenant_id: tenant?.id || null, empresa_id: empresa?.id || null, sede_id: sede?.id || null };
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_RANGO);

  const { data: rangos = [] } = useQuery({ queryKey: ["rangos_fidelizacion"], queryFn: () => base44.entities.RangoFidelizacion.list("orden") });
  const createR = useMutation({ mutationFn: d => base44.entities.RangoFidelizacion.create({ ...d, ...tenantScope }), onSuccess: () => { qc.invalidateQueries(["rangos_fidelizacion"]); setEditing(null); toast.success("Rango creado"); } });
  const updateR = useMutation({ mutationFn: ({ id, d }) => base44.entities.RangoFidelizacion.update(id, d), onSuccess: () => { qc.invalidateQueries(["rangos_fidelizacion"]); setEditing(null); toast.success("Rango actualizado"); } });
  const deleteR = useMutation({ mutationFn: id => base44.entities.RangoFidelizacion.delete(id), onSuccess: () => { qc.invalidateQueries(["rangos_fidelizacion"]); toast.success("Rango eliminado"); } });

  const openNew = () => { setForm({ ...EMPTY_RANGO, orden: rangos.length }); setEditing("new"); };
  const openEdit = r => { setForm({ ...EMPTY_RANGO, ...r }); setEditing(r); };
  const save = () => editing === "new" ? createR.mutate(form) : updateR.mutate({ id: editing.id, d: form });

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-500">Los rangos se muestran como etiquetas en el perfil del paciente</p>
        <Button size="sm" onClick={openNew} className="bg-amber-500 hover:bg-amber-600 text-white rounded-xl gap-1 text-xs"><Plus className="w-3.5 h-3.5" />Nuevo</Button>
      </div>

      {rangos.map(r => (
        <div key={r.id} className={`flex items-center gap-3 p-3 rounded-xl border ${r.activo ? "bg-slate-50 border-slate-100" : "opacity-60 bg-slate-50/50 border-slate-100"}`}>
          <div className="w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0" style={{ backgroundColor: r.color + "22", border: `2px solid ${r.color}40` }}>
            {r.icono || "⭐"}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <p className="font-medium text-slate-800 text-sm">{r.nombre}</p>
              <span className="text-xs px-2 py-0.5 rounded-full font-medium" style={{ backgroundColor: r.color + "22", color: r.color }}>{r.nombre}</span>
            </div>
            <p className="text-xs text-slate-400">{r.puntos_minimos} – {r.puntos_maximos > 0 ? r.puntos_maximos : "∞"} pts</p>
          </div>
          <div className="flex gap-1 shrink-0">
            <button onClick={() => openEdit(r)} className="p-1.5 hover:bg-white rounded-lg"><Pencil className="w-3.5 h-3.5 text-slate-400" /></button>
            <button onClick={() => deleteR.mutate(r.id)} className="p-1.5 hover:bg-red-50 rounded-lg"><Trash2 className="w-3.5 h-3.5 text-red-400" /></button>
          </div>
        </div>
      ))}
      {rangos.length === 0 && <p className="text-sm text-slate-400 text-center py-4">No hay rangos configurados</p>}

      {editing && (
        <div className="border border-amber-100 rounded-2xl p-4 bg-amber-50/30 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-semibold text-slate-700 text-sm">{editing === "new" ? "Nuevo rango" : "Editar rango"}</h4>
            <button onClick={() => setEditing(null)}><X className="w-4 h-4 text-slate-400" /></button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label className="text-xs">Nombre del rango *</Label><Input value={form.nombre} onChange={e => setForm(p => ({ ...p, nombre: e.target.value }))} className="mt-1 rounded-xl" placeholder="Ej: Bronce, Plata, Oro..." /></div>
            <div className="flex gap-2">
              <div className="flex-1"><Label className="text-xs">Icono</Label><Input value={form.icono} onChange={e => setForm(p => ({ ...p, icono: e.target.value }))} className="mt-1 rounded-xl" placeholder="⭐" /></div>
              <div>
                <Label className="text-xs">Color</Label>
                <input type="color" value={form.color} onChange={e => setForm(p => ({ ...p, color: e.target.value }))} className="mt-1 w-full h-9 rounded-xl cursor-pointer border border-input px-1" />
              </div>
            </div>
            <div><Label className="text-xs">Puntos mínimos</Label><Input type="number" min={0} value={form.puntos_minimos} onChange={e => setForm(p => ({ ...p, puntos_minimos: +e.target.value }))} className="mt-1 rounded-xl" /></div>
            <div><Label className="text-xs">Puntos máximos (0 = sin límite)</Label><Input type="number" min={0} value={form.puntos_maximos} onChange={e => setForm(p => ({ ...p, puntos_maximos: +e.target.value }))} className="mt-1 rounded-xl" /></div>
            <div className="col-span-2"><Label className="text-xs">Descripción / Privilegios</Label><Textarea value={form.descripcion} onChange={e => setForm(p => ({ ...p, descripcion: e.target.value }))} className="mt-1 rounded-xl resize-none" rows={2} placeholder="Beneficios exclusivos de este rango..." /></div>
            <div><Label className="text-xs">Orden</Label><Input type="number" min={0} value={form.orden} onChange={e => setForm(p => ({ ...p, orden: +e.target.value }))} className="mt-1 rounded-xl" /></div>
            <div className="flex items-center justify-between pt-4">
              <Label className="text-xs">Activo</Label>
              <Toggle checked={form.activo} onChange={v => setForm(p => ({ ...p, activo: v }))} />
            </div>
          </div>

          {form.nombre && (
            <div className="bg-white rounded-xl p-3 border border-slate-100">
              <p className="text-xs text-slate-400 mb-1">Vista previa de etiqueta:</p>
              <span className="text-xs px-3 py-1 rounded-full font-semibold" style={{ backgroundColor: form.color + "22", color: form.color, border: `1px solid ${form.color}44` }}>
                {form.icono} {form.nombre}
              </span>
            </div>
          )}

          <div className="flex gap-2 pt-1">
            <Button variant="outline" onClick={() => setEditing(null)} className="flex-1 rounded-xl">Cancelar</Button>
            <Button onClick={save} disabled={!form.nombre} className="flex-1 rounded-xl bg-amber-500 hover:bg-amber-600 text-white">Guardar</Button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Metas por categoría ───────────────────────────────────────────────────────
const EMPTY_META = { categoria: "", multiplicador: 1, puntos_extra: 0, descripcion: "", activo: true };

function MetasCategoriasSection() {
  const qc = useQueryClient();
  const { tenant, empresa, sede } = useTenant();
  const tenantScope = { tenant_id: tenant?.id || null, empresa_id: empresa?.id || null, sede_id: sede?.id || null };
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_META);

  const { data: categorias = [] } = useQuery({ queryKey: ["categorias_servicio_meta"], queryFn: () => base44.entities.CategoriaProducto.list("nombre") });
  const { data: metas = [] } = useQuery({ queryKey: ["metas_categoria_fid"], queryFn: () => base44.entities.MetaCategoriaFidelizacion.list() });

  const createM = useMutation({ mutationFn: d => base44.entities.MetaCategoriaFidelizacion.create({ ...d, ...tenantScope }), onSuccess: () => { qc.invalidateQueries(["metas_categoria_fid"]); setEditing(null); toast.success("Meta creada"); } });
  const updateM = useMutation({ mutationFn: ({ id, d }) => base44.entities.MetaCategoriaFidelizacion.update(id, d), onSuccess: () => { qc.invalidateQueries(["metas_categoria_fid"]); setEditing(null); toast.success("Meta actualizada"); } });
  const deleteM = useMutation({ mutationFn: id => base44.entities.MetaCategoriaFidelizacion.delete(id), onSuccess: () => { qc.invalidateQueries(["metas_categoria_fid"]); toast.success("Meta eliminada"); } });

  const openNew = () => { setForm({ ...EMPTY_META }); setEditing("new"); };
  const openEdit = m => { setForm({ ...EMPTY_META, ...m }); setEditing(m); };
  const save = () => editing === "new" ? createM.mutate(form) : updateM.mutate({ id: editing.id, d: form });

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-500">Asigna multiplicadores o puntos extra por categoría de servicio</p>
        <Button size="sm" onClick={openNew} className="bg-amber-500 hover:bg-amber-600 text-white rounded-xl gap-1 text-xs"><Plus className="w-3.5 h-3.5" />Nueva</Button>
      </div>

      {metas.map(m => (
        <div key={m.id} className={`flex items-center gap-3 p-3 rounded-xl border ${m.activo ? "bg-slate-50 border-slate-100" : "opacity-60 bg-slate-50/50 border-slate-100"}`}>
          <div className="w-10 h-10 bg-teal-50 rounded-xl flex items-center justify-center shrink-0">
            <Target className="w-5 h-5 text-teal-500" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-medium text-slate-800 text-sm">{m.categoria}</p>
            <p className="text-xs text-slate-400">
              {m.multiplicador !== 1 ? `×${m.multiplicador} multiplicador` : ""}
              {m.multiplicador !== 1 && m.puntos_extra > 0 ? " · " : ""}
              {m.puntos_extra > 0 ? `+${m.puntos_extra} pts extra` : ""}
              {m.multiplicador === 1 && m.puntos_extra === 0 ? "Sin bonificación" : ""}
            </p>
          </div>
          <div className="flex gap-1 shrink-0">
            <button onClick={() => openEdit(m)} className="p-1.5 hover:bg-white rounded-lg"><Pencil className="w-3.5 h-3.5 text-slate-400" /></button>
            <button onClick={() => deleteM.mutate(m.id)} className="p-1.5 hover:bg-red-50 rounded-lg"><Trash2 className="w-3.5 h-3.5 text-red-400" /></button>
          </div>
        </div>
      ))}
      {metas.length === 0 && <p className="text-sm text-slate-400 text-center py-4">Sin configuración de categorías</p>}

      {editing && (
        <div className="border border-amber-100 rounded-2xl p-4 bg-amber-50/30 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-semibold text-slate-700 text-sm">{editing === "new" ? "Nueva meta de categoría" : "Editar meta"}</h4>
            <button onClick={() => setEditing(null)}><X className="w-4 h-4 text-slate-400" /></button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <Label className="text-xs">Categoría *</Label>
              {categorias.length > 0 ? (
                <select value={form.categoria} onChange={e => setForm(p => ({ ...p, categoria: e.target.value }))} className="mt-1 w-full border border-input rounded-xl px-3 py-2 text-sm bg-white">
                  <option value="">Selecciona una categoría...</option>
                  {categorias.map(c => <option key={c.id} value={c.nombre}>{c.nombre}</option>)}
                </select>
              ) : (
                <Input value={form.categoria} onChange={e => setForm(p => ({ ...p, categoria: e.target.value }))} className="mt-1 rounded-xl" placeholder="Ej: Facial, Corporal, Sueroterapia..." />
              )}
            </div>
            <div>
              <Label className="text-xs">Multiplicador de puntos</Label>
              <Input type="number" min={1} step={0.5} value={form.multiplicador} onChange={e => setForm(p => ({ ...p, multiplicador: +e.target.value }))} className="mt-1 rounded-xl" />
              <p className="text-[11px] text-slate-400 mt-1">1 = normal, 2 = doble puntos</p>
            </div>
            <div>
              <Label className="text-xs">Puntos extra por transacción</Label>
              <Input type="number" min={0} value={form.puntos_extra} onChange={e => setForm(p => ({ ...p, puntos_extra: +e.target.value }))} className="mt-1 rounded-xl" />
              <p className="text-[11px] text-slate-400 mt-1">Puntos adicionales fijos</p>
            </div>
            <div className="col-span-2"><Label className="text-xs">Descripción</Label><Input value={form.descripcion} onChange={e => setForm(p => ({ ...p, descripcion: e.target.value }))} className="mt-1 rounded-xl" placeholder="Ej: Doble puntos en tratamientos faciales" /></div>
            <div className="flex items-center justify-between">
              <Label className="text-xs">Activo</Label>
              <Toggle checked={form.activo} onChange={v => setForm(p => ({ ...p, activo: v }))} />
            </div>
          </div>
          <div className="flex gap-2 pt-1">
            <Button variant="outline" onClick={() => setEditing(null)} className="flex-1 rounded-xl">Cancelar</Button>
            <Button onClick={save} disabled={!form.categoria} className="flex-1 rounded-xl bg-amber-500 hover:bg-amber-600 text-white">Guardar</Button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main export ───────────────────────────────────────────────────────────────
export default function FidelizacionSection() {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-slate-800">Programa de Fidelización ⭐</h2>
        <p className="text-sm text-slate-500 mt-1">Configura los planes, beneficios y rangos de tu programa de lealtad</p>
      </div>

      <CollapsibleSection title="Reglas de Puntos y Mensajes" icon={Star} defaultOpen={true}>
        <ReglasPuntosSection />
      </CollapsibleSection>

      <CollapsibleSection title="Beneficios del Programa" icon={Gift}>
        <BeneficiosSection />
      </CollapsibleSection>

      <CollapsibleSection title="Rangos y Clasificación de Clientes" icon={Award}>
        <RangosSection />
      </CollapsibleSection>

      <CollapsibleSection title="Metas por Categoría de Servicios" icon={Target}>
        <MetasCategoriasSection />
      </CollapsibleSection>
    </div>
  );
}