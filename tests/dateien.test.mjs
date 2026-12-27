// Dateiliste des Service Workers und Syntax der eigenen Programme
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const root = new URL('../', import.meta.url), own = readdirSync(root).filter(f => f.endsWith('.js'));
const read = f => readFileSync(new URL(f, root), 'utf8');

test('Jede Datei aus FILES in sw.js gibt es', () => {
  const files = JSON.parse(read('sw.js').match(/const FILES = (\[.*?\]);/s)[1]);
  assert.ok(files.length > 10); assert.equal(new Set(files).size, files.length, 'doppelte Einträge');
  assert.deepEqual(files.filter(f => !existsSync(new URL(f === './' ? 'index.html' : f, root))), []);
  assert.deepEqual(own.filter(f => f !== 'sw.js' && !files.includes(f)), [], 'eigenes Programm fehlt in FILES');
});

// sw.js und pcm.js sind klassische Skripte, der Rest Module
for (const f of own) test(`Syntax: ${f}`, () => {
  const type = /^(sw|pcm)\.js$/.test(f) ? 'commonjs' : 'module';
  const r = spawnSync(process.execPath, ['--check', `--input-type=${type}`, '-'], { input: read(f), encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});
