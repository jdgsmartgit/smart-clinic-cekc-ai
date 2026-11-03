import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

const TZ = "America/Bogota";

function toLocalDate(val, tz) {
  if (!val) return "";
  const s = String(val);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(s);
  if (isNaN(d.getTime())) return s.slice(0, 10);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit"
  }).format(d);
}

function getTodayBogota() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit"
  }).format(new Date());
}

function getYesterday(dateStr) {
  // Add noon UTC to avoid DST issues
  const d = new Date(dateStr + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const fecha = body.fecha || getTodayBogota();
    const yesterday = getYesterday(fecha);

    // Fetch all necessary data
    const [allTrans, allGastos, allCierres, prevBalances, existingToday] = await Promise.all([
      base44.asServiceRole.entities.TransaccionPago.list("-created_date", 5000),
      base44.asServiceRole.entities.Gasto.list("-created_date", 5000),
      base44.asServiceRole.entities.CierreCaja.list("-created_date", 2000),
      base44.asServiceRole.entities.BalanceDiario.filter({ fecha: yesterday }, "-created_date", 500),
      base44.asServiceRole.entities.BalanceDiario.filter({ fecha }, "-created_date", 500),
    ]);

    // Filter by today's date using regional timezone
    const trans = allTrans.filter(t => toLocalDate(t.fecha || t.created_date, TZ) === fecha);
    const gastos = allGastos.filter(g => g.estado !== "Anulado" && toLocalDate(g.fecha || g.created_date, TZ) === fecha);
    const cierres = allCierres.filter(c => toLocalDate(c.fecha || c.created_date, TZ) === fecha);

    // La unidad de agregación es el scope completo, no solo la sede.
    // Dos tenants pueden compartir IDs de sede nulos o equivalentes.
    const scopeKey = (record) => JSON.stringify([
      record?.tenant_id || null,
      record?.empresa_id || null,
      record?.sede_id || null,
    ]);
    const scopeRecords = [...trans, ...gastos, ...cierres];
    const scopeKeys = [...new Set(scopeRecords.map(scopeKey))];

    if (scopeKeys.length === 0) {
      return Response.json({ success: true, message: "Sin actividad para la fecha", fecha });
    }

    const results = [];

    for (const key of scopeKeys) {
      const [tenant_id, empresa_id, sede_id] = JSON.parse(key);
      const matchesScope = (record) => scopeKey(record) === key;
      const sedeTrans = trans.filter(matchesScope);
      const sedeGastos = gastos.filter(matchesScope);
      const sedeCierre = cierres.find(matchesScope);

      // Ingresos por método
      const daviplata     = sedeTrans.filter(t => /daviplata/i.test(t.metodo)).reduce((s, t) => s + (Number(t.monto) || 0), 0);
      const transferencia = sedeTrans.filter(t => /transfer/i.test(t.metodo)).reduce((s, t) => s + (Number(t.monto) || 0), 0);
      const sistecredito  = sedeTrans.filter(t => /siste/i.test(t.metodo)).reduce((s, t) => s + (Number(t.monto) || 0), 0);
      const efectivo      = sedeTrans.filter(t => /efectivo/i.test(t.metodo)).reduce((s, t) => s + (Number(t.monto) || 0), 0);
      const total_ingresos = sedeTrans.reduce((s, t) => s + (Number(t.monto) || 0), 0);
      const gastos_total   = sedeGastos.reduce((s, g) => s + (Number(g.valor) || 0), 0);
      const balance_diario = total_ingresos - gastos_total;

      // Gastos en efectivo
      const gastos_en_efectivo = sedeGastos
        .filter(g => /efectivo/i.test(g.metodo_pago))
        .reduce((s, g) => s + (Number(g.valor) || 0), 0);

      // Caja calculado = saldo anterior + efectivo cobrado hoy - gastos en efectivo hoy
      const prevBal = prevBalances.find(matchesScope);
      const saldoAnterior = prevBal?.caja_calculado ?? 0;
      const caja_calculado = saldoAnterior + efectivo - gastos_en_efectivo;

      // Cierre manual
      const efectivo_en_caja = sedeCierre ? (Number(sedeCierre.efectivo_real) ?? null) : null;
      const diferencia = efectivo_en_caja !== null ? caja_calculado - efectivo_en_caja : null;

      const data = {
        fecha, daviplata, transferencia, sistecredito, efectivo,
        total_ingresos, gastos: gastos_total, balance_diario,
        efectivo_en_caja, gastos_en_efectivo, caja_calculado, diferencia,
        tenant_id, empresa_id, sede_id,
      };

      const existing = existingToday.find(matchesScope);
      if (existing) {
        await base44.asServiceRole.entities.BalanceDiario.update(existing.id, data);
        results.push({ action: "updated", tenant_id, empresa_id, sede_id, fecha });
      } else {
        await base44.asServiceRole.entities.BalanceDiario.create(data);
        results.push({ action: "created", tenant_id, empresa_id, sede_id, fecha });
      }
    }

    return Response.json({ success: true, fecha, results });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});