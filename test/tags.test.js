// API tests for ticket tags. Run with: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb, seed } from '../src/db.js';
import { createApp } from '../src/app.js';

let server, base;
before(async () => {
  const db = openDb(':memory:');
  seed(db);
  server = createApp(db).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${server.address().port}`;
});
after(() => server.close());

const req = (p, method = 'GET', body) =>
  fetch(base + p, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
const tags = async (id) => (await (await req(`/api/tickets/${id}`)).json()).tags;

test('a ticket starts with no tags, including a new one', async () => {
  assert.deepEqual(await tags(10), []);
  const created = await (await req('/api/tickets', 'POST', { subject: 's', body: 'b', customer: 'c' })).json();
  assert.deepEqual(created.tags, []);
});

test('adds a tag lowercase and trimmed, without duplicates', async () => {
  const res = await req('/api/tickets/10/tags', 'POST', { tag: '  Billing ' });
  assert.equal(res.status, 200);
  const t = await res.json();
  assert.equal(t.id, 10);
  assert.deepEqual(t.tags, ['billing']);
  await req('/api/tickets/10/tags', 'POST', { tag: 'BILLING' });
  await req('/api/tickets/10/tags', 'POST', { tag: 'login' });
  assert.deepEqual(await tags(10), ['billing', 'login']);
});

test('empty or missing tag is 400; missing ticket is 404', async () => {
  for (const body of [{ tag: '' }, { tag: '   ' }, {}]) {
    const res = await req('/api/tickets/10/tags', 'POST', body);
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'tag is required' });
  }
  assert.equal((await req('/api/tickets/999/tags', 'POST', { tag: 'x' })).status, 404);
  assert.equal((await req('/api/tickets/999/tags/x', 'DELETE')).status, 404);
});

test('removes a tag and returns the ticket', async () => {
  await req('/api/tickets/11/tags', 'POST', { tag: 'temp' });
  await req('/api/tickets/11/tags', 'POST', { tag: 'keep' });
  const res = await req('/api/tickets/11/tags/temp', 'DELETE');
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).tags, ['keep']);
});

test('filters the list by tag, newest first, and the list includes tags', async () => {
  await req('/api/tickets/4/tags', 'POST', { tag: 'refund' });
  await req('/api/tickets/12/tags', 'POST', { tag: 'refund' });
  await req('/api/tickets/7/tags', 'POST', { tag: 'Refund' });
  const rows = await (await req('/api/tickets?tag=refund')).json();
  assert.deepEqual(rows.map((t) => t.id), [12, 7, 4]);
  assert.ok(rows.every((t) => t.tags.includes('refund')));
  assert.deepEqual(await (await req('/api/tickets?tag=nope')).json(), []);
  const all = await (await req('/api/tickets')).json();
  assert.ok(all.every((t) => Array.isArray(t.tags)));
  assert.deepEqual(all.find((t) => t.id === 12).tags, ['refund']);
});

test('tags survive reopening the database file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'qd-tags-'));
  const file = join(dir, 'q.db');
  try {
    let db = openDb(file);
    db.prepare("INSERT INTO tickets (subject, body, customer) VALUES ('a', 'b', 'c')").run();
    db.prepare("INSERT INTO ticket_tags (ticket_id, tag) VALUES (1, 'billing')").run();
    db.close();
    db = openDb(file);
    assert.deepEqual(db.prepare('SELECT tag FROM ticket_tags').all().map((r) => r.tag), ['billing']);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
