// Acceptance checks for TASK-tags.md (API). The loop runs these; the agent may not edit them.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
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

test('a ticket starts with no tags', async () => {
  assert.deepEqual(await tags(3), []);
});

test('adding a tag stores it lowercase and trimmed, once', async () => {
  const res = await req('/api/tickets/3/tags', 'POST', { tag: '  Billing ' });
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).tags, ['billing']);
  await req('/api/tickets/3/tags', 'POST', { tag: 'billing' });
  assert.deepEqual(await tags(3), ['billing']);
});

test('empty tag is 400, missing ticket is 404', async () => {
  const bad = await req('/api/tickets/3/tags', 'POST', { tag: '   ' });
  assert.equal(bad.status, 400);
  assert.deepEqual(await bad.json(), { error: 'tag is required' });
  assert.equal((await req('/api/tickets/999/tags', 'POST', { tag: 'x' })).status, 404);
});

test('filter the list by tag, newest first; the list includes tags', async () => {
  await req('/api/tickets/5/tags', 'POST', { tag: 'billing' });
  const rows = await (await req('/api/tickets?tag=billing')).json();
  assert.deepEqual(rows.map((t) => t.id), [5, 3]);
  const all = await (await req('/api/tickets')).json();
  assert.equal(all.length, 24);
  assert.deepEqual(all.find((t) => t.id === 5).tags, ['billing']);
});

test('removing a tag', async () => {
  const res = await req('/api/tickets/3/tags/billing', 'DELETE');
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).tags, []);
  assert.deepEqual((await (await req('/api/tickets?tag=billing')).json()).map((t) => t.id), [5]);
});
