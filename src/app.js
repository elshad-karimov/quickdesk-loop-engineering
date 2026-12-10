// QuickDesk web app: a JSON API for tickets plus the static front end.
import express from 'express';

const STATUSES = ['open', 'pending', 'closed'];

export function createApp(db) {
  const app = express();
  app.use(express.json());
  app.use(express.static('public'));

  // List tickets, newest first.
  app.get('/api/tickets', (req, res) => {
    const rows = db.prepare('SELECT * FROM tickets ORDER BY id DESC').all();
    res.json(rows);
  });

  // One ticket.
  app.get('/api/tickets/:id', (req, res) => {
    const row = db.prepare('SELECT * FROM tickets WHERE id = ?').get(Number(req.params.id));
    if (!row) return res.status(404).json({ error: 'Ticket not found' });
    res.json(row);
  });

  // Create a ticket.
  app.post('/api/tickets', (req, res) => {
    const { subject, body, customer } = req.body ?? {};
    if (!subject || !body || !customer) {
      return res.status(400).json({ error: 'subject, body and customer are required' });
    }
    const info = db
      .prepare('INSERT INTO tickets (subject, body, customer) VALUES (?, ?, ?)')
      .run(subject, body, customer);
    const row = db.prepare('SELECT * FROM tickets WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json(row);
  });

  // Change a ticket's status.
  app.patch('/api/tickets/:id', (req, res) => {
    const { status } = req.body ?? {};
    if (!STATUSES.includes(status)) {
      return res.status(400).json({ error: `status must be one of ${STATUSES.join(', ')}` });
    }
    const info = db
      .prepare('UPDATE tickets SET status = ? WHERE id = ?')
      .run(status, Number(req.params.id));
    if (info.changes === 0) return res.status(404).json({ error: 'Ticket not found' });
    res.json(db.prepare('SELECT * FROM tickets WHERE id = ?').get(Number(req.params.id)));
  });

  return app;
}
