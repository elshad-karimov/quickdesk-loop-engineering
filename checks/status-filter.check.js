// Acceptance checks for TASK.md. The loop runs these; the agent may not edit them.
// Run: node --no-warnings --test checks/*.check.js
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
const get = (p) => fetch(base + p);

test('status=open returns only the 12 open tickets, newest first', async () => {
  const rows = await (await get('/api/tickets?status=open')).json();
  assert.equal(rows.length, 12);
  assert.ok(rows.every((t) => t.status === 'open'));
  assert.ok(rows[0].id > rows[1].id);
});

test('pending and closed filter too', async () => {
  assert.equal((await (await get('/api/tickets?status=pending')).json()).length, 6);
  assert.equal((await (await get('/api/tickets?status=closed')).json()).length, 6);
});

test('status is case-insensitive', async () => {
  assert.equal((await (await get('/api/tickets?status=Open')).json()).length, 12);
});

test('no status still returns all 24', async () => {
  assert.equal((await (await get('/api/tickets')).json()).length, 24);
});

test('unknown status returns 400 with the error message', async () => {
  const res = await get('/api/tickets?status=done');
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: 'status must be one of open, pending, closed' });
});

test('counts per status', async () => {
  const res = await get('/api/tickets/counts');
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { open: 12, pending: 6, closed: 6 });
});
