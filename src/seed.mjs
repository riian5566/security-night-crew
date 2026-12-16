import fs from 'node:fs';
import path from 'node:path';

export const SEED_ISSUES = [
  { key: 'SEED-1', rule: 'javascript:S1125', severity: 'MAJOR', type: 'CODE_SMELL', component: 'src/target/sample.mjs', line: 4, message: 'Remove unnecessary boolean literal or comparison.' },
  { key: 'SEED-2', rule: 'javascript:S112', severity: 'CRITICAL', type: 'BUG', component: 'src/target/sample.mjs', line: 9, message: 'Do not throw generic Error objects, use specialized error classes.' },
  { key: 'SEED-3', rule: 'javascript:S1871', severity: 'MINOR', type: 'CODE_SMELL', component: 'src/target/sample.mjs', line: 12, message: 'Unused local variable x.' },
  { key: 'SEED-4', rule: 'javascript:S2143', severity: 'BLOCKER', type: 'VULNERABILITY', component: 'src/target/sample.mjs', line: 15, message: 'ParseInt without radix parameter.' },
  { key: 'SEED-5', rule: 'javascript:S3358', severity: 'MAJOR', type: 'CODE_SMELL', component: 'src/target/sample.mjs', line: 18, message: 'This issue needs product decision before proceeding with architecture changes.' },
  { key: 'SEED-6', rule: 'javascript:S3776', severity: 'CRITICAL', type: 'SECURITY_HOTSPOT', component: 'src/target/sample.mjs', line: 22, message: 'Refactor code to reduce cognitive complexity.' },
  { key: 'SEED-7', rule: 'javascript:S1481', severity: 'INFO', type: 'CODE_SMELL', component: 'src/target/sample.mjs', line: 25, message: 'Remove unused function parameter.' },
  { key: 'SEED-8', rule: 'javascript:S1313', severity: 'MAJOR', type: 'BUG', component: 'src/target/sample.mjs', line: 28, message: 'Fix hardcoded credentials or sensitive endpoint.' }
];

export function writeSeedIssues(runDir) {
  fs.mkdirSync(runDir, { recursive: true });
  fs.writeFileSync(path.join(runDir, 'seed.json'), JSON.stringify(SEED_ISSUES, null, 2));
}
