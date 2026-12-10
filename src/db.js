// QuickDesk database: one SQLite file, using the SQLite built into Node.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

export function openDb(file = process.env.QUICKDESK_DB || 'data/quickdesk.db') {
  const db = new DatabaseSync(file);
  db.exec(`
    CREATE TABLE IF NOT EXISTS tickets (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      subject    TEXT NOT NULL,
      body       TEXT NOT NULL,
      customer   TEXT NOT NULL,
      status     TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS ticket_tags (
      ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
      tag       TEXT NOT NULL,
      PRIMARY KEY (ticket_id, tag)
    );
  `);
  return db;
}

// Load the sample tickets (all made up) into an empty database.
export function seed(db, file = 'data/seed.json') {
  const count = db.prepare('SELECT COUNT(*) AS n FROM tickets').get().n;
  if (count > 0) return count;
  const rows = JSON.parse(readFileSync(file, 'utf8'));
  const insert = db.prepare(
    'INSERT INTO tickets (subject, body, customer, status, created_at) VALUES (?, ?, ?, ?, ?)'
  );
  for (const t of rows) insert.run(t.subject, t.body, t.customer, t.status, t.created_at);
  return rows.length;
}
