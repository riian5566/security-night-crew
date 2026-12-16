import { spawn } from 'node:child_process';
import process from 'node:process';

const task = await new Promise((resolve) => {
  let data = '';
  process.stdin.on('data', chunk => data += chunk);
  process.stdin.on('end', () => resolve(data));
});

const cmd = process.env.TIRION_CMD || 'tirion';
const extraArgs = process.env.TIRION_EXTRA_ARGS ? process.env.TIRION_EXTRA_ARGS.split(' ') : [];
const args = ['--prompt', task.trim(), ...extraArgs];
const cwd = process.env.NIGHTCREW_TARGET_DIR || process.cwd();

const child = spawn(cmd, args, { stdio: 'inherit', env: process.env, cwd });

child.on('exit', (code) => {
  process.exit(code !== null ? code : 0);
});

child.on('error', (err) => {
  console.error(`Failed to spawn Tirion binary (${cmd}):`, err.message);
  process.exit(127);
});
