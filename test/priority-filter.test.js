// Tests for filtering the ticket list by priority. Run with: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';

// Own in-memory DB with known tickets (ids 1..6, created in this order).
const TICKETS = [
  ['open', 'urgent', ['billing']],
  ['open', 'low', []],
  ['closed', 'urgent', ['billing']],
  ['open', 'urgent', []],
  ['pending', 'high', ['billing']],
  ['open', 'normal', []],
];
let server, base;
before(async () => {
  const db = openDb(':memory:');
  const ins = db.prepare("INSERT INTO tickets (subject, body, customer, status, priority) VALUES ('s', 'b', 'c', ?, ?)");
  const tag = db.prepare('INSERT INTO ticket_tags (ticket_id, tag) VALUES (?, ?)');
  for (const [status, priority, tags] of TICKETS) {
    const id = Number(ins.run(status, priority).lastInsertRowid);
    for (const t of tags) tag.run(id, t);
  }
  server = createApp(db).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${server.address().port}`;
});
after(() => server.close());

const ids = async (p) => {
  const res = await fetch(base + p);
  assert.equal(res.status, 200, p);
  return (await res.json()).map((t) => t.id);
};

test('priority=urgent returns only urgent tickets, newest first', async () => {
  const res = await fetch(base + '/api/tickets?priority=urgent');
  const rows = await res.json();
  assert.ok(rows.every((t) => t.priority === 'urgent'));
  assert.deepEqual(rows.map((t) => t.id), [4, 3, 1]);
});

test('each priority returns its tickets', async () => {
  assert.deepEqual(await ids('/api/tickets?priority=low'), [2]);
  assert.deepEqual(await ids('/api/tickets?priority=normal'), [6]);
  assert.deepEqual(await ids('/api/tickets?priority=high'), [5]);
});

test('priority filter is case-insensitive', async () => {
  for (const p of ['URGENT', 'Urgent', 'uRgEnT']) {
    assert.deepEqual(await ids(`/api/tickets?priority=${p}`), [4, 3, 1]);
  }
});

test('priority combines with status and tag', async () => {
  assert.deepEqual(await ids('/api/tickets?priority=urgent&status=open'), [4, 1]);
  assert.deepEqual(await ids('/api/tickets?priority=urgent&tag=billing'), [3, 1]);
  assert.deepEqual(await ids('/api/tickets?priority=URGENT&status=open&tag=billing'), [1]);
  assert.deepEqual(await ids('/api/tickets?priority=low&status=closed'), []);
});

test('no priority returns every ticket', async () => {
  assert.deepEqual(await ids('/api/tickets'), [6, 5, 4, 3, 2, 1]);
});

test('unknown, empty or repeated priority returns 400 with message', async () => {
  for (const p of ['critical', '', 'low&priority=high']) {
    const res = await fetch(base + `/api/tickets?priority=${p}`);
    assert.equal(res.status, 400, `priority=${p}`);
    assert.deepEqual(await res.json(), { error: 'priority must be one of low, normal, high, urgent' });
  }
});
