import fs from 'node:fs';
import path from 'node:path';

export function createLogger(runDir) {
  fs.mkdirSync(runDir, { recursive: true });
  const logFile = path.join(runDir, 'events.jsonl');
  return {
    info: (msg, data = {}) => {
      const entry = { ts: new Date().toISOString(), level: 'info', msg, ...data };
      fs.appendFileSync(logFile, JSON.stringify(entry) + '\n');
      console.log(`[${entry.ts}] [INFO] ${msg}`, data ? JSON.stringify(data) : '');
    },
    warn: (msg, data = {}) => {
      const entry = { ts: new Date().toISOString(), level: 'warn', msg, ...data };
      fs.appendFileSync(logFile, JSON.stringify(entry) + '\n');
      console.warn(`[${entry.ts}] [WARN] ${msg}`, data ? JSON.stringify(data) : '');
    },
    error: (msg, data = {}) => {
      const entry = { ts: new Date().toISOString(), level: 'error', msg, ...data };
      fs.appendFileSync(logFile, JSON.stringify(entry) + '\n');
      console.error(`[${entry.ts}] [ERROR] ${msg}`, data ? JSON.stringify(data) : '');
    }
  };
}

export function heartbeat(runDir, extra = {}) {
  try {
    fs.mkdirSync(runDir, { recursive: true });
    const file = path.join(runDir, 'heartbeat.json');
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ ts: new Date().toISOString(), pid: process.pid, ...extra }, null, 2));
    fs.renameSync(tmp, file);
  } catch (_e) {}
}
