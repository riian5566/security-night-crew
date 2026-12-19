import test from 'node:test';
import assert from 'node:assert';
import { loadConfig } from '../src/config.mjs';

test('config flag and env parsing', () => {
  const cfg1 = loadConfig({ SONAR_TOKEN: 'abc', NIGHTCREW_DRY_RUN: '1' }, ['--offline', '--max-issues', '5']);
  assert.strictEqual(cfg1.offline, true);
  assert.strictEqual(cfg1.dryRun, true);
  assert.strictEqual(cfg1.maxIssues, 5);

  const cfg2 = loadConfig({ SONAR_TOKEN: 'abc', GITHUB_TOKEN: 'gh_token' }, ['--run-dir', 'runs/custom', '--live']);
  assert.strictEqual(cfg2.offline, false);
  assert.strictEqual(cfg2.dryRun, false);
  assert.strictEqual(cfg2.runDir, 'runs/custom');

  const cfg3 = loadConfig({ NIGHTCREW_PACE_MS: '500' }, []);
  assert.strictEqual(cfg3.paceMs, 500);

  const cfg4 = loadConfig({ NIGHTCREW_PACE_MS: 'invalid' }, []);
  assert.strictEqual(cfg4.paceMs, 1000);
});
