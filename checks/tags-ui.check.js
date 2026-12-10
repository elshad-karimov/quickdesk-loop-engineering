// Browser check for TASK-tags.md item 6 (playwright-cli): add a tag from the detail panel, see the chip, remove it.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { rmSync } from 'node:fs';

const PORT = 3211, DB = 'data/tags-ui-check.db';
const env = { ...process.env, QUICKDESK_DB: DB, PORT: String(PORT) };
const pw = (...args) => execFileSync('playwright-cli', ['-s=tagscheck', ...args], { encoding: 'utf8' });
const evalJs = (fn) => { const out = pw('eval', fn, '--raw').trim(); return out.startsWith('"') ? JSON.parse(out) : out; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let server;

before(async () => {
  rmSync(DB, { force: true });
  execFileSync('node', ['--no-warnings', 'src/seed.js'], { env });
  server = spawn('node', ['--no-warnings', 'src/server.js'], { env, stdio: 'ignore' });
  await wait(1200);
  pw('open', `http://localhost:${PORT}`);
  // open Maya Patel's ticket
  evalJs(`() => { [...document.querySelectorAll('#tickets .subject')].find(e => e.textContent === "Can't log in after password reset").closest('button,li').click(); return 1; }`);
  await wait(600);
});
after(() => {
  try { pw('close'); } catch {}
  server?.kill();
  rmSync(DB, { force: true });
});

test('typing a tag and pressing Enter shows a chip', async () => {
  const box = evalJs(`() => { const i = [...document.querySelectorAll('input')].find(e => e.id !== 'search' && /tag/i.test(e.id + e.name + e.placeholder + (e.getAttribute('aria-label') || ''))); if (!i) return 'missing'; i.id ||= 'qd-tag-input'; return '#' + i.id; }`);
  assert.notEqual(box, 'missing', 'no tag text box in the detail panel');
  pw('fill', box, 'Urgent');
  pw('press', 'Enter');
  await wait(700);
  assert.match(evalJs(`() => document.querySelector('#detail').innerText`), /\burgent\b/);
});

test('the tag survives a reload', async () => {
  pw('reload');
  await wait(800);
  evalJs(`() => { [...document.querySelectorAll('#tickets .subject')].find(e => e.textContent === "Can't log in after password reset").closest('button,li').click(); return 1; }`);
  await wait(600);
  assert.match(evalJs(`() => document.querySelector('#detail').innerText`), /\burgent\b/);
});

test('the × on the chip removes the tag', async () => {
  const r = evalJs(`() => { const b = [...document.querySelectorAll('button')].find(e => /×|✕|remove/i.test(e.textContent + (e.getAttribute('aria-label') || '')) && /urgent/i.test(e.parentElement.textContent + (e.getAttribute('aria-label') || ''))); if (!b) return 'missing'; b.click(); return 'ok'; }`);
  assert.equal(r, 'ok', 'no remove button on the urgent chip');
  await wait(700);
  assert.doesNotMatch(evalJs(`() => document.querySelector('#detail').innerText`), /\burgent\b/);
});
