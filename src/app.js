// QuickDesk web app: a JSON API for tickets plus the static front end.
import express from 'express';

const STATUSES = ['open', 'pending', 'closed'];
const normTag = (t) => (typeof t === 'string' ? t.trim().toLowerCase() : '');

export function createApp(db) {
  const app = express();
  app.use(express.json());
  app.use(express.static('public'));

  const tagsOf = (id) =>
    db.prepare('SELECT tag FROM ticket_tags WHERE ticket_id = ? ORDER BY rowid').all(id).map((r) => r.tag);
  const getTicket = (id) => {
    const row = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id);
    return row ? { ...row, tags: tagsOf(row.id) } : undefined;
  };

  // List tickets, newest first. Optional ?status= filter (case-insensitive)
  // and ?tag= filter (only tickets with that tag).
  app.get('/api/tickets', (req, res) => {
    const { status } = req.query;
    const where = [];
    const params = [];
    if (status !== undefined) {
      const wanted = typeof status === 'string' ? status.toLowerCase() : '';
      if (!STATUSES.includes(wanted)) {
        return res.status(400).json({ error: `status must be one of ${STATUSES.join(', ')}` });
      }
      where.push('t.status = ?');
      params.push(wanted);
    }
    const tag = normTag(req.query.tag);
    if (tag) {
      where.push('t.id IN (SELECT ticket_id FROM ticket_tags WHERE tag = ?)');
      params.push(tag);
    }
    const sql = `SELECT t.* FROM tickets t ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY t.id DESC`;
    const rows = db.prepare(sql).all(...params);
    const byTicket = new Map();
    for (const r of db.prepare('SELECT ticket_id, tag FROM ticket_tags ORDER BY rowid').all()) {
      if (!byTicket.has(r.ticket_id)) byTicket.set(r.ticket_id, []);
      byTicket.get(r.ticket_id).push(r.tag);
    }
    res.json(rows.map((r) => ({ ...r, tags: byTicket.get(r.id) ?? [] })));
  });

  // How many tickets have each status. Must come before /:id.
  app.get('/api/tickets/counts', (req, res) => {
    const counts = Object.fromEntries(STATUSES.map(s => [s, 0]));
    const rows = db.prepare('SELECT status, COUNT(*) AS n FROM tickets GROUP BY status').all();
    for (const r of rows) if (r.status in counts) counts[r.status] = r.n;
    res.json(counts);
  });

  // One ticket.
  app.get('/api/tickets/:id', (req, res) => {
    const row = getTicket(Number(req.params.id));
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
    res.status(201).json(getTicket(Number(info.lastInsertRowid)));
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
    res.json(getTicket(Number(req.params.id)));
  });

  // Add a tag to a ticket (stored lowercase and trimmed, no duplicates).
  app.post('/api/tickets/:id/tags', (req, res) => {
    const id = Number(req.params.id);
    const tag = normTag(req.body?.tag);
    if (!tag) return res.status(400).json({ error: 'tag is required' });
    if (!getTicket(id)) return res.status(404).json({ error: 'Ticket not found' });
    db.prepare('INSERT OR IGNORE INTO ticket_tags (ticket_id, tag) VALUES (?, ?)').run(id, tag);
    res.json(getTicket(id));
  });

  // Remove a tag from a ticket.
  app.delete('/api/tickets/:id/tags/:tag', (req, res) => {
    const id = Number(req.params.id);
    if (!getTicket(id)) return res.status(404).json({ error: 'Ticket not found' });
    db.prepare('DELETE FROM ticket_tags WHERE ticket_id = ? AND tag = ?').run(id, normTag(req.params.tag));
    res.json(getTicket(id));
  });

  return app;
}
