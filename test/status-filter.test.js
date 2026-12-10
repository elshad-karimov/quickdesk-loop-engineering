// Tests for filtering tickets by status and per-status counts. Run with: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, seed } from '../src/db.js';
import { createApp } from '../src/app.js';

// Own in-memory DB so the mutating tests in tickets.test.js can't skew counts.
let server, base;
before(async () => {
  const db = openDb(':memory:');
  seed(db);
  server = createApp(db).listen(0);
  await new Promise(r => server.once('listening', r));
  base = `http://localhost:${server.address().port}`;
});
after(() => server.close());

const get = p => fetch(base + p);

for (const [status, n] of [['open', 12], ['pending', 6], ['closed', 6]]) {
  test(`status=${status} returns only ${status} tickets, newest first`, async () => {
    const res = await get(`/api/tickets?status=${status}`);
    assert.equal(res.status, 200);
    const rows = await res.json();
    assert.equal(rows.length, n);
    assert.ok(rows.every(t => t.status === status));
    for (let i = 1; i < rows.length; i++) assert.ok(rows[i - 1].id > rows[i].id);
  });
}

test('status filter is case-insensitive', async () => {
  for (const s of ['Open', 'OPEN', 'oPeN']) {
    const rows = await (await get(`/api/tickets?status=${s}`)).json();
    assert.equal(rows.length, 12);
  }
});

test('no status returns every ticket', async () => {
  assert.equal((await (await get('/api/tickets')).json()).length, 24);
});

test('unknown, empty or repeated status returns 400 with message', async () => {
  for (const s of ['done', '', 'open&status=closed']) {
    const res = await get(`/api/tickets?status=${s}`);
    assert.equal(res.status, 400, `status=${s}`);
    assert.deepEqual(await res.json(), { error: 'status must be one of open, pending, closed' });
  }
});

test('counts tickets per status', async () => {
  const res = await get('/api/tickets/counts');
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { open: 12, pending: 6, closed: 6 });
});

test('counts show 0 for empty statuses and follow new tickets', async () => {
  const db = openDb(':memory:');
  const app = createApp(db).listen(0);
  await new Promise(r => app.once('listening', r));
  const b = `http://localhost:${app.address().port}`;
  try {
    assert.deepEqual(await (await fetch(b + '/api/tickets/counts')).json(), { open: 0, pending: 0, closed: 0 });
    db.prepare("INSERT INTO tickets (subject, body, customer) VALUES ('s', 'b', 'c')").run();
    assert.deepEqual(await (await fetch(b + '/api/tickets/counts')).json(), { open: 1, pending: 0, closed: 0 });
  } finally {
    app.close();
  }
});
