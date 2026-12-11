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

const REQUIRED_ERROR = 'subject, body and customer are required';

test('rejects blank or non-string subject, body and customer', async () => {
  const good = { subject: 'Hi', body: 'Text', customer: 'Ann' };
  for (const field of ['subject', 'body', 'customer']) {
    for (const bad of ['', '   ', '\t\n ', 42, null, ['x'], { a: 1 }]) {
      const res = await json('/api/tickets', {
        method: 'POST',
        body: JSON.stringify({ ...good, [field]: bad }),
      });
      assert.equal(res.status, 400, `${field}=${JSON.stringify(bad)}`);
      assert.deepEqual(await res.json(), { error: REQUIRED_ERROR });
    }
  }
});

test('does not store a blank ticket', async () => {
  const count = async () => (await (await json('/api/tickets')).json()).length;
  const before = await count();
  await json('/api/tickets', {
    method: 'POST',
    body: JSON.stringify({ subject: '   ', body: 'x', customer: 'y' }),
  });
  assert.equal(await count(), before);
});

test('stores trimmed subject and customer, body exactly as sent', async () => {
  const res = await json('/api/tickets', {
    method: 'POST',
    body: JSON.stringify({ subject: '  Login broken  ', body: '\n Cannot log in \t', customer: ' Zoe Lee ' }),
  });
  assert.equal(res.status, 201);
  const t = await res.json();
  assert.equal(t.subject, 'Login broken');
  assert.equal(t.body, '\n Cannot log in \t');
  assert.equal(t.customer, 'Zoe Lee');
  assert.equal(t.priority, 'normal');
  const stored = await (await json(`/api/tickets/${t.id}`)).json();
  assert.equal(stored.subject, 'Login broken');
  assert.equal(stored.body, '\n Cannot log in \t');
});
