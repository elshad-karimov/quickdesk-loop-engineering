# Design

## Context

See proposal.md for motivation and specs/ticket-search/spec.md for the behavior contract.

Current front end (`public/app.js`):
- `loadTickets()` fetches `GET /api/tickets`, sets `#count` to `"<n> tickets"`, clears `#tickets` and rebuilds one `<li><button class="ticket">` per ticket.
- `showTicket(id)` renders the detail panel; the status `<select>` sends `PATCH /api/tickets/:id` and then calls `loadTickets()` again.
- The list is rebuilt from scratch on every load, so any filtering must be re-applied after each load.

Constraints: plain JS module, no build step, no new npm dependencies, API unchanged.

## Goals / Non-Goals

**Goals:**
- One place that decides whether a ticket matches a query, used for typing and after reloads.
- The query lives in the search input itself, so it survives list reloads with no extra state.

**Non-Goals:**
- Debouncing or virtualizing the list (24 tickets; filtering is instant).
- Unit tests for front-end code through `npm test` (no browser/DOM in node:test today); behavior is checked with Playwright browser checks instead.

## Decisions

**1. Filter on the client, not the server.**
`GET /api/tickets` already returns every ticket with subject, body and customer. Filtering in the browser gives instant "live" results with no request per keystroke and no API change.
*Alternative:* `GET /api/tickets?q=` with SQL `LIKE`. Rejected for now: adds an API contract, per-keystroke requests and race handling, for no benefit at this data size. Can be added later without changing the spec.

**2. Keep the last fetched tickets in memory and split fetch from render.**
`loadTickets()` stores the array in a module-level `tickets` variable and calls `renderTickets()`. `renderTickets()` reads the current value of the search input, filters `tickets`, updates `#count` and rebuilds the list (or shows the empty message). The input's `input` event calls `renderTickets()` only (no refetch).
This makes "keep the search on status change" automatic: the status handler still calls `loadTickets()`, which re-renders with whatever is in the box.
*Alternative:* hide/show existing `<li>` elements with CSS. Rejected: the list is rebuilt on each load anyway, and re-rendering from data keeps one code path.

**3. Matching rule.**
```
words = query.toLowerCase().split(/\s+/).filter(Boolean)
haystack = `${subject}\n${body}\n${customer}`.toLowerCase()
match = words.every(w => haystack.includes(w))
```
Empty `words` → every ticket matches (`every` on an empty array is true), which covers empty and whitespace-only queries. Joining with `\n` stops a word from matching across the boundary between two fields. Plain `includes` (not a RegExp) so characters like `$`, `?` or `(` in the query are matched literally.

**4. Markup.**
- `index.html`: an `<input type="search" id="search" aria-label="Search tickets" placeholder="Search tickets" autocomplete="off">` inside `.list`, between `.toolbar` and `#tickets`; and `<p id="no-results" class="empty" hidden>No tickets match your search.</p>` after `#tickets`.
- `renderTickets()` toggles `no-results.hidden` and leaves `#tickets` empty when nothing matches.
- `#count` keeps its existing `"<n> tickets"` format, with `n` = listed tickets (keeps `aria-live` announcing the result size).
- Use `type="search"` for the native clear button; its `input` event fires on clear too.

**5. Status-change race.**
The status handler awaits the PATCH before `loadTickets()` (as today). If the user types while a reload is in flight, the render after the fetch reads the input's value at render time, so the latest query wins.

## Risks / Trade-offs

- [Client-side filtering won't scale to thousands of tickets] → Acceptable for the course app; decision 1 notes the server-side path if needed.
- [Unicode case folding: `toLowerCase()` doesn't handle every locale rule, e.g. Turkish dotted I] → Acceptable; seed data is ASCII-only. Not in the spec.
- [Playwright checks depend on seed data] → Scenarios name sample tickets; browser checks run against a freshly seeded database (`QUICKDESK_DB` pointing at a temporary file, then `npm run seed`). The status-change scenario mutates data, so run it last or on its own fresh database.
