import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";

/**
 * Harness de concurrencia del CCE (Conversation Composer & Dispatch Engine).
 *
 * Decide si Base44 sostiene las primitivas que exige el motor de despacho:
 * claim atómico, contadores atómicos, lease + fencing, y un protocolo de Ledger con
 * conciliación que converge ante caídas. Solo toca la entidad CCEPruebaConcurrencia
 * (RLS cerrado, filas temporales); no lee ni escribe datos de la clínica.
 *
 * Acciones (POST, solo administradores):
 *   { action: "run", tests?: [...], workers?, rounds?, increments?, messages?,
 *     crashRate?, reconcilers?, leaseMs?, budgetMs?, keep? }
 *   { action: "cleanup" }
 *
 * Un error de red/plataforma en una llamada de escritura es AMBIGUO (puede haberse aplicado):
 * se cuenta aparte y nunca se reintenta, para no ocultar duplicados.
 */

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const nowIso = () => new Date().toISOString();
const updated = (res: any) => Number(res?.updated || 0);
const clamp = (v: unknown, min: number, max: number, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.floor(n))) : d;
};

type Safe<T> = { ok: true; value: T } | { ok: false; error: string };
async function safe<T>(fn: () => Promise<T>): Promise<Safe<T>> {
  try {
    return { ok: true, value: await fn() };
  } catch (e: any) {
    return { ok: false, error: String(e?.message || e).slice(0, 200) };
  }
}
const parallel = <T>(n: number, fn: (i: number) => Promise<T>) =>
  Promise.all(Array.from({ length: n }, (_, i) => safe(() => fn(i))));

type Ctx = { db: any; runId: string; deadline: number; timeLeft: () => number };

/* ------------------------------------------------------------------ */
/* T1. Claim atómico: de N reclamos simultáneos, exactamente 1 gana.   */
/* ------------------------------------------------------------------ */
async function testClaim(ctx: Ctx, p: { workers: number; rounds: number }) {
  const m: any = {
    rounds_planned: p.rounds, rounds_completed: 0, ok: 0,
    double_win: 0, no_win: 0, inconsistent: 0, inconclusive_rounds: 0,
    ambiguous_errors: 0, sample_error: null,
  };
  for (let r = 0; r < p.rounds; r++) {
    if (ctx.timeLeft() < 4000) break;
    const doc = await ctx.db.create({
      run_id: ctx.runId, kind: "claim", key: `claim-${r}`,
      status: "AVAILABLE", fencing_token: 0, version: 0,
    });
    const res = await parallel(p.workers, (i) =>
      ctx.db.updateMany(
        { id: doc.id, status: "AVAILABLE" },
        { $set: { status: "CLAIMED", owner: `w${i}` }, $inc: { fencing_token: 1 } },
      ));
    const errs = res.filter((x) => !x.ok) as any[];
    const winners = res.map((x, i) => ({ x, i })).filter(({ x }) => x.ok && updated((x as any).value) === 1);
    const multi = res.some((x) => x.ok && updated((x as any).value) > 1);
    const final = (await ctx.db.filter({ id: doc.id }, undefined, 1))?.[0];
    m.rounds_completed++;
    m.ambiguous_errors += errs.length;
    if (errs.length && !m.sample_error) m.sample_error = errs[0].error;
    if (winners.length > 1 || multi) m.double_win++;
    else if (winners.length === 1) {
      if (Number(final?.fencing_token) === 1 && final?.owner === `w${winners[0].i}`) m.ok++;
      else m.inconsistent++;
    } else if (errs.length) m.inconclusive_rounds++;
    else m.no_win++;
  }
  m.verdict = m.double_win || m.inconsistent || m.no_win
    ? "FAIL"
    : m.rounds_completed === 0 || m.inconclusive_rounds
      ? "INCONCLUSIVE"
      : "PASS";
  return m;
}

/* ------------------------------------------------------------------ */
/* T2. $inc atómico y CAS por versión: sin actualizaciones perdidas.   */
/* ------------------------------------------------------------------ */
async function testCounter(ctx: Ctx, p: { workers: number; increments: number }) {
  const doc = await ctx.db.create({
    run_id: ctx.runId, kind: "counter", key: "counter", counter: 0, counter2: 0, version: 0,
  });
  const id = doc.id;

  // A) $inc concurrente.
  let okA = 0, errA = 0;
  await parallel(p.workers, async () => {
    for (let k = 0; k < p.increments; k++) {
      const r = await safe(() => ctx.db.updateMany({ id }, { $inc: { counter: 1 } }));
      if (r.ok && updated(r.value) === 1) okA++; else errA++;
    }
  });

  // B) Compare-and-swap por versión (mismo patrón que Inventario.stock_version).
  let okB = 0, errB = 0, conflicts = 0, exhausted = 0;
  await parallel(p.workers, async () => {
    for (let k = 0; k < p.increments; k++) {
      let done = false;
      for (let a = 0; a < 60 && !done; a++) {
        const cur = await safe<any>(() => ctx.db.filter({ id }, undefined, 1));
        if (!cur.ok || !cur.value?.[0]) { errB++; done = true; break; }
        const row = cur.value[0];
        const v = Number(row.version || 0);
        const c = Number(row.counter2 || 0);
        const r = await safe(() =>
          ctx.db.updateMany({ id, version: v }, { $set: { counter2: c + 1 }, $inc: { version: 1 } }));
        if (!r.ok) { errB++; done = true; break; }       // ambiguo: no se reintenta
        if (updated(r.value) === 1) { okB++; done = true; }
        else { conflicts++; await sleep(Math.random() * 25); }
      }
      if (!done) exhausted++;
    }
  });

  const final = (await ctx.db.filter({ id }, undefined, 1))?.[0] || {};
  const cA = Number(final.counter), cB = Number(final.counter2), vB = Number(final.version);
  const loseA = okA - cA, loseB = okB - cB;
  const inRange = (val: number, ok: number, err: number) => val >= ok && val <= ok + err;
  const failA = !inRange(cA, okA, errA);
  const failB = !inRange(cB, okB, errB) || vB !== cB;
  return {
    inc: { workers: p.workers, per_worker: p.increments, applied_ok: okA, ambiguous_errors: errA, final: cA, lost_updates: Math.max(0, loseA) },
    cas: { applied_ok: okB, ambiguous_errors: errB, cas_conflicts_detected: conflicts, exhausted_retries: exhausted, final_counter: cB, final_version: vB, lost_updates: Math.max(0, loseB) },
    verdict: failA || failB ? "FAIL" : errA || errB || exhausted ? "INCONCLUSIVE" : "PASS",
  };
}

/* ------------------------------------------------------------------ */
/* T3. Lease + fencing, y demostración del hueco de finalize().        */
/* ------------------------------------------------------------------ */
async function testFencing(ctx: Ctx, p: { rounds: number }) {
  const m: any = {
    rounds_planned: p.rounds, rounds_completed: 0,
    takeover_single_winner: 0, takeover_bad: 0,
    stale_write_blocked_by_fence: 0, stale_write_got_through: 0,
    winner_finalize_ok: 0,
    legacy_unfenced_overwrite_possible: 0,
    lt_on_iso_strings_works: true, ambiguous_errors: 0,
  };
  for (let r = 0; r < p.rounds; r++) {
    if (ctx.timeLeft() < 3000) break;
    const past = new Date(Date.now() - 60_000).toISOString();
    const future = new Date(Date.now() + 60_000).toISOString();
    const doc = await ctx.db.create({
      run_id: ctx.runId, kind: "fence", key: `fence-${r}`,
      status: "PROCESSING", owner: "A", fencing_token: 1, lease_expires_at: past,
    });
    const id = doc.id;

    // 5 procesos intentan recuperar el lease vencido: debe ganar exactamente uno.
    const takers = await parallel(5, (i) =>
      ctx.db.updateMany(
        { id, status: "PROCESSING", lease_expires_at: { $lt: nowIso() } },
        { $set: { owner: `T${i}`, lease_expires_at: future }, $inc: { fencing_token: 1 } },
      ));
    m.ambiguous_errors += takers.filter((x) => !x.ok).length;
    const won = takers.map((x, i) => ({ x, i })).filter(({ x }) => x.ok && updated((x as any).value) === 1);
    const afterTake = (await ctx.db.filter({ id }, undefined, 1))?.[0];
    if (won.length === 1 && Number(afterTake?.fencing_token) === 2 && afterTake?.owner === `T${won[0].i}`) {
      m.takeover_single_winner++;
    } else {
      m.takeover_bad++;
      if (won.length === 0) m.lt_on_iso_strings_works = false;
      m.rounds_completed++;
      continue;
    }
    const winner = `T${won[0].i}`;

    // El worker lento "A" (token 1) intenta finalizar CON fencing: debe bloquearse.
    const staleFenced = await safe(() =>
      ctx.db.updateMany({ id, owner: "A", fencing_token: 1 }, { $set: { status: "DONE_BY_A_FENCED" } }));
    if (staleFenced.ok && updated(staleFenced.value) === 0) m.stale_write_blocked_by_fence++;
    else m.stale_write_got_through++;

    // El dueño vigente finaliza con su token.
    const fin = await safe(() =>
      ctx.db.updateMany({ id, owner: winner, fencing_token: 2 }, { $set: { status: "DONE_BY_WINNER" } }));
    if (fin.ok && updated(fin.value) === 1) m.winner_finalize_ok++;

    // Comportamiento actual de finalize() en zernioEventProcessor: update por id, sin condición.
    await safe(() => ctx.db.update(id, { status: "DONE_BY_A_UNFENCED" }));
    const end = (await ctx.db.filter({ id }, undefined, 1))?.[0];
    if (end?.status === "DONE_BY_A_UNFENCED") m.legacy_unfenced_overwrite_possible++;
    m.rounds_completed++;
  }
  const clean = m.takeover_bad === 0 && m.stale_write_got_through === 0 &&
    m.winner_finalize_ok === m.rounds_completed && m.rounds_completed > 0;
  m.verdict = clean ? "PASS" : m.ambiguous_errors ? "INCONCLUSIVE" : "FAIL";
  m.nota = "legacy_unfenced_overwrite_possible > 0 confirma que el finalize() actual (update por id) no está protegido por fencing.";
  return m;
}

/* ------------------------------------------------------------------ */
/* T4. Dedupe "crear y elegir ganador" (patrón de zernioWebhook).      */
/* ------------------------------------------------------------------ */
async function testDedupe(ctx: Ctx, p: { workers: number; rounds: number }) {
  const m: any = {
    rounds_planned: p.rounds, rounds_completed: 0,
    rounds_all_consistent: 0,
    legacy_multi_winner_rounds: 0, legacy_zero_winner_rounds: 0,
    tiebreak_multi_winner_rounds: 0, tiebreak_zero_winner_rounds: 0,
    created_not_visible_to_creator: 0, ambiguous_errors: 0,
  };
  const cmp = (a: any, b: any) =>
    String(a.created_date) < String(b.created_date) ? -1
      : String(a.created_date) > String(b.created_date) ? 1
        : String(a.id) < String(b.id) ? -1 : 1;
  for (let r = 0; r < p.rounds; r++) {
    if (ctx.timeLeft() < 3000) break;
    const key = `dedupe-${ctx.runId}-${r}`;
    const res = await parallel(p.workers, async (i) => {
      const existing = await ctx.db.filter({ kind: "dedupe", key }, null, 2);
      if (existing?.length) return { early: true };
      const created = await ctx.db.create({ run_id: ctx.runId, kind: "dedupe", key, owner: `w${i}` });
      const same = await ctx.db.filter({ kind: "dedupe", key }, "-created_date", 50);
      const list: any[] = Array.isArray(same) ? same : [];
      const earliest = list.length ? list[list.length - 1] : null;
      const sorted = [...list].sort(cmp);
      return {
        early: false,
        legacy: earliest?.id === created.id,
        tiebreak: sorted[0]?.id === created.id,
        seesSelf: list.some((x) => x.id === created.id),
      };
    });
    m.ambiguous_errors += res.filter((x) => !x.ok).length;
    const done = res.filter((x) => x.ok && !(x as any).value.early).map((x) => (x as any).value);
    if (!done.length) continue;
    m.rounds_completed++;
    m.created_not_visible_to_creator += done.filter((d) => !d.seesSelf).length;
    const lw = done.filter((d) => d.legacy).length;
    const tw = done.filter((d) => d.tiebreak).length;
    if (lw > 1) m.legacy_multi_winner_rounds++;
    if (lw === 0) m.legacy_zero_winner_rounds++;
    if (tw > 1) m.tiebreak_multi_winner_rounds++;
    if (tw === 0) m.tiebreak_zero_winner_rounds++;
    if (lw === 1 && tw === 1) m.rounds_all_consistent++;
  }
  const weak = m.legacy_multi_winner_rounds || m.legacy_zero_winner_rounds ||
    m.tiebreak_multi_winner_rounds || m.tiebreak_zero_winner_rounds;
  m.verdict = weak ? "DEBIL" : "PASS";
  m.nota = "Informativo: el CCE no debe depender de este patrón; la unicidad se obtiene con claim atómico sobre una fila preexistente.";
  return m;
}

/* ------------------------------------------------------------------ */
/* T5. Protocolo de Ledger: claim → envío → registro, con caídas,      */
/*     zombies y conciliadores concurrentes. Proveedor simulado con    */
/*     semántica de Idempotency-Key (misma clave = replay).            */
/* ------------------------------------------------------------------ */
async function testLedger(
  ctx: Ctx,
  p: { messages: number; crashRate: number; reconcilers: number; leaseMs: number },
) {
  const db = ctx.db;
  const provider = {
    deliveries: new Map<string, string>(),
    replays: 0,
    send(key: string, body: string) {
      if (this.deliveries.has(key)) { this.replays++; return { replayed: true }; }
      this.deliveries.set(key, body);
      return { replayed: false };
    },
  };
  const finalizedToken = new Map<string, number>();
  const finalizeCount = new Map<string, number>();
  const outcomes: Record<string, number> = {};
  const bump = (k: string) => { outcomes[k] = (outcomes[k] || 0) + 1; };
  let fencedOut = 0, ambiguous = 0, grantedThenLost = 0;

  const rows: any[] = await Promise.all(
    Array.from({ length: p.messages }, (_, i) =>
      db.create({
        run_id: ctx.runId, kind: "ledger", key: `msg-${ctx.runId}-${i}`,
        status: "QUEUED", fencing_token: 0, counter: 0, note: `body-${i}`,
      })),
  );

  const claim = async (row: any, owner: string) => {
    const lease = new Date(Date.now() + p.leaseMs).toISOString();
    const upd = { $set: { status: "SENDING", owner, lease_expires_at: lease }, $inc: { fencing_token: 1, counter: 1 } };
    let r = await db.updateMany({ id: row.id, status: "QUEUED" }, upd);
    if (updated(r) !== 1) {
      r = await db.updateMany({ id: row.id, status: "SENDING", lease_expires_at: { $lt: nowIso() } }, upd);
    }
    if (updated(r) !== 1) return null;
    const cur = (await db.filter({ id: row.id }, undefined, 1))?.[0];
    if (cur?.owner !== owner) { grantedThenLost++; return null; }
    return { token: Number(cur.fencing_token) };
  };

  const finalize = async (row: any, owner: string, token: number) => {
    const r = await db.updateMany(
      { id: row.id, owner, fencing_token: token, status: "SENDING" },
      { $set: { status: "SENT", lease_expires_at: "" } },
    );
    if (updated(r) === 1) {
      finalizeCount.set(row.id, (finalizeCount.get(row.id) || 0) + 1);
      finalizedToken.set(row.id, token);
      return true;
    }
    fencedOut++;
    return false;
  };

  const attempt = async (row: any, owner: string, crash: string | null) => {
    const c = await claim(row, owner);
    if (!c) return "NOT_CLAIMED";
    if (crash === "after_claim") return "CRASH_AFTER_CLAIM";
    provider.send(row.key, row.note);
    if (crash === "after_send") return "CRASH_AFTER_SEND";
    if (crash === "stall") await sleep(p.leaseMs * 1.6);   // zombie: pierde el lease y luego intenta registrar
    return (await finalize(row, owner, c.token)) ? "SENT" : "FENCED_OUT";
  };

  const ledgerDeadline = Date.now() + Math.min(ctx.timeLeft() - 3000, 60_000);
  const crashPoints = ["before_claim", "after_claim", "after_send", "stall"];

  const primaries = Promise.all(rows.map(async (row, i) => {
    const crash = Math.random() < p.crashRate
      ? crashPoints[Math.floor(Math.random() * crashPoints.length)] : null;
    if (crash === "before_claim") { bump("PRIMARY_CRASH_BEFORE_CLAIM"); return; }
    const r = await safe(() => attempt(row, `primary-${i}`, crash));
    if (!r.ok) { ambiguous++; return; }
    bump(`PRIMARY_${r.value}`);
  }));

  const reconciler = async (id: number) => {
    await sleep(300);
    while (Date.now() < ledgerDeadline) {
      const pending = await safe<any>(() => db.filter({ run_id: ctx.runId, kind: "ledger", status: { $ne: "SENT" } }, undefined, 200));
      if (!pending.ok) { ambiguous++; await sleep(300); continue; }
      if (!pending.value?.length) return;
      for (const row of pending.value) {
        const owner = `rec${id}-${Math.random().toString(36).slice(2, 8)}`;
        const r = await safe(() => attempt(row, owner, null));
        if (!r.ok) { ambiguous++; continue; }
        if (r.value !== "NOT_CLAIMED") bump(`RECONCILER_${r.value}`);
      }
      await sleep(Math.max(200, Math.floor(p.leaseMs / 3)));
    }
  };

  await Promise.all([primaries, ...Array.from({ length: p.reconcilers }, (_, i) => reconciler(i))]);

  const finalRows: any[] = await db.filter({ run_id: ctx.runId, kind: "ledger" }, undefined, 500);
  const notSent = finalRows.filter((r) => r.status !== "SENT").length;
  const multiFinalize = [...finalizeCount.values()].filter((n) => n > 1).length;
  const staleFinalize = finalRows.filter((r) =>
    r.status === "SENT" && finalizedToken.get(r.id) !== Number(r.fencing_token)).length;
  const sentWithoutDelivery = finalRows.filter((r) => r.status === "SENT" && !provider.deliveries.has(r.key)).length;

  const bad = notSent || multiFinalize || staleFinalize || sentWithoutDelivery;
  return {
    messages: p.messages, crash_rate: p.crashRate, reconcilers: p.reconcilers, lease_ms: p.leaseMs,
    outcomes,
    stale_writes_blocked_by_fence: fencedOut,
    provider_deliveries: provider.deliveries.size,
    provider_idempotent_replays: provider.replays,
    rows_not_sent_at_deadline: notSent,
    rows_finalized_more_than_once: multiFinalize,
    rows_finalized_with_stale_token: staleFinalize,
    rows_sent_without_delivery: sentWithoutDelivery,
    claims_granted_then_lost: grantedThenLost,
    ambiguous_errors: ambiguous,
    verdict: bad ? "FAIL" : (ambiguous || grantedThenLost) ? "INCONCLUSIVE" : "PASS",
    nota: "Proveedor simulado: valida el protocolo claim/lease/fencing/conciliación sobre la base de datos de Base44, no el comportamiento real de Zernio.",
  };
}

/* ------------------------------------------------------------------ */

async function cleanup(db: any, runId?: string) {
  let total = 0;
  for (let i = 0; i < 60; i++) {
    const rows = await db.filter(runId ? { run_id: runId } : {}, undefined, 200);
    if (!rows?.length) break;
    await Promise.all(rows.map((r: any) => safe(() => db.delete(r.id))));
    total += rows.length;
  }
  return total;
}

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user) return json({ error: "Autenticación requerida." }, 401);
    if (user.role !== "admin") return json({ error: "Acceso reservado a administradores de plataforma." }, 403);

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "run");
    const db = base44.asServiceRole.entities.CCEPruebaConcurrencia;

    if (action === "cleanup") return json({ ok: true, deleted: await cleanup(db) });
    if (action !== "run") return json({ error: "Acción no reconocida." }, 400);

    const workers = clamp(body.workers, 2, 100, 20);
    const rounds = clamp(body.rounds, 1, 200, 10);
    const increments = clamp(body.increments, 1, 20, 5);
    const messages = clamp(body.messages, 1, 100, 20);
    const reconcilers = clamp(body.reconcilers, 1, 10, 3);
    const leaseMs = clamp(body.leaseMs, 500, 10_000, 1500);
    const crashRate = Math.max(0, Math.min(1, Number(body.crashRate ?? 0.4)));
    const budgetMs = clamp(body.budgetMs, 20_000, 200_000, 150_000);
    const wanted = new Set<string>(Array.isArray(body.tests) && body.tests.length
      ? body.tests.map(String) : ["claim", "fencing", "counter", "dedupe", "ledger"]);

    const started = Date.now();
    const globalDeadline = started + budgetMs;
    const runId = `run-${started.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const ctx: Ctx = { db, runId, deadline: globalDeadline, timeLeft: () => ctx.deadline - Date.now() };
    const slice = (share: number) => { ctx.deadline = Math.min(globalDeadline, Date.now() + budgetMs * share); };

    const results: Record<string, any> = {};
    const run = async (name: string, share: number | null, fn: () => Promise<any>) => {
      if (!wanted.has(name)) return;
      if (share === null) ctx.deadline = globalDeadline; else slice(share);
      const t0 = Date.now();
      const out = await safe(fn);
      results[name] = out.ok
        ? { ...out.value, duration_ms: Date.now() - t0 }
        : { verdict: "ERROR", error: out.error, duration_ms: Date.now() - t0 };
    };

    try {
      await run("claim", 0.2, () => testClaim(ctx, { workers, rounds }));
      await run("fencing", 0.1, () => testFencing(ctx, { rounds: Math.min(rounds, 20) }));
      await run("counter", 0.2, () => testCounter(ctx, { workers, increments }));
      await run("dedupe", 0.15, () => testDedupe(ctx, { workers: Math.min(workers, 20), rounds: Math.min(rounds, 20) }));
      await run("ledger", null, () => testLedger(ctx, { messages, crashRate, reconcilers, leaseMs }));
    } finally {
      if (body.keep !== true) results.cleanup_deleted = await cleanup(db, runId).catch(() => -1);
    }

    const core = ["claim", "fencing", "counter", "ledger"].filter((k) => wanted.has(k));
    const verdicts = core.map((k) => results[k]?.verdict);
    const allPass = core.length === 4 && verdicts.every((v) => v === "PASS");
    const anyFail = verdicts.some((v) => v === "FAIL" || v === "ERROR");
    return json({
      ok: true,
      run_id: runId,
      params: { workers, rounds, increments, messages, reconcilers, leaseMs, crashRate, budgetMs },
      elapsed_ms: Date.now() - started,
      results,
      conclusion: allPass
        ? "VIABLE: Base44 sostiene claim atómico, CAS, lease+fencing y conciliación. Opción A es defendible."
        : anyFail
          ? "NO VIABLE EN BASE44: al menos una primitiva crítica falló. Pasar a la opción B (núcleo de despacho en Postgres)."
          : "INCONCLUSO: hubo errores ambiguos o pruebas omitidas. Repetir con menos workers o más budgetMs antes de decidir.",
    });
  } catch (error: any) {
    console.error("pruebaConcurrenciaCCE:", error?.message || error);
    return json({ error: error?.message || "Error ejecutando el harness." }, 500);
  }
}
