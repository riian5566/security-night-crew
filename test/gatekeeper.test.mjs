import test from 'node:test';
import assert from 'node:assert';
import { evaluateGate } from '../src/gatekeeper.mjs';

test('gatekeeper evaluation matrix with strict null handling', () => {
  const r1 = evaluateGate({ testsPassed: true, qualityGate: true, issueResolved: true, dryRun: false });
  assert.strictEqual(r1.openPr, true);

  const r2 = evaluateGate({ testsPassed: true, qualityGate: null, issueResolved: true, dryRun: false });
  assert.strictEqual(r2.openPr, false);
  assert.ok(r2.reasons.some(r => r.includes('quality gate')));

  const r3 = evaluateGate({ testsPassed: null, qualityGate: true, issueResolved: true, dryRun: false });
  assert.strictEqual(r3.openPr, false);
  assert.ok(r3.reasons.some(r => r.includes('tests not passed')));

  const r4 = evaluateGate({ testsPassed: true, qualityGate: true, issueResolved: null, dryRun: false });
  assert.strictEqual(r4.openPr, false);
  assert.ok(r4.reasons.some(r => r.includes('issue not verified')));

  const r5 = evaluateGate({ testsPassed: true, qualityGate: true, issueResolved: true, dryRun: true });
  assert.strictEqual(r5.openPr, false);
  assert.ok(r5.reasons.some(r => r.includes('dry-run')));
});
