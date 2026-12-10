// Browser check for TASK.md item 5: the status tabs, in a real browser (playwright-cli).
// Starts QuickDesk on a throwaway database, clicks the "Open" tab and counts the list.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { rmSync } from 'node:fs';

const PORT = 3210, DB = 'data/ui-check.db';
const env = { ...process.env, QUICKDESK_DB: DB, PORT: String(PORT) };
const pw = (...args) => execFileSync('playwright-cli', ['-s=uicheck', ...args], { encoding: 'utf8' });
const evalJs = (fn) => { const out = pw('eval', fn, '--raw').trim(); return out.startsWith('"') ? JSON.parse(out) : out; };
let server;

before(async () => {
  rmSync(DB, { force: true });
  execFileSync('node', ['--no-warnings', 'src/seed.js'], { env });
  server = spawn('node', ['--no-warnings', 'src/server.js'], { env, stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 1200));
  pw('open', `http://localhost:${PORT}`);
});
after(() => {
  try { pw('close'); } catch {}
  server?.kill();
  rmSync(DB, { force: true });
});

const tabText = (name) =>
  `() => [...document.querySelectorAll('[role=tab]')].find(e => e.textContent.trim().startsWith('${name}'))?.textContent.trim() ?? 'missing'`;

test('four tabs: All, Open, Pending, Closed, with counts', () => {
  assert.match(evalJs(tabText('All')), /24/);
  assert.match(evalJs(tabText('Open')), /12/);
  assert.match(evalJs(tabText('Pending')), /6/);
  assert.match(evalJs(tabText('Closed')), /6/);
});

test('clicking Open shows only the 12 open tickets', async () => {
  evalJs(`() => { [...document.querySelectorAll('[role=tab]')].find(e => e.textContent.trim().startsWith('Open')).click(); return 1; }`);
  await new Promise((r) => setTimeout(r, 600));
  assert.equal(evalJs(`() => document.querySelectorAll('#tickets .subject').length`), '12');
});
