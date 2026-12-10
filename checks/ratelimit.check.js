// Acceptance check for TASK-ratelimit.md: the 21st POST in a minute gets 429.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, seed } from '../src/db.js';
import { createApp } from '../src/app.js';

let server, base;
before(async () => {
  const db = openDb(':memory:'); seed(db);
  server = createApp(db).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${server.address().port}`;
});
after(() => server.close());

test('the 21st ticket in a minute gets 429', async () => {
  const post = () => fetch(base + '/api/tickets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subject: 's', body: 'b', customer: 'c' }) });
  for (let i = 0; i < 20; i++) assert.equal((await post()).status, 201);
  const res = await post();
  assert.equal(res.status, 429);
  assert.deepEqual(await res.json(), { error: 'Too many tickets, try again in a minute' });
});
