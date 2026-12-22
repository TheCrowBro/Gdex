#!/usr/bin/env node
// Runs the browser specs in tests/specs against a scratch copy of Tourbook served on localhost.
// Each spec prints PASS / FAIL lines; the run fails if any FAIL appears or a spec crashes.
//   node tests/run.mjs            every spec
//   node tests/run.mjs songs 20-  only specs whose file name contains one of the words
//   TOURBOOK_PART=2/3 node tests/run.mjs   the second of three parts (every third spec): run every part for the whole suite
import { spawn } from 'node:child_process';
import { readdirSync, mkdirSync, rmSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scratchCopy, serve } from './lib.mjs';

const here = dirname(fileURLToPath(import.meta.url)), app = resolve(here, '..');
const only = process.argv.slice(2);
const root = scratchCopy(app);
const out = join(here, 'output'); mkdirSync(out, { recursive: true });
const clean = () => { try { rmSync(root, { recursive: true, force: true }); } catch { /* already gone */ } };
process.on('SIGINT', () => { clean(); process.exit(130); }); process.on('SIGTERM', () => { clean(); process.exit(143); });
const server = await serve(root);
const url = `http://localhost:${server.address().port}/`;
let failed = 0, passed = 0;
const [part, parts] = (process.env.TOURBOOK_PART || '1/1').split('/').map(Number);
if (!(Number.isInteger(parts) && Number.isInteger(part) && part >= 1 && part <= parts)) { console.error(`TOURBOOK_PART is "${process.env.TOURBOOK_PART}": write it as 2/3`); server.close(); clean(); process.exit(1); }
for (const f of readdirSync(join(here, 'specs')).filter(n => /\.(c?js|mjs)$/.test(n)).sort().filter((_, i) => i % parts === part - 1)) {
  if (only.length && !only.some(o => f.includes(o))) continue;
  process.stdout.write(`\n=== ${f} ===\n`);
  const code = await new Promise(res => {
    const child = spawn(process.execPath, [join(here, 'specs', f)], { env: { ...process.env, LANG: process.env.LANG || 'C.UTF-8', LC_ALL: process.env.LC_ALL || 'C.UTF-8', S: out, TOURBOOK_ROOT: root, TOURBOOK_URL: url }, stdio: ['ignore', 'pipe', 'inherit'] });
    child.stdout.on('data', d => { const t = String(d); process.stdout.write(t); passed += (t.match(/^PASS /gm) || []).length; failed += (t.match(/^FAIL /gm) || []).length; });
    child.on('close', res);
  });
  if (code !== 0) { failed++; console.log(`(spec exited with code ${code})`); }
}
server.close();
clean();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
