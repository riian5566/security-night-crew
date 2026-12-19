import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createLogger, heartbeat } from '../src/log.mjs';

test('createLogger logs to events.jsonl', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'log-test-'));
  try {
    const logger = createLogger(tmpDir);
    logger.info('test message', { key: 'value' });

    const logFile = path.join(tmpDir, 'events.jsonl');
    assert.strictEqual(fs.existsSync(logFile), true);
    
    const lines = fs.readFileSync(logFile, 'utf8').trim().split('\n');
    assert.strictEqual(lines.length, 1);
    
    const entry = JSON.parse(lines[0]);
    assert.strictEqual(entry.msg, 'test message');
    assert.strictEqual(entry.key, 'value');
    assert.strictEqual(entry.level, 'info');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('createLogger initialized logger persists logs', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'log-test-'));
  try {
    const logger = createLogger(tmpDir);
    logger.info('first');
    logger.warn('second');
    
    const lines = fs.readFileSync(path.join(tmpDir, 'events.jsonl'), 'utf8').trim().split('\n');
    assert.strictEqual(lines.length, 2);
    assert.strictEqual(JSON.parse(lines[0]).msg, 'first');
    assert.strictEqual(JSON.parse(lines[1]).msg, 'second');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('heartbeat writes heartbeat.json', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'heartbeat-test-'));
  try {
    heartbeat(tmpDir, { status: 'running' });

    const file = path.join(tmpDir, 'heartbeat.json');
    assert.strictEqual(fs.existsSync(file), true);
    
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.strictEqual(data.status, 'running');
    assert.strictEqual(typeof data.ts, 'string');
    assert.strictEqual(data.pid, process.pid);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('heartbeat updates timestamp on consecutive calls', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'heartbeat-test-'));
  try {
    heartbeat(tmpDir, { step: 1 });
    const first = JSON.parse(fs.readFileSync(path.join(tmpDir, 'heartbeat.json'), 'utf8'));
    
    await new Promise(r => setTimeout(r, 10)); // Ensure timestamp changes
    
    heartbeat(tmpDir, { step: 2 });
    const second = JSON.parse(fs.readFileSync(path.join(tmpDir, 'heartbeat.json'), 'utf8'));
    
    assert.strictEqual(second.step, 2);
    assert.notStrictEqual(first.ts, second.ts);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
