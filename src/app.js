// QuickDesk web app: a JSON API for tickets plus the static front end.
import express from 'express';

const STATUSES = ['open', 'pending', 'closed'];
const PRIORITIES = ['low', 'normal', 'high', 'urgent'];
// A valid priority is a string exactly matching one of PRIORITIES (so wrong
// case, '', null and non-strings are all invalid). Shared by POST and PATCH.
const isPriority = (p) => PRIORITIES.includes(p);
const PRIORITY_ERROR = `priority must be one of ${PRIORITIES.join(', ')}`;
const normTag = (t) => (typeof t === 'string' ? t.trim().toLowerCase() : '');

// Response target per priority, in wall-clock hours from created_at.
const SLA_HOURS = { urgent: 4, high: 8, normal: 24, low: 72 };
// Add the response deadline to a ticket row: created_at (SQLite text, read as
// UTC) plus the target for its priority, as YYYY-MM-DDTHH:MM:SSZ. Closed
// tickets, unparseable dates and unknown priorities get null.
function withSla(row) {
  let sla_due_at = null;
  const hours = SLA_HOURS[row.priority];
  if (row.status !== 'closed' && hours !== undefined && typeof row.created_at === 'string') {
    const start = Date.parse(row.created_at.replace(' ', 'T') + 'Z');
    if (!Number.isNaN(start)) {
      sla_due_at = new Date(start + hours * 3600_000).toISOString().replace(/\.\d{3}Z$/, 'Z');
    }
  }
  return { ...row, sla_due_at };
}

export function createApp(db) {
  const app = express();
  app.use(express.json());
  app.use(express.static('public'));

  const tagsOf = (id) =>
    db.prepare('SELECT tag FROM ticket_tags WHERE ticket_id = ? ORDER BY rowid').all(id).map((r) => r.tag);
  const getTicket = (id) => {
    const row = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id);
    return row ? withSla({ ...row, tags: tagsOf(row.id) }) : undefined;
  };

  // List tickets, newest first. Optional ?status= and ?priority= filters
  // (case-insensitive) and ?tag= filter (only tickets with that tag); all
  // given filters must match.
  // This API order stays newest first (by id) regardless of priority; the UI
  // applies the priority order (urgent, high, normal, low) itself.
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
    const { priority } = req.query;
    if (priority !== undefined) {
      const wanted = typeof priority === 'string' ? priority.toLowerCase() : '';
      if (!isPriority(wanted)) return res.status(400).json({ error: PRIORITY_ERROR });
      where.push('t.priority = ?');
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
    res.json(rows.map((r) => withSla({ ...r, tags: byTicket.get(r.id) ?? [] })));
  });

  // How many tickets have each status. Must come before /:id.
  app.get('/api/tickets/counts', (req, res) => {
    const counts = Object.fromEntries(STATUSES.map(s => [s, 0]));
    const rows = db.prepare('SELECT status, COUNT(*) AS n FROM tickets GROUP BY status').all();
    for (const r of rows) if (r.status in counts) counts[r.status] = r.n;
    res.json(counts);
  });

  // How many not-closed tickets have each priority. Must come before /:id.
  app.get('/api/tickets/priority-counts', (req, res) => {
    const counts = Object.fromEntries(PRIORITIES.map((p) => [p, 0]));
    const rows = db
      .prepare("SELECT priority, COUNT(*) AS n FROM tickets WHERE status != 'closed' GROUP BY priority")
      .all();
    for (const r of rows) if (r.priority in counts) counts[r.priority] = r.n;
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
    // Missing, non-string or blank after trimming is a 400. subject and
    // customer are stored trimmed; body is stored exactly as sent (it may hold
    // stack traces or code where leading whitespace matters).
    const clean = (v) => (typeof v === 'string' ? v.trim() : '');
    const subject = clean(req.body?.subject);
    const customer = clean(req.body?.customer);
    const body = req.body?.body;
    if (!subject || !clean(body) || !customer) {
      return res.status(400).json({ error: 'subject, body and customer are required' });
    }
    const priority = req.body.priority === undefined ? 'normal' : req.body.priority;
    if (!isPriority(priority)) return res.status(400).json({ error: PRIORITY_ERROR });
    const info = db
      .prepare('INSERT INTO tickets (subject, body, customer, priority) VALUES (?, ?, ?, ?)')
      .run(subject, body, customer, priority);
    res.status(201).json(getTicket(Number(info.lastInsertRowid)));
  });

  // Change a ticket's status, priority, or both. Every present field (even
  // null) is validated before anything is written.
  app.patch('/api/tickets/:id', (req, res) => {
    const { status, priority } = req.body ?? {};
    const hasStatus = status !== undefined;
    const hasPriority = priority !== undefined;
    if (!hasStatus && !hasPriority) {
      return res.status(400).json({ error: 'status or priority is required' });
    }
    if (hasStatus && !STATUSES.includes(status)) {
      return res.status(400).json({ error: `status must be one of ${STATUSES.join(', ')}` });
    }
    if (hasPriority && !isPriority(priority)) {
      return res.status(400).json({ error: PRIORITY_ERROR });
    }
    const sets = [];
    const params = [];
    if (hasStatus) { sets.push('status = ?'); params.push(status); }
    if (hasPriority) { sets.push('priority = ?'); params.push(priority); }
    const info = db
      .prepare(`UPDATE tickets SET ${sets.join(', ')} WHERE id = ?`)
      .run(...params, Number(req.params.id));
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
