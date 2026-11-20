import * as H from "./h.ts";
import { Mock } from "./mock.ts";
const rl = () => ({ hits: 0, bucket: "", limit: 0, windowS: 0, retryAfterS: 0, until: 0, sample: "" });
const mk = (db: any, ms: number) => { const c: any = { db, runId: "t", deadline: Date.now() + ms, timeLeft: () => c.deadline - Date.now(), rl: rl(), acquire: H.makeAcquire(0, 1) }; return c; };
for (const mode of ["atomic", "broken", "rowwise"] as const) {
  const r: any = await H.testBatchClaim(mk(new Mock(mode), 60000), { convs: 12, perConv: 5, dispatchers: 3, rounds: 4 });
  console.log(`### batch ${mode}:`, r.verdict, JSON.stringify({ contested: r.contested_claims, dbl: r.rows_double_claimed, mismatch: r.batch_count_mismatch, leftQ: r.rows_left_queued_clean_rounds, whole: r.conversations_whole, split: r.conversations_split, conf: r.confidence }));
}
for (const crashMode of ["after_send", "stall", "after_claim", "random"]) {
  const r: any = await H.testLedger(mk(new Mock("atomic"), 60000), { messages: 14, crashRate: 0.9, reconcilers: 2, leaseMs: 600, crashMode });
  console.log(`### ledger crashMode=${crashMode}:`, r.verdict, JSON.stringify({ outcomes: r.outcomes, replays: r.provider_idempotent_replays, fenced: r.stale_writes_blocked_by_fence, hard: r.hard_paths_exercised, notSent: r.rows_not_sent_at_deadline, reason: r.reason }));
}
