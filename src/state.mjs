import fs from 'node:fs';
import path from 'node:path';

export function loadState(runDir) {
  const file = path.join(runDir, 'issues-state.json');
  if (!fs.existsSync(file)) return {};
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (_e) {
    return {};
  }
}

export function saveState(runDir, state) {
  fs.mkdirSync(runDir, { recursive: true });
  const file = path.join(runDir, 'issues-state.json');
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, file);
}

export function markIssue(state, key, patch) {
  state[key] = {
    ...(state[key] || {}),
    ...patch,
    updatedAt: new Date().toISOString()
  };
  return state[key];
}

export function isDone(state, key) {
  return ['fixed', 'pr-opened', 'skipped', 'simulated'].includes(state[key]?.status);
}

export function branchForIssue(key) {
  return `nightcrew/${key.toLowerCase().replace(/[^a-z0-9_-]/g, '-')}`;
}
