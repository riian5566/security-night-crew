import test from 'node:test';
import assert from 'node:assert';
import { rankIssues } from '../src/ranker.mjs';

test('ranks issues by type and severity with stable sort and filters', () => {
  const issues = [
    { key: 'ISSUE-1', type: 'CODE_SMELL', severity: 'MINOR', message: 'normal smell' },
    { key: 'ISSUE-2', type: 'BUG', severity: 'CRITICAL', message: 'critical bug' },
    { key: 'ISSUE-3', type: 'VULNERABILITY', severity: 'BLOCKER', message: 'blocker vuln' },
    { key: 'ISSUE-4', type: 'CODE_SMELL', severity: 'MAJOR', message: 'This issue needs product decision' }
  ];

  const { queue, skipped } = rankIssues(issues, { maxIssues: 2 });
  assert.strictEqual(queue.length, 2);
  assert.strictEqual(queue[0].issue.key, 'ISSUE-3'); // VULNERABILITY (40) + BLOCKER (5) = 45
  assert.strictEqual(queue[1].issue.key, 'ISSUE-2'); // BUG (20) + CRITICAL (4) = 24
  assert.strictEqual(skipped.length, 2); // ISSUE-4 (product decision) + ISSUE-1 (overflow)
});
