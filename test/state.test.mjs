import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { loadState, saveState, markIssue, isDone, branchForIssue } from '../src/state.mjs';

test('state management operations', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nightcrew-state-'));
  
  const state = loadState(tmpDir);
  assert.deepStrictEqual(state, {});

  markIssue(state, 'SEED-1', { status: 'fixed', branch: 'nightcrew/seed-1' });
  saveState(tmpDir, state);

  const reloaded = loadState(tmpDir);
  assert.strictEqual(reloaded['SEED-1'].status, 'fixed');
  assert.strictEqual(isDone(reloaded, 'SEED-1'), true);
  assert.strictEqual(isDone(reloaded, 'SEED-2'), false);
  assert.strictEqual(branchForIssue('SEED-1'), 'nightcrew/seed-1');
});

test('branchForIssue sanitization', () => {
  assert.strictEqual(branchForIssue('ABC-123'), 'nightcrew/abc-123');
  assert.strictEqual(branchForIssue('!@#$%^&*()'), 'nightcrew/----------');
  assert.strictEqual(branchForIssue('issue with spaces'), 'nightcrew/issue-with-spaces');
  assert.strictEqual(branchForIssue('UPPER/CASE'), 'nightcrew/upper-case');
});
