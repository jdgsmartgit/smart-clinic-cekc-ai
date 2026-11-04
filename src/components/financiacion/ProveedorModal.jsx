import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { X, Plus, Trash2, Loader2, Check, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTenant } from "@/lib/TenantContext";

const TABS = ["Info General", "Configuración", "Negociaciones", "Descuentos"];

const EMPTY_P = { nombre: "", estado: true, descripcion: "", color: "#7EB8B6", logo_url: "", tipo_calculo_plazo: "desde_factura", frecuencia_corte: "mensual", dias_corte: "30", regla_corte: "dia_fijo", tipo_desembolso: "estimado_variable", dia_estimado_pago: null };
const EMPTY_N = { nombre: "", tipo_comision: "porcentaje", comision_porcentaje: 0, comision_fija: 0, plazo_dias: 60, dias_tolerancia: 0, fecha_inicio: "", fecha_fin: "", activo: true };
const EMPTY_D = { concepto: "", tipo: "porcentaje", valor: 0, aplicar_cuando: "despues_comision", activo: true };

function Sel({ label, value, onChange, options }) {
  return (
    <div>
      <label className="text-xs font-semibold text-slate-500 mb-1 block">{label}</label>
      <select value={value || ""} onChange={e => onChange(e.target.value)}
        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500">
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </div>
  );
}

export default function ProveedorModal({ open, proveedor, onClose, onSaved }) {
  const qc = useQueryClient();
  const { tenant, empresa, sede, scopeData } = useTenant();
  const tenantId = tenant?.id;
  const scope = scopeData();
  const [tab, setTab] = useState(0);
  const [form, setForm] = useState(EMPTY_P);
  const [saving, setSaving] = useState(false);
  const [editNeg, setEditNeg] = useState(null);
  const [editDesc, setEditDesc] = useState(null);
  const [negForm, setNegForm] = useState(EMPTY_N);
  const [descForm, setDescForm] = useState(EMPTY_D);

  const provId = proveedor?.id;

  const { data: negociaciones = [] } = useQuery({
    queryKey: ["negociaciones", provId],
    queryFn: () => provId && tenantId ? base44.entities.NegociacionFinanciera.filter({ proveedor_id: provId, tenant_id: tenantId }) : Promise.resolve([]),
    enabled: !!provId && !!tenantId,
  });

  const { data: descuentos = [] } = useQuery({
    queryKey: ["descuentos_ajuste", provId],
    queryFn: () => provId ? base44.entities.DescuentoAjuste.filter({ proveedor_id: provId }) : Promise.resolve([]),
    enabled: !!provId,
  });

  useEffect(() => {
    if (open) { setForm(proveedor ? { ...proveedor } : { ...EMPTY_P }); setTab(0); setEditNeg(null); setEditDesc(null); }
  }, [open, proveedor]);

  if (!open) return null;

  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));
  const sn = (k, v) => setNegForm(p => ({ ...p, [k]: v }));
  const sd = (k, v) => setDescForm(p => ({ ...p, [k]: v }));

  const handleSave = async () => {
    setSaving(true);
    if (!tenantId) throw new Error("No se pudo validar el tenant activo.");
    if (proveedor?.id) await base44.entities.ProveedorFinanciero.update(proveedor.id, { ...form, ...scope });
    else await base44.entities.ProveedorFinanciero.create({ ...form, ...scope });
    setSaving(false);
    onSaved();
  };

  const saveNeg = async () => {
    if (!tenantId) throw new Error("No se pudo validar el tenant activo.");
    const data = { ...negForm, proveedor_id: provId, proveedor_nombre: proveedor?.nombre, ...scope };
    if (editNeg?.id) await base44.entities.NegociacionFinanciera.update(editNeg.id, data);
    else await base44.entities.NegociacionFinanciera.create(data);
    qc.invalidateQueries({ queryKey: ["negociaciones", provId] });
    setEditNeg(null);
  };

  const delNeg = async (id) => { await base44.entities.NegociacionFinanciera.delete(id); qc.invalidateQueries({ queryKey: ["negociaciones", provId] }); };

  const saveDesc = async () => {
    const data = { ...descForm, proveedor_id: provId, proveedor_nombre: proveedor?.nombre };
    if (editDesc?.id) await base44.entities.DescuentoAjuste.update(editDesc.id, data);
    else await base44.entities.DescuentoAjuste.create(data);
    qc.invalidateQueries({ queryKey: ["descuentos_ajuste", provId] });
    setEditDesc(null);
  };

  const delDesc = async (id) => { await base44.entities.DescuentoAjuste.delete(id); qc.invalidateQueries({ queryKey: ["descuentos_ajuste", provId] }); };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-slate-100 shrink-0">
          <h3 className="font-bold text-slate-800">{proveedor ? "Editar" : "Nuevo"} Proveedor Financiero</h3>
          <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-xl"><X className="w-4 h-4" /></button>
        </div>

        <div className="flex border-b border-slate-100 shrink-0 overflow-x-auto">
          {TABS.map((t, i) => (
            <button key={i} onClick={() => setTab(i)}
              className={`px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-all flex-shrink-0 ${tab === i ? "border-b-2 border-teal-500 text-teal-700 bg-teal-50/50" : "text-slate-500 hover:text-slate-700"}`}>
              {t}
              {(i === 2 || i === 3) && !provId && <span className="ml-1 text-xs text-slate-400 font-normal">*</span>}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {/* Tab 0: Info General */}
          {tab === 0 && (
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <label className="text-xs font-semibold text-slate-500 mb-1 block">Nombre *</label>
                <Input value={form.nombre || ""} onChange={e => set("nombre", e.target.value)} placeholder="Ej: Sistecrédito" />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">Color identificador</label>
                <div className="flex gap-2 items-center">
                  <input type="color" value={form.color || "#7EB8B6"} onChange={e => set("color", e.target.value)}
                    className="w-10 h-9 rounded-lg cursor-pointer border border-slate-200 p-0.5" />
                  <Input value={form.color || ""} onChange={e => set("color", e.target.value)} className="flex-1" />
                </div>
              </div>
              <div className="flex items-center gap-2 pt-5">
                <input type="checkbox" id="prov-estado" checked={!!form.estado} onChange={e => set("estado", e.target.checked)} className="accent-teal-500 w-4 h-4" />
                <label htmlFor="prov-estado" className="text-sm font-medium text-slate-700">Activo</label>
              </div>
              <div className="col-span-2">
                <label className="text-xs font-semibold text-slate-500 mb-1 block">Descripción</label>
                <textarea value={form.descripcion || ""} onChange={e => set("descripcion", e.target.value)} rows={3}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                  placeholder="Descripción del proveedor..." />
              </div>
              <div className="col-span-2">
                <label className="text-xs font-semibold text-slate-500 mb-1 block">URL Logo (opcional)</label>
                <Input value={form.logo_url || ""} onChange={e => set("logo_url", e.target.value)} placeholder="https://..." />
              </div>
            </div>
          )}

          {/* Tab 1: Configuración */}
          {tab === 1 && (
            <div className="space-y-6">
              <div>
                <h4 className="font-semibold text-slate-700 mb-3 text-sm">📅 Lógica de Cálculo del Plazo</h4>
                <Sel label="Tipo de cálculo" value={form.tipo_calculo_plazo} onChange={v => set("tipo_calculo_plazo", v)}
                  options={[["desde_factura","Desde fecha de factura"],["desde_corte","Desde fecha de corte"],["siguiente_ciclo","Cierre de período + siguiente ciclo"]]} />
              </div>
              <div>
                <h4 className="font-semibold text-slate-700 mb-3 text-sm">✂️ Configuración de Cortes</h4>
                <div className="grid grid-cols-2 gap-4">
                  <Sel label="Frecuencia de corte" value={form.frecuencia_corte} onChange={v => set("frecuencia_corte", v)}
                    options={[["diaria","Diaria"],["semanal","Semanal"],["quincenal","Quincenal"],["mensual","Mensual"]]} />
                  <div>
                    <label className="text-xs font-semibold text-slate-500 mb-1 block">Días de corte (separados por coma)</label>
                    <Input value={form.dias_corte || ""} onChange={e => set("dias_corte", e.target.value)} placeholder="Ej: 15,30" />
                  </div>
                  <Sel label="Regla de corte" value={form.regla_corte} onChange={v => set("regla_corte", v)}
                    options={[["dia_fijo","Día fijo"],["ultimo_dia_calendario","Último día calendario"],["ultimo_dia_habil","Último día hábil"]]} />
                </div>
              </div>
              <div>
                <h4 className="font-semibold text-slate-700 mb-3 text-sm">💸 Regla de Desembolso</h4>
                <div className="grid grid-cols-2 gap-4">
                  <Sel label="Tipo de desembolso" value={form.tipo_desembolso} onChange={v => set("tipo_desembolso", v)}
                    options={[["inmediato","Inmediato al vencimiento"],["dia_fijo","Día fijo del mes"],["primer_dia_habil","Primer día hábil"],["ultimo_dia_habil","Último día hábil"],["estimado_variable","Estimado variable"]]} />
                  <div>
                    <label className="text-xs font-semibold text-slate-500 mb-1 block">Día estimado del pago (opcional)</label>
                    <Input type="number" min="1" max="31" value={form.dia_estimado_pago || ""}
                      onChange={e => set("dia_estimado_pago", e.target.value ? Number(e.target.value) : null)}
                      placeholder="Ej: 15" />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Tab 2: Negociaciones */}
          {tab === 2 && (
            <div className="space-y-4">
              {!provId ? (
                <p className="text-center py-8 text-slate-400 text-sm">Guarda el proveedor primero para gestionar negociaciones</p>
              ) : (
                <>
                  <div className="flex justify-between items-center">
                    <p className="text-sm text-slate-500">{negociaciones.length} negociación(es)</p>
                    <Button size="sm" onClick={() => { setNegForm({ ...EMPTY_N }); setEditNeg({}); }}
                      className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white gap-2">
                      <Plus className="w-3.5 h-3.5" /> Agregar
                    </Button>
                  </div>

                  {editNeg && (
                    <div className="bg-teal-50 border border-teal-100 rounded-2xl p-4 space-y-3">
                      <h5 className="font-semibold text-teal-800 text-sm">{editNeg.id ? "Editar" : "Nueva"} Negociación</h5>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="col-span-2">
                          <label className="text-xs font-semibold text-slate-500 mb-1 block">Nombre *</label>
                          <Input value={negForm.nombre} onChange={e => sn("nombre", e.target.value)} placeholder="Ej: 60 días - 2%" />
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-slate-500 mb-1 block">Tipo comisión</label>
                          <select value={negForm.tipo_comision} onChange={e => sn("tipo_comision", e.target.value)}
                            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
                            <option value="porcentaje">Porcentaje</option>
                            <option value="fija">Fija ($)</option>
                            <option value="mixta">Mixta (% + $)</option>
                          </select>
                        </div>
                        {(negForm.tipo_comision === "porcentaje" || negForm.tipo_comision === "mixta") && (
                          <div>
                            <label className="text-xs font-semibold text-slate-500 mb-1 block">Comisión (%)</label>
                            <Input type="number" step="0.01" value={negForm.comision_porcentaje} onChange={e => sn("comision_porcentaje", Number(e.target.value))} />
                          </div>
                        )}
                        {(negForm.tipo_comision === "fija" || negForm.tipo_comision === "mixta") && (
                          <div>
                            <label className="text-xs font-semibold text-slate-500 mb-1 block">Comisión fija ($)</label>
                            <Input type="number" value={negForm.comision_fija} onChange={e => sn("comision_fija", Number(e.target.value))} />
                          </div>
                        )}
                        <div>
                          <label className="text-xs font-semibold text-slate-500 mb-1 block">Plazo (días)</label>
                          <Input type="number" value={negForm.plazo_dias} onChange={e => sn("plazo_dias", Number(e.target.value))} />
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-slate-500 mb-1 block">Tolerancia (días adicionales)</label>
                          <Input type="number" value={negForm.dias_tolerancia} onChange={e => sn("dias_tolerancia", Number(e.target.value))} />
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-slate-500 mb-1 block">Fecha inicio vigencia</label>
                          <Input type="date" value={negForm.fecha_inicio || ""} onChange={e => sn("fecha_inicio", e.target.value)} />
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-slate-500 mb-1 block">Fecha fin vigencia</label>
                          <Input type="date" value={negForm.fecha_fin || ""} onChange={e => sn("fecha_fin", e.target.value)} />
                        </div>
                        <div className="flex items-center gap-2">
                          <input type="checkbox" checked={!!negForm.activo} onChange={e => sn("activo", e.target.checked)} className="accent-teal-500" />
                          <label className="text-sm text-slate-700">Activo</label>
                        </div>
                      </div>
                      <div className="flex justify-end gap-2">
                        <Button variant="outline" size="sm" onClick={() => setEditNeg(null)} className="rounded-xl">Cancelar</Button>
                        <Button size="sm" onClick={saveNeg} disabled={!negForm.nombre} className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white gap-1">
                          <Check className="w-3.5 h-3.5" /> Guardar
                        </Button>
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    {negociaciones.map(n => (
                      <div key={n.id} className="bg-white border border-slate-100 rounded-xl p-3 flex items-center justify-between hover:border-slate-200">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-slate-800 text-sm">{n.nombre}</span>
                            {!n.activo && <span className="text-xs bg-slate-100 text-slate-400 px-1.5 py-0.5 rounded-full">Inactivo</span>}
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {n.tipo_comision === "porcentaje" ? `${n.comision_porcentaje}%` : n.tipo_comision === "fija" ? `$${n.comision_fija}` : `${n.comision_porcentaje}% + $${n.comision_fija}`}
                            {" · "}{n.plazo_dias + (n.dias_tolerancia || 0)} días totales
                          </p>
                        </div>
                        <div className="flex gap-1">
                          <button onClick={() => { setNegForm({ ...n }); setEditNeg(n); }} className="p-1.5 hover:bg-teal-50 rounded-lg text-slate-400 hover:text-teal-600"><Pencil className="w-3.5 h-3.5" /></button>
                          <button onClick={() => delNeg(n.id)} className="p-1.5 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                      </div>
                    ))}
                    {negociaciones.length === 0 && !editNeg && <p className="text-center py-6 text-slate-400 text-sm">Sin negociaciones configuradas</p>}
                  </div>
                </>
              )}
            </div>
          )}

          {/* Tab 3: Descuentos */}
          {tab === 3 && (
            <div className="space-y-4">
              {!provId ? (
                <p className="text-center py-8 text-slate-400 text-sm">Guarda el proveedor primero para gestionar descuentos</p>
              ) : (
                <>
                  <div className="flex justify-between items-center">
                    <p className="text-sm text-slate-500">{descuentos.length} descuento(s) / ajuste(s)</p>
                    <Button size="sm" onClick={() => { setDescForm({ ...EMPTY_D }); setEditDesc({}); }}
                      className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white gap-2">
                      <Plus className="w-3.5 h-3.5" /> Agregar
                    </Button>
                  </div>

                  {editDesc && (
                    <div className="bg-teal-50 border border-teal-100 rounded-2xl p-4 space-y-3">
                      <h5 className="font-semibold text-teal-800 text-sm">{editDesc.id ? "Editar" : "Nuevo"} Descuento / Ajuste</h5>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="col-span-2">
                          <label className="text-xs font-semibold text-slate-500 mb-1 block">Concepto *</label>
                          <Input value={descForm.concepto} onChange={e => sd("concepto", e.target.value)} placeholder="Ej: GMF, IVA financiero, Ajuste admin." />
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-slate-500 mb-1 block">Tipo</label>
                          <select value={descForm.tipo} onChange={e => sd("tipo", e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
                            <option value="porcentaje">Porcentaje</option>
                            <option value="fijo">Fijo ($)</option>
                          </select>
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-slate-500 mb-1 block">Valor {descForm.tipo === "porcentaje" ? "(%)" : "($)"}</label>
                          <Input type="number" step="0.01" value={descForm.valor} onChange={e => sd("valor", Number(e.target.value))} />
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-slate-500 mb-1 block">Aplicar</label>
                          <select value={descForm.aplicar_cuando} onChange={e => sd("aplicar_cuando", e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
                            <option value="antes_comision">Antes de comisión</option>
                            <option value="despues_comision">Después de comisión</option>
                          </select>
                        </div>
                        <div className="flex items-center gap-2">
                          <input type="checkbox" checked={!!descForm.activo} onChange={e => sd("activo", e.target.checked)} className="accent-teal-500" />
                          <label className="text-sm text-slate-700">Activo</label>
                        </div>
                      </div>
                      <div className="flex justify-end gap-2">
                        <Button variant="outline" size="sm" onClick={() => setEditDesc(null)} className="rounded-xl">Cancelar</Button>
                        <Button size="sm" onClick={saveDesc} disabled={!descForm.concepto} className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white gap-1">
                          <Check className="w-3.5 h-3.5" /> Guardar
                        </Button>
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    {descuentos.map(d => (
                      <div key={d.id} className="bg-white border border-slate-100 rounded-xl p-3 flex items-center justify-between">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-slate-800 text-sm">{d.concepto}</span>
                            {!d.activo && <span className="text-xs bg-slate-100 text-slate-400 px-1.5 py-0.5 rounded-full">Inactivo</span>}
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {d.tipo === "porcentaje" ? `${d.valor}%` : `$${d.valor}`}
                            {" · "}{d.aplicar_cuando === "antes_comision" ? "Antes de comisión" : "Después de comisión"}
                          </p>
                        </div>
                        <div className="flex gap-1">
                          <button onClick={() => { setDescForm({ ...d }); setEditDesc(d); }} className="p-1.5 hover:bg-teal-50 rounded-lg text-slate-400 hover:text-teal-600"><Pencil className="w-3.5 h-3.5" /></button>
                          <button onClick={() => delDesc(d.id)} className="p-1.5 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                      </div>
                    ))}
                    {descuentos.length === 0 && !editDesc && <p className="text-center py-6 text-slate-400 text-sm">Sin descuentos configurados</p>}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {(tab === 0 || tab === 1) && (
          <div className="flex justify-end gap-2 p-5 border-t border-slate-100 shrink-0">
            <Button variant="outline" onClick={onClose} className="rounded-xl">Cancelar</Button>
            <Button onClick={handleSave} disabled={saving || !form.nombre} className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              {proveedor ? "Guardar cambios" : "Crear proveedor"}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}