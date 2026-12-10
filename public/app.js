// QuickDesk front end: list tickets, show one, change its status.
const list = document.getElementById('tickets');
const detail = document.getElementById('detail');
const count = document.getElementById('count');
const search = document.getElementById('search');
const noResults = document.getElementById('no-results');

// Last tickets fetched from the API; re-filtered on every render.
let tickets = [];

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
  const shown = tickets.filter(t => matches(t, search.value));
  count.textContent = `${shown.length} ${shown.length === 1 ? 'ticket' : 'tickets'}`;
  list.innerHTML = '';
  noResults.hidden = shown.length > 0;
  for (const t of shown) {
    const li = document.createElement('li');
    li.innerHTML = `
      <button class="ticket" data-id="${t.id}">
        <span class="subject"></span>
        <span class="meta"><span class="status ${t.status}">${t.status}</span> · <span class="customer"></span></span>
      </button>`;
    li.querySelector('.subject').textContent = t.subject;
    li.querySelector('.customer').textContent = t.customer;
    li.querySelector('button').addEventListener('click', () => showTicket(t.id));
    list.append(li);
  }
}

async function showTicket(id) {
  const t = await (await fetch(`/api/tickets/${id}`)).json();
  detail.innerHTML = `
    <h2></h2>
    <p class="meta"><span class="customer"></span> · ${t.created_at}</p>
    <p class="body"></p>
    <label>Status
      <select id="status">
        ${['open', 'pending', 'closed'].map(s => `<option ${s === t.status ? 'selected' : ''}>${s}</option>`).join('')}
      </select>
    </label>
    <div class="tags-section">
      <span class="tags-label">Tags:</span>
      <span class="chips" role="list" aria-label="Tags"></span>
      <input id="tag-input" type="text" placeholder="Add a tag" aria-label="Add a tag">
    </div>`;
  renderTags(t);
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
  detail.querySelector('#status').addEventListener('change', async (e) => {
    await fetch(`/api/tickets/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: e.target.value }),
    });
    loadTickets();
    loadCounts();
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
loadCounts();
loadTickets();
