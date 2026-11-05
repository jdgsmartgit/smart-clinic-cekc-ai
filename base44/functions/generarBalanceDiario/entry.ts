import { createClientFromRequest } from "npm:@base44/sdk@0.8.25";

const TZ = "America/Bogota";
const TENANT_ADMIN = new Set(["superadmin", "admin_tenant"]);
const COMPANY_ADMIN = new Set(["admin_empresa"]);
const ALL_ADMIN = new Set(["superadmin", "admin_tenant", "admin_empresa", "admin_sede"]);

function toLocalDate(val: unknown, tz: string): string {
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

function getYesterday(dateStr: string): string {
  const d = new Date(dateStr + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

function sameScope(record: Record<string, any>, membership: Record<string, any>): boolean {
  if (!record?.tenant_id || record.tenant_id !== membership.tenant_id) return false;
  if (TENANT_ADMIN.has(membership.rol)) return true;
  if (!record.empresa_id || record.empresa_id !== membership.empresa_id) return false;
  if (COMPANY_ADMIN.has(membership.rol)) return true;
  return !!membership.sede_id && record.sede_id === membership.sede_id;
}

Deno.serve(async (req: Request) => {
  try {
    if (req.method !== "POST") {
      return Response.json({ error: "Método no permitido." }, { status: 405 });
    }

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Autenticación requerida." }, { status: 401 });

    const db = base44.asServiceRole.entities;
    const memberships = await db.UsuarioTenant.filter({ user_id: user.id }, undefined, 100);
    const activeMemberships = (memberships || []).filter((m: any) => m.activo !== false);
    if (activeMemberships.length > 1) {
      return Response.json({ error: "El usuario tiene varias membresías activas. Operación bloqueada.", code: "AMBIGUOUS_TENANT_MEMBERSHIP" }, { status: 409 });
    }

    const membership = activeMemberships[0] || null;
    const platformAdmin = !membership && (memberships || []).length === 0 && user.role === "admin";
    if (!membership && !platformAdmin) {
      return Response.json({ error: "No existe una membresía activa para este usuario.", code: "ACTIVE_MEMBERSHIP_REQUIRED" }, { status: 403 });
    }

    if (membership && !ALL_ADMIN.has(membership.rol)) {
      const roleIds = [...new Set(Array.isArray(user.assigned_roles) ? user.assigned_roles : [])].filter(Boolean);
      const roleRows = await Promise.all(roleIds.map((id: string) => db.Role.filter({ id }, undefined, 1)));
      const roles = roleRows.flat().filter((role: any) =>
        role?.activo !== false &&
        (!role.tenant_id || role.tenant_id === membership.tenant_id) &&
        (!role.empresa_id || role.empresa_id === membership.empresa_id) &&
        (!role.sede_id || role.sede_id === membership.sede_id)
      );
      const permissions = new Set(roles.flatMap((role: any) => Array.isArray(role.permissions) ? role.permissions : []));
      if (!permissions.has("reportes:editar")) {
        return Response.json({ error: "No tienes permiso para recalcular el balance diario.", code: "REPORT_PERMISSION_REQUIRED" }, { status: 403 });
      }
      if (!membership.tenant_id || !membership.empresa_id || !membership.sede_id) {
        return Response.json({ error: "La membresía no tiene un ámbito completo para recalcular balances.", code: "MEMBERSHIP_SCOPE_INCOMPLETE" }, { status: 409 });
      }
    }

    const body = await req.json().catch(() => ({}));
    const fecha = typeof body.fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.fecha)
      ? body.fecha
      : getTodayBogota();
    const yesterday = getYesterday(fecha);

    const [allTrans, allGastos, allCierres, prevBalances, existingToday] = await Promise.all([
      db.TransaccionPago.list("-created_date", 5000),
      db.Gasto.list("-created_date", 5000),
      db.CierreCaja.list("-created_date", 2000),
      db.BalanceDiario.filter({ fecha: yesterday }, "-created_date", 500),
      db.BalanceDiario.filter({ fecha }, "-created_date", 500),
    ]);

    const inAuthorizedScope = (record: any) => platformAdmin
      ? !!record?.tenant_id && !!record?.empresa_id && !!record?.sede_id
      : sameScope(record, membership);

    const trans = allTrans.filter((t: any) => inAuthorizedScope(t) && toLocalDate(t.fecha || t.created_date, TZ) === fecha);
    const gastos = allGastos.filter((g: any) => inAuthorizedScope(g) && g.estado !== "Anulado" && toLocalDate(g.fecha || g.created_date, TZ) === fecha);
    const cierres = allCierres.filter((c: any) => inAuthorizedScope(c) && toLocalDate(c.fecha || c.created_date, TZ) === fecha);
    const prevBalancesScope = prevBalances.filter(inAuthorizedScope);
    const existingTodayScope = existingToday.filter(inAuthorizedScope);

    const scopeKey = (record: any) => JSON.stringify([
      record?.tenant_id || null,
      record?.empresa_id || null,
      record?.sede_id || null,
    ]);
    const scopeRecords = [...trans, ...gastos, ...cierres];
    const scopeKeys = [...new Set(scopeRecords.map(scopeKey))];

    if (scopeKeys.length === 0) {
      return Response.json({ success: true, message: "Sin actividad en el ámbito autorizado para la fecha", fecha, results: [] });
    }

    const results = [];
    for (const key of scopeKeys) {
      const [tenant_id, empresa_id, sede_id] = JSON.parse(key);
      const matchesScope = (record: any) => scopeKey(record) === key;
      const sedeTrans = trans.filter(matchesScope);
      const sedeGastos = gastos.filter(matchesScope);
      const sedeCierre = cierres.find(matchesScope);

      const daviplata = sedeTrans.filter((t: any) => /daviplata/i.test(t.metodo || "")).reduce((s: number, t: any) => s + (Number(t.monto) || 0), 0);
      const transferencia = sedeTrans.filter((t: any) => /transfer/i.test(t.metodo || "")).reduce((s: number, t: any) => s + (Number(t.monto) || 0), 0);
      const sistecredito = sedeTrans.filter((t: any) => /siste/i.test(t.metodo || "")).reduce((s: number, t: any) => s + (Number(t.monto) || 0), 0);
      const efectivo = sedeTrans.filter((t: any) => /efectivo/i.test(t.metodo || "")).reduce((s: number, t: any) => s + (Number(t.monto) || 0), 0);
      const total_ingresos = sedeTrans.reduce((s: number, t: any) => s + (Number(t.monto) || 0), 0);
      const gastos_total = sedeGastos.reduce((s: number, g: any) => s + (Number(g.valor) || 0), 0);
      const balance_diario = total_ingresos - gastos_total;
      const gastos_en_efectivo = sedeGastos.filter((g: any) => /efectivo/i.test(g.metodo_pago || "")).reduce((s: number, g: any) => s + (Number(g.valor) || 0), 0);

      const prevBal = prevBalancesScope.find(matchesScope);
      const saldoAnterior = prevBal?.caja_calculado ?? 0;
      const caja_calculado = saldoAnterior + efectivo - gastos_en_efectivo;
      const efectivo_en_caja = sedeCierre ? (Number(sedeCierre.efectivo_real) ?? null) : null;
      const diferencia = efectivo_en_caja !== null ? caja_calculado - efectivo_en_caja : null;

      const data = {
        fecha, daviplata, transferencia, sistecredito, efectivo,
        total_ingresos, gastos: gastos_total, balance_diario,
        efectivo_en_caja, gastos_en_efectivo, caja_calculado, diferencia,
        tenant_id, empresa_id, sede_id,
      };

      const existing = existingTodayScope.find(matchesScope);
      if (existing) {
        await db.BalanceDiario.update(existing.id, data);
        results.push({ action: "updated", tenant_id, empresa_id, sede_id, fecha });
      } else {
        await db.BalanceDiario.create(data);
        results.push({ action: "created", tenant_id, empresa_id, sede_id, fecha });
      }
    }

    return Response.json({ success: true, fecha, results });
  } catch (error) {
    console.error("generarBalanceDiario:", error);
    return Response.json({ error: "No fue posible generar el balance diario." }, { status: 500 });
  }
});

