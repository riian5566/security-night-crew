import { strict as assert } from 'node:assert';
import { buildFixerProfile, fixIssue } from '../src/fixer.mjs';

// Test buildFixerProfile shape
{
  const config = { targetDir: '/tmp/test' };
  const profile = buildFixerProfile(config);
  assert.equal(typeof profile, 'object');
  assert.equal(profile.id, 'fixer');
  assert.equal(profile.name, 'TirionFixer');
  assert.ok(Array.isArray(profile.args));
  assert.equal(profile.env.NIGHTCREW_TARGET_DIR, '/tmp/test');
  assert.equal(profile.command, process.execPath);
}

// Test fixIssue dry-run
{
  const issue = { key: 'ISSUE-123', rule: 'RULE-1', message: 'Test message', component: 'test', line: 1 };
  const config = { dryRun: true };
  const logger = { info: () => {} };
  
  const result = await fixIssue({ issue, config, logger });
  assert.equal(result.status, 'simulated');
  assert.equal(result.exitCode, 0);
  assert.equal(result.stdoutTail, 'Simulated successful remediation');
}

console.log('Tests passed!');
