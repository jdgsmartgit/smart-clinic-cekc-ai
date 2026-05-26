import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useRegional } from "@/lib/RegionalContext";
import { fmtMonto } from "@/utils/formatDate";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { Loader2, TrendingUp, AlertTriangle } from "lucide-react";

const SUB_TABS = ["Flujo de Caja Esperado", "Cuentas por Cobrar", "Conciliación", "Rentabilidad"];

export default function ReportesFinanciacion() {
  const [tab, setTab] = useState(0);
  const { config: rc } = useRegional();
  const fmt = n => fmtMonto(n ?? 0, rc);

  const { data: trans = [], isLoading: lt } = useQuery({
    queryKey: ["transacciones_financiadas"],
    queryFn: () => base44.entities.TransaccionFinanciada.list("-fecha_factura"),
  });

  const { data: lotes = [], isLoading: ll } = useQuery({
    queryKey: ["payment_settlement_batches"],
    queryFn: () => base44.entities.PaymentSettlementBatch.list("-fecha_corte"),
  });

  if (lt || ll) return <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-teal-500" /></div>;

  // A. Flujo de caja esperado
  const flujoCaja = (() => {
    const map = {};
    trans.filter(t => t.fecha_estimada_desembolso && t.estado !== "conciliado").forEach(t => {
      const mes = t.fecha_estimada_desembolso.slice(0, 7);
      if (!map[mes]) map[mes] = 0;
      map[mes] += Number(t.valor_neto_esperado) || 0;
    });
    return Object.entries(map).sort().map(([mes, valor]) => ({ mes, valor }));
  })();

  // B. Cuentas por cobrar
  const pendientes = trans.filter(t => t.estado === "pendiente" || t.estado === "en_lote");
  const totalPend = pendientes.reduce((s, t) => s + (Number(t.valor_neto_esperado) || 0), 0);

  // D. Rentabilidad
  const rentabilidad = (() => {
    const map = {};
    trans.forEach(t => {
      if (!t.proveedor_nombre) return;
      if (!map[t.proveedor_nombre]) map[t.proveedor_nombre] = { proveedor: t.proveedor_nombre, bruto: 0, comision: 0, neto: 0 };
      map[t.proveedor_nombre].bruto += Number(t.valor_bruto) || 0;
      map[t.proveedor_nombre].comision += Number(t.comision_esperada) || 0;
      map[t.proveedor_nombre].neto += Number(t.valor_neto_esperado) || 0;
    });
    return Object.values(map);
  })();

  return (
    <div className="space-y-4">
      <div className="flex gap-1 border-b border-slate-100 overflow-x-auto">
        {SUB_TABS.map((t, i) => (
          <button key={i} onClick={() => setTab(i)}
            className={`px-3 py-2 text-xs font-medium whitespace-nowrap transition-all border-b-2 -mb-px ${tab === i ? "border-teal-500 text-teal-700" : "border-transparent text-slate-500 hover:text-slate-700"}`}>
            {t}
          </button>
        ))}
      </div>

      {/* A. Flujo de caja */}
      {tab === 0 && (
        <div className="bg-white rounded-2xl p-6 border border-slate-100">
          <h3 className="font-semibold text-slate-800 mb-1">Flujo de Caja Esperado por Mes</h3>
          <p className="text-xs text-slate-500 mb-4">Neto estimado a recibir por mes (excluye conciliados)</p>
          {flujoCaja.length === 0
            ? <p className="text-center py-12 text-slate-400">Sin datos de flujo futuro</p>
            : (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={flujoCaja}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="mes" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} tickFormatter={v => `$${(v / 1000).toFixed(0)}K`} />
                  <Tooltip formatter={v => [fmt(v), "Neto esperado"]} />
                  <Bar dataKey="valor" fill="#7EB8B6" radius={[6, 6, 0, 0]} name="Neto Esperado" />
                </BarChart>
              </ResponsiveContainer>
            )}
        </div>
      )}

      {/* B. Cuentas por cobrar */}
      {tab === 1 && (
        <div className="space-y-4">
          <div className="bg-gradient-to-r from-teal-50 to-blue-50 border border-teal-100 rounded-2xl p-5 flex justify-between items-center">
            <div>
              <p className="text-sm text-teal-700 font-medium flex items-center gap-2"><TrendingUp className="w-4 h-4" /> Total pendiente por recibir</p>
              <p className="text-3xl font-bold text-teal-800 mt-1">{fmt(totalPend)}</p>
            </div>
            <div className="text-right text-sm text-teal-600">
              <p className="font-semibold">{pendientes.length} transacciones</p>
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-100 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-100"><tr>
                {["Factura","Proveedor","Negociación","F. Factura","F. Est. Desembolso","Neto Esperado","Estado"].map(h => (
                  <th key={h} className="px-3 py-3 text-left text-xs font-semibold text-slate-500 uppercase">{h}</th>
                ))}
              </tr></thead>
              <tbody className="divide-y divide-slate-50">
                {pendientes.map(t => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5 font-medium">{t.factura_numero || "—"}</td>
                    <td className="px-3 py-2.5">{t.proveedor_nombre}</td>
                    <td className="px-3 py-2.5 text-slate-500 text-xs">{t.negociacion_nombre || "—"}</td>
                    <td className="px-3 py-2.5">{t.fecha_factura}</td>
                    <td className="px-3 py-2.5 font-medium">{t.fecha_estimada_desembolso || "—"}</td>
                    <td className="px-3 py-2.5 text-right font-semibold text-teal-700">{fmt(t.valor_neto_esperado)}</td>
                    <td className="px-3 py-2.5"><span className="px-2 py-0.5 rounded-full text-xs bg-blue-100 text-blue-700">{t.estado}</span></td>
                  </tr>
                ))}
                {pendientes.length === 0 && <tr><td colSpan={7} className="text-center py-8 text-slate-400">Sin transacciones pendientes</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* C. Conciliación */}
      {tab === 2 && (
        <div className="bg-white rounded-2xl border border-slate-100">
          <div className="p-5 border-b border-slate-100">
            <h3 className="font-semibold text-slate-800">Conciliación: Esperado vs Recibido</h3>
            <p className="text-xs text-slate-500 mt-0.5">Solo lotes con fecha real de desembolso registrada</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-100"><tr>
                {["Proveedor","F. Corte","F. Real Desembolso","Neto Esperado","Neto Recibido","Diferencia","Estado"].map(h => (
                  <th key={h} className="px-3 py-3 text-left text-xs font-semibold text-slate-500 uppercase">{h}</th>
                ))}
              </tr></thead>
              <tbody className="divide-y divide-slate-50">
                {lotes.filter(l => l.fecha_real_desembolso).map(l => {
                  const dif = (Number(l.valor_neto_esperado) || 0) - (Number(l.valor_neto_recibido) || 0);
                  return (
                    <tr key={l.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2.5 font-medium">{l.proveedor_nombre}</td>
                      <td className="px-3 py-2.5">{l.fecha_corte}</td>
                      <td className="px-3 py-2.5">{l.fecha_real_desembolso}</td>
                      <td className="px-3 py-2.5 text-right">{fmt(l.valor_neto_esperado)}</td>
                      <td className="px-3 py-2.5 text-right">{fmt(l.valor_neto_recibido)}</td>
                      <td className={`px-3 py-2.5 text-right font-semibold ${dif > 0 ? "text-red-600" : dif < 0 ? "text-blue-600" : "text-green-600"}`}>
                        {dif === 0 ? "✓ OK" : <span className="inline-flex items-center gap-1"><AlertTriangle className="w-3 h-3" />{dif > 0 ? "-" : "+"}{fmt(Math.abs(dif))}</span>}
                      </td>
                      <td className="px-3 py-2.5"><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${dif !== 0 ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"}`}>{dif !== 0 ? "Diferencia" : "OK"}</span></td>
                    </tr>
                  );
                })}
                {lotes.filter(l => l.fecha_real_desembolso).length === 0 && (
                  <tr><td colSpan={7} className="text-center py-8 text-slate-400">Sin lotes con desembolso real registrado</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* D. Rentabilidad */}
      {tab === 3 && (
        <div className="space-y-4">
          {rentabilidad.length === 0
            ? <div className="bg-white rounded-2xl border border-slate-100 p-12 text-center text-slate-400">Sin datos de transacciones financiadas</div>
            : (
              <>
                <div className="grid md:grid-cols-3 gap-4">
                  {rentabilidad.map(r => (
                    <div key={r.proveedor} className="bg-white rounded-2xl border border-slate-100 p-5 shadow-sm">
                      <h4 className="font-semibold text-slate-800 mb-3">{r.proveedor}</h4>
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between items-center">
                          <span className="text-slate-500">Facturado</span>
                          <span className="font-medium">{fmt(r.bruto)}</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-red-500">Comisión</span>
                          <span className="font-medium text-red-600">{fmt(r.comision)}</span>
                        </div>
                        <div className="flex justify-between items-center border-t border-slate-100 pt-2 mt-1">
                          <span className="font-semibold text-teal-700">Neto recibido</span>
                          <span className="font-bold text-teal-700">{fmt(r.neto)}</span>
                        </div>
                        <div className="text-xs text-center text-slate-400 bg-slate-50 rounded-lg py-1">
                          Costo financiero: {r.bruto > 0 ? ((r.comision / r.bruto) * 100).toFixed(2) : 0}%
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="bg-white rounded-2xl border border-slate-100 p-6">
                  <h4 className="font-semibold text-slate-800 mb-4">Comparativa por Proveedor</h4>
                  <ResponsiveContainer width="100%" height={250}>
                    <BarChart data={rentabilidad}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="proveedor" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} tickFormatter={v => `$${(v / 1000).toFixed(0)}K`} />
                      <Tooltip formatter={v => fmt(v)} />
                      <Bar dataKey="bruto" fill="#E2E8F0" name="Bruto" />
                      <Bar dataKey="comision" fill="#FCA5A5" name="Comisión" />
                      <Bar dataKey="neto" fill="#7EB8B6" name="Neto" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </>
            )}
        </div>
      )}
    </div>
  );
}