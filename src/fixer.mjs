import { createShellSubagentProfile, LocalSandbox } from '@future-agi/omega-core';
import path from 'node:path';
import process from 'node:process';

export function buildFixerProfile(config) {
  const fixerCliPath = path.resolve(path.dirname(new URL(import.meta.url).pathname), 'fixer-cli.mjs');
  return createShellSubagentProfile({
    id: 'fixer',
    name: 'TirionFixer',
    command: process.execPath,
    args: [fixerCliPath],
    env: {
      TIRION_CMD: config.tirionCmd || 'tirion',
      NIGHTCREW_TARGET_DIR: config.targetDir || process.cwd(),
      PATH: process.env.PATH || ''
    },
    timeoutMs: 30 * 60 * 1000
  });
}

export async function fixIssue({ issue, config, runDir, logger, supervisor, profile }) {
  if (config.dryRun || config.offline) {
    logger.info('Dry-run or offline mode: simulating fix', { key: issue.key });
    return { status: 'simulated', exitCode: 0, stdoutTail: 'Simulated successful remediation' };
  }

  const task = `Fix issue ${issue.key} (rule ${issue.rule}): ${issue.message} in ${issue.component} at line ${issue.line}. Make minimal diff, run npm test, do not commit or push.`;
  
  try {
    const s = await supervisor.start({
      task,
      profile: profile || buildFixerProfile(config),
      sandbox: new LocalSandbox({ mode: 'local', root: config.targetDir || process.cwd(), inheritEnv: false })
    });
    const done = await supervisor.wait(s.id);
    const exitCode = done.exitCode ?? (done.status === 'completed' ? 0 : 1);
    const stdoutTail = (done.stdout || '').slice(-2000);
    return {
      status: exitCode === 0 ? 'fixed' : 'failed',
      exitCode,
      stdoutTail
    };
  } catch (err) {
    logger.error('Fixer supervisor execution error', { key: issue.key, error: err.message });
    return { status: 'failed', exitCode: 1, stdoutTail: err.message };
  }
}
