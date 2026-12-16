#!/usr/bin/env node
// Pull-the-plug test: start a crew job, SIGKILL it mid-fix-queue, restart,
// and verify it resumes from the Omega checkpoint without repeating
// finished steps or finished issues.
//
// Usage: node scripts/pull-the-plug.mjs
// Run dir is automatically determined as runs/pull-the-plug-<today>.
// Evidence (events.jsonl, checkpoints.jsonl, issues-state snapshots, summary.md) 
// lands in runs/pull-the-plug-<today>.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const today = new Date().toISOString().slice(0, 10);
const runName = `pull-the-plug-${today}`;

if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(runName) || runName.includes('..')) {
  console.error('Invalid run name');
  process.exit(2);
}

const runsDir = path.join(process.cwd(), 'runs');
const runDir = path.join(runsDir, runName);

if (!runDir.startsWith(runsDir + path.sep)) {
  console.error('Invalid run directory');
  process.exit(2);
}

const paceMs = 3000;
const maxIssues = 6;

if (fs.existsSync(runDir)) {
  fs.rmSync(runDir, { recursive: true, force: true });
}
fs.mkdirSync(runDir, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => new Date().toISOString();

function startCrew(logName) {
  const log = fs.createWriteStream(path.join(runDir, logName));
  const child = spawn(process.execPath, [
    'src/cli.mjs', '--offline', '--dry-run',
    '--run-dir', runDir, '--max-issues', String(maxIssues)
  ], {
    shell: false,
    env: {
      PATH: '/usr/local/bin:/usr/bin:/bin',
      HOME: process.env.HOME,
      NIGHTCREW_PACE_MS: String(paceMs)
    }
  });
  child.stdout.pipe(log);
  child.stderr.pipe(log);
  return child;
}

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

const timeline = [];
const mark = (msg) => {
  timeline.push(`- ${now()} ${msg}`);
  console.log(msg.replace(runDir, '<run-dir>'));
};

// --- Phase 1: run until at least 2 issues are done, then SIGKILL. ---
mark(`phase 1: starting crew (offline, pace ${paceMs}ms, max ${maxIssues} issues)`);
const first = startCrew('phase1.log');
let doneBeforeKill = [];
for (let i = 0; i < 120; i++) {
  await sleep(500);
  const state = readJson(path.join(runDir, 'issues-state.json'), {});
  doneBeforeKill = Object.entries(state)
    .filter(([, v]) => ['simulated', 'fixed', 'pr-opened', 'skipped'].includes(v.status))
    .map(([k]) => k);
  if (doneBeforeKill.length >= 2) break;
}
if (doneBeforeKill.length < 2) {
  first.kill('SIGKILL');
  console.error('FAIL: fewer than 2 issues finished before kill window');
  process.exit(1);
}
const checkpointBeforeKill = readJson(path.join(runDir, 'checkpoint.json'), {});
fs.copyFileSync(path.join(runDir, 'issues-state.json'),
  path.join(runDir, 'issues-state.before-kill.json'));
fs.copyFileSync(path.join(runDir, 'checkpoint.json'),
  path.join(runDir, 'checkpoint.before-kill.json'));
mark(`phase 1: ${doneBeforeKill.length} issues done (${doneBeforeKill.join(', ')}), ` +
  `checkpoint superstep ${checkpointBeforeKill.checkpoint?.superstep} ` +
  `next=${JSON.stringify(checkpointBeforeKill.checkpoint?.nextNodeIds)} — SIGKILL pid ${first.pid}`);
first.kill('SIGKILL');
await new Promise((r) => first.on('exit', r));
mark('phase 1: process killed (SIGKILL, no cleanup handlers ran)');

// --- Phase 2: restart with the same run dir; must resume, not restart. ---
await sleep(1000);
mark('phase 2: restarting crew with same run dir');
const second = startCrew('phase2.log');
const exitCode = await new Promise((r) => second.on('exit', r));
mark(`phase 2: crew exited with code ${exitCode}`);

// --- Verify. ---
const events = fs.readFileSync(path.join(runDir, 'events.jsonl'), 'utf8')
  .trim().split('\n').map((l) => JSON.parse(l));
const checkpoints = fs.readFileSync(path.join(runDir, 'checkpoints.jsonl'), 'utf8')
  .trim().split('\n').map((l) => JSON.parse(l));
const finalState = readJson(path.join(runDir, 'issues-state.json'), {});
const finalCheckpoint = readJson(path.join(runDir, 'checkpoint.json'), {});

const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok, detail });

check('resumed from checkpoint (not a fresh run)',
  events.some((e) => e.msg === 'Resuming workflow from checkpoint'),
  'events.jsonl contains "Resuming workflow from checkpoint"');
check('scan/rank steps not repeated after kill',
  events.filter((e) => e.msg === 'Scan source and count').length === 1 &&
  events.filter((e) => e.msg === 'Ranked counts').length === 1,
  'scan and rank each ran exactly once across both phases');
for (const key of doneBeforeKill) {
  check(`finished issue ${key} not re-fixed`,
    events.filter((e) => e.msg === 'Starting fix for issue' && e.key === key).length === 1 &&
    events.some((e) => e.msg === 'Issue already done, not repeating' && e.key === key),
    `"Starting fix" x1, then "already done, not repeating" on resume`);
}
check('all queued issues finished after resume',
  Object.keys(finalState).length >= maxIssues &&
  Object.values(finalState).every((v) => v.status === 'simulated'),
  `${Object.keys(finalState).length} issues in final state, all simulated`);
check('final checkpoint phase is finished',
  finalCheckpoint.checkpoint?.phase === 'finished',
  `phase=${finalCheckpoint.checkpoint?.phase} superstep=${finalCheckpoint.checkpoint?.superstep}`);
check('morning report written',
  fs.existsSync(path.join(runDir, 'morning-report.md')), 'morning-report.md exists');
check('phase 2 exit code 0', exitCode === 0, `exit=${exitCode}`);

const passed = checks.every((c) => c.ok);
const summary = [
  `# Pull-the-plug test — ${today}`,
  '',
  'Crew job (Omega workflow, offline seed issues, dry-run fixes) killed with',
  'SIGKILL mid-fix-queue, then restarted with the same run directory.',
  'Resume uses the Omega library checkpoint saver (`onCheckpoint`,',
  'write-through tmp+rename, durability sync) plus per-issue state',
  '(`issues-state.json`) so finished work is never repeated.',
  '',
  '## Timeline',
  ...timeline,
  '',
  `Checkpoint at kill: superstep ${checkpointBeforeKill.checkpoint?.superstep}, ` +
    `completed=${JSON.stringify(checkpointBeforeKill.checkpoint?.completedNodeIds)}, ` +
    `next=${JSON.stringify(checkpointBeforeKill.checkpoint?.nextNodeIds)}`,
  `Issues done before kill: ${doneBeforeKill.join(', ')}`,
  `Checkpoint supersteps recorded: ${checkpoints.map((c) => c.superstep).join(' -> ')}`,
  '',
  '## Checks',
  ...checks.map((c) => `- [${c.ok ? 'x' : ' '}] ${c.name} — ${c.detail}`),
  '',
  `**Result: ${passed ? 'PASS' : 'FAIL'}**`,
  ''
].join('\n');
fs.writeFileSync(path.join(runDir, 'summary.md'), summary);
console.log('Test result: ' + (passed ? 'PASS' : 'FAIL'));
console.log('Check results:');
checks.forEach(c => console.log(`- ${c.name}: ${c.ok ? 'OK' : 'FAIL'}`));
process.exit(passed ? 0 : 1);
