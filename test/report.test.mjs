import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { buildReport, writeMorningReport } from '../src/report.mjs';

test('report builder generates proper markdown and writes file', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nightcrew-report-'));
  const date = '2025-01-01';
  const queue = [{ issue: { key: 'SEED-1', rule: 'javascript:S1125', severity: 'MAJOR' } }];
  const skipped = [{ issue: { key: 'SEED-5', rule: 'javascript:S3358' }, reason: 'needs product decision' }];
  const results = [{ key: 'SEED-1', issue: { rule: 'javascript:S1125', severity: 'MAJOR' }, status: 'simulated' }];

  const md = buildReport({ date, queue, skipped, results, startedAt: 'now', agentNote: 'All good' });
  assert.ok(md.includes('Morning Report: 2025-01-01'));
  assert.ok(md.includes('SEED-1'));
  assert.ok(md.includes('SEED-5'));
  assert.ok(md.includes('All good'));

  const reportPath = writeMorningReport({ runDir: tmpDir, date, queue, skipped, results, startedAt: 'now' });
  assert.ok(fs.existsSync(reportPath));
  const fileContent = fs.readFileSync(reportPath, 'utf8');
  assert.ok(fileContent.includes('Morning Report'));
});
