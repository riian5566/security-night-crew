import { spawn } from 'node:child_process';
import process from 'node:process';
import path from 'node:path';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';

const task = await new Promise((resolve) => {
  let data = '';
  process.stdin.on('data', chunk => data += chunk);
  process.stdin.on('end', () => resolve(data));
});

const cmdMap = {
  tirion: 'tirion'
};

const cmd = cmdMap[process.env.TIRION_CMD];
if (!cmd) {
  console.error('Invalid TIRION_CMD. Only "tirion" is accepted.');
  process.exit(127);
}

const taskFile = path.join(process.cwd(), '.nightcrew-task.md');
fs.writeFileSync(taskFile, task, { mode: 0o600 });

const env = {};
const allowedEnvPrefixes = ['MODEL_', 'SONAR_', 'NIGHTCREW_'];
for (const [key, value] of Object.entries(process.env)) {
  if (allowedEnvPrefixes.some(prefix => key.startsWith(prefix))) {
    env[key] = value;
  }
}
env.PATH = '/usr/local/bin:/usr/bin:/bin';
env.HOME = process.env.HOME;

const args = ['--prompt', 'Read the file .nightcrew-task.md in the current directory and carry out the task described there exactly.'];

const child = spawn(cmd, args, { stdio: 'inherit', env, cwd: process.cwd(), shell: false });

const cleanup = () => {
  if (fs.existsSync(taskFile)) {
    fs.unlinkSync(taskFile);
  }
};

child.on('exit', (code) => {
  cleanup();
  process.exit(code !== null ? code : 0);
});

child.on('error', (err) => {
  cleanup();
  console.error(`Failed to spawn Tirion binary (${cmd}):`, err.message);
  process.exit(127);
});
