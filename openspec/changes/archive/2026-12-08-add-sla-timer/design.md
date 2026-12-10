# Design

## Context

See proposal.md (Why, Assumptions) for motivation and the decisions on clock rules. The parts of the current code that matter here:

- `src/app.js` builds ticket objects in two places: `getTicket(id)` (single ticket, create, PATCH and tag responses) and the row mapping inside `GET /api/tickets`. `PRIORITIES` and the validation live here.
- `created_at` is SQLite text `YYYY-MM-DD HH:MM:SS`, written by `datetime('now')` (UTC) or copied from `data/seed.json`. There is no reply or "answered" data anywhere.
- `public/app.js` sorts in `renderTickets()` with `rankOf(a) - rankOf(b) || b.id - a.id`. That re-renders the whole list from the cached `tickets` array. The status `change` handler ignores the PATCH response; the priority handler uses it and reverts on failure.
- The red used for Urgent is `#b91c1c` = `rgb(185, 28, 28)` (`public/style.css`).
- All seed tickets are from November 2026, so every open and pending seed ticket is already overdue.

## Goals / Non-Goals

**Goals:**
- One place on the server that knows the targets, so the API and the UI cannot disagree.
- A countdown that ticks without re-rendering the list (no lost focus, scroll position or open dropdown).
- Browser checks that can control "now" without a test-only server hook.

**Non-Goals:**
- Server-side sorting or a new endpoint. The UI keeps owning list order, as it does for priority today.
- Any storage change.

## Decisions

### 1. `sla_due_at` is computed on read, on the server
Add `SLA_HOURS = { urgent: 4, high: 8, normal: 24, low: 72 }` next to `PRIORITIES` in `src/app.js`, and one helper `withSla(row)` that returns `{ ...row, sla_due_at }`. Both `getTicket` and the list mapping go through it. The value is `null` when `status === 'closed'`. Otherwise it is `Date.parse(created_at.replace(' ', 'T') + 'Z') + SLA_HOURS[priority] * 3600_000`, formatted with `toISOString()` without milliseconds (`…T13:00:00Z`). If `created_at` does not parse or the priority is unknown, use `null` rather than throwing.

- *Alternative: store a `sla_due_at` column.* Rejected: it needs a migration and must be rewritten on every priority or status change. It can also drift from the targets.
- *Alternative: compute only in the browser.* Rejected: the spec makes the deadline part of the API, so API tests can check it and other clients (the future SLA report) get the same number.

### 2. List order: priority, then closed last, then deadline, then id
Replace the comparator in `renderTickets()` with:
`rankOf(a) - rankOf(b) || isClosed(a) - isClosed(b) || cmpDue(a, b) || b.id - a.id`, where `cmpDue` compares the two `sla_due_at` strings (ISO UTC strings sort as text in time order; both are `null` for closed tickets, which compare equal). Deadlines don't depend on the current time, so the order never has to be recomputed on a tick, only when data changes (which already calls `loadTickets()`).

### 3. Timer markup and formatting
A helper `slaTimer(t)` returns `''` when `t.sla_due_at` is `null`. Otherwise it returns `<span class="sla" data-due="<sla_due_at>"></span>`, filled by `paintTimer(el, Date.now())`:
- `left = due - now`; if `left <= 0` → text "Overdue", class `sla-overdue`.
- otherwise `m = Math.floor(left / 60000)`; `≥ 1440` → `${d}d ${h}h left`; `≥ 60` → `${h}h ${m}m left`; else `${m}m left`.

The row puts it in `.meta` after the status (`badge · status · timer · customer`). The detail panel gets a `.sla-slot` in its meta line after the badge. The text never contains "urgent", so the "no lower-case urgent in the panel" rule and `checks/tags-ui.check.js` are unaffected.

### 4. Ticking in place
`setInterval(() => document.querySelectorAll('.sla[data-due]').forEach(el => paintTimer(el, Date.now())), 15000)`, plus a paint right after every render. It only changes text and one class, never the DOM structure. Always reading `Date.now()` (never a cached start time) lets a check move the clock: Playwright's `page.clock`, or `playwright-cli eval "() => { const real = Date.now; Date.now = () => real() + 4*3600e3; }"`. 15 s keeps the spec's "within 30 seconds" safe.

### 5. Detail panel refreshes from the PATCH response
- Status handler: read the PATCH response (it already includes `sla_due_at`), set `.sla-slot` to `slaTimer(updated)`, then call `loadTickets()` / `loadCounts()` as today. If the response is not OK, leave the slot alone.
- Priority handler: on success, also set `.sla-slot` from `updated`. On failure, do nothing to the slot (it still shows the old deadline), next to the existing dropdown and badge revert.

### 6. Styles
`.sla { font-size: 12px; color: var(--muted); }` and `.sla-overdue { color: #b91c1c; font-weight: 600; }`. Only the Overdue state is red. The timer is not a `.priority` element, so the priority-badge colour scenarios are unaffected.

### 7. Tests and checks
- API scenarios go in a new `test/sla.test.js`, with a `freshServer()` helper like the one in `test/priority.test.js` (own in-memory seeded DB per mutating test). Target tests compare `Date.parse(sla_due_at) - Date.parse(created_at + 'Z')` against the expected hours, so they don't depend on the wall clock.
- UI scenarios are checked with `playwright-cli` against `data/sla-check.db` on port 3002 (the priority change used 3001; `checks/` uses 3210/3211), re-seeded before each scenario that changes data. "Fresh" tickets are created with `curl`/`fetch` to the running server right before the page reload.
- Existing tests and `checks/*.check.js` are not edited. They check API order, filters, counts, tags and the Open-tab row count, none of which this change touches.

## Risks / Trade-offs

- [Browser clock differs from server clock] → The countdown is off by the skew. Order is unaffected, since it uses only server-computed deadlines. Acceptable for an internal tool; checks run browser and server on the same machine.
- [All seed tickets are Overdue, so the demo shows little countdown] → The spec scenarios create fresh tickets for the time-left cases. Relative seed dates would be a separate change to `data/seed.json` and `test/priority.test.js` expectations, which this change avoids.
- [Seed scenarios depend on the date being after 2026-11-27 16:41 UTC] → Already true and stays true; noted in the scenario.
- ["3h 59m left" depends on reloading within a minute of creating the ticket] → Checks create the ticket right before the reload. The failed-save scenario allows one minute of slack.
- [Closing a ticket is the only way to stop the clock, so "answered but still open" tickets show Overdue] → A known limitation (proposal Assumption 1). Real first-response tracking is out of scope.
- [Changing the sort is a visible change for agents used to newest-first] → It is what the support lead asked for. Priority still dominates, and the new order is spelled out in the modified `ticket-priority` scenarios.

## Migration Plan

No schema or data migration: `sla_due_at` is derived, and the API change only adds a field. Deploy is a normal restart. To roll back, revert the commit. No data needs cleaning up.
