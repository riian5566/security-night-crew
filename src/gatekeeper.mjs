import { spawnSync } from 'node:child_process';

export function evaluateGate({ testsPassed, qualityGate, issueResolved, dryRun }) {
  const reasons = [];
  if (dryRun) reasons.push('dry-run mode active');
  if (testsPassed !== true) {
    if (testsPassed === false) reasons.push('tests failed');
    else reasons.push('tests not passed (failed or unknown/skipped)');
  }
  if (qualityGate !== true) {
    if (qualityGate === false) reasons.push('Sonar quality gate not green');
    else reasons.push('quality gate not verified green (null/unknown)');
  }
  if (issueResolved !== true) {
    if (issueResolved === false) reasons.push('issue still open');
    else reasons.push('issue not verified resolved (null/unknown)');
  }
  
  return { 
    openPr: !dryRun && testsPassed === true && qualityGate === true && issueResolved === true, 
    reasons 
  };
}

export function runTests(config) {
  if (config.dryRun) {
    return { passed: null, skipped: true, stdoutTail: 'Tests skipped in dry-run' };
  }
  const targetDir = config.targetDir || process.cwd();
  const res = spawnSync('npm', ['test'], { 
    cwd: targetDir, 
    encoding: 'utf8', 
    env: {
      PATH: '/usr/local/bin:/usr/bin:/bin',
      HOME: process.env.HOME
    } 
  });
  const passed = res.status === 0;
  const stdoutTail = (res.stdout + '\n' + res.stderr).slice(-2000);
  return { passed, skipped: false, stdoutTail };
}

export async function openPullRequest({ config, issue, branch, fetchImpl = globalThis.fetch }) {
  const gh = config.github || {};
  if (!gh.token || !gh.repo) {
    throw new Error('GitHub token or repository not configured');
  }

  const [owner, repo] = gh.repo.split('/');
  const apiBase = `https://api.github.com/repos/${owner}/${repo}`;
  const headers = {
    Authorization: `Bearer ${gh.token}`,
    Accept: 'vnd.github+json',
    'User-Agent': 'security-night-crew'
  };

  // Check existing PRs for branch first (idempotent)
  const listRes = await fetchImpl(`${apiBase}/pulls?head=${owner}:${branch}&state=open`, { headers });
  if (listRes.ok) {
    const prs = await listRes.json();
    if (prs && prs.length > 0) {
      return { url: prs[0].html_url, created: false };
    }
  }

  // Create PR
  const createRes = await fetchImpl(`${apiBase}/pulls`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: `nightcrew: fix ${issue.key} ${issue.rule}`,
      head: branch,
      base: 'main',
      body: `Automated fix by Nightcrew for SonarQube issue ${issue.key}.\n\nRule: ${issue.rule}\nMessage: ${issue.message}`
    })
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`GitHub API error creating PR: ${createRes.status} ${errText}`);
  }

  const prData = await createRes.json();
  return { url: prData.html_url, created: true };
}
