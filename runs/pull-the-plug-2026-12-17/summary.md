# Pull-the-plug test — 2026-12-16

Crew job (Omega workflow, offline seed issues, dry-run fixes) killed with
SIGKILL mid-fix-queue, then restarted with the same run directory.
Resume uses the Omega library checkpoint saver (`onCheckpoint`,
write-through tmp+rename, durability sync) plus per-issue state
(`issues-state.json`) so finished work is never repeated.

## Timeline
- 2026-12-16T21:10:04.441Z phase 1: starting crew (offline, pace 3000ms, max 6 issues)
- 2026-12-16T21:10:14.469Z phase 1: 2 issues done (SEED-4, SEED-6), checkpoint superstep 3 next=["fix_queue"] — SIGKILL pid 2441
- 2026-12-16T21:10:14.520Z phase 1: process killed (SIGKILL, no cleanup handlers ran)
- 2026-12-16T21:10:15.521Z phase 2: restarting crew with same run dir
- 2026-12-16T21:10:31.400Z phase 2: crew exited with code 0

Checkpoint at kill: superstep 3, completed=["input","scan_issues","rank_issues","ranker"], next=["fix_queue"]
Issues done before kill: SEED-4, SEED-6
Checkpoint supersteps recorded: 0 -> 1 -> 2 -> 3 -> 4 -> 5 -> 6 -> 7 -> 7

## Checks
- [x] resumed from checkpoint (not a fresh run) — events.jsonl contains "Resuming workflow from checkpoint"
- [x] scan/rank steps not repeated after kill — scan and rank each ran exactly once across both phases
- [x] finished issue SEED-4 not re-fixed — "Starting fix" x1, then "already done, not repeating" on resume
- [x] finished issue SEED-6 not re-fixed — "Starting fix" x1, then "already done, not repeating" on resume
- [x] all queued issues finished after resume — 6 issues in final state, all simulated
- [x] final checkpoint phase is finished — phase=finished superstep=7
- [x] morning report written — morning-report.md exists
- [x] phase 2 exit code 0 — exit=0

**Result: PASS**
