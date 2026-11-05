import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useRegional } from "@/lib/RegionalContext";
import { useTenant } from "@/lib/TenantContext";
import { fmtMonto } from "@/utils/formatDate";
import { Plus, Pencil, Trash2, X, Check, Loader2, Calculator, RefreshCw, AlertCircle, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { calcularFinanciacion } from "@/utils/calcularFinanciacion";

const ESTADOS = {
  pendiente: { label: "Pendiente", cls: "bg-slate-100 text-slate-600" },
  en_lote: { label: "En lote", cls: "bg-blue-100 text-blue-700" },
  desembolsado: { label: "Desembolsado", cls: "bg-green-100 text-green-700" },
  conciliado: { label: "Conciliado", cls: "bg-teal-100 text-teal-700" }
};

const EMPTY = { factura_numero: "", proveedor_id: "", proveedor_nombre: "", negociacion_id: "", negociacion_nombre: "", fecha_factura: "", fecha_corte_estimada: "", fecha_estimada_desembolso: "", valor_bruto: 0, comision_esperada: 0, descuentos_esperados: 0, valor_neto_esperado: 0, estado: "pendiente", notas: "" };

const fmtAudit = (dateStr, timezone) => {
  if (!dateStr) return "—";
  try {
    return new Intl.DateTimeFormat("es-CO", {
      timeZone: timezone || "America/Bogota",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(dateStr));
  } catch {
    return "—";
  }
};

export default function TransaccionesFinanciadasTab() {
  const { config: rc } = useRegional();
  const { tenant, empresa, sede, scopeData } = useTenant();
  const tenantId = tenant?.id;
  const scope = scopeData();
  const qc = useQueryClient();
  const fmt = (n) => fmtMonto(n ?? 0, rc);
  const [dialog, setDialog] = useState({ open: false, record: null });
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState(null);

  const { data: transacciones = [], isLoading } = useQuery({
    queryKey: ["transacciones_financiadas", tenantId],
    enabled: !!tenantId,
    queryFn: () => base44.entities.TransaccionFinanciada.filter({ tenant_id: tenantId }, "-fecha_factura")
  });

  const { data: proveedores = [] } = useQuery({
    queryKey: ["proveedores_financieros", tenantId],
    enabled: !!tenantId,
    queryFn: () => base44.entities.ProveedorFinanciero.filter({ tenant_id: tenantId })
  });

  const { data: negociaciones = [] } = useQuery({
    queryKey: ["negociaciones_activas", tenantId],
    enabled: !!tenantId,
    queryFn: () => base44.entities.NegociacionFinanciera.filter({ activo: true, tenant_id: tenantId })
  });

  const { data: descuentos = [] } = useQuery({
    queryKey: ["descuentos_activos"],
    queryFn: () => base44.entities.DescuentoAjuste.filter({ activo: true })
  });

  const set = (k, v) => setForm((p) => ({ ...p, [k]: v }));
  const provNeg = negociaciones.filter((n) => n.proveedor_id === form.proveedor_id);

  const handleCalc = () => {
    const prov = proveedores.find((p) => p.id === form.proveedor_id);
    const neg = negociaciones.find((n) => n.id === form.negociacion_id);
    if (!prov || !neg || !form.valor_bruto || !form.fecha_factura) return;
    const provDesc = descuentos.filter((d) => d.proveedor_id === form.proveedor_id);
    const calc = calcularFinanciacion({ factura: { fecha: form.fecha_factura, total: form.valor_bruto }, proveedor: prov, negociacion: neg, descuentos: provDesc });
    setForm((p) => ({ ...p, ...calc }));
  };

  const handleSave = async () => {
    if (!tenantId) {
      toast.error("No se pudo validar el tenant activo.");
      return;
    }
    setSaving(true);
    try {
      if (dialog.record?.id) await base44.entities.TransaccionFinanciada.update(dialog.record.id, { ...form, ...scope });
      else await base44.entities.TransaccionFinanciada.create({ ...form, ...scope });
      setDialog({ open: false, record: null });
      qc.invalidateQueries({ queryKey: ["transacciones_financiadas", tenantId] });
    } catch (error) {
      toast.error(error?.message || "No fue posible guardar la transacción.");
    } finally {
      setSaving(false);
    }
  };

  const handleDel = async (id) => {
    if (!tenantId) {
      toast.error("No se pudo validar el tenant activo.");
      return;
    }
    try {
      await base44.entities.TransaccionFinanciada.delete(id);
      qc.invalidateQueries({ queryKey: ["transacciones_financiadas", tenantId] });
    } catch (error) {
      toast.error(error?.message || "No fue posible eliminar la transacción.");
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    setSyncResult(null);
    const res = await base44.functions.invoke("sincronizarTransaccionesFinanciadas", {});
    setSyncing(false);
    qc.invalidateQueries({ queryKey: ["transacciones_financiadas"] });
    setSyncResult(res.data);
  };

  const totalPendiente = transacciones.
  filter((t) => t.estado === "pendiente" || t.estado === "en_lote").
  reduce((s, t) => s + (Number(t.valor_neto_esperado) || 0), 0);

  const HEADERS = ["Factura", "Proveedor", "Negociación", "F. Factura", "F. Est. Desembolso", "Bruto", "Comisión", "Neto Esperado", "Estado", "Creado por", "F. Creación", "F. Modificación", ""];

  return (
    <div className="space-y-4">
      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
        { label: "Total transacciones", value: transacciones.length, fmt: false },
        { label: "Pendiente por cobrar", value: totalPendiente, fmt: true },
        { label: "Desembolsadas", value: transacciones.filter((t) => t.estado === "desembolsado").length, fmt: false },
        { label: "Conciliadas", value: transacciones.filter((t) => t.estado === "conciliado").length, fmt: false }].
        map((s) =>
        <div key={s.label} className="bg-white rounded-2xl border border-slate-100 p-4 shadow-sm">
            <p className="text-xs text-slate-500 mb-1">{s.label}</p>
            <p className="text-xl font-bold text-slate-800">{s.fmt ? fmt(s.value) : s.value}</p>
          </div>
        )}
      </div>

      {/* Barra de acciones */}
      <div className="flex justify-between items-center flex-wrap gap-2">
        <p className="text-sm text-slate-500">{transacciones.length} transacción(es)</p>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={handleSync}
            disabled={syncing}
            className="rounded-xl gap-2 border-amber-300 text-amber-700 hover:bg-amber-50">
            
            {syncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            Sincronizar historial
          </Button>
          <Button
            size="sm"
            onClick={() => {setForm({ ...EMPTY });setDialog({ open: true, record: null });}}
            className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white gap-2">
            
            <Plus className="w-4 h-4" /> Nueva Transacción
          </Button>
        </div>
      </div>

      {/* Resultado de sincronización */}
      {syncResult &&
      <div className={`rounded-xl p-3 flex items-start gap-2 text-sm ${
      syncResult.errores > 0 ?
      "bg-amber-50 border border-amber-200 text-amber-800" :
      "bg-green-50 border border-green-200 text-green-800"}`
      }>
          {syncResult.errores > 0 ?
        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> :
        <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />}
          <span>
            <strong>Sincronización completa.</strong> Revisados: {syncResult.total_revisados} · Creados/actualizados: {syncResult.procesadas} · Omitidos: {syncResult.omitidas} · Errores: {syncResult.errores}.
            {syncResult.mensaje && ` ${syncResult.mensaje}`}
          </span>
          <button onClick={() => setSyncResult(null)} className="ml-auto shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
      }

      {/* Tabla */}
      <div className="bg-white rounded-2xl border border-slate-100 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-100">
            <tr>
              {HEADERS.map((h, i) =>
              <th key={i} className="px-3 py-3 text-left text-xs font-semibold text-slate-500 uppercase whitespace-nowrap">{h}</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {isLoading &&
            <tr><td colSpan={HEADERS.length} className="text-center py-10">
                <Loader2 className="w-6 h-6 animate-spin text-teal-500 mx-auto" />
              </td></tr>
            }
            {!isLoading && transacciones.length === 0 &&
            <tr><td colSpan={HEADERS.length} className="text-center py-10 text-slate-400">No hay transacciones registradas</td></tr>
            }
            {transacciones.map((t) => {
              const e = ESTADOS[t.estado] || ESTADOS.pendiente;
              const prov = proveedores.find((x) => x.id === t.proveedor_id);
              return (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className="font-medium text-slate-800 px-1 whitespace-nowrap">{t.factura_numero || "—"}</td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-1.5">
                      {prov &&
                      <div className="w-5 h-5 rounded text-white text-xs font-bold flex items-center justify-center shrink-0"
                      style={{ backgroundColor: prov.color || "#7EB8B6" }}>
                          {prov.nombre?.charAt(0)}
                        </div>
                      }
                      <span>{t.proveedor_nombre}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-slate-500 text-xs">{t.negociacion_nombre || "—"}</td>
                  <td className="text-slate-600 px-1 whitespace-nowrap">{t.fecha_factura}</td>
                  <td className="px-3 py-2.5 text-slate-600 font-medium whitespace-nowrap">{t.fecha_estimada_desembolso || "—"}</td>
                  <td className="text-slate-700 px-1 text-right whitespace-nowrap">{fmt(t.valor_bruto)}</td>
                                    <td className="px-3 py-2.5 text-right text-red-600 whitespace-nowrap">{fmt(t.comision_esperada)}</td>
                  <td className="px-3 py-2.5 text-right font-semibold text-teal-700 whitespace-nowrap">{fmt(t.valor_neto_esperado)}</td>
                  <td className="px-3 py-2.5">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${e.cls}`}>{e.label}</span>
                  </td>
                  <td className="px-3 py-2.5 text-xs text-slate-400 whitespace-nowrap">{t.created_by || "—"}</td>
                  <td className="px-3 py-2.5 text-xs text-slate-400 whitespace-nowrap">{fmtAudit(t.created_date, rc?.zona_horaria)}</td>
                  <td className="px-3 py-2.5 text-xs text-slate-400 whitespace-nowrap">{fmtAudit(t.updated_date, rc?.zona_horaria)}</td>
                  <td className="px-3 py-2.5">
                    <div className="flex gap-1">
                      <button onClick={() => {setForm({ ...t });setDialog({ open: true, record: t });}}
                      className="p-1.5 hover:bg-teal-50 rounded-lg text-slate-400 hover:text-teal-600">
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => handleDel(t.id)}
                      className="p-1.5 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-600">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>);

            })}
          </tbody>
        </table>
      </div>

      {/* Modal */}
      {dialog.open &&
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-5 border-b border-slate-100">
              <h3 className="font-bold text-slate-800">{dialog.record ? "Editar" : "Nueva"} Transacción Financiada</h3>
              <button onClick={() => setDialog({ open: false, record: null })}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">No. Factura</label>
                <Input value={form.factura_numero || ""} onChange={(e) => set("factura_numero", e.target.value)} />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">Fecha factura *</label>
                <Input type="date" value={form.fecha_factura || ""} onChange={(e) => set("fecha_factura", e.target.value)} />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">Proveedor</label>
                <select value={form.proveedor_id || ""} onChange={(e) => {
                const p = proveedores.find((x) => x.id === e.target.value);
                set("proveedor_id", e.target.value);
                set("proveedor_nombre", p?.nombre || "");
                set("negociacion_id", "");
                set("negociacion_nombre", "");
              }} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
                  <option value="">Seleccionar...</option>
                  {proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">Negociación</label>
                <select value={form.negociacion_id || ""} onChange={(e) => {
                const n = negociaciones.find((x) => x.id === e.target.value);
                set("negociacion_id", e.target.value);
                set("negociacion_nombre", n?.nombre || "");
              }} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" disabled={!form.proveedor_id}>
                  <option value="">Seleccionar...</option>
                  {provNeg.map((n) => <option key={n.id} value={n.id}>{n.nombre}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">Valor bruto *</label>
                <Input type="number" step="0.01" value={form.valor_bruto || ""} onChange={(e) => set("valor_bruto", Number(e.target.value))} />
              </div>
              <div className="flex items-end">
                <Button onClick={handleCalc}
              disabled={!form.proveedor_id || !form.negociacion_id || !form.fecha_factura || !form.valor_bruto}
              variant="outline" className="rounded-xl gap-2 w-full">
                  <Calculator className="w-4 h-4" /> Calcular automáticamente
                </Button>
              </div>
              {[
            { key: "fecha_corte_estimada", label: "Fecha corte estimada", type: "date" },
            { key: "fecha_estimada_desembolso", label: "Fecha est. desembolso", type: "date" },
            { key: "comision_esperada", label: "Comisión esperada ($)", type: "number" },
            { key: "descuentos_esperados", label: "Descuentos esperados ($)", type: "number" },
            { key: "valor_neto_esperado", label: "Neto esperado ($)", type: "number" }].
            map(({ key, label, type }) =>
            <div key={key}>
                  <label className="text-xs font-semibold text-slate-500 mb-1 block">{label}</label>
                  <Input type={type} step={type === "number" ? "0.01" : undefined}
              value={form[key] ?? ""} onChange={(e) => set(key, type === "number" ? Number(e.target.value) : e.target.value)} />
                </div>
            )}
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">Estado</label>
                <select value={form.estado} onChange={(e) => set("estado", e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
                  {Object.entries(ESTADOS).map(([v, { label }]) => <option key={v} value={v}>{label}</option>)}
                </select>
              </div>
              <div className="col-span-2">
                <label className="text-xs font-semibold text-slate-500 mb-1 block">Notas</label>
                <textarea value={form.notas || ""} onChange={(e) => set("notas", e.target.value)} rows={2}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </div>
            </div>
            <div className="flex justify-end gap-2 p-5 border-t border-slate-100">
              <Button variant="outline" onClick={() => setDialog({ open: false, record: null })} className="rounded-xl">Cancelar</Button>
              <Button onClick={handleSave} disabled={saving || !form.proveedor_id || !form.fecha_factura}
            className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Guardar
              </Button>
            </div>
          </div>
        </div>
      }
    </div>);

}