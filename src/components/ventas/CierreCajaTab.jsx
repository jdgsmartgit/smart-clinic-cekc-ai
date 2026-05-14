import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { fmtMonto } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";
import { base44 } from "@/api/base44Client";
import { TrendingUp, TrendingDown, CheckCircle, Lock, Download } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { fmtFecha, fmtDateKey } from "@/utils/formatDate";

//const today = new Date().toISOString().split("T")[0];
//Adicionado desde GPT
const { config: regionalConfig } = useRegional();
const today = fmtDateKey(new Date(), regionalConfig);
//
export default function CierreCajaTab() {
  const { config: regionalConfig } = useRegional();
  const fmt = (n) => fmtMonto(n, regionalConfig);
  const queryClient = useQueryClient();
  const [efectivoReal, setEfectivoReal] = useState("");
  const [notas, setNotas] = useState("");

  const { data: trans = [] } = useQuery({ queryKey: ["transacciones"], queryFn: () => base44.entities.TransaccionPago.list("-created_date") });
  const { data: cierres = [] } = useQuery({ queryKey: ["cierres_caja"], queryFn: () => base44.entities.CierreCaja.list("-created_date") });
  const { data: gastosHoyData = [] } = useQuery({ queryKey: ["gastos"], queryFn: () => base44.entities.Gasto.list("-created_date") });
  const { data: user } = useQuery({ queryKey: ["me"], queryFn: () => base44.auth.me() });

  // Calcular totales del día
  const transHoy = trans.filter(t => (t.created_date || "").startsWith(today));
  const totalVentas = transHoy.reduce((s, t) => s + (t.monto || 0), 0);

  // Gastos del día
  const gastosHoy = gastosHoyData.filter(g => g.fecha === today && g.estado !== "Anulado");
  const totalGastosHoy = gastosHoy.reduce((s, g) => s + (g.valor || 0), 0);
  const gastosEfectivoHoy = gastosHoy.filter(g => g.metodo_pago === "Efectivo").reduce((s, g) => s + (g.valor || 0), 0);

  const desglose = transHoy.reduce((acc, t) => {
    acc[t.metodo] = (acc[t.metodo] || 0) + t.monto;
    return acc;
  }, {});

  // Efectivo del día anterior: tomar el último cierre anterior a hoy
  const cierreAnterior = cierres
    .filter(c => c.fecha < today)
    .sort((a, b) => b.fecha.localeCompare(a.fecha))[0];
  const efectivoDiaAnterior = cierreAnterior?.efectivo_real ?? 0;

  // Efectivo en caja = efectivo día anterior + ventas en efectivo hoy - gastos en efectivo hoy
  const efectivoEsperado = efectivoDiaAnterior + (desglose["Efectivo"] || 0) - gastosEfectivoHoy;
  const otrosMetodos = totalVentas - (desglose["Efectivo"] || 0);
  const diferencia = efectivoReal !== "" ? +efectivoReal - efectivoEsperado : null;
  const estadoCierre = diferencia === null ? null : diferencia > 0 ? "Sobrante" : diferencia < 0 ? "Faltante" : "Cuadre Exacto";

  const cierreHoy = cierres.find(c => c.fecha === today);
  const isAdmin = user?.role === "admin";
  const puedeGuardar = !cierreHoy || isAdmin;

  const guardarMutation = useMutation({
    mutationFn: () => {
      const payload = {
        fecha: today, cerrado_por: user?.email || "", total_ventas: totalVentas,
        efectivo_esperado: efectivoEsperado, efectivo_real: +efectivoReal,
        diferencia: diferencia || 0, desglose_metodos: JSON.stringify({ ...desglose, total_gastos: totalGastosHoy }),
        notas, estado: estadoCierre
      };
      if (cierreHoy && isAdmin) {
        return base44.entities.CierreCaja.update(cierreHoy.id, payload);
      }
      return base44.entities.CierreCaja.create(payload);
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["cierres_caja"] }); toast.success(cierreHoy ? "Cierre de caja actualizado" : "Cierre de caja guardado"); setEfectivoReal(""); setNotas(""); }
  });

  const exportCierres = () => {
    const rows = [["Fecha","Cerrado por","Total Ventas","Ef. Esperado","Ef. Real","Diferencia","Estado"],...cierres.map(c=>[c.fecha, c.cerrado_por, c.total_ventas, c.efectivo_esperado, c.efectivo_real, c.diferencia, c.estado])];
    const csv = rows.map(r=>r.join(",")).join("\n");
    const a = document.createElement("a"); a.href = "data:text/csv;charset=utf-8,"+encodeURIComponent(csv); a.download = "cierres.csv"; a.click();
  };

  return (
    <div className="p-6 space-y-6 max-w-2xl mx-auto">
      {/* Cierre actual */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 space-y-5">
        <div className="flex items-center gap-3"><Lock className="w-5 h-5 text-teal-500" /><h2 className="text-lg font-bold text-slate-800">Cierre de Caja</h2></div>
        <div className="text-sm text-slate-500 bg-slate-50 rounded-xl px-4 py-2">Resumen del Día · {new Date().toLocaleDateString("es-CO", { dateStyle: "long" })}</div>

        {/* Summary cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-teal-50 rounded-xl p-4 text-center"><p className="text-xs text-slate-500 mb-1">Total Ventas</p><p className="text-xl font-bold text-teal-700">{fmt(totalVentas)}</p></div>
          <div className="bg-red-50 rounded-xl p-4 text-center"><p className="text-xs text-slate-500 mb-1">Total Gastos</p><p className="text-xl font-bold text-red-600">{fmt(totalGastosHoy)}</p></div>
          <div className="bg-green-50 rounded-xl p-4 text-center">
            <p className="text-xs text-slate-500 mb-1">Efectivo en Caja</p>
            <p className="text-xl font-bold text-green-700">{fmt(efectivoEsperado)}</p>
            <p className="text-[10px] text-slate-400 mt-1">Anterior: {fmt(efectivoDiaAnterior)}</p>
          </div>
          <div className="bg-blue-50 rounded-xl p-4 text-center"><p className="text-xs text-slate-500 mb-1">Otros Métodos</p><p className="text-xl font-bold text-blue-700">{fmt(otrosMetodos)}</p></div>
        </div>

        {/* Desglose */}
        {Object.keys(desglose).length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-semibold text-slate-600">Desglose por método</p>
            {Object.entries(desglose).map(([m, v]) => (
              <div key={m} className="flex justify-between text-sm px-3 py-2 bg-slate-50 rounded-xl"><span className="text-slate-600">{m}</span><span className="font-semibold">{fmt(v)}</span></div>
            ))}
          </div>
        )}

        {/* Efectivo real */}
        <div className="space-y-2">
          <label className="text-sm font-medium text-slate-700">Efectivo real en caja</label>
          <Input type="number" value={efectivoReal} onChange={e => setEfectivoReal(e.target.value)} placeholder="Ingresa el monto físico..." className="rounded-xl" />
          {diferencia !== null && (
            <div className={`flex items-center gap-2 px-4 py-3 rounded-xl font-semibold text-sm ${estadoCierre === "Cuadre Exacto" ? "bg-green-50 text-green-700" : estadoCierre === "Sobrante" ? "bg-blue-50 text-blue-700" : "bg-red-50 text-red-700"}`}>
              {estadoCierre === "Cuadre Exacto" ? <CheckCircle className="w-5 h-5" /> : estadoCierre === "Sobrante" ? <TrendingUp className="w-5 h-5" /> : <TrendingDown className="w-5 h-5" />}
              {estadoCierre} · {diferencia > 0 ? "+" : ""}{fmt(diferencia)}
            </div>
          )}
        </div>
        <div className="space-y-2"><label className="text-sm font-medium text-slate-700">Notas</label><Textarea value={notas} onChange={e => setNotas(e.target.value)} placeholder="Observaciones..." className="rounded-xl" rows={2} /></div>

        {cierreHoy && !isAdmin && (
          <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 text-sm font-medium">
            <Lock className="w-4 h-4 shrink-0" />
            Ya existe un cierre de caja para hoy. Solo el administrador puede modificarlo.
          </div>
        )}

        {cierreHoy && isAdmin && (
          <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 text-sm font-medium">
            <CheckCircle className="w-4 h-4 shrink-0" />
            Ya existe un cierre para hoy. Como administrador puedes modificarlo.
          </div>
        )}

        <Button
          onClick={() => guardarMutation.mutate()}
          disabled={efectivoReal === "" || guardarMutation.isPending || !puedeGuardar}
          className="w-full rounded-xl bg-teal-500 hover:bg-teal-600 text-white disabled:opacity-50"
        >
          <Lock className="w-4 h-4 mr-2" />
          {cierreHoy && isAdmin ? "Modificar Cierre de Caja" : "Guardar Cierre de Caja"}
        </Button>
      </div>

      {/* Histórico cierres */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-slate-800">Historial de Cierres</h3>
          <Button variant="outline" size="sm" onClick={exportCierres} className="rounded-xl gap-2"><Download className="w-4 h-4" /> Exportar</Button>
        </div>
        <div className="space-y-2">
          {cierres.length === 0 && <p className="text-sm text-slate-400 text-center py-6">No hay cierres registrados</p>}
          {cierres.map(c => (
            <div key={c.id} className="flex items-center justify-between px-4 py-3 bg-slate-50 rounded-xl text-sm">
              <div><p className="font-medium text-slate-700">{c.fecha}</p><p className="text-xs text-slate-400">{c.cerrado_por}</p></div>
              <div className="text-right">
                <p className="font-bold text-slate-800">{fmt(c.total_ventas)}</p>
                <span className={`text-xs font-medium ${c.estado === "Cuadre Exacto" ? "text-green-600" : c.estado === "Sobrante" ? "text-blue-600" : "text-red-600"}`}>
                  {c.estado === "Cuadre Exacto" ? "✔" : c.estado === "Sobrante" ? "⬆" : "⬇"} {c.estado} · {c.diferencia >= 0 ? "+" : ""}{fmt(c.diferencia)}
                </span>
                <p className="text-xs text-slate-400 mt-1">
                  {c.creado_por ? `Por: ${c.creado_por}` : "—"}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}