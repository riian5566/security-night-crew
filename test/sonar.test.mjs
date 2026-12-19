import test from 'node:test';
import assert from 'node:assert';
import { normalizeIssue, SonarClient } from '../src/sonar.mjs';

test('normalizeIssue and SonarClient searchIssues', async () => {
  const raw = { key: 'AW123', rule: 'js:S1', severity: 'CRITICAL', type: 'BUG', component: 'src/a.js', line: 10, message: 'msg' };
  const norm = normalizeIssue(raw);
  assert.strictEqual(norm.key, 'AW123');
  assert.strictEqual(norm.line, 10);

  let fetchedUrl = '';
  const fakeFetch = async (url) => {
    fetchedUrl = url;
    return {
      ok: true,
      json: async () => ({ issues: [raw] })
    };
  };

  const client = new SonarClient({
    hostUrl: 'https://sonarcloud.io',
    token: 'token123',
    projectKey: 'my-proj',
    organization: 'my-org',
    fetchImpl: fakeFetch
  });

  const res = await client.searchIssues();
  assert.strictEqual(res.issues.length, 1);
  assert.strictEqual(res.issues[0].key, 'AW123');
  assert.ok(fetchedUrl.includes('/api/issues/search?componentKeys=my-proj'));
  assert.ok(fetchedUrl.includes('organization=my-org'));
});

test('SonarClient error handling', async () => {
  const fakeFetch = async () => ({
    ok: false,
    status: 404,
    statusText: 'Not Found'
  });

  const client = new SonarClient({
    hostUrl: 'https://sonarcloud.io',
    token: 'token123',
    projectKey: 'my-proj',
    organization: 'my-org',
    fetchImpl: fakeFetch
  });

  await assert.rejects(
    async () => await client.searchIssues(),
    /Sonar API error: 404/
  );
});
