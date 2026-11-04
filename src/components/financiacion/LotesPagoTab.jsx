import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useRegional } from "@/lib/RegionalContext";
import { fmtMonto } from "@/utils/formatDate";
import { Plus, Pencil, Trash2, X, Check, Loader2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTenant } from "@/lib/TenantContext";

const ESTADOS = {
  pendiente:           { label: "Pendiente",           cls: "bg-slate-100 text-slate-600" },
  programado:          { label: "Programado",          cls: "bg-blue-100 text-blue-700" },
  desembolsado_parcial:{ label: "Desembolso parcial",  cls: "bg-yellow-100 text-yellow-700" },
  desembolsado_total:  { label: "Desembolsado",        cls: "bg-green-100 text-green-700" },
  conciliado:          { label: "Conciliado",          cls: "bg-teal-100 text-teal-700" },
  diferencia_detectada:{ label: "Con diferencia",      cls: "bg-red-100 text-red-700" },
};

const EMPTY = { proveedor_id: "", proveedor_nombre: "", negociacion_nombre: "", fecha_corte: "", num_facturas: 0, fecha_estimada_desembolso: "", fecha_real_desembolso: "", valor_bruto: 0, comision_total: 0, descuentos_total: 0, valor_neto_esperado: 0, valor_neto_recibido: 0, estado: "pendiente", notas: "" };

export default function LotesPagoTab() {
  const { config: rc } = useRegional();
  const qc = useQueryClient();
  const { tenant } = useTenant();
  const tenantId = tenant?.id;
  const fmt = n => fmtMonto(n ?? 0, rc);
  const [dialog, setDialog] = useState({ open: false, record: null });
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [delId, setDelId] = useState(null);

  const { data: lotes = [], isLoading } = useQuery({
    queryKey: ["payment_settlement_batches"],
    queryFn: () => base44.entities.PaymentSettlementBatch.list("-fecha_corte"),
  });

  const { data: proveedores = [] } = useQuery({
    queryKey: ["proveedores_financieros", tenantId],
    enabled: !!tenantId,
    queryFn: () => base44.entities.ProveedorFinanciero.filter({ tenant_id: tenantId }),
  });

  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));

  const handleSave = async () => {
    setSaving(true);
    const diferencia = (Number(form.valor_neto_esperado) || 0) - (Number(form.valor_neto_recibido) || 0);
    const data = { ...form, diferencia_conciliacion: diferencia };
    if (dialog.record?.id) await base44.entities.PaymentSettlementBatch.update(dialog.record.id, data);
    else await base44.entities.PaymentSettlementBatch.create(data);
    setSaving(false);
    setDialog({ open: false, record: null });
    qc.invalidateQueries({ queryKey: ["payment_settlement_batches"] });
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <p className="text-sm text-slate-500">{lotes.length} lote(s) registrado(s)</p>
        <Button size="sm" onClick={() => { setForm({ ...EMPTY }); setDialog({ open: true, record: null }); }}
          className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white gap-2">
          <Plus className="w-4 h-4" /> Nuevo Lote
        </Button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-100">
            <tr>
              {["Proveedor","Negociación","F. Corte","F. Est. Desembolso","F. Real","Bruto","Comisión","Neto Esp.","Neto Rec.","Diferencia","Estado",""].map(h => (
                <th key={h} className="px-3 py-3 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {isLoading && <tr><td colSpan={12} className="text-center py-10"><Loader2 className="w-6 h-6 animate-spin text-teal-500 mx-auto" /></td></tr>}
            {!isLoading && lotes.length === 0 && <tr><td colSpan={12} className="text-center py-10 text-slate-400">No hay lotes registrados</td></tr>}
            {lotes.map(l => {
              const e = ESTADOS[l.estado] || ESTADOS.pendiente;
              const dif = (Number(l.valor_neto_esperado) || 0) - (Number(l.valor_neto_recibido) || 0);
              const hayRecibido = l.valor_neto_recibido !== null && l.valor_neto_recibido !== undefined && l.valor_neto_recibido !== 0;
              return (
                <tr key={l.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2.5 font-medium text-slate-800">{l.proveedor_nombre || "—"}</td>
                  <td className="px-3 py-2.5 text-slate-500 text-xs">{l.negociacion_nombre || "—"}</td>
                  <td className="px-3 py-2.5 text-slate-600">{l.fecha_corte || "—"}</td>
                  <td className="px-3 py-2.5 text-slate-600">{l.fecha_estimada_desembolso || "—"}</td>
                  <td className="px-3 py-2.5">{l.fecha_real_desembolso || <span className="text-slate-300">—</span>}</td>
                  <td className="px-3 py-2.5 text-right text-slate-700">{fmt(l.valor_bruto)}</td>
                  <td className="px-3 py-2.5 text-right text-red-600">{fmt(l.comision_total)}</td>
                  <td className="px-3 py-2.5 text-right font-semibold text-teal-700">{fmt(l.valor_neto_esperado)}</td>
                  <td className="px-3 py-2.5 text-right text-slate-700">{hayRecibido ? fmt(l.valor_neto_recibido) : <span className="text-slate-300">—</span>}</td>
                  <td className="px-3 py-2.5 text-right">
                    {hayRecibido ? (dif === 0
                      ? <span className="text-green-600 font-semibold">✓ OK</span>
                      : <span className={`inline-flex items-center gap-1 font-semibold ${dif > 0 ? "text-red-600" : "text-blue-600"}`}><AlertTriangle className="w-3 h-3" />{dif > 0 ? "-" : "+"}{fmt(Math.abs(dif))}</span>
                    ) : <span className="text-slate-300">—</span>}
                  </td>
                  <td className="px-3 py-2.5"><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${e.cls}`}>{e.label}</span></td>
                  <td className="px-3 py-2.5">
                    <div className="flex gap-1">
                      <button onClick={() => { setForm({ ...l }); setDialog({ open: true, record: l }); }} className="p-1.5 hover:bg-teal-50 rounded-lg text-slate-400 hover:text-teal-600"><Pencil className="w-3.5 h-3.5" /></button>
                      <button onClick={() => setDelId(l.id)} className="p-1.5 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {dialog.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-5 border-b border-slate-100">
              <h3 className="font-bold text-slate-800">{dialog.record ? "Editar" : "Nuevo"} Lote de Pago</h3>
              <button onClick={() => setDialog({ open: false, record: null })}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">Proveedor</label>
                <select value={form.proveedor_id || ""} onChange={e => { const p = proveedores.find(x => x.id === e.target.value); set("proveedor_id", e.target.value); set("proveedor_nombre", p?.nombre || ""); }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
                  <option value="">Seleccionar...</option>
                  {proveedores.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">Nombre negociación</label>
                <Input value={form.negociacion_nombre || ""} onChange={e => set("negociacion_nombre", e.target.value)} />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">Fecha corte *</label>
                <Input type="date" value={form.fecha_corte || ""} onChange={e => set("fecha_corte", e.target.value)} />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">No. Facturas</label>
                <Input type="number" value={form.num_facturas || 0} onChange={e => set("num_facturas", Number(e.target.value))} />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">Fecha est. desembolso</label>
                <Input type="date" value={form.fecha_estimada_desembolso || ""} onChange={e => set("fecha_estimada_desembolso", e.target.value)} />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">Fecha real desembolso</label>
                <Input type="date" value={form.fecha_real_desembolso || ""} onChange={e => set("fecha_real_desembolso", e.target.value)} />
              </div>
              {[
                { key: "valor_bruto", label: "Valor bruto ($)" },
                { key: "comision_total", label: "Comisión total ($)" },
                { key: "descuentos_total", label: "Descuentos ($)" },
                { key: "valor_neto_esperado", label: "Neto esperado ($)" },
                { key: "valor_neto_recibido", label: "Neto recibido ($)" },
              ].map(({ key, label }) => (
                <div key={key}>
                  <label className="text-xs font-semibold text-slate-500 mb-1 block">{label}</label>
                  <Input type="number" step="0.01" value={form[key] ?? ""} onChange={e => set(key, Number(e.target.value))} />
                </div>
              ))}
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">Estado</label>
                <select value={form.estado} onChange={e => set("estado", e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
                  {Object.entries(ESTADOS).map(([v, { label }]) => <option key={v} value={v}>{label}</option>)}
                </select>
              </div>
              <div className="col-span-2">
                <label className="text-xs font-semibold text-slate-500 mb-1 block">Notas</label>
                <textarea value={form.notas || ""} onChange={e => set("notas", e.target.value)} rows={2}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </div>
            </div>
            <div className="flex justify-end gap-2 p-5 border-t border-slate-100">
              <Button variant="outline" onClick={() => setDialog({ open: false, record: null })} className="rounded-xl">Cancelar</Button>
              <Button onClick={handleSave} disabled={saving || !form.fecha_corte} className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Guardar
              </Button>
            </div>
          </div>
        </div>
      )}

      {delId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-sm w-full mx-4">
            <h4 className="font-bold mb-2">¿Eliminar lote?</h4>
            <p className="text-sm text-slate-500 mb-4">Esta acción no se puede deshacer.</p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDelId(null)} className="rounded-xl">Cancelar</Button>
              <Button onClick={async () => { await base44.entities.PaymentSettlementBatch.delete(delId); setDelId(null); qc.invalidateQueries({ queryKey: ["payment_settlement_batches"] }); }}
                className="rounded-xl bg-red-600 hover:bg-red-700 text-white">Eliminar</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}