// QuickDesk front end: list tickets, show one, change its status.
const list = document.getElementById('tickets');
const detail = document.getElementById('detail');
const count = document.getElementById('count');
const search = document.getElementById('search');
const noResults = document.getElementById('no-results');

// Last tickets fetched from the API; re-filtered on every render.
let tickets = [];

// The list shows tickets by priority (urgent first). Within a priority, open
// and pending tickets come first, earliest response deadline (sla_due_at)
// first, then closed tickets; ties go to the newest (highest id). The API
// returns newest first; this order is applied in renderTickets().
const PRIORITY_RANK = { urgent: 0, high: 1, normal: 2, low: 3 };
const rankOf = (t) => PRIORITY_RANK[t.priority] ?? PRIORITY_RANK.normal;
const isClosed = (t) => (t.status === 'closed' ? 1 : 0);
// sla_due_at is an ISO UTC string (sorts as text in time order) or null.
const cmpDue = (a, b) => {
  const x = a.sla_due_at ?? '';
  const y = b.sla_due_at ?? '';
  return x < y ? -1 : x > y ? 1 : 0;
};

// Priority badge. The label is capitalised in the DOM (not via CSS), so the
// visible text reads "Urgent"; the lower-case value only goes in the class.
const priorityLabel = (p) => p.charAt(0).toUpperCase() + p.slice(1);
function priorityBadge(p) {
  const value = p in PRIORITY_RANK ? p : 'normal';
  return `<span class="priority priority-${value}">${priorityLabel(value)}</span>`;
}

// Response-deadline timer. Closed tickets (sla_due_at null) get none. The
// text is filled in by paintTimer() from the current clock, so it can be
// repainted in place without re-rendering.
function slaTimer(t) {
  if (!t.sla_due_at) return '';
  return `<span class="sla" data-due="${t.sla_due_at}"></span>`;
}
function paintTimer(el, now) {
  const left = Date.parse(el.dataset.due) - now;
  const overdue = !(left > 0);
  el.classList.toggle('sla-overdue', overdue);
  if (overdue) {
    el.textContent = 'Overdue';
    return;
  }
  const m = Math.floor(left / 60000);
  if (m >= 1440) el.textContent = `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h left`;
  else if (m >= 60) el.textContent = `${Math.floor(m / 60)}h ${m % 60}m left`;
  else el.textContent = `${m}m left`;
}
const paintTimers = (root) => root.querySelectorAll('.sla[data-due]').forEach((el) => paintTimer(el, Date.now()));

// A ticket matches when every whitespace-separated word of the query appears
// (case-insensitively, as plain text) in its subject, body or customer.
function matches(ticket, query) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const haystack = `${ticket.subject}\n${ticket.body}\n${ticket.customer}`.toLowerCase();
  return words.every(w => haystack.includes(w));
}
const tabs = [...document.querySelectorAll('[role=tab]')];
let currentStatus = '';

for (const tab of tabs) {
  tab.addEventListener('click', () => {
    currentStatus = tab.dataset.status;
    for (const t of tabs) t.setAttribute('aria-selected', String(t === tab));
    loadTickets();
  });
}

async function loadCounts() {
  const c = await (await fetch('/api/tickets/counts')).json();
  const all = (c.open ?? 0) + (c.pending ?? 0) + (c.closed ?? 0);
  for (const tab of tabs) {
    tab.querySelector('.n').textContent = tab.dataset.status ? (c[tab.dataset.status] ?? 0) : all;
  }
}

let loadSeq = 0;
async function loadTickets() {
  const seq = ++loadSeq;
  const url = currentStatus ? `/api/tickets?status=${encodeURIComponent(currentStatus)}` : '/api/tickets';
  const fresh = await (await fetch(url)).json();
  if (seq !== loadSeq) return; // a newer tab click won
  tickets = fresh;
  renderTickets();
}

function renderTickets() {
  const shown = tickets
    .filter(t => matches(t, search.value))
    .sort((a, b) => rankOf(a) - rankOf(b) || isClosed(a) - isClosed(b) || cmpDue(a, b) || b.id - a.id);
  count.textContent = `${shown.length} ${shown.length === 1 ? 'ticket' : 'tickets'}`;
  list.innerHTML = '';
  noResults.hidden = shown.length > 0;
  for (const t of shown) {
    const li = document.createElement('li');
    li.innerHTML = `
      <button class="ticket" data-id="${t.id}">
        <span class="subject"></span>
        <span class="meta">${priorityBadge(t.priority)} <span class="status ${t.status}">${t.status}</span>${t.sla_due_at ? ` · ${slaTimer(t)}` : ''} · <span class="customer"></span></span>
      </button>`;
    li.querySelector('.subject').textContent = t.subject;
    li.querySelector('.customer').textContent = t.customer;
    li.querySelector('button').addEventListener('click', () => showTicket(t.id));
    list.append(li);
  }
  paintTimers(list);
}

async function showTicket(id) {
  const t = await (await fetch(`/api/tickets/${id}`)).json();
  detail.innerHTML = `
    <h2></h2>
    <p class="meta"><span class="badge-slot">${priorityBadge(t.priority)}</span> <span class="sla-slot">${slaTimer(t)}</span> <span class="customer"></span> · ${t.created_at}</p>
    <p class="body"></p>
    <label>Status
      <select id="status">
        ${['open', 'pending', 'closed'].map(s => `<option ${s === t.status ? 'selected' : ''}>${s}</option>`).join('')}
      </select>
    </label>
    <label>Priority
      <select id="priority">
        ${['low', 'normal', 'high', 'urgent'].map(p => `<option value="${p}" ${p === t.priority ? 'selected' : ''}>${priorityLabel(p)}</option>`).join('')}
      </select>
    </label>
    <div class="tags-section">
      <span class="tags-label">Tags:</span>
      <span class="chips" role="list" aria-label="Tags"></span>
      <input id="tag-input" type="text" placeholder="Add a tag" aria-label="Add a tag">
    </div>`;
  renderTags(t);
  paintTimers(detail);
  detail.querySelector('#tag-input').addEventListener('keydown', async (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const tag = e.target.value.trim();
    if (!tag) return;
    const res = await fetch(`/api/tickets/${id}/tags`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tag }),
    });
    if (res.ok) {
      e.target.value = '';
      renderTags(await res.json());
    }
  });
  detail.querySelector('h2').textContent = t.subject;
  detail.querySelector('.customer').textContent = t.customer;
  detail.querySelector('.body').textContent = t.body;
  const slaSlot = detail.querySelector('.sla-slot');
  // Show the timer for a saved ticket in the panel (none when it is closed).
  const showSla = (updated) => {
    slaSlot.innerHTML = slaTimer(updated);
    paintTimers(slaSlot);
  };
  detail.querySelector('#status').addEventListener('change', async (e) => {
    const res = await fetch(`/api/tickets/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: e.target.value }),
    });
    if (res.ok) showSla(await res.json());
    loadTickets();
    loadCounts();
  });
  // Save a new priority. If the save fails, put the previous value back in
  // the dropdown and badge and leave the list alone.
  const prioritySelect = detail.querySelector('#priority');
  const badgeSlot = detail.querySelector('.badge-slot');
  let savedPriority = prioritySelect.value;
  prioritySelect.addEventListener('change', async (e) => {
    const previous = savedPriority;
    try {
      const res = await fetch(`/api/tickets/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ priority: e.target.value }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const updated = await res.json();
      savedPriority = updated.priority;
      badgeSlot.innerHTML = priorityBadge(updated.priority);
      showSla(updated);
      loadTickets();
    } catch {
      prioritySelect.value = previous;
      badgeSlot.innerHTML = priorityBadge(previous);
    }
  });
}

function renderTags(t) {
  const chips = detail.querySelector('.chips');
  chips.innerHTML = '';
  for (const tag of t.tags || []) {
    const li = document.createElement('span');
    li.className = 'chip';
    li.setAttribute('role', 'listitem');
    const label = document.createElement('span');
    label.textContent = tag;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip-remove';
    btn.textContent = '×';
    btn.setAttribute('aria-label', `Remove tag ${tag}`);
    btn.addEventListener('click', async () => {
      const res = await fetch(`/api/tickets/${t.id}/tags/${encodeURIComponent(tag)}`, { method: 'DELETE' });
      if (res.ok) renderTags(await res.json());
    });
    li.append(label, btn);
    chips.append(li, ' ');
  }
}

search.addEventListener('input', renderTickets);
// Count the timers down in place (text and class only, no re-render), so focus,
// scroll and open dropdowns are kept. Deadlines don't move, so the order stays.
setInterval(() => paintTimers(document), 15000);
loadCounts();
loadTickets();
