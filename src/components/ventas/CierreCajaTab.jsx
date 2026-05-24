import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { TrendingUp, TrendingDown, CheckCircle, Lock, Download } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { useRegional } from "@/lib/RegionalContext";
import { useTenant } from "@/lib/TenantContext";
import { fmtMonto } from "@/utils/formatDate";

/**
 * Convierte un timestamp UTC (string ISO o Date) a la clave de fecha local YYYY-MM-DD
 * usando la zona horaria configurada regionalmente. Evita bugs de medianoche UTC.
 * Ej: "2025-05-20T02:30:00Z" con tz "America/Bogota" → "2025-05-19"
 */
function getDateKey(utcValue, tz) {
  if (!utcValue) return "";
  const d = typeof utcValue === "string" ? new Date(utcValue) : utcValue;
  if (isNaN(d.getTime())) return "";
  // Usar formatToParts() para construir YYYY-MM-DD de forma robusta y cross-browser
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(d);
  const year  = parts.find(p => p.type === "year")?.value;
  const month = parts.find(p => p.type === "month")?.value;
  const day   = parts.find(p => p.type === "day")?.value;
  return `${year}-${month}-${day}`;
}

/**
 * Retorna la fecha local de hoy en formato YYYY-MM-DD según la zona horaria configurada.
 */
function getTodayLocal(tz) {
  return getDateKey(new Date(), tz);
}

export default function CierreCajaTab() {
  const { config: regionalConfig } = useRegional();
  const { tenant, empresa, sede, filtroSede } = useTenant();
  const tz = regionalConfig?.zona_horaria || "America/Bogota";
  const fmt = (n) => fmtMonto(n, regionalConfig);
  const queryClient = useQueryClient();
  const [efectivoReal, setEfectivoReal] = useState("");
  const [notas, setNotas] = useState("");

  // Scope de tenant para filtrar y persistir
  const scopeFiltro = filtroSede();
  const tenantScope = {
    tenant_id: tenant?.id || null,
    empresa_id: empresa?.id || null,
    sede_id: sede?.id || null,
  };

  const { data: trans = [] } = useQuery({
    queryKey: ["transacciones", scopeFiltro],
    queryFn: () => Object.keys(scopeFiltro).length > 0
      ? base44.entities.TransaccionPago.filter(scopeFiltro, "-created_date")
      : base44.entities.TransaccionPago.list("-created_date"),
  });
  const { data: cierres = [] } = useQuery({
    queryKey: ["cierres_caja", scopeFiltro],
    queryFn: () => Object.keys(scopeFiltro).length > 0
      ? base44.entities.CierreCaja.filter(scopeFiltro, "-created_date")
      : base44.entities.CierreCaja.list("-created_date"),
  });
  const { data: gastosHoyData = [] } = useQuery({
    queryKey: ["gastos", scopeFiltro],
    queryFn: () => Object.keys(scopeFiltro).length > 0
      ? base44.entities.Gasto.filter(scopeFiltro, "-created_date")
      : base44.entities.Gasto.list("-created_date"),
  });
  const { data: user } = useQuery({ queryKey: ["me"], queryFn: () => base44.auth.me() });

  // Fecha local de hoy según zona horaria configurada (ej. "2025-05-19" en Bogotá)
  // NUNCA usar new Date().toISOString() para lógica contable — daría la fecha UTC.
  const todayLocal = getTodayLocal(tz);

  // ── Cierre ya existente para hoy ──────────────────────────────────────────
  // Bloquea doble cierre en el mismo día contable.
  const cierreHoy = cierres.find(c => c.fecha === todayLocal);
  const isAdmin = user?.role === "admin";

  // ── Último cierre anterior (caja acumulativa) ─────────────────────────────
  // Busca el cierre más reciente ANTES de hoy, aunque hayan pasado varios días
  // sin cierre (fin de semana, festivos, etc.). Nunca reinicia a 0.
  const cierreAnterior = cierres
    .filter(c => c.fecha < todayLocal)
    .sort((a, b) => new Date(b.created_date) - new Date(a.created_date))[0];

  // Saldo base: efectivo_real del último cierre (0 si no hay ninguno)
  const saldoBase = Number(cierreAnterior?.efectivo_real) || 0;
  // Fecha desde la que acumular (día siguiente al último cierre, o null si no hay cierre previo)
  const fechaUltimoCierre = cierreAnterior?.fecha || null;

  // ── Transacciones DESDE el último cierre hasta hoy (inclusive) ────────────
  // Usa t.fecha (YYYY-MM-DD HH:MM, hora local guardada en el registro) para
  // la comparación de fechas, igual que los gastos usan g.fecha.
  // Fallback a created_date convertido a tz si t.fecha no existe.
  const getTxDateKey = (t) => {
    if (t.fecha) return t.fecha.slice(0, 10); // "2026-05-12 19:07" → "2026-05-12"
    return getDateKey(t.created_date, tz);
  };

  const transAcumuladas = trans.filter(t => {
    const fechaTx = getTxDateKey(t);
    if (!fechaTx) return false;
    const desdeOk = !fechaUltimoCierre || fechaTx > fechaUltimoCierre;
    return desdeOk && fechaTx <= todayLocal;
  });

  // Ventas efectivo acumuladas (solo método "Efectivo")
  const ventasEfectivoAcumuladas = transAcumuladas
    .filter(t => t.metodo === "Efectivo")
    .reduce((s, t) => s + (Number(t.monto) || 0), 0);

  // Desglose de HOY para mostrar en pantalla (no contable, solo informativo)
  const transHoy = trans.filter(t => getTxDateKey(t) === todayLocal);
  const totalVentas = transHoy.reduce((s, t) => s + (t.monto || 0), 0);
  const desglose = transHoy.reduce((acc, t) => {
    acc[t.metodo] = (acc[t.metodo] || 0) + t.monto;
    return acc;
  }, {});
  const otrosMetodos = totalVentas - (desglose["Efectivo"] || 0);

  // ── Gastos efectivo DESDE el último cierre hasta hoy (inclusive) ──────────
  // g.fecha es YYYY-MM-DD local guardado por el usuario → comparación directa válida.
  const gastosAcumulados = gastosHoyData.filter(g => {
    if (g.estado === "Anulado" || g.metodo_pago !== "Efectivo") return false;
    const desdeOk = !fechaUltimoCierre || g.fecha > fechaUltimoCierre;
    return desdeOk && g.fecha <= todayLocal;
  });
  const gastosEfectivoAcumulados = gastosAcumulados.reduce((s, g) => s + (Number(g.valor) || 0), 0);

  // Gastos de HOY para tarjeta informativa
  const gastosHoy = gastosHoyData.filter(g => g.fecha === todayLocal && g.estado !== "Anulado");
  const totalGastosHoy = gastosHoy.reduce((s, g) => s + (g.valor || 0), 0);

  // ── Efectivo esperado ACUMULATIVO CORRECTO ────────────────────────────────
  // Incluye TODOS los movimientos entre el último cierre y hoy, no solo los de hoy.
  // Caso validación: cierre 14may=740050, gastos 15may=739930 → 740050-739930=120 ✅
  const efectivoEsperado = saldoBase + ventasEfectivoAcumuladas - gastosEfectivoAcumulados;
  const diferencia = efectivoReal !== "" ? +efectivoReal - efectivoEsperado : null;
  const estadoCierre = diferencia === null ? null : diferencia > 0 ? "Sobrante" : diferencia < 0 ? "Faltante" : "Cuadre Exacto";

  // ── Guardar / actualizar cierre ───────────────────────────────────────────
  const payloadCierre = {
    fecha: todayLocal, cerrado_por: user?.email || "", total_ventas: totalVentas,
    efectivo_esperado: efectivoEsperado, efectivo_real: +efectivoReal,
    diferencia: diferencia || 0,
    desglose_metodos: JSON.stringify({
      ...desglose,
      total_gastos: totalGastosHoy,
      saldo_base: saldoBase,
      ventas_efectivo_acumuladas: ventasEfectivoAcumuladas,
      gastos_efectivo_acumulados: gastosEfectivoAcumulados,
      desde: fechaUltimoCierre || "inicio",
    }),
    notas, estado: estadoCierre,
    ...tenantScope,
  };

  const guardarMutation = useMutation({
    mutationFn: () => cierreHoy && isAdmin
      ? base44.entities.CierreCaja.update(cierreHoy.id, payloadCierre)   // Admin modifica cierre existente
      : base44.entities.CierreCaja.create(payloadCierre),                 // Nuevo cierre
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
        <div className="text-sm text-slate-500 bg-slate-50 rounded-xl px-4 py-2">
          Resumen del Día · {new Date().toLocaleDateString("es-CO", { dateStyle: "long", timeZone: tz })}
        </div>

        {/* Summary cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-teal-50 rounded-xl p-4 text-center"><p className="text-xs text-slate-500 mb-1">Total Ventas</p><p className="text-xl font-bold text-teal-700">{fmt(totalVentas)}</p></div>
          <div className="bg-red-50 rounded-xl p-4 text-center"><p className="text-xs text-slate-500 mb-1">Total Gastos</p><p className="text-xl font-bold text-red-600">{fmt(totalGastosHoy)}</p></div>
          <div className="bg-green-50 rounded-xl p-4 text-center"><p className="text-xs text-slate-500 mb-1">Efectivo en Caja</p><p className="text-xl font-bold text-green-700">{fmt(efectivoEsperado)}</p></div>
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

        {/* Bloqueo si ya existe cierre hoy y el usuario no es admin */}
        {cierreHoy && !isAdmin ? (
          <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm font-medium">
            <Lock className="w-4 h-4 shrink-0" />
            Ya existe un cierre de caja para hoy ({todayLocal}). Solo un administrador puede modificarlo.
          </div>
        ) : (
          <Button onClick={() => guardarMutation.mutate()} disabled={efectivoReal === "" || guardarMutation.isPending} className="w-full rounded-xl bg-teal-500 hover:bg-teal-600 text-white">
            <Lock className="w-4 h-4 mr-2" /> {cierreHoy && isAdmin ? "Actualizar Cierre de Caja" : "Guardar Cierre de Caja"}
          </Button>
        )}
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
              <div className="text-right"><p className="font-bold text-slate-800">{fmt(c.total_ventas)}</p>
                <span className={`text-xs font-medium ${c.estado === "Cuadre Exacto" ? "text-green-600" : c.estado === "Sobrante" ? "text-blue-600" : "text-red-600"}`}>
                  {c.estado === "Cuadre Exacto" ? "✔" : c.estado === "Sobrante" ? "⬆" : "⬇"} {c.estado} · {c.diferencia >= 0 ? "+" : ""}{fmt(c.diferencia)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}