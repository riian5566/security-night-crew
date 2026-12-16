import { loadConfig } from './config.mjs';
import { runCrew } from './crew.mjs';
import { writeSeedIssues } from './seed.mjs';
import { rankIssues } from './ranker.mjs';
import fs from 'node:fs';
import path from 'node:path';

const config = loadConfig();

if (config.seedOnly) {
  writeSeedIssues(config.runDir);
  const issues = JSON.parse(fs.readFileSync(path.join(config.runDir, 'seed.json'), 'utf8'));
  const ranked = rankIssues(issues, { maxIssues: config.maxIssues });
  fs.writeFileSync(path.join(config.runDir, 'queue.json'), JSON.stringify(ranked, null, 2));
  console.log(`Seed issues written and ranked to ${config.runDir}/queue.json`);
  process.exit(0);
}

process.on('SIGINT', () => {
  console.log('\n[Nightcrew] Interrupted (SIGINT). Checkpoint on disk, rerun to resume.');
  process.exit(130);
});

process.on('SIGTERM', () => {
  console.log('\n[Nightcrew] Terminated (SIGTERM). Checkpoint on disk, rerun to resume.');
  process.exit(143);
});

runCrew(config)
  .then(res => {
    console.log(`[Nightcrew] Completed successfully. Report written to ${res.reportPath}`);
    process.exit(0);
  })
  .catch(err => {
    console.error('[Nightcrew] Fatal error:', err);
    process.exit(1);
  });
