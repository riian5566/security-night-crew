# Morning report — 6-hour unattended run 2026-12-19

- Start epoch: 1797623164, end epoch: 1797645376, duration: 22212s
- Passes: 10 (each: proxy restart, SonarQube gate+issues re-scan,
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
