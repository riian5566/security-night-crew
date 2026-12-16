import fs from 'node:fs';
import path from 'node:path';

export function buildReport({ date, queue = [], skipped = [], results = [], startedAt, finishedAt, modelName, agentNote }) {
  const fixedList = results.filter(r => r.status === 'fixed' || r.status === 'pr-opened' || r.status === 'simulated');
  const needsHumanList = results.filter(r => r.status === 'needs-human');
  const failedList = results.filter(r => r.status === 'failed');

  let md = `# Morning Report: ${date}

## Summary
- **Started At**: ${startedAt || 'N/A'}
- **Finished At**: ${finishedAt || new Date().toISOString()}
- **Model**: ${modelName || 'default'}
- **Queued Issues**: ${queue.length}
- **Fixed / Simulated**: ${fixedList.length}
- **Needs Human**: ${needsHumanList.length}
- **Skipped**: ${skipped.length}
- **Failed**: ${failedList.length}

`;

  if (agentNote) {
    md += `## Agent Executive Summary\n\n> ${agentNote.trim()}\n\n`;
  }

  md += `## Fixed & PRs / Simulated\n\n`;
  if (fixedList.length === 0) {
    md += `*None*\n\n`;
  } else {
    md += `| Key | Rule | Severity | Status | PR / Details |\n|---|---|---|---|---|\n`;
    for (const r of fixedList) {
      const issue = r.issue || {};
      md += `| ${r.key} | ${issue.rule || 'N/E'} | ${issue.severity || 'N/E'} | **${r.status}** | ${r.prUrl ? `[PR](${r.prUrl})` : (r.message || 'Done')} |\n`;
    }
    md += `\n`;
  }

  md += `## Needs Human Attention\n\n`;
  if (needsHumanList.length === 0 && failedList.length === 0) {
    md += `*None*\n\n`;
  } else {
    md += `| Key | Rule | Status | Reasons / Error |\n|---|---|---|---|\n`;
    for (const r of [...needsHumanList, ...failedList]) {
      const issue = r.issue || {};
      md += `| ${r.key} | ${issue.rule || 'N/E'} | **${r.status}** | ${(r.reasons || [r.message]).join(', ')} |\n`;
    }
    md += `\n`;
  }

  md += `## Skipped Issues\n\n`;
  if (skipped.length === 0) {
    md += `*None*\n\n`;
  } else {
    md += `| Key | Rule | Reason |\n|---|---|---|\n`;
    for (const s of skipped) {
      const issue = s.issue || s;
      md += `| ${issue.key} | ${issue.rule || 'N/E'} | ${s.reason || 'Skipped'} |\n`;
    }
    md += `\n`;
  }

  md += `## Honest Failures\n\n`;
  if (failedList.length === 0) {
    md += `*None*\n\n`;
  } else {
    for (const f of failedList) {
      md += `- **${f.key}**: ${(f.reasons || []).join('; ') || f.message || 'Unknown failure'}\n`;
    }
    md += `\n`;
  }

  md += `## Next Steps\n\n1. Review open pull requests and verify test suites.\n2. Address any items requiring human product decisions.\n3. Check \`events.jsonl\` for complete telemetry.\n`;

  return md;
}

export function writeMorningReport({ runDir, ...options }) {
  fs.mkdirSync(runDir, { recursive: true });
  const content = buildReport(options);
  const filePath = path.join(runDir, 'morning-report.md');
  fs.writeFileSync(filePath, content, 'utf8');
  return filePath;
}
