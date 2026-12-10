// Tests for ticket priority (openspec change add-ticket-priority). Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openDb, seed } from '../src/db.js';
import { createApp } from '../src/app.js';

// Start an app on `db` (a fresh seeded in-memory DB by default).
// Returns { base, db, close }. Every test that changes data uses its own.
async function freshServer(db = null) {
  if (!db) {
    db = openDb(':memory:');
    seed(db);
  }
  const server = createApp(db).listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://localhost:${server.address().port}`;
  return { base, db, close: () => new Promise((r) => server.close(r)) };
}

const json = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

// A database file with the schema from before priority existed.
function oldDbFile() {
  const dir = fs.mkdtempSync(os.tmpdir() + '/qd-');
  const file = path.join(dir, 'old.db');
  const old = new DatabaseSync(file);
  old.exec(`
    CREATE TABLE tickets (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      subject    TEXT NOT NULL,
      body       TEXT NOT NULL,
      customer   TEXT NOT NULL,
      status     TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    INSERT INTO tickets (subject, body, customer, status, created_at) VALUES
      ('Can''t log in after password reset', 'b1', 'Maya Patel', 'open', '2026-11-01 09:00:00'),
      ('Refund for duplicate charge', 'b2', 'Kenji Sato', 'pending', '2026-11-06 14:35:00');
  `);
  old.close();
  return { dir, file };
}

// --- Migration ---------------------------------------------------------------

test('Old database gains the column', async () => {
  const { dir, file } = oldDbFile();
  const db = openDb(file);
  const s = await freshServer(db);
  try {
    const rows = await (await fetch(s.base + '/api/tickets')).json();
    assert.equal(rows.length, 2);
    const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
    assert.equal(byId[1].subject, "Can't log in after password reset");
    assert.equal(byId[1].status, 'open');
    assert.equal(byId[1].created_at, '2026-11-01 09:00:00');
    assert.equal(byId[2].subject, 'Refund for duplicate charge');
    assert.equal(byId[2].status, 'pending');
    assert.equal(byId[2].created_at, '2026-11-06 14:35:00');
    assert.ok(rows.every((r) => r.priority === 'normal'));

    const res = await fetch(s.base + '/api/tickets/2', json('PATCH', { priority: 'urgent' }));
    assert.equal(res.status, 200);
    assert.equal((await res.json()).priority, 'urgent');
  } finally {
    await s.close();
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Opening twice is safe', async () => {
  const { dir, file } = oldDbFile();
  // First open migrates; set ticket 2 to urgent through the API.
  const first = openDb(file);
  const s1 = await freshServer(first);
  try {
    assert.equal((await fetch(s1.base + '/api/tickets/2', json('PATCH', { priority: 'urgent' }))).status, 200);
  } finally {
    await s1.close();
    first.close();
  }
  let again;
  assert.doesNotThrow(() => { again = openDb(file); });
  const s2 = await freshServer(again);
  try {
    const rows = await (await fetch(s2.base + '/api/tickets')).json();
    assert.equal(rows.length, 2);
    const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
    assert.equal(byId[2].priority, 'urgent');
    assert.equal(byId[1].priority, 'normal');
  } finally {
    await s2.close();
    again.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// --- Seed data and responses -------------------------------------------------

const PRIORITIES = ['low', 'normal', 'high', 'urgent'];

test('Seeded priorities', async () => {
  const s = await freshServer();
  try {
    const rows = await (await fetch(s.base + '/api/tickets')).json();
    assert.equal(rows.length, 24);
    const urgent = rows.filter((t) => t.priority === 'urgent');
    const high = rows.filter((t) => t.priority === 'high');
    const normal = rows.filter((t) => t.priority === 'normal');
    assert.deepEqual(urgent.map((t) => [t.id, t.customer]), [[1, 'Maya Patel']]);
    assert.deepEqual(high.map((t) => t.id).sort((a, b) => a - b), [6, 17]);
    assert.equal(normal.length, 21);
  } finally {
    await s.close();
  }
});

test('List and detail responses include priority', async () => {
  const s = await freshServer();
  try {
    const rows = await (await fetch(s.base + '/api/tickets')).json();
    assert.equal(rows.length, 24);
    assert.ok(rows.every((t) => PRIORITIES.includes(t.priority)));
    const one = await (await fetch(s.base + '/api/tickets/1')).json();
    assert.equal(one.subject, "Can't log in after password reset");
    assert.equal(one.priority, 'urgent');
  } finally {
    await s.close();
  }
});

test('The word "urgent" does not set priority', async () => {
  const s = await freshServer();
  try {
    const t = await (await fetch(s.base + '/api/tickets/13')).json();
    assert.equal(t.subject, 'Need an SLA report');
    assert.match(t.body, /urgent tickets/);
    assert.equal(t.priority, 'normal');
  } finally {
    await s.close();
  }
});

// --- POST /api/tickets ---------------------------------------------------------

const PRIORITY_ERROR = { error: 'priority must be one of low, normal, high, urgent' };
const NEW = { subject: 'Hello', body: 'Test body', customer: 'Test User' };
const listLength = async (base) => (await (await fetch(base + '/api/tickets')).json()).length;

test('Create without priority', async () => {
  const s = await freshServer();
  try {
    const res = await fetch(s.base + '/api/tickets', json('POST', NEW));
    assert.equal(res.status, 201);
    const t = await res.json();
    assert.equal(t.priority, 'normal');
    assert.equal(t.status, 'open');
  } finally {
    await s.close();
  }
});

test('Create with a priority', async () => {
  const s = await freshServer();
  try {
    const res = await fetch(s.base + '/api/tickets', json('POST', { ...NEW, priority: 'high' }));
    assert.equal(res.status, 201);
    const t = await res.json();
    assert.equal(t.priority, 'high');
    assert.equal((await (await fetch(`${s.base}/api/tickets/${t.id}`)).json()).priority, 'high');
  } finally {
    await s.close();
  }
});

test('Unknown value on create', async () => {
  const s = await freshServer();
  try {
    const res = await fetch(s.base + '/api/tickets', json('POST', { ...NEW, priority: 'critical' }));
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), PRIORITY_ERROR);
    assert.equal(await listLength(s.base), 24);
  } finally {
    await s.close();
  }
});

test('Wrong case, empty, null and non-string are rejected on create', async () => {
  const s = await freshServer();
  try {
    for (const priority of ['Urgent', '', null, 3]) {
      const res = await fetch(s.base + '/api/tickets', json('POST', { ...NEW, priority }));
      assert.equal(res.status, 400, `priority=${JSON.stringify(priority)}`);
      assert.deepEqual(await res.json(), PRIORITY_ERROR);
    }
    assert.equal(await listLength(s.base), 24);
  } finally {
    await s.close();
  }
});

test('Required fields are checked before priority on create', async () => {
  const s = await freshServer();
  try {
    const res = await fetch(s.base + '/api/tickets',
      json('POST', { body: 'Test body', customer: 'Test User', priority: 'critical' }));
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'subject, body and customer are required' });
    assert.equal(await listLength(s.base), 24);
  } finally {
    await s.close();
  }
});

// --- PATCH /api/tickets/:id ------------------------------------------------------

test('Change priority only', async () => {
  const s = await freshServer();
  try {
    const res = await fetch(s.base + '/api/tickets/5', json('PATCH', { priority: 'low' }));
    assert.equal(res.status, 200);
    const t = await res.json();
    assert.equal(t.priority, 'low');
    assert.equal(t.status, 'open');
    const g = await (await fetch(s.base + '/api/tickets/5')).json();
    assert.equal(g.priority, 'low');
    assert.equal(g.status, 'open');
  } finally {
    await s.close();
  }
});

test('Change status only keeps priority', async () => {
  const s = await freshServer();
  try {
    const res = await fetch(s.base + '/api/tickets/1', json('PATCH', { status: 'pending' }));
    assert.equal(res.status, 200);
    const t = await res.json();
    assert.equal(t.status, 'pending');
    assert.equal(t.priority, 'urgent');
  } finally {
    await s.close();
  }
});

test('Unknown priority on update changes nothing', async () => {
  const s = await freshServer();
  try {
    const res = await fetch(s.base + '/api/tickets/9', json('PATCH', { status: 'closed', priority: 'critical' }));
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), PRIORITY_ERROR);
    const g = await (await fetch(s.base + '/api/tickets/9')).json();
    assert.equal(g.subject, 'Change billing email');
    assert.equal(g.status, 'open');
    assert.equal(g.priority, 'normal');
  } finally {
    await s.close();
  }
});

test('Wrong case, empty, null and non-string are rejected on update', async () => {
  const s = await freshServer();
  try {
    for (const priority of ['Urgent', '', null, 3]) {
      const res = await fetch(s.base + '/api/tickets/9', json('PATCH', { priority }));
      assert.equal(res.status, 400, `priority=${JSON.stringify(priority)}`);
      assert.deepEqual(await res.json(), PRIORITY_ERROR);
    }
    assert.equal((await (await fetch(s.base + '/api/tickets/9')).json()).priority, 'normal');
  } finally {
    await s.close();
  }
});

test('Empty update body', async () => {
  const s = await freshServer();
  try {
    const res = await fetch(s.base + '/api/tickets/5', json('PATCH', {}));
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'status or priority is required' });
  } finally {
    await s.close();
  }
});

test('Unknown ticket', async () => {
  const s = await freshServer();
  try {
    const res = await fetch(s.base + '/api/tickets/999', json('PATCH', { priority: 'high' }));
    assert.equal(res.status, 404);
  } finally {
    await s.close();
  }
});

// --- GET /api/tickets/priority-counts and unchanged endpoints ---------------------

test('Counts for the sample data', async () => {
  const s = await freshServer();
  try {
    const res = await fetch(s.base + '/api/tickets/priority-counts');
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { urgent: 1, high: 2, normal: 15, low: 0 });
  } finally {
    await s.close();
  }
});

test('Closing a ticket removes it from the counts', async () => {
  const s = await freshServer();
  try {
    assert.equal((await fetch(s.base + '/api/tickets/1', json('PATCH', { status: 'closed' }))).status, 200);
    const counts = await (await fetch(s.base + '/api/tickets/priority-counts')).json();
    assert.deepEqual(counts, { urgent: 0, high: 2, normal: 15, low: 0 });
  } finally {
    await s.close();
  }
});

test('Empty database', async () => {
  const s = await freshServer(openDb(':memory:'));
  try {
    const counts = await (await fetch(s.base + '/api/tickets/priority-counts')).json();
    assert.deepEqual(counts, { urgent: 0, high: 0, normal: 0, low: 0 });
  } finally {
    await s.close();
  }
});

test('Status counts unchanged', async () => {
  const s = await freshServer();
  try {
    const counts = await (await fetch(s.base + '/api/tickets/counts')).json();
    assert.deepEqual(counts, { open: 12, pending: 6, closed: 6 });
  } finally {
    await s.close();
  }
});

test('API order is unchanged', async () => {
  const s = await freshServer();
  try {
    const ids = (await (await fetch(s.base + '/api/tickets')).json()).map((t) => t.id);
    assert.equal(ids.length, 24);
    assert.equal(ids[0], 24);
    assert.equal(ids.at(-1), 1);
    for (let i = 1; i < ids.length; i++) assert.ok(ids[i - 1] > ids[i]);
  } finally {
    await s.close();
  }
});
