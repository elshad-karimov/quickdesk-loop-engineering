// API tests for QuickDesk. Run with: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, seed } from '../src/db.js';
import { createApp } from '../src/app.js';

let server, base;

before(async () => {
  const db = openDb(':memory:');
  seed(db);
  server = createApp(db).listen(0);
  await new Promise(r => server.once('listening', r));
  base = `http://localhost:${server.address().port}`;
});
after(() => server.close());

const json = (path, opts = {}) =>
  fetch(base + path, { headers: { 'Content-Type': 'application/json' }, ...opts });

test('lists the sample tickets, newest first', async () => {
  const rows = await (await json('/api/tickets')).json();
  assert.equal(rows.length, 24);
  assert.ok(rows[0].id > rows[1].id);
});

test('shows one ticket', async () => {
  const res = await json('/api/tickets/1');
  assert.equal(res.status, 200);
  assert.equal((await res.json()).customer, 'Maya Patel');
});

test('returns 404 for a missing ticket', async () => {
  assert.equal((await json('/api/tickets/999')).status, 404);
});

test('creates a ticket', async () => {
  const res = await json('/api/tickets', {
    method: 'POST',
    body: JSON.stringify({ subject: 'Hello', body: 'Test body', customer: 'Test User' }),
  });
  assert.equal(res.status, 201);
  assert.equal((await res.json()).status, 'open');
});

test('rejects a ticket with no subject', async () => {
  const res = await json('/api/tickets', {
    method: 'POST',
    body: JSON.stringify({ body: 'x', customer: 'y' }),
  });
  assert.equal(res.status, 400);
});

test('changes a ticket status', async () => {
  const res = await json('/api/tickets/2', { method: 'PATCH', body: JSON.stringify({ status: 'closed' }) });
  assert.equal((await res.json()).status, 'closed');
});

test('rejects an unknown status', async () => {
  const res = await json('/api/tickets/2', { method: 'PATCH', body: JSON.stringify({ status: 'done' }) });
  assert.equal(res.status, 400);
});
