// Tests for response deadlines (openspec change add-sla-timer). Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, seed } from '../src/db.js';
import { createApp } from '../src/app.js';

// Start an app on a fresh seeded in-memory DB. Returns { base, close }.
// Every test builds its own, so tests that change data don't affect others.
async function freshServer() {
  const db = openDb(':memory:');
  seed(db);
  const server = createApp(db).listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://localhost:${server.address().port}`;
  return { base, close: () => new Promise((r) => server.close(r)) };
}

const json = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

const HOUR = 3600_000;
const ISO_Z = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
// Hours between created_at (SQLite text, read as UTC) and sla_due_at.
const targetHours = (t) => (Date.parse(t.sla_due_at) - Date.parse(t.created_at.replace(' ', 'T') + 'Z')) / HOUR;

// --- Response targets per priority -----------------------------------------

test('New tickets get the target for their priority', async () => {
  const s = await freshServer();
  try {
    const expected = { urgent: 4, high: 8, normal: 24, low: 72 };
    for (const [priority, hours] of Object.entries(expected)) {
      const res = await fetch(
        s.base + '/api/tickets',
        json('POST', { subject: 'Hello', body: 'Test body', customer: 'Test User', priority })
      );
      assert.equal(res.status, 201);
      const t = await res.json();
      assert.equal(t.priority, priority);
      assert.match(t.sla_due_at, ISO_Z);
      assert.equal(targetHours(t), hours, `${priority} target`);
    }
  } finally {
    await s.close();
  }
});

test('Default priority gets the normal target', async () => {
  const s = await freshServer();
  try {
    const res = await fetch(
      s.base + '/api/tickets',
      json('POST', { subject: 'Hello', body: 'Test body', customer: 'Test User' })
    );
    assert.equal(res.status, 201);
    const t = await res.json();
    assert.equal(t.priority, 'normal');
    assert.match(t.sla_due_at, ISO_Z);
    assert.equal(targetHours(t), 24);
  } finally {
    await s.close();
  }
});

// --- Every ticket in the API carries its response deadline -----------------

test('Seeded deadlines', async () => {
  const s = await freshServer();
  try {
    const rows = await (await fetch(s.base + '/api/tickets')).json();
    assert.equal(rows.length, 24);
    for (const t of rows) assert.ok('sla_due_at' in t, `ticket ${t.id} has sla_due_at`);
    const byId = new Map(rows.map((t) => [t.id, t]));
    assert.equal(byId.get(1).sla_due_at, '2026-11-01T13:00:00Z');
    assert.equal(byId.get(6).sla_due_at, '2026-11-06T22:35:00Z');
    assert.equal(byId.get(5).sla_due_at, '2026-11-06T13:28:00Z');
    const closed = rows.filter((t) => t.sla_due_at === null).map((t) => t.id).sort((a, b) => a - b);
    assert.deepEqual(closed, [2, 3, 7, 8, 10, 21]);
    const timed = rows.filter((t) => t.sla_due_at !== null);
    assert.equal(timed.length, 18);
    for (const t of timed) assert.match(t.sla_due_at, ISO_Z);
    // API order and existing fields are unchanged.
    assert.deepEqual(rows.map((t) => t.id), Array.from({ length: 24 }, (_, i) => 24 - i));
  } finally {
    await s.close();
  }
});

test('Single ticket and tag responses include the deadline', async () => {
  const s = await freshServer();
  try {
    const one = await (await fetch(s.base + '/api/tickets/1')).json();
    assert.equal(one.sla_due_at, '2026-11-01T13:00:00Z');
    const res = await fetch(s.base + '/api/tickets/1/tags', json('POST', { tag: 'vip' }));
    assert.equal(res.status, 200);
    const tagged = await res.json();
    assert.deepEqual(tagged.tags, ['vip']);
    assert.equal(tagged.sla_due_at, '2026-11-01T13:00:00Z');
  } finally {
    await s.close();
  }
});

// --- The deadline follows priority and status changes ----------------------

test('Lowering the priority moves the deadline', async () => {
  const s = await freshServer();
  try {
    const before = await (await fetch(s.base + '/api/tickets/5')).json();
    assert.equal(before.priority, 'normal');
    assert.equal(before.sla_due_at, '2026-11-06T13:28:00Z');
    const res = await fetch(s.base + '/api/tickets/5', json('PATCH', { priority: 'low' }));
    assert.equal(res.status, 200);
    assert.equal((await res.json()).sla_due_at, '2026-11-08T13:28:00Z');
    const after = await (await fetch(s.base + '/api/tickets/5')).json();
    assert.equal(after.sla_due_at, '2026-11-08T13:28:00Z');
  } finally {
    await s.close();
  }
});

test('Closing and reopening', async () => {
  const s = await freshServer();
  try {
    const closed = await fetch(s.base + '/api/tickets/1', json('PATCH', { status: 'closed' }));
    assert.equal(closed.status, 200);
    const c = await closed.json();
    assert.ok('sla_due_at' in c);
    assert.equal(c.sla_due_at, null);
    const reopened = await fetch(s.base + '/api/tickets/1', json('PATCH', { status: 'pending' }));
    assert.equal(reopened.status, 200);
    assert.equal((await reopened.json()).sla_due_at, '2026-11-01T13:00:00Z');
  } finally {
    await s.close();
  }
});
