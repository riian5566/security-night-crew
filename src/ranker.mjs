export function rankIssues(issues, { maxIssues = 10 } = {}) {
  const typeWeight = { VULNERABILITY: 40, SECURITY_HOTSPOT: 30, BUG: 20, CODE_SMELL: 10 };
  const sevWeight = { BLOCKER: 5, CRITICAL: 4, MAJOR: 3, MINOR: 2, INFO: 1 };

  const scored = issues.map(i => ({
    issue: i,
    score: (typeWeight[i.type] || 0) + (sevWeight[i.severity] || 0)
  }));

  const queue = [];
  const skipped = [];

  for (const item of scored) {
    if (/needs product decision|breaking change/i.test(item.issue.message)) {
      skipped.push({ issue: item.issue, reason: 'needs product decision or breaking change' });
    } else {
      queue.push(item);
    }
  }

  // Stable sort desc by score
  queue.sort((a, b) => b.score - a.score || a.issue.key.localeCompare(b.issue.key));

  const finalQueue = [];
  for (let i = 0; i < queue.length; i++) {
    if (finalQueue.length < maxIssues) {
      finalQueue.push(queue[i]);
    } else {
      skipped.push({ issue: queue[i].issue, reason: 'over nightly limit' });
    }
  }

  return { queue: finalQueue, skipped };
}
