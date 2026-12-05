import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { TrendingUp, TrendingDown, CheckCircle, Lock } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { useRegional } from "@/lib/RegionalContext";
import { useTenant } from "@/lib/TenantContext";
import { usePermisos } from "@/lib/PermisosContext";
import { fmtMonto } from "@/utils/formatDate";
import RetirosCajaPanel from "@/components/ventas/RetirosCajaPanel";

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

// Convierte una fecha/hora local de negocio a un instante UTC sin depender
// de la zona horaria configurada en el navegador/dispositivo.
function localDateTimeToUtc(value, tz) {
  const match = String(value || "").trim().match(/^(\\d{4}-\\d{2}-\\d{2})[ T](\\d{2}:\\d{2})(?::(\\d{2}))?$/);
  if (!match) return null;
  const [year, month, day] = match[1].split("-").map(Number);
  const [hour, minute] = match[2].split(":").map(Number);
  const second = Number(match[3] || 0);
  const desired = Date.UTC(year, month - 1, day, hour, minute, second);
  let guess = desired;
  for (let i = 0; i < 3; i++) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date(guess));
    const get = (type) => Number(parts.find(p => p.type === type)?.value || 0);
    const represented = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
    guess += desired - represented;
  }
  return new Date(guess);
}

function parseServerInstant(value) {
  if (!value) return null;
  const text = String(value).trim();
  const normalized = /(?:Z|[+-]\\d{2}:?\\d{2})$/i.test(text) ? text : `${text}Z`;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

function getClosureCutoff(cierre) {
  return parseServerInstant(cierre?.corte_at_utc || cierre?.created_date)?.getTime() ?? 0;
}

export default function CierreCajaTab() {
  const { config: regionalConfig } = useRegional();
  const { tenant, empresa, sede, filtroSede } = useTenant();
  const tenantId = tenant?.id;
  const { hasPermiso } = usePermisos();
  const tz = regionalConfig?.zona_horaria || "America/Bogota";
  const fmt = (n) => fmtMonto(n, regionalConfig);
  const queryClient = useQueryClient();
  const [efectivoReal, setEfectivoReal] = useState("");
  const [notas, setNotas] = useState("");

  // Scope de tenant para filtrar y persistir
  const scopeFiltro = tenantId ? { ...filtroSede(), tenant_id: tenantId } : null;
  const tenantScope = {
    tenant_id: tenant?.id || null,
    empresa_id: empresa?.id || null,
    sede_id: sede?.id || null,
  };

  const { data: trans = [] } = useQuery({
    queryKey: ["transacciones", scopeFiltro],
    enabled: !!tenantId,
    queryFn: () => base44.entities.TransaccionPago.filter(scopeFiltro, "-created_date"),
  });
  const { data: cierres = [] } = useQuery({
    queryKey: ["cierres_caja", scopeFiltro],
    enabled: !!tenantId,
    queryFn: () => base44.entities.CierreCaja.filter(scopeFiltro, "-created_date"),
  });
  const { data: gastosHoyData = [] } = useQuery({
    queryKey: ["gastos", scopeFiltro],
    enabled: !!tenantId,
    queryFn: () => base44.entities.Gasto.filter(scopeFiltro, "-created_date"),
  });
  const { data: movimientosCaja = [] } = useQuery({
    queryKey: ["movimientos_caja", scopeFiltro],
    enabled: !!tenantId,
    queryFn: () => base44.entities.MovimientoCaja.filter(scopeFiltro, "-ocurrido_en"),
  });
  const { data: user } = useQuery({ queryKey: ["me"], queryFn: () => base44.auth.me() });

  // Fecha local de hoy según zona horaria configurada (ej. "2025-05-19" en Bogotá)
  // NUNCA usar new Date().toISOString() para lógica contable — daría la fecha UTC.
  const todayLocal = getTodayLocal(tz);

  // ── Cierre ya existente para hoy ──────────────────────────────────────────
  // Bloquea doble cierre en el mismo día contable.
  const cierreHoy = cierres.find(c => c.fecha === todayLocal);
  const isAdmin = hasPermiso("ventas:cierre_caja");

  // ── Último cierre anterior (caja acumulativa) ─────────────────────────────
  // Busca el cierre más reciente ANTES de hoy, aunque hayan pasado varios días
  // sin cierre (fin de semana, festivos, etc.). Nunca reinicia a 0.
  const cierreAnterior = cierres
    .filter(c => c.fecha < todayLocal)
    .sort((a, b) => getClosureCutoff(b) - getClosureCutoff(a))[0];

  // El arqueo real del último cierre es el saldo de arranque del siguiente periodo.
  const saldoBase = Number(cierreAnterior?.efectivo_real) || 0;
  const fechaUltimoCierre = cierreAnterior?.fecha || null;
  const corteAnteriorMs = cierreAnterior ? getClosureCutoff(cierreAnterior) : 0;
  const ahoraMs = Date.now();

  // ── Libro de caja: fuente única para el saldo acumulado ───────────────────
  // Solo movimientos contabilizados y ocurridos después del último corte.
  // Los pendientes no alteran el efectivo esperado hasta que se validen.
  const movimientosAcumulados = movimientosCaja.filter(m => {
    const instante = parseServerInstant(m.ocurrido_en)?.getTime();
    return m.estado === "CONTABILIZADO" &&
      Number.isFinite(instante) &&
      instante > corteAnteriorMs &&
      instante <= ahoraMs &&
      (!m.fecha_operativa || m.fecha_operativa <= todayLocal);
  });
  const movimientosPendientes = movimientosCaja.filter(m =>
    m.estado === "PENDIENTE_CONCILIACION" &&
    (!fechaUltimoCierre || !m.fecha_operativa || m.fecha_operativa >= fechaUltimoCierre) &&
    (!m.fecha_operativa || m.fecha_operativa <= todayLocal)
  );
  const entradasCaja = movimientosAcumulados.filter(m => m.direccion === "ENTRADA");
  const salidasCaja = movimientosAcumulados.filter(m => m.direccion === "SALIDA");
  const ventasEfectivoAcumuladas = entradasCaja
    .filter(m => ["VENTA_EFECTIVO", "APERTURA"].includes(m.tipo_movimiento))
    .reduce((s, m) => s + (Number(m.monto) || 0), 0);
  const otrosIngresosEfectivo = entradasCaja
    .filter(m => !["VENTA_EFECTIVO", "APERTURA"].includes(m.tipo_movimiento))
    .reduce((s, m) => s + (Number(m.monto) || 0), 0);
  const gastosEfectivoAcumulados = salidasCaja
    .reduce((s, m) => s + (Number(m.monto) || 0), 0);
  const entradasEfectivoAcumuladas = ventasEfectivoAcumuladas + otrosIngresosEfectivo;

  // Desglose de HOY para mostrar ventas y gastos informativos.
  const getTxDateKey = (t) => {
    if (t.fecha) return t.fecha.slice(0, 10);
    return getDateKey(t.created_date, tz);
  };
  const transHoy = trans.filter(t => getTxDateKey(t) === todayLocal);
  const totalVentas = transHoy.reduce((s, t) => s + (Number(t.monto) || 0), 0);
  const desglose = transHoy.reduce((acc, t) => {
    acc[t.metodo] = (acc[t.metodo] || 0) + (Number(t.monto) || 0);
    return acc;
  }, {});
  const otrosMetodos = totalVentas - (desglose["Efectivo"] || 0);

  // Gastos de HOY para tarjeta informativa
  const gastosHoy = gastosHoyData.filter(g => g.fecha === todayLocal && g.estado === "Pagado");
  const totalGastosHoy = gastosHoy.reduce((s, g) => s + (Number(g.valor) || 0), 0);

  // ── Efectivo esperado ACUMULATIVO CORRECTO ────────────────────────────────
  // Incluye TODOS los movimientos entre el último cierre y hoy, no solo los de hoy.
  // Caso validación: cierre 14may=740050, gastos 15may=739930 → 740050-739930=120 ✅
  const efectivoEsperado = saldoBase + entradasEfectivoAcumuladas - gastosEfectivoAcumulados;
  const efectivoRealNumerico = efectivoReal === "" ? null : Number(String(efectivoReal).replace(/[^\d-]/g, ""));
  const diferencia = efectivoRealNumerico !== null ? efectivoRealNumerico - efectivoEsperado : null;
  const estadoCierre = diferencia === null ? null : diferencia > 0 ? "Sobrante" : diferencia < 0 ? "Faltante" : "Cuadre Exacto";

  // ── Guardar / actualizar cierre ───────────────────────────────────────────
  const payloadCierre = {
    fecha: todayLocal, cerrado_por: user?.email || "", total_ventas: totalVentas,
    efectivo_esperado: efectivoEsperado, efectivo_real: efectivoRealNumerico,
    diferencia: diferencia || 0,
    desglose_metodos: JSON.stringify({
      ...desglose,
      total_gastos: totalGastosHoy,
      saldo_base: saldoBase,
      ventas_efectivo_acumuladas: ventasEfectivoAcumuladas,
      otros_ingresos_efectivo: otrosIngresosEfectivo,
      gastos_efectivo_acumulados: gastosEfectivoAcumulados,
      desde: fechaUltimoCierre || "inicio",
    }),
    notas, estado: estadoCierre,
    corte_at_utc: new Date().toISOString(),
    corte_fecha_local: (() => {
      const now = new Date();
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
      }).formatToParts(now);
      const value = (type) => parts.find(p => p.type === type)?.value || "00";
      return `${value("year")}-${value("month")}-${value("day")}T${value("hour")}:${value("minute")}:${value("second")}`;
    })(),
    saldo_base_snapshot: saldoBase,
    entradas_efectivo_snapshot: entradasEfectivoAcumuladas,
    salidas_efectivo_snapshot: gastosEfectivoAcumulados,
    movimientos_snapshot: JSON.stringify({
      movimientos: movimientosAcumulados.map(m => m.id),
      pendientes: movimientosPendientes.map(m => m.id),
    }),
    conciliacion_version: "CCE-1.0.0",
    conciliacion_estado: movimientosPendientes.length || diferencia !== 0 ? "PENDIENTE_REVISION" : "CONCILIADO",
    ...tenantScope,
  };

  const guardarMutation = useMutation({
    mutationFn: () => {
      if (cierreHoy) throw new Error("El cierre ya está bloqueado. Las correcciones deben registrarse como ajustes auditados.");
      return base44.entities.CierreCaja.create(payloadCierre);
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["cierres_caja"] }); queryClient.invalidateQueries({ queryKey: ["movimientos_caja"] }); toast.success("Cierre de caja guardado"); setEfectivoReal(""); setNotas(""); },
    onError: (error) => toast.error(error?.message || "No fue posible guardar el cierre.")
  });



  return (
    <div className="p-6 space-y-6 max-w-2xl mx-auto">
      {/* Cierre actual */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 space-y-5">
        <div className="flex items-center gap-3"><Lock className="w-5 h-5 text-teal-500" /><h2 className="text-lg font-bold text-slate-800">Cierre de Caja</h2></div>
        <div className="text-sm text-slate-500 bg-slate-50 rounded-xl px-4 py-2">
          Resumen del Día · {new Date().toLocaleDateString("es-CO", { dateStyle: "long", timeZone: tz })}
        </div>

        {movimientosPendientes.length > 0 && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Hay {movimientosPendientes.length} movimiento(s) de efectivo pendiente(s) de conciliación. No se incluyen en el saldo esperado hasta validar su fecha y soporte.
          </div>
        )}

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
          <Input type="text" inputMode="numeric" value={efectivoReal} onChange={e => setEfectivoReal(e.target.value.replace(/[^\d]/g, ""))} placeholder="Ej. 153000" className="rounded-xl" />
          {diferencia !== null && (
            <div className={`flex items-center gap-2 px-4 py-3 rounded-xl font-semibold text-sm ${estadoCierre === "Cuadre Exacto" ? "bg-green-50 text-green-700" : estadoCierre === "Sobrante" ? "bg-blue-50 text-blue-700" : "bg-red-50 text-red-700"}`}>
              {estadoCierre === "Cuadre Exacto" ? <CheckCircle className="w-5 h-5" /> : estadoCierre === "Sobrante" ? <TrendingUp className="w-5 h-5" /> : <TrendingDown className="w-5 h-5" />}
              {estadoCierre} · {diferencia > 0 ? "+" : ""}{fmt(diferencia)}
            </div>
          )}
        </div>
        <div className="space-y-2"><label className="text-sm font-medium text-slate-700">Notas</label><Textarea value={notas} onChange={e => setNotas(e.target.value)} placeholder="Observaciones..." className="rounded-xl" rows={2} /></div>

        {cierreHoy ? (
          <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm font-medium">
            <Lock className="w-4 h-4 shrink-0" />
            El cierre de hoy ({todayLocal}) está bloqueado. Cualquier corrección debe registrarse mediante un ajuste auditado; el arqueo original no se sobrescribe.
          </div>
        ) : (
          <Button onClick={() => guardarMutation.mutate()} disabled={efectivoRealNumerico === null || !Number.isFinite(efectivoRealNumerico) || guardarMutation.isPending} className="w-full rounded-xl bg-teal-500 hover:bg-teal-600 text-white">
            <Lock className="w-4 h-4 mr-2" /> Guardar Cierre de Caja
          </Button>
        )}
      </div>

      <RetirosCajaPanel />
    </div>
  );
}