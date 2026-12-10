# Design

## Context

See proposal.md (Why) for the motivation and specs/ticket-priority/spec.md for the requirements. Current state that shapes the approach:

- `src/db.js` creates `tickets` with `CREATE TABLE IF NOT EXISTS`. That statement never alters an existing table, so a developer's `data/quickdesk.db` would not get a new column on its own.
- `src/app.js` returns `SELECT t.*` rows, so a new column appears in every ticket response with no extra mapping. `PATCH /api/tickets/:id` currently requires `status`.
- `GET /api/tickets` orders by `t.id DESC`. Several tests assert that order (`test/tickets.test.js`, `test/status-filter.test.js`, `test/tags.test.js`), and so do the acceptance checks in `checks/`, which the loop may not edit: `status-filter.check.js` checks `rows[0].id > rows[1].id` on `?status=open`, and the sample ticket 1 is open.
- `GET /api/tickets/counts` returns `{open, pending, closed}`. The status tabs and `checks/status-filter.check.js` depend on that exact shape.
- `public/app.js` keeps the fetched `tickets` array and filters it in `renderTickets()` on every search keystroke. Status tabs refetch with `?status=`.

## Goals / Non-Goals

**Goals:**
- Add priority with no change to existing API responses beyond the new `priority` field, and keep every existing test and check green without edits.
- Put all ordering in one place, so tabs, search and post-edit reloads cannot disagree.
- A migration that is safe to run on every start.

**Non-Goals:**
- A shared constants module between server and browser. The four values are duplicated in `src/app.js` and `public/app.js`, as `STATUSES` already is.
- CHECK constraints in SQLite. Validation stays in the API layer, as for `status`.

## Decisions

1. **Sort in the browser, not in SQL.** `renderTickets()` sorts the filtered array by priority rank (urgent 0, high 1, normal 2, low 3), then by `id` descending. Because every path (tab switch, search input, status or priority change) goes through `renderTickets()`, the order holds everywhere.
   *Alternative:* `ORDER BY CASE priority ... END, id DESC` in `GET /api/tickets`. Rejected because it would break the newest-first assertions in `checks/status-filter.check.js` and three test files, as soon as ticket 1 became urgent. Changing the order of a public API is also a bigger change than this feature needs.

2. **"Newest" means highest id.** This matches the existing `ORDER BY t.id DESC`. Sample `created_at` values rise with id, so the two agree on sample data. Ids are unique, so ties cannot happen.

3. **Separate endpoint `GET /api/tickets/priority-counts`.** It runs `SELECT priority, COUNT(*) FROM tickets WHERE status != 'closed' GROUP BY priority`, starts every key at 0 (same pattern as `/counts`), and is registered before `/api/tickets/:id`.
   *Alternatives:* adding priority keys to `/counts` would break the `deepEqual` assertions in tests and checks, and would mix closed and not-closed semantics in one object. `/counts?by=priority` makes one URL return two different shapes. Rejected.

4. **Migration through `PRAGMA table_info`.** After `CREATE TABLE IF NOT EXISTS`, `openDb()` reads `PRAGMA table_info(tickets)`. If no `priority` column exists, it runs `ALTER TABLE tickets ADD COLUMN priority TEXT NOT NULL DEFAULT 'normal'`. SQLite fills existing rows with the default, so all old tickets become `normal` in one statement. The new `CREATE TABLE` also declares the column, so fresh databases skip the ALTER.
   *Alternative:* run the ALTER and catch the "duplicate column" error. Rejected because it hides other errors.

5. **Validation rules.**
   - One rule for create and update: a valid priority is a string that exactly matches one of `PRIORITIES` (lower-case). Implement it once (`PRIORITIES.includes(p)` already rejects wrong case, `""`, `null` and non-strings) and use it in both routes.
   - POST: the existing required-fields check (`subject, body and customer are required`) runs first and is unchanged. Then `priority === undefined` means `normal`; any other value must pass the rule, otherwise 400 with `priority must be one of low, normal, high, urgent`. So explicit `null` is rejected (spec scenario).
   - PATCH: work out which of `status` and `priority` are present (`!== undefined`, so `null` counts as present and is rejected). If neither is present, return 400 `status or priority is required`. Validate each present field: status first (its existing message is unchanged), then priority with the same rule as POST. Then run one `UPDATE` that sets only the present columns, so nothing changes if any field is invalid. If `info.changes === 0`, return 404.
   - Existing behaviour is kept: `{status:'done'}` still returns 400 with the same message, and `{status:'closed'}` still works.

6. **Seed format.** `data/seed.json` gets `"priority"` on every object (explicit, so readers can see the demo setup). `seed()` inserts `t.priority ?? 'normal'`, so older seed files still load. Ticket 1 is urgent; tickets 6 and 17 are high. Ticket 6 is pending, so the Pending tab also demonstrates the sort.

7. **Badge markup.** A badge is `<span class="priority priority-<value>">Urgent</span>`, with the capitalised label as real text content, not CSS `text-transform`. That way the visible text, the accessible name and Playwright's text matching all read "Urgent". It also keeps `checks/tags-ui.check.js` green: after it removes the "urgent" tag from ticket 1, it asserts that `#detail` `innerText` has no case-sensitive `\burgent\b`. Ticket 1 is urgent, so a lower-case badge, option text or `text-transform: lowercase` would fail that check. The lower-case value goes only in attributes (`class`, option `value`), which `innerText` does not include. On list rows it sits in `.meta` before the status. In the detail panel it sits beside the meta line and is re-rendered after a priority change. Urgent: white text on a red background (`#b91c1c`, contrast ratio above 4.5:1). High: amber outline. Normal and low: muted grey. None of the others is red.

8. **Dropdown wiring.** In `showTicket()`, add `<label>Priority <select id="priority">…</select></label>` right after the Status label. Option values are lower-case and option text is capitalised. On `change`: `PATCH {priority}`, update the panel badge from the response, then `loadTickets()`. `loadCounts()` is not needed because status counts do not change. This follows the existing status handler. Remember the previous priority before sending. If the response is not ok, or `fetch` throws, set the dropdown back to that value, re-render the badge with it, and skip `loadTickets()`, so the panel never shows a priority that was not saved.

## Risks / Trade-offs

- [The API order and the UI order differ, which could confuse a future API client] → Document the difference in the route comment and the spec ("API order is unchanged"). A server-side `?sort=priority` can be added later without breaking anything.
- [The priority list is duplicated in the server and client] → Only four values. API tests accept all four (`low`, `high` and `urgent` through PATCH or POST, and `normal` as the default) and reject everything else. The browser check asserts the exact option list (Low, Normal, High, Urgent) but only chooses Urgent and Low. A mismatch in a value the browser check never chooses (Normal or High) would show up as a 400 on save, which the revert behaviour (decision 8) keeps visible and harmless.
- [`npm run seed` while the app is running leaves the server with a stale handle (an existing SETUP.md troubleshooting note)] → The browser-check instructions in tasks.md seed before starting the server.
- [The in-flight `add-ticket-search` spec lists results with "shows exactly …", which says nothing about order] → No conflict. Its scenarios still pass, because only the order of the matched set changes.

## Migration Plan

- Deploy: restart the app. `openDb()` adds the column on first open, and existing tickets become `normal`. No manual step is needed. `npm run seed` rebuilds the demo data with the new priorities.
- Rollback: the old code ignores the extra column (`SELECT *` passes it through, and `INSERT` omits it so the default applies), so reverting the code is safe without dropping the column.
