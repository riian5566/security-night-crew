# Architecture Guide

Security Night Crew is structured into modular, pure or side-effect-managed components orchestrated by the Omega workflow engine and supervised through Tirion shell subagents.

## Component Overview

1. **Scanner (`src/sonar.mjs`, `src/seed.mjs`)**: Fetches unresolved issues from SonarQube Cloud REST APIs using Basic Auth with 30s timeout signals, or falls back to robust local demo seed issues.
2. **Ranker (`src/ranker.mjs`)**: Computes priority scores based on issue type (Vulnerability: 40, Security Hotspot: 30, Bug: 20, Code Smell: 10) and severity (Blocker: 5, Critical: 4, Major: 3, Minor: 2, Info: 1), filters out issues needing product decisions, and queues up to `maxIssues`.
3. **Fixer (`src/fixer.mjs`, `src/fixer-cli.mjs`)**: Spawns an Omega shell subagent running `fixer-cli.mjs`, which invokes the `TIRION_CMD` binary in an isolated sandbox targeting the codebase with precise instructions.
4. **Gatekeeper (`src/gatekeeper.mjs`)**: Verifies test suite pass status (`npm test`), SonarQube quality gate status, and issue resolution status prior to authorizing PR creation.
5. **State Management (`src/state.mjs`)**: Atomic writes (`tmp + rename`) to `issues-state.json`, `checkpoint.json`, `events.jsonl`, and `heartbeat.json`.

## Checkpoint & Resume Mechanics
Omega workflow execution checkpoints every superstep. The workflow runner saves `checkpoint.json`. When restarted with `--resume` (default), `runCrew` detects `checkpoint.json` and resumes execution precisely where it left off, avoiding redundant subagent invocations or duplicate PRs.

## Pull-the-Plug Procedure
1. Set `NIGHTCREW_PACE_MS=5000` in `.env`.
2. Start crew: `npm run crew`.
3. Kill process with `kill -9 <PID>` during second issue execution.
4. Inspect `events.jsonl` and `heartbeat.json` to verify state record.
5. Rerun `npm run crew`; verify it resumes from the exact saved checkpoint without repeating completed work.
