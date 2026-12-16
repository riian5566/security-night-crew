# Security Night Crew

Autonomous overnight security audit and code quality remediation crew powered by **Tirion** and **Omega**.

## What & Why
Security Night Crew operates during off-hours to scan codebases against SonarQube rules, rank vulnerabilities by severity and type, dispatch isolated Tirion subagents to fix issues precisely, run test suites and quality gates, and open clean pull requests.

## Architecture Diagram

```text
[SonarQube Cloud / Seed] ──> [Scanner & Ranker] ──> [Omega Agent Workflow]
                                                             │
                  ┌──────────────────────────────────────────┘
                  ▼
         [Fixer Subagent (Tirion CLI)] ──> [Gatekeeper (Tests & Quality Gate)]
                                                             │
                                                             ▼
                                                [GitHub Pull Request / Report]
```

## Crash-Safety & Pull-the-Plug Resilience
Night Crew persists per-issue state checkpoints (`issues-state.json`, `checkpoint.json`, `events.jsonl`, `heartbeat.json`). If killed abruptly (pull-the-plug test), restarting the process loads the checkpoint and resumes seamlessly without repeating completed remediation tasks or opening duplicate PRs.

The workflow runs through Omega's library `AgentWorkflowRunner` with a write-through checkpoint saver (`onCheckpoint`, tmp-file + rename, sync durability) — not the Omega CLI, which does not checkpoint mid-run. Verify it yourself:

```bash
node scripts/pull-the-plug.mjs
```

This starts a crew job, SIGKILLs it mid-fix-queue, restarts it, and checks that finished steps/issues are not repeated. Evidence from our 2026-12-17 run (PASS) is committed in [`runs/pull-the-plug-2026-12-17/`](runs/pull-the-plug-2026-12-17/summary.md).

## Quickstart (Offline / Dry-Run)
1. Install dependencies: `npm install`
2. Run offline simulation: `node src/cli.mjs --offline --dry-run`
3. Check generated morning report in `runs/<date>/morning-report.md`.

## Live Mode Requirements
- SonarQube Cloud account (`SONAR_HOST_URL`, `SONAR_TOKEN`, `SONAR_PROJECT_KEY`, `SONAR_ORGANIZATION`)
- GitHub Personal Access Token (`GITHUB_TOKEN`, `GITHUB_REPO`)
- Tirion binary installed and available in `PATH` (`TIRION_CMD`)

## Environment Variables
| Variable | Description | Default |
|---|---|---|
| `SONAR_HOST_URL` | SonarQube API base URL | `https://sonarcloud.io` |
| `SONAR_TOKEN` | SonarQube authentication token | (empty) |
| `SONAR_PROJECT_KEY` | SonarQube project key | (empty) |
| `SONAR_ORGANIZATION` | SonarQube organization | (empty) |
| `GITHUB_TOKEN` | GitHub API token for PR creation | (empty) |
| `GITHUB_REPO` | Target GitHub repository (`owner/repo`) | (empty) |
| `MODEL_BASE_URL` | LLM API Base URL | `http://127.0.0.1:18787/openai` |
| `MODEL_NAME` | LLM model name | `gemini-3.1-flash-lite` |
| `TIRION_CMD` | Command for Tirion CLI | `tirion` |
| `NIGHTCREW_MAX_ISSUES` | Max issues to process per run | `10` |
| `NIGHTCREW_DRY_RUN` | Dry-run mode (`1` or `0`) | `1` (unless --live specified) |
| `NIGHTCREW_PACE_MS` | Delay between fixing issues (ms) | `0` |

## SonarQube Cloud Setup Steps
1. Create a project on SonarQube Cloud linked to your GitHub repository.
2. Generate a user token in SonarQube Cloud account security settings.
3. Add `SONAR_TOKEN` as a GitHub repository secret.
4. Configure `sonar-project.properties` with your project key and organization.
5. Copy `docs/sonar-workflow.yml` to `.github/workflows/sonar.yml` (kept as a template because the pushing token lacked the `workflow` scope).

## Limitations
- Live PR creation requires valid GitHub credentials and open permissions.
- Complex architectural refactorings flagged by SonarQube may require human decision-making (automatically skipped or marked as needs-human).

## Built With
- **Tirion**: Autonomous coding agent CLI framework
- **Omega**: Agentic workflow orchestration engine (`@future-agi/omega-core`)
- **WeMakeDevs Night Shift Hackathon**
