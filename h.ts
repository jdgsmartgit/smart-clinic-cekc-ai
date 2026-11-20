import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";

/**
 * Harness de concurrencia del CCE (Conversation Composer & Dispatch Engine) — v2.
 *
 * Decide si Base44 sostiene las primitivas que exige el motor de despacho: claim atómico,
 * contadores/CAS atómicos, lease + fencing y un protocolo de Ledger con conciliación.
 * Solo toca la entidad CCEPruebaConcurrencia (RLS cerrado, filas temporales).
 *
 * Acciones (POST, solo administradores):
 *   { action: "probe" }   Mide límites de tasa por operación (filter/create/update/updateMany/delete).
 *   { action: "run", tests?: ["claim","fencing","counter","batch","dedupe","ledger"], workers?, rounds?,
 *     increments?, messages?, crashRate?, crashMode?("random"|"after_send"|"stall"|"after_claim"),
 *     convs?, perConv?, dispatchers?, reconcilers?, leaseMs?, budgetMs?, bulkPerMin?, keep? }
 *   { action: "cleanup" }
 *
 * Clasificación de cada llamada (v2):
 *   OK           respuesta recibida.
 *   RATE_LIMITED 429: rechazada ANTES de ejecutarse → definitivamente NO aplicada. No es evidencia.
 *   NOT_RUN      el pacer no encontró cupo dentro del presupuesto → no se envió.
 *   AMBIGUOUS    otro error (timeout, 5xx): pudo haberse aplicado. Nunca se reintenta.
 * Un veredicto FAIL solo se emite ante una VIOLACIÓN observada (doble ganador, actualización perdida,
 * finalización con token viejo...). La falta de evidencia es INCONCLUSIVE, nunca FAIL.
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

type Kind = "RATE_LIMITED" | "NOT_RUN" | "AMBIGUOUS";
type Safe<T> = { ok: true; value: T } | { ok: false; kind: Kind; error: string };

class NotRun extends Error {}

type Rl = { hits: number; bucket: string; limit: number; windowS: number; retryAfterS: number; until: number; sample: string };
type Ctx = {
  db: any; runId: string; deadline: number; timeLeft: () => number;
  rl: Rl; acquire: (deadline: number) => Promise<boolean>;
};

const RL_RE = /rate limit exceeded/i;

function noteRateLimit(rl: Rl, msg: string) {
  rl.hits++;
  rl.sample = rl.sample || msg;
  const b = msg.match(/:\s*([a-z_]+)\s+allows\s+(\d+)\s+requests?\s+per\s+(\d+)s/i);
  if (b) { rl.bucket = b[1]; rl.limit = Number(b[2]); rl.windowS = Number(b[3]); }
  const r = msg.match(/retry after\s+(\d+)s/i);
  if (r) { rl.retryAfterS = Number(r[1]); rl.until = Date.now() + Number(r[1]) * 1000; }
}

export function makeSafe(rl: Rl) {
  return async function safe<T>(fn: () => Promise<T>): Promise<Safe<T>> {
    try {
      return { ok: true, value: await fn() };
    } catch (e: any) {
      const msg = String(e?.message || e).slice(0, 300);
      if (e instanceof NotRun) return { ok: false, kind: "NOT_RUN", error: msg };
      if (RL_RE.test(msg) || e?.status === 429) {
        noteRateLimit(rl, msg);
        return { ok: false, kind: "RATE_LIMITED", error: msg };
      }
      return { ok: false, kind: "AMBIGUOUS", error: msg };
    }
  };
}

/** Pacer de ventana deslizante para updateMany (el cupo observado es 50 por 60 s). */
export function makeAcquire(limit: number, windowMs: number) {
  const stamps: number[] = [];
  return async (deadline: number) => {
    if (limit <= 0) return true;
    for (;;) {
      const now = Date.now();
      while (stamps.length && now - stamps[0] >= windowMs) stamps.shift();
      if (stamps.length < limit) { stamps.push(now); return true; }
      const wait = stamps[0] + windowMs - now + 25;
      if (Date.now() + wait > deadline) return false;
      await sleep(wait);
    }
  };
}

/** updateMany con pacing. Lanza NotRun si no hay cupo antes del plazo. */
async function um(ctx: Ctx, q: any, u: any) {
  if (!(await ctx.acquire(ctx.deadline))) throw new NotRun("Sin cupo de updateMany dentro del presupuesto.");
  return ctx.db.updateMany(q, u);
}

async function waitRateLimit(ctx: Ctx) {
  const ms = ctx.rl.until - Date.now();
  if (ms > 0) await sleep(Math.min(ms, Math.max(0, ctx.timeLeft() - 1000)));
}

const confidence = (n: number) => (n >= 100 ? "alta" : n >= 20 ? "media" : "baja");

/* ------------------------------------------------------------------ */
/* T1. Claim atómico: de N reclamos simultáneos, exactamente 1 gana.   */
/* ------------------------------------------------------------------ */
export async function testClaim(ctx: Ctx, p: { workers: number; rounds: number }) {
  const safe = makeSafe(ctx.rl);
  const m: any = {
    rounds_planned: p.rounds, rounds_started: 0,
    evidence_rounds_ok: 0, double_win: 0, no_win: 0, inconsistent: 0,
    skipped_rounds: 0, calls_rate_limited: 0, calls_not_run: 0, calls_ambiguous: 0, sample_error: null,
  };
  for (let r = 0; r < p.rounds; r++) {
    if (ctx.timeLeft() < 4000) break;
    const doc = await safe<any>(() => ctx.db.create({
      run_id: ctx.runId, kind: "claim", key: `claim-${r}`,
      status: "AVAILABLE", fencing_token: 0, version: 0,
    }));
    if (!doc.ok) { m.skipped_rounds++; if (doc.kind === "RATE_LIMITED") await waitRateLimit(ctx); continue; }
    m.rounds_started++;
    const res = await Promise.all(Array.from({ length: p.workers }, (_, i) =>
      safe<any>(() => um(ctx,
        { id: doc.value.id, status: "AVAILABLE" },
        { $set: { status: "CLAIMED", owner: `w${i}` }, $inc: { fencing_token: 1 } }))));
    const thr = res.filter((x) => !x.ok && (x.kind === "RATE_LIMITED" || x.kind === "NOT_RUN")) as any[];
    const amb = res.filter((x) => !x.ok && x.kind === "AMBIGUOUS") as any[];
    m.calls_rate_limited += thr.filter((x) => x.kind === "RATE_LIMITED").length;
    m.calls_not_run += thr.filter((x) => x.kind === "NOT_RUN").length;
    m.calls_ambiguous += amb.length;
    if (!m.sample_error && (thr[0] || amb[0])) m.sample_error = (thr[0] || amb[0]).error;
    const winners = res.map((x, i) => ({ x, i })).filter(({ x }) => x.ok && updated((x as any).value) === 1);
    const multi = res.some((x) => x.ok && updated((x as any).value) > 1);
    const executed = p.workers - thr.length;
    if (winners.length > 1 || multi) { m.double_win++; continue; }        // violación aunque haya ruido
    if (executed < 2 || amb.length) { m.skipped_rounds++; if (thr.length) await waitRateLimit(ctx); continue; }
    const final = await safe<any>(() => ctx.db.filter({ id: doc.value.id }, undefined, 1));
    if (!final.ok) { m.skipped_rounds++; continue; }
    const row = final.value?.[0];
    if (winners.length === 1) {
      if (Number(row?.fencing_token) === 1 && row?.owner === `w${winners[0].i}`) m.evidence_rounds_ok++;
      else m.inconsistent++;
    } else m.no_win++;
  }
  const violations = m.double_win + m.inconsistent + m.no_win;
  m.confidence = confidence(m.evidence_rounds_ok);
  m.verdict = violations ? "FAIL" : m.evidence_rounds_ok >= 10 ? "PASS" : "INCONCLUSIVE";
  if (m.verdict === "INCONCLUSIVE") m.reason = "Menos de 10 rondas informativas (límite de tasa o presupuesto).";
  return m;
}

/* ------------------------------------------------------------------ */
/* T2. $inc atómico y CAS por versión: sin actualizaciones perdidas.   */
/* ------------------------------------------------------------------ */
export async function testCounter(ctx: Ctx, p: { workers: number; increments: number }) {
  const safe = makeSafe(ctx.rl);
  const doc = await safe<any>(() => ctx.db.create({
    run_id: ctx.runId, kind: "counter", key: "counter", counter: 0, counter2: 0, version: 0,
  }));
  if (!doc.ok) return { verdict: "INCONCLUSIVE", reason: `No se pudo crear la fila: ${doc.error}` };
  const id = doc.value.id;
  const tally = () => ({ ok: 0, amb: 0, thr: 0 });
  const A = tally(), B = { ...tally(), conflicts: 0, exhausted: 0 };

  await Promise.all(Array.from({ length: p.workers }, async () => {
    for (let k = 0; k < p.increments; k++) {
      const r = await safe<any>(() => um(ctx, { id }, { $inc: { counter: 1 } }));
      if (r.ok && updated(r.value) === 1) A.ok++;
      else if (!r.ok && r.kind === "AMBIGUOUS") A.amb++;
      else A.thr++;
    }
  }));

  await Promise.all(Array.from({ length: p.workers }, async () => {
    for (let k = 0; k < p.increments; k++) {
      let done = false;
      for (let a = 0; a < 60 && !done; a++) {
        const cur = await safe<any>(() => ctx.db.filter({ id }, undefined, 1));
        if (!cur.ok || !cur.value?.[0]) { B.thr++; done = true; break; }
        const v = Number(cur.value[0].version || 0), c = Number(cur.value[0].counter2 || 0);
        const r = await safe<any>(() => um(ctx, { id, version: v }, { $set: { counter2: c + 1 }, $inc: { version: 1 } }));
        if (!r.ok) { if (r.kind === "AMBIGUOUS") B.amb++; else B.thr++; done = true; break; }
        if (updated(r.value) === 1) { B.ok++; done = true; }
        else { B.conflicts++; await sleep(Math.random() * 25); }
      }
      if (!done) B.exhausted++;
    }
  }));

  const fin = await safe<any>(() => ctx.db.filter({ id }, undefined, 1));
  if (!fin.ok) return { verdict: "INCONCLUSIVE", reason: "No se pudo leer el estado final." };
  const f = fin.value?.[0] || {};
  const cA = Number(f.counter), cB = Number(f.counter2), vB = Number(f.version);
  const inRange = (val: number, ok: number, amb: number) => val >= ok && val <= ok + amb;
  const violA = !inRange(cA, A.ok, A.amb);
  const violB = !inRange(cB, B.ok, B.amb) || (B.amb === 0 && vB !== cB);
  return {
    inc: { applied_ok: A.ok, not_applied_throttled: A.thr, ambiguous: A.amb, final: cA, lost_updates: Math.max(0, A.ok - cA) },
    cas: { applied_ok: B.ok, not_applied_throttled: B.thr, ambiguous: B.amb, cas_conflicts_detected: B.conflicts, exhausted_retries: B.exhausted, final_counter: cB, final_version: vB, lost_updates: Math.max(0, B.ok - cB) },
    confidence: confidence(Math.min(A.ok, B.ok)),
    verdict: violA || violB ? "FAIL" : A.ok >= 10 && B.ok >= 10 ? "PASS" : "INCONCLUSIVE",
    ...(violA || violB || (A.ok >= 10 && B.ok >= 10) ? {} : { reason: "Menos de 10 operaciones aplicadas por variante (límite de tasa o presupuesto)." }),
  };
}

/* ------------------------------------------------------------------ */
/* T3. Lease + fencing, y demostración del hueco de finalize().        */
/* ------------------------------------------------------------------ */
export async function testFencing(ctx: Ctx, p: { rounds: number }) {
  const safe = makeSafe(ctx.rl);
  const m: any = {
    rounds_planned: p.rounds, rounds_skipped: 0, clean_rounds: 0,
    takeover_single_winner: 0, takeover_multi_winner: 0, takeover_zero_winner_unthrottled: 0,
    stale_write_blocked_by_fence: 0, stale_write_got_through: 0,
    winner_finalize_ok: 0, winner_finalize_rejected: 0,
    legacy_unfenced_overwrite_possible: 0, legacy_checked: 0,
  };
  for (let r = 0; r < p.rounds; r++) {
    if (ctx.timeLeft() < 3000) break;
    const past = new Date(Date.now() - 60_000).toISOString();
    const future = new Date(Date.now() + 60_000).toISOString();
    const d = await safe<any>(() => ctx.db.create({
      run_id: ctx.runId, kind: "fence", key: `fence-${r}`,
      status: "PROCESSING", owner: "A", fencing_token: 1, lease_expires_at: past,
    }));
    if (!d.ok) { m.rounds_skipped++; if (d.kind === "RATE_LIMITED") await waitRateLimit(ctx); continue; }
    const id = d.value.id;

    const takers = await Promise.all(Array.from({ length: 5 }, (_, i) => safe<any>(() =>
      um(ctx, { id, status: "PROCESSING", lease_expires_at: { $lt: nowIso() } },
        { $set: { owner: `T${i}`, lease_expires_at: future }, $inc: { fencing_token: 1 } }))));
    const thr = takers.filter((x) => !x.ok).length;
    const won = takers.map((x, i) => ({ x, i })).filter(({ x }) => x.ok && updated((x as any).value) === 1);
    if (won.length > 1) { m.takeover_multi_winner++; continue; }
    if (won.length === 0) {
      if (thr === 0) m.takeover_zero_winner_unthrottled++; else m.rounds_skipped++;
      continue;
    }
    const winner = `T${won[0].i}`;
    const after = await safe<any>(() => ctx.db.filter({ id }, undefined, 1));
    if (!after.ok || Number(after.value?.[0]?.fencing_token) !== 2 || after.value?.[0]?.owner !== winner) {
      if (after.ok) m.takeover_multi_winner++; else m.rounds_skipped++;
      continue;
    }
    m.takeover_single_winner++;

    const stale = await safe<any>(() => um(ctx, { id, owner: "A", fencing_token: 1 }, { $set: { status: "DONE_BY_A_FENCED" } }));
    const fin = await safe<any>(() => um(ctx, { id, owner: winner, fencing_token: 2 }, { $set: { status: "DONE_BY_WINNER" } }));
    let blocked = false, finOk = false;
    if (stale.ok) { if (updated(stale.value) === 0) { m.stale_write_blocked_by_fence++; blocked = true; } else m.stale_write_got_through++; }
    if (fin.ok) { if (updated(fin.value) === 1) { m.winner_finalize_ok++; finOk = true; } else m.winner_finalize_rejected++; }

    // Comportamiento actual de finalize() en zernioEventProcessor: update por id, sin condición.
    const legacy = await safe<any>(() => ctx.db.update(id, { status: "DONE_BY_A_UNFENCED" }));
    if (legacy.ok) {
      m.legacy_checked++;
      const end = await safe<any>(() => ctx.db.filter({ id }, undefined, 1));
      if (end.ok && end.value?.[0]?.status === "DONE_BY_A_UNFENCED") m.legacy_unfenced_overwrite_possible++;
    }
    if (blocked && finOk) m.clean_rounds++;
  }
  const violations = m.takeover_multi_winner + m.takeover_zero_winner_unthrottled + m.stale_write_got_through + m.winner_finalize_rejected;
  m.confidence = confidence(m.clean_rounds);
  m.verdict = violations ? "FAIL" : m.clean_rounds >= 3 ? "PASS" : "INCONCLUSIVE";
  if (m.takeover_zero_winner_unthrottled) m.pista = "Ningún proceso recuperó un lease vencido sin que hubiera límite de tasa: revisa que $lt sobre cadenas ISO funcione en Base44.";
  m.nota = "legacy_unfenced_overwrite_possible > 0 confirma que el finalize() actual (update por id) no está protegido por fencing.";
  return m;
}

/* ------------------------------------------------------------------ */
/* T4. Dedupe "crear y elegir ganador" (patrón de zernioWebhook).      */
/* ------------------------------------------------------------------ */
export async function testDedupe(ctx: Ctx, p: { workers: number; rounds: number }) {
  const safe = makeSafe(ctx.rl);
  const m: any = {
    rounds_planned: p.rounds, rounds_completed: 0, rounds_skipped: 0,
    legacy_multi_winner_rounds: 0, legacy_zero_winner_rounds: 0,
    tiebreak_multi_winner_rounds: 0, tiebreak_zero_winner_rounds: 0,
    created_not_visible_to_creator: 0, calls_rate_limited: 0, calls_ambiguous: 0,
  };
  const cmp = (a: any, b: any) =>
    String(a.created_date) < String(b.created_date) ? -1
      : String(a.created_date) > String(b.created_date) ? 1
        : String(a.id) < String(b.id) ? -1 : 1;
  for (let r = 0; r < p.rounds; r++) {
    if (ctx.timeLeft() < 3000) break;
    const key = `dedupe-${ctx.runId}-${r}`;
    const res = await Promise.all(Array.from({ length: p.workers }, (_, i) => safe<any>(async () => {
      const existing = await ctx.db.filter({ kind: "dedupe", key }, null, 2);
      if (existing?.length) return { early: true };
      const created = await ctx.db.create({ run_id: ctx.runId, kind: "dedupe", key, owner: `w${i}` });
      const same = await ctx.db.filter({ kind: "dedupe", key }, "-created_date", 50);
      const list: any[] = Array.isArray(same) ? same : [];
      const earliest = list.length ? list[list.length - 1] : null;
      const sorted = [...list].sort(cmp);
      return { early: false, legacy: earliest?.id === created.id, tiebreak: sorted[0]?.id === created.id, seesSelf: list.some((x) => x.id === created.id) };
    })));
    const bad = res.filter((x) => !x.ok) as any[];
    m.calls_rate_limited += bad.filter((x) => x.kind === "RATE_LIMITED").length;
    m.calls_ambiguous += bad.filter((x) => x.kind === "AMBIGUOUS").length;
    if (bad.length) { m.rounds_skipped++; if (bad.some((x) => x.kind === "RATE_LIMITED")) await waitRateLimit(ctx); continue; }
    const done = res.map((x) => (x as any).value).filter((v) => !v.early);
    if (!done.length) { m.rounds_skipped++; continue; }
    m.rounds_completed++;
    m.created_not_visible_to_creator += done.filter((d) => !d.seesSelf).length;
    const lw = done.filter((d) => d.legacy).length;
    const tw = done.filter((d) => d.tiebreak).length;
    if (lw > 1) m.legacy_multi_winner_rounds++;
    if (lw === 0) m.legacy_zero_winner_rounds++;
    if (tw > 1) m.tiebreak_multi_winner_rounds++;
    if (tw === 0) m.tiebreak_zero_winner_rounds++;
  }
  const weak = m.legacy_multi_winner_rounds || m.legacy_zero_winner_rounds ||
    m.tiebreak_multi_winner_rounds || m.tiebreak_zero_winner_rounds || m.created_not_visible_to_creator;
  m.verdict = m.rounds_completed < 3 ? "INCONCLUSIVE" : weak ? "DEBIL" : "PASS";
  m.nota = "Informativo: el CCE no debe depender de este patrón; la unicidad se obtiene con claim atómico sobre una fila preexistente.";
  return m;
}

/* ------------------------------------------------------------------ */
/* T5. Protocolo de Ledger: claim → envío → registro, con caídas,      */
/*     zombies y conciliadores concurrentes. Proveedor simulado con    */
/*     semántica de Idempotency-Key (misma clave = replay).            */
/* ------------------------------------------------------------------ */
export async function testLedger(
  ctx: Ctx,
  p: { messages: number; crashRate: number; reconcilers: number; leaseMs: number; crashMode: string },
) {
  const safe = makeSafe(ctx.rl);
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
  let fencedOut = 0, ambiguous = 0, throttled = 0, grantedThenLost = 0;

  const created = await Promise.all(Array.from({ length: p.messages }, (_, i) =>
    safe<any>(() => db.create({
      run_id: ctx.runId, kind: "ledger", key: `msg-${ctx.runId}-${i}`,
      status: "QUEUED", fencing_token: 0, counter: 0, note: `body-${i}`,
    }))));
  const rows: any[] = created.filter((c) => c.ok).map((c: any) => c.value);
  if (rows.length < p.messages) {
    created.filter((c) => !c.ok).forEach(() => { throttled++; });
  }
  if (!rows.length) return { verdict: "INCONCLUSIVE", reason: "No se pudieron crear filas del ledger (límite de tasa)." };

  const claim = async (row: any, owner: string) => {
    const fromQueue = row.status === "QUEUED";
    const expired = row.status === "SENDING" && Date.parse(row.lease_expires_at || "") < Date.now();
    if (!fromQueue && !expired) return null;
    // El lease debe empezar DESPUÉS de obtener cupo; si se calcula antes, la espera del pacer lo consume.
    if (!(await ctx.acquire(ctx.deadline))) throw new NotRun("Sin cupo de updateMany dentro del presupuesto.");
    const lease = new Date(Date.now() + p.leaseMs).toISOString();
    const upd = { $set: { status: "SENDING", owner, lease_expires_at: lease }, $inc: { fencing_token: 1, counter: 1 } };
    const cond = fromQueue
      ? { id: row.id, status: "QUEUED" }
      : { id: row.id, status: "SENDING", lease_expires_at: { $lt: nowIso() } };
    const r = await db.updateMany(cond, upd);
    if (updated(r) !== 1) return null;
    const cur = (await db.filter({ id: row.id }, undefined, 1))?.[0];
    if (cur?.owner !== owner) { grantedThenLost++; return null; }
    return { token: Number(cur.fencing_token) };
  };

  const finalize = async (row: any, owner: string, token: number) => {
    const r = await um(ctx,
      { id: row.id, owner, fencing_token: token, status: "SENDING" },
      { $set: { status: "SENT", lease_expires_at: "" } });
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

  const count = (r: Safe<any>) => {
    if (r.ok) return;
    if (r.kind === "AMBIGUOUS") ambiguous++; else throttled++;
  };

  const ledgerDeadline = Date.now() + Math.min(ctx.timeLeft() - 3000, 90_000);
  const allPoints = ["before_claim", "after_claim", "after_send", "stall"];
  const crashPoints = allPoints.includes(p.crashMode) ? [p.crashMode] : allPoints;

  const primaries = Promise.all(rows.map(async (row, i) => {
    const crash = Math.random() < p.crashRate
      ? crashPoints[Math.floor(Math.random() * crashPoints.length)] : null;
    if (crash === "before_claim") { bump("PRIMARY_CRASH_BEFORE_CLAIM"); return; }
    const r = await safe(() => attempt(row, `primary-${i}`, crash));
    if (!r.ok) { count(r); return; }
    bump(`PRIMARY_${r.value}`);
  }));

  const reconciler = async (id: number) => {
    await sleep(300);
    while (Date.now() < ledgerDeadline) {
      if (ctx.rl.until > Date.now()) { await sleep(Math.min(ctx.rl.until - Date.now(), 3000)); continue; }
      const pending = await safe<any>(() => db.filter({ run_id: ctx.runId, kind: "ledger", status: { $ne: "SENT" } }, undefined, 200));
      if (!pending.ok) { count(pending); await sleep(300); continue; }
      if (!pending.value?.length) return;
      for (const row of pending.value) {
        const owner = `rec${id}-${Math.random().toString(36).slice(2, 8)}`;
        const r = await safe(() => attempt(row, owner, null));
        if (!r.ok) { count(r); continue; }
        if (r.value !== "NOT_CLAIMED") bump(`RECONCILER_${r.value}`);
      }
      await sleep(Math.max(200, Math.floor(p.leaseMs / 3)));
    }
  };

  await Promise.all([primaries, ...Array.from({ length: p.reconcilers }, (_, i) => reconciler(i))]);

  const fr = await safe<any>(() => db.filter({ run_id: ctx.runId, kind: "ledger" }, undefined, 500));
  if (!fr.ok) return { verdict: "INCONCLUSIVE", reason: "No se pudo leer el estado final del ledger.", outcomes };
  const finalRows: any[] = fr.value;
  const notSent = finalRows.filter((r) => r.status !== "SENT").length;
  const multiFinalize = [...finalizeCount.values()].filter((n) => n > 1).length;
  const staleFinalize = finalRows.filter((r) =>
    r.status === "SENT" && finalizedToken.get(r.id) !== Number(r.fencing_token)).length;
  const sentWithoutDelivery = finalRows.filter((r) => r.status === "SENT" && !provider.deliveries.has(r.key)).length;

  const violations = multiFinalize || staleFinalize || sentWithoutDelivery;
  const noise = ambiguous || throttled;
  let verdict = "PASS";
  if (violations) verdict = "FAIL";
  else if (notSent) verdict = noise ? "INCONCLUSIVE" : "FAIL";   // no converge sin ruido = defecto del protocolo
  else if (ambiguous || grantedThenLost) verdict = "INCONCLUSIVE";
  const hard = provider.replays > 0 || fencedOut > 0;
  let reason: string | undefined;
  if (verdict === "PASS" && allPoints.includes(p.crashMode) && p.crashRate > 0 && !hard) {
    verdict = "INCONCLUSIVE";
    reason = "Se pidió un modo de caída concreto pero no se ejercitó ningún replay ni bloqueo por fencing; sube messages o crashRate.";
  }

  return {
    messages: rows.length, crash_rate: p.crashRate, reconcilers: p.reconcilers, lease_ms: p.leaseMs,
    outcomes,
    stale_writes_blocked_by_fence: fencedOut,
    provider_deliveries: provider.deliveries.size,
    provider_idempotent_replays: provider.replays,
    rows_not_sent_at_deadline: notSent,
    rows_finalized_more_than_once: multiFinalize,
    rows_finalized_with_stale_token: staleFinalize,
    rows_sent_without_delivery: sentWithoutDelivery,
    claims_granted_then_lost: grantedThenLost,
    calls_rate_limited_or_not_run: throttled,
    ambiguous_errors: ambiguous,
    hard_paths_exercised: hard,
    ...(reason ? { reason } : {}),
    verdict,
    nota: "Proveedor simulado: valida el protocolo claim/lease/fencing/conciliación sobre la base de datos de Base44, no el comportamiento real de Zernio.",
  };
}

/* ------------------------------------------------------------------ */
/* T6. Claim multi-fila por conversación: varios despachadores         */
/*     compiten con UN updateMany por conversación. Verifica que ninguna */
/*     fila se reclame dos veces y reporta si un lote se parte entre    */
/*     despachadores (un updateMany multi-fila no es atómico como       */
/*     conjunto; solo se garantiza por fila).                           */
/* ------------------------------------------------------------------ */
export async function testBatchClaim(
  ctx: Ctx,
  p: { convs: number; perConv: number; dispatchers: number; rounds: number },
) {
  const safe = makeSafe(ctx.rl);
  const db = ctx.db;
  const m: any = {
    rounds_planned: p.rounds, rounds_completed: 0, rounds_skipped: 0, rows_total: 0,
    contested_claims: 0, rows_double_claimed: 0, batch_count_mismatch: 0,
    rows_left_queued_clean_rounds: 0, conversations_whole: 0, conversations_split: 0,
    calls_rate_limited: 0, calls_not_run: 0, calls_ambiguous: 0,
  };
  const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

  for (let r = 0; r < p.rounds; r++) {
    if (ctx.timeLeft() < 8000) break;
    const tag = `${ctx.runId}-b${r}`;
    const total = p.convs * p.perConv;
    const made = await Promise.all(Array.from({ length: total }, (_, i) => safe<any>(() => db.create({
      run_id: ctx.runId, kind: "batch", key: `${tag}-c${Math.floor(i / p.perConv)}`, status: "QUEUED", owner: "", note: "",
    }))));
    if (made.some((x) => !x.ok)) { m.rounds_skipped++; if (made.some((x) => !x.ok && x.kind === "RATE_LIMITED")) await waitRateLimit(ctx); continue; }

    const calls: Array<{ batch: string; updated: number; conv: number }> = [];
    let thr = 0, amb = 0;
    await Promise.all(Array.from({ length: p.dispatchers }, async (_, d) => {
      for (const c of shuffle(Array.from({ length: p.convs }, (_, i) => i))) {
        const batch = `${tag}-d${d}-c${c}`;
        const res = await safe<any>(() => um(ctx,
          { run_id: ctx.runId, kind: "batch", key: `${tag}-c${c}`, status: "QUEUED" },
          { $set: { status: "CLAIMED", owner: `d${d}`, note: batch } }));
        if (res.ok) calls.push({ batch, updated: updated(res.value), conv: c });
        else if (res.kind === "AMBIGUOUS") { amb++; m.calls_ambiguous++; }
        else { thr++; if (res.kind === "RATE_LIMITED") m.calls_rate_limited++; else m.calls_not_run++; }
      }
    }));

    const snap = await safe<any>(() => db.filter({ run_id: ctx.runId, kind: "batch" }, undefined, 500));
    if (!snap.ok) { m.rounds_skipped++; continue; }
    const rows: any[] = snap.value.filter((x: any) => String(x.key).startsWith(`${tag}-c`));
    const sumUpdated = calls.reduce((a, c) => a + c.updated, 0);
    const clean = thr === 0 && amb === 0;
    m.rounds_completed++;
    m.rows_total += rows.length;
    if (sumUpdated > rows.length) m.rows_double_claimed += sumUpdated - rows.length;
    for (const c of calls) {
      if (c.updated > 0 && rows.filter((x) => x.note === c.batch).length !== c.updated) m.batch_count_mismatch++;
    }
    if (clean) m.rows_left_queued_clean_rounds += rows.filter((x) => x.status === "QUEUED").length;
    for (let c = 0; c < p.convs; c++) {
      const mine = calls.filter((x) => x.conv === c);
      if (mine.length >= 2) m.contested_claims++;
      const owners = new Set(rows.filter((x) => x.key === `${tag}-c${c}` && x.note).map((x) => x.note));
      if (owners.size > 1) m.conversations_split++; else if (owners.size === 1) m.conversations_whole++;
    }
    await Promise.all(rows.map((x) => safe(() => db.delete(x.id))));
  }
  const violations = m.rows_double_claimed + m.batch_count_mismatch + m.rows_left_queued_clean_rounds;
  m.confidence = confidence(m.contested_claims);
  m.verdict = violations ? "FAIL" : m.contested_claims >= 20 ? "PASS" : "INCONCLUSIVE";
  if (m.verdict === "INCONCLUSIVE") m.reason = "Menos de 20 reclamos disputados (límite de tasa o presupuesto).";
  m.lectura_lotes_partidos = m.conversations_split > 0
    ? "Hubo conversaciones cuyo lote se repartió entre despachadores: el claim multi-fila es atómico por fila pero NO como conjunto. Para ordenar por conversación usa una fila de lease por conversación (CAS de un solo documento) y reclama los mensajes después."
    : "Ningún lote se partió en esta corrida; no implica que no pueda ocurrir.";
  return m;
}

/* ------------------------------------------------------------------ */
/* Probe: límites de tasa por operación (secuencial, se detiene al      */
/* primer 429 de cada operación).                                      */
/* ------------------------------------------------------------------ */
export async function probe(ctx: Ctx, maxCalls: number) {
  const safe = makeSafe(ctx.rl);
  const db = ctx.db;
  const seed = await safe<any>(() => db.create({ run_id: ctx.runId, kind: "probe", key: "seed", counter: 0 }));
  if (!seed.ok) return { error: seed.error, hint: "No se pudo crear la fila semilla; probablemente el cupo de creación ya está agotado." };
  const id = seed.value.id;
  const createdIds: string[] = [seed.value.id];
  const ops: Array<[string, () => Promise<any>]> = [
    ["filter", () => db.filter({ run_id: ctx.runId }, undefined, 1)],
    ["update", () => db.update(id, { note: "p" })],
    ["updateMany", () => db.updateMany({ id }, { $inc: { counter: 1 } })],
    ["create", async () => { const r = await db.create({ run_id: ctx.runId, kind: "probe" }); createdIds.push(r.id); return r; }],
    ["delete", async () => { const x = createdIds.pop(); if (!x) throw new NotRun("sin filas"); return db.delete(x); }],
  ];
  const out: any[] = [];
  for (const [name, fn] of ops) {
    const t0 = Date.now();
    let okCalls = 0, msg: string | null = null;
    for (let i = 0; i < maxCalls; i++) {
      if (ctx.timeLeft() < 3000) { msg = "(presupuesto agotado)"; break; }
      const r = await safe(fn);
      if (r.ok) { okCalls++; continue; }
      msg = r.error; break;
    }
    out.push({ op: name, ok_before_limit: okCalls, hit_limit: !!msg && RL_RE.test(msg), stop_reason: msg, elapsed_ms: Date.now() - t0 });
  }
  return { max_calls_per_op: maxCalls, ops: out, nota: "Tras un 429 espera ~60 s antes de ejecutar otras pruebas: el cupo sigue consumido." };
}

/* ------------------------------------------------------------------ */

async function cleanup(db: any, runId?: string) {
  const safe = makeSafe({ hits: 0, bucket: "", limit: 0, windowS: 0, retryAfterS: 0, until: 0, sample: "" });
  let total = 0;
  for (let i = 0; i < 60; i++) {
    const rows = await db.filter(runId ? { run_id: runId } : {}, undefined, 200);
    if (!rows?.length) break;
    const rs = await Promise.all(rows.map((r: any) => safe(() => db.delete(r.id))));
    total += rs.filter((x) => x.ok).length;
    if (rs.some((x) => !x.ok)) await sleep(1500);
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
    if (action !== "run" && action !== "probe") return json({ error: "Acción no reconocida." }, 400);

    const workers = clamp(body.workers, 2, 100, 8);
    const rounds = clamp(body.rounds, 1, 200, 6);
    const increments = clamp(body.increments, 1, 20, 3);
    const messages = clamp(body.messages, 1, 100, 8);
    const reconcilers = clamp(body.reconcilers, 1, 10, 2);
    const leaseMs = clamp(body.leaseMs, 500, 10_000, 1500);
    const crashRate = Math.max(0, Math.min(1, Number(body.crashRate ?? 0.4)));
    const budgetMs = clamp(body.budgetMs, 20_000, 215_000, 200_000);
    const bulkPerMin = clamp(body.bulkPerMin, 0, 1000, 45);
    const convs = clamp(body.convs, 2, 40, 12);
    const perConv = clamp(body.perConv, 1, 20, 5);
    const dispatchers = clamp(body.dispatchers, 2, 10, 3);
    const crashMode = String(body.crashMode || "random");
    const windowMs = clamp(body.windowMs, 500, 120_000, 60_000);
    const allTests = ["claim", "fencing", "counter", "batch", "dedupe", "ledger"];
    const wanted = Array.isArray(body.tests) && body.tests.length
      ? allTests.filter((t) => body.tests.map(String).includes(t)) : allTests;

    const started = Date.now();
    const globalDeadline = started + budgetMs;
    const runId = `run-${started.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const rl: Rl = { hits: 0, bucket: "", limit: 0, windowS: 0, retryAfterS: 0, until: 0, sample: "" };
    const ctx: Ctx = {
      db, runId, deadline: globalDeadline, timeLeft: () => ctx.deadline - Date.now(), rl,
      acquire: makeAcquire(bulkPerMin, windowMs),
    };

    if (action === "probe") {
      try {
        const out = await probe(ctx, clamp(body.maxCalls, 5, 120, 70));
        return json({ ok: true, run_id: runId, elapsed_ms: Date.now() - started, rate_limit_seen: rl.hits ? rl : null, ...out });
      } finally {
        await cleanup(db, runId).catch(() => -1);
      }
    }

    const results: Record<string, any> = {};
    const exec = async (name: string, left: number, fn: () => Promise<any>) => {
      ctx.deadline = Math.min(globalDeadline, Date.now() + Math.max(0, (globalDeadline - Date.now())) / left);
      const t0 = Date.now();
      const out = await makeSafe(rl)(fn);
      results[name] = out.ok
        ? { ...out.value, duration_ms: Date.now() - t0 }
        : { verdict: "INCONCLUSIVE", error: out.error, duration_ms: Date.now() - t0 };
    };

    try {
      const runners: Record<string, () => Promise<any>> = {
        claim: () => testClaim(ctx, { workers, rounds }),
        fencing: () => testFencing(ctx, { rounds: Math.min(rounds, 20) }),
        counter: () => testCounter(ctx, { workers: Math.min(workers, 20), increments }),
        dedupe: () => testDedupe(ctx, { workers: Math.min(workers, 20), rounds: Math.min(rounds, 20) }),
        batch: () => testBatchClaim(ctx, { convs, perConv, dispatchers, rounds: Math.min(rounds, 10) }),
        ledger: () => testLedger(ctx, { messages, crashRate, reconcilers, leaseMs, crashMode }),
      };
      for (let i = 0; i < wanted.length; i++) await exec(wanted[i], wanted.length - i, runners[wanted[i]]);
    } finally {
      if (body.keep !== true) results.cleanup_deleted = await cleanup(db, runId).catch(() => -1);
    }

    const core = ["claim", "fencing", "counter", "batch", "ledger"].filter((k) => wanted.includes(k));
    const verdicts = core.map((k) => results[k]?.verdict);
    const violated = core.filter((k) => results[k]?.verdict === "FAIL");
    const allCore = core.length === 5;
    let conclusion: string;
    if (violated.length) {
      conclusion = `VIOLACIÓN OBSERVADA en: ${violated.join(", ")}. Una primitiva no se comportó como atómica. Revisa el detalle; si se reproduce, pasar a la opción B.`;
    } else if (allCore && verdicts.every((v) => v === "PASS")) {
      conclusion = "SIN VIOLACIONES en esta corrida. Es evidencia, no prueba: repite hasta acumular cientos de rondas (ver 'confidence') antes de decidir.";
    } else {
      conclusion = "INCONCLUSO: sin violaciones, pero con evidencia insuficiente (límite de tasa, presupuesto o pruebas omitidas). Ejecuta las pruebas por separado con la acción 'probe' primero.";
    }

    return json({
      ok: true,
      run_id: runId,
      params: { workers, rounds, increments, messages, reconcilers, leaseMs, crashRate, crashMode, convs, perConv, dispatchers, budgetMs, bulkPerMin, tests: wanted },
      elapsed_ms: Date.now() - started,
      rate_limit_seen: rl.hits ? {
        ...rl,
        implicacion: rl.limit && rl.windowS
          ? `Techo observado: ${rl.limit} llamadas '${rl.bucket}' por ${rl.windowS}s. Un envío del CCE necesita ≥3 updateMany (claim, finalize, conciliación), o sea ≈${Math.floor(rl.limit / 3)} mensajes por ventana si el cupo es compartido.`
          : "Se observaron 429 pero no se pudo extraer el cupo del mensaje.",
      } : null,
      results,
      conclusion,
    });
  } catch (error: any) {
    console.error("pruebaConcurrenciaCCE:", error?.message || error);
    return json({ error: error?.message || "Error ejecutando el harness." }, 500);
  }
}
