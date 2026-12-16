import { spawn } from 'node:child_process';
import process from 'node:process';
import path from 'node:path';
import fs from 'node:fs';

const task = await new Promise((resolve) => {
  let data = '';
  process.stdin.on('data', chunk => data += chunk);
  process.stdin.on('end', () => resolve(data));
});

const cmd = process.env.TIRION_CMD || 'tirion';
if (!/^[A-Za-z0-9._-]+$/.test(cmd) && !path.isAbsolute(cmd)) {
  console.error('Invalid TIRION_CMD');
  process.exit(127);
}

const rawExtraArgs = process.env.TIRION_EXTRA_ARGS || '';
const extraArgs = [];
if (rawExtraArgs) {
  const parts = rawExtraArgs.split(' ');
  for (const part of parts) {
    if (/^--[a-z][a-z-]*$/.test(part) || /^--[a-z][a-z-]*=[A-Za-z0-9._\/:-]+$/.test(part)) {
      extraArgs.push(part);
    }
  }
}

const args = ['--prompt', task.trim(), ...extraArgs];
let cwd = process.cwd();
if (process.env.NIGHTCREW_TARGET_DIR) {
  const resolved = path.resolve(process.env.NIGHTCREW_TARGET_DIR);
  if (!resolved.startsWith(process.cwd())) {
    console.error('Invalid NIGHTCREW_TARGET_DIR');
    process.exit(127);
  }
  cwd = resolved;
}

const child = spawn(cmd, args, { stdio: 'inherit', env: process.env, cwd, shell: false });

child.on('exit', (code) => {
  process.exit(code !== null ? code : 0);
});

child.on('error', (err) => {
  console.error(`Failed to spawn Tirion binary (${cmd}):`, err.message);
  process.exit(127);
});
