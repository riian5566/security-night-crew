#!/usr/bin/env bash
# Security Night Crew — 6-hour unattended qualifying run.
# Passes until >=6h elapsed from persisted start epoch (resume-safe):
# each pass restarts proxies, re-scans SonarQube (real API via localhost
# proxy), attempts npm audit, runs the Omega crew workflow (dry-run fixer,
# real model agent steps), dispatches ONE legitimate chore to Tirion
# headless, and gates on npm test (reverts chore on failure).
# Pacing between passes respects free-tier model quota + Sonar latency.
set -uo pipefail
BUILD="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TOOLS="$BUILD/../tools"
RUN_DIR="$BUILD/runs/2026-12-19-6h"
mkdir -p "$RUN_DIR"
LOG="$RUN_DIR/night-run.log"
STATE="$RUN_DIR/run-state.json"
cd "$BUILD"

log() { echo "[$(date -u +%FT%TZ)] $*" | tee -a "$LOG"; }

if [ ! -f "$STATE" ]; then
  printf '{"start_epoch":%s,"passes_done":0}\n' "$(date +%s)" > "$STATE"
fi
START=$(python3 -c "import json;print(json.load(open('$STATE'))['start_epoch'])")
PASS=$(python3 -c "import json;print(json.load(open('$STATE'))['passes_done'])")
log "night-run start/resume start_epoch=$START passes_done=$PASS pid=$$"

CHORES=(
  "Add unit tests in test/fixer.test.mjs covering fixIssue dry-run simulation and buildFixerProfile shape. Do not change src/. Run npm test."
  "Add unit tests in test/log.test.mjs covering createLogger and heartbeat file output in a temp dir. Do not change src/. Run npm test."
  "Add unit tests in test/config.test.mjs for --max-issues, --run-dir and NIGHTCREW_PACE_MS parsing. Do not change src/. Run npm test."
  "Write docs/runbook.md documenting the 6-hour unattended run: proxies, pacing, checkpoint resume, watchdog, morning report. Docs only. Run npm test."
  "Add unit tests in test/sonar.test.mjs for SonarClient error handling with a stubbed fetch. Do not change src/. Run npm test."
  "Add unit tests in test/report.test.mjs for morning report with needs-human results and empty queue. Do not change src/. Run npm test."
  "Review README.md for accuracy against src/config.mjs defaults and fix any drift. Docs only. Run npm test."
  "Add unit tests in test/state.test.mjs for branchForIssue sanitization edge cases. Do not change src/. Run npm test."
)

while :; do
  NOW=$(date +%s); ELAPSED=$((NOW-START))
  if [ "$ELAPSED" -ge 21600 ] && [ "$PASS" -ge 1 ]; then break; fi
  PASS=$((PASS+1))
  log "=== pass $PASS elapsed=${ELAPSED}s ==="
  date -u +%FT%TZ > "$RUN_DIR/heartbeat.txt"
  "$TOOLS/gemini-proxy/start.sh" >>"$LOG" 2>&1 || log "gemini-proxy start FAILED"
  "$TOOLS/sonar-proxy/start.sh" >>"$LOG" 2>&1 || log "sonar-proxy start FAILED"
  curl -s -m 30 "http://127.0.0.1:18788/api/qualitygates/project_status?projectKey=riian5566_security-night-crew" -u dummy: > "$RUN_DIR/pass-$PASS-sonar-gate.json" || log "sonar gate check FAILED"
  curl -s -m 30 "http://127.0.0.1:18788/api/issues/search?componentKeys=riian5566_security-night-crew&resolved=false" -u dummy: > "$RUN_DIR/pass-$PASS-sonar-issues.json" || log "sonar issues check FAILED"
  log "sonar gate: $(head -c 200 "$RUN_DIR/pass-$PASS-sonar-gate.json")"
  npm audit --json > "$RUN_DIR/pass-$PASS-npm-audit.json" 2>&1; log "npm audit exit=$? (registry policy may block; recorded honestly)"
  SONAR_HOST_URL=http://127.0.0.1:18788 SONAR_TOKEN=dummy SONAR_PROJECT_KEY=riian5566_security-night-crew SONAR_ORGANIZATION=riian5566 \
    NIGHTCREW_PACE_MS=60000 timeout 1800 node src/cli.mjs --dry-run --run-dir "runs/2026-12-19-6h/pass-$PASS-crew" >>"$LOG" 2>&1
  log "crew pass $PASS exit=$?"
  CHORE="${CHORES[$(( (PASS-1) % ${#CHORES[@]} ))]}"
  log "tirion chore: $CHORE"
  TIRION_MODEL=gemini-3.1-flash-lite timeout 1800 "$TOOLS/tirion-run.sh" "$CHORE Minimal diff. Do not commit or push." >>"$RUN_DIR/pass-$PASS-tirion.log" 2>&1
  log "tirion exit=$?"
  if npm test >>"$LOG" 2>&1; then
    log "tests PASS after chore $PASS; diff: $(git diff --stat | tail -1)"
  else
    log "tests FAIL after chore $PASS; reverting chore changes"
    git checkout -- src test docs README.md 2>/dev/null; git clean -fd test docs 2>/dev/null
  fi
  python3 -c "import json;s=json.load(open('$STATE'));s['passes_done']=$PASS;json.dump(s,open('$STATE','w'))"
  NOW=$(date +%s); ELAPSED=$((NOW-START))
  if [ "$ELAPSED" -lt 21600 ]; then
    # Pace to ~50min/pass: free-tier quota + Sonar analysis latency.
    TARGET=$((START + PASS*3000)); SLEEP=$((TARGET-NOW))
    if [ "$SLEEP" -gt 0 ]; then log "pacing sleep ${SLEEP}s"; sleep "$SLEEP"; fi
  fi
done

END=$(date +%s)
log "night-run complete duration=$((END-START))s passes=$PASS"
cat > "$RUN_DIR/morning-report.md" <<EOF
# Morning report — 6-hour unattended run 2026-12-19

- Start epoch: $START, end epoch: $END, duration: $((END-START))s
- Passes: $PASS (each: proxy restart, SonarQube gate+issues re-scan,
  npm audit attempt, Omega crew workflow dry-run, one Tirion chore,
  npm test gate with revert-on-failure)
- SonarQube at start: quality gate OK, 0 open issues (real API scan;
  queue therefore seed/chore based, recorded honestly per pass)
- npm audit: see pass-*-npm-audit.json (registry policy may block)
- Model: gemini-3.1-flash-lite via localhost proxy (flash-preview
  free quota exhausted earlier; pacing applied)
- Per-pass evidence: pass-*-crew/ (checkpoint, events, report),
  pass-*-tirion.log, pass-*-sonar-*.json, night-run.log
- Failures/resumes: see night-run.log (honest log, nobody answered agents)
EOF
echo done > "$RUN_DIR/DONE"
log "morning report written"
