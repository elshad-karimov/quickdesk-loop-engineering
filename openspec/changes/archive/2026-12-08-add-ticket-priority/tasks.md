# Tasks

API tests go in a new `test/priority.test.js`. Every test that changes data (POST, PATCH, migration) builds its own fresh server first: `const db = openDb(':memory:'); seed(db); createApp(db).listen(0)`, and closes it at the end of the test. A small helper such as `freshServer()` keeps this short. Read-only tests may share one seeded server. No test may depend on data another test changed, so the tests can run in any order. This follows the in-memory pattern of `test/status-filter.test.js`. Do not edit existing tests or anything in `checks/`.

Browser checks use `playwright-cli` against a fresh database: `QUICKDESK_DB=data/priority-check.db npm run seed`, then `QUICKDESK_DB=data/priority-check.db PORT=3001 npm start`, then open http://localhost:3001. Stop the server and re-seed before any check that follows a priority or status change.

## 1. Data model, migration and seed

- [x] 1.1 In `src/db.js`, add `priority TEXT NOT NULL DEFAULT 'normal'` to `CREATE TABLE tickets`. After the `exec`, read `PRAGMA table_info(tickets)` and run `ALTER TABLE tickets ADD COLUMN priority TEXT NOT NULL DEFAULT 'normal'` only when the column is missing (design decision 4). Add tests to `test/priority.test.js`:
  - In a temp directory (`fs.mkdtempSync(os.tmpdir() + '/qd-')`), create a file database with the old schema (the old `CREATE TABLE` without priority) and 2 tickets: "Can't log in after password reset" (`open`, `2026-11-01 09:00:00`) and "Refund for duplicate charge" (`pending`, `2026-11-06 14:35:00`). Call `openDb(file)`. Both tickets keep their subject, status and created_at, both have `priority` `normal`, and `PATCH /api/tickets/2 {priority:'urgent'}` returns 200 with `urgent` (scenario "Old database gains the column").
  - Call `openDb(file)` again. Assert that it does not throw, that ticket 2 is still `urgent` and that ticket 1 is still `normal` (scenario "Opening twice is safe").
  Verify with `npm test`.
- [x] 1.2 In `data/seed.json`, add `"priority"` to all 24 tickets: ticket 1 (Maya Patel) `urgent`, ticket 6 "Refund for duplicate charge" and ticket 17 "API key not working" `high`, all others `normal`. In `seed()`, insert `t.priority ?? 'normal'`. Add tests: `GET /api/tickets` has exactly 1 urgent (id 1, Maya Patel), 2 high (ids 6 and 17) and 21 normal, every ticket has a valid `priority`, and `GET /api/tickets/1` has `urgent` (scenarios "Seeded priorities" and "List and detail responses include priority"). Also test that `GET /api/tickets/13` ("Need an SLA report") is `normal` (scenario "The word "urgent" does not set priority"). Verify with `npm test`.

## 2. API: create, update, counts

- [x] 2.1 In `src/app.js`, add `const PRIORITIES = ['low', 'normal', 'high', 'urgent']` and one validity check, `PRIORITIES.includes(p)`, shared by POST and PATCH (design decision 5). In `POST /api/tickets`, keep the existing required-fields check first. Then, if `priority` is `undefined`, use `normal`. If it fails the check, return 400 `{ error: 'priority must be one of low, normal, high, urgent' }` before inserting. Include `priority` in the INSERT. Add tests, each on a fresh server:
  - Create without priority → 201, `normal`, `open` (scenario "Create without priority").
  - Create with `high` → 201, and `GET` of the new id returns `high` (scenario "Create with a priority").
  - `critical` → 400 with the exact message, and the list still has 24 tickets (scenario "Unknown value on create").
  - `Urgent`, `""`, `null` and `3` → each 400 with the exact message, and the list still has 24 tickets (scenario "Wrong case, empty, null and non-string are rejected on create").
  - No `subject` plus `priority: 'critical'` → 400 `subject, body and customer are required`, and the list still has 24 tickets (scenario "Required fields are checked before priority on create").
  Verify with `npm test`.
- [x] 2.2 Rewrite `PATCH /api/tickets/:id` as described in design decision 5. Find which of `status` and `priority` are present (`!== undefined`). If neither is, return 400 `status or priority is required`. Validate status first (existing message unchanged), then priority with the same check as POST. Run one `UPDATE` that sets only the present columns, and return 404 when no row changes. Add tests, each on a fresh seeded server:
  - `{priority:'low'}` on ticket 5 → 200, `low`, `open`. `GET /api/tickets/5` agrees (scenario "Change priority only").
  - `{status:'pending'}` on ticket 1 → `pending`, still `urgent` (scenario "Change status only keeps priority").
  - `{status:'closed', priority:'critical'}` on ticket 9 "Change billing email" → 400 with the priority message. `GET /api/tickets/9` is still `open`/`normal` (scenario "Unknown priority on update changes nothing").
  - `{priority: 'Urgent'}`, then `''`, then `null`, then `3`, on ticket 9 → each 400 with the priority message. Ticket 9 is still `normal` (scenario "Wrong case, empty, null and non-string are rejected on update").
  - `{}` on ticket 5 → 400 `status or priority is required` (scenario "Empty update body").
  - `{priority:'high'}` on ticket 999 → 404 (scenario "Unknown ticket").
  Verify with `npm test`. The existing PATCH tests in `test/tickets.test.js` must still pass unedited.
- [x] 2.3 Add `GET /api/tickets/priority-counts`, registered before `/api/tickets/:id`. Start all four keys at 0, then fill them from `SELECT priority, COUNT(*) AS n FROM tickets WHERE status != 'closed' GROUP BY priority`. Add a comment on `GET /api/tickets` saying that it stays newest first and the UI applies priority order. Add tests:
  - Seeded data → `{urgent:1, high:2, normal:15, low:0}` (scenario "Counts for the sample data").
  - On a fresh server, `PATCH /api/tickets/1 {status:'closed'}` → `{urgent:0, high:2, normal:15, low:0}` (scenario "Closing a ticket removes it from the counts").
  - Empty in-memory database, not seeded → all zeros (scenario "Empty database").
  - `/api/tickets/counts` is still `{open:12, pending:6, closed:6}` (scenario "Status counts unchanged").
  - `GET /api/tickets` is still ordered by id descending, with ticket 24 first and ticket 1 last (scenario "API order is unchanged").
  Verify with `npm test` and with `node --no-warnings --test checks/*.check.js`.

## 3. UI: sorting and badges

- [x] 3.1 In `public/app.js`, add a `PRIORITY_RANK` map (urgent 0, high 1, normal 2, low 3). In `renderTickets()`, sort the filtered tickets by rank, then by `id` descending, before building rows (design decision 1). Verify with `playwright-cli` on a fresh database:
  - All tab: rows 1–4 are "Can't log in after password reset", "API key not working", "Refund for duplicate charge", "Wrong customer name on ticket" (scenario "All tab order with sample data").
  - Open tab: "Can't log in after password reset", "API key not working", "Wrong customer name on ticket" first (scenario "Open tab keeps priority order").
  - Pending tab: "Refund for duplicate charge", then "Customer can't see my reply" (scenario "Pending tab keeps priority order").
  - Search "login": exactly 2 rows, "Can't log in after password reset" first and "Two-factor login request" second (scenario "Search results keep priority order").
- [x] 3.2 Add a `priorityBadge(p)` helper that returns `<span class="priority priority-<p>">` with the capitalised label as text content (no CSS `text-transform`). Put it in each row's `.meta` before the status, and in the detail panel next to the meta line. In `public/style.css`, add the badge styles from design decision 7: urgent is white on `#b91c1c`, high is an amber outline, normal and low are muted. Verify with `playwright-cli`:
  - Every row has exactly one `.priority`. The ticket-1 row says "Urgent", "API key not working" says "High", and "Typo in the welcome email" says "Normal" (scenario "Badges on list rows").
  - The Urgent badge's computed `background-color` is `rgb(185, 28, 28)`. Neither the `background-color` nor the `color` of the High and Normal badges is (scenario "Urgent badge is red and labelled").
  - Opening "API key not working" shows a "High" badge in the panel (scenario "Badge in the detail panel").

## 4. UI: priority dropdown

- [x] 4.1 In `showTicket()`, add `<label>Priority <select id="priority">` right after the Status label. Give it options valued `low`, `normal`, `high`, `urgent`, with the text Low, Normal, High, Urgent, and select the current priority. On `change`, remember the previous value, then `PATCH {priority}`. On success, re-render the panel badge from the response, then call `loadTickets()`. On an error response or a network error, put the previous value back in the dropdown and the badge, and do not reload the list (design decision 8). Verify with `playwright-cli` on a fresh database:
  - Opening ticket 1 shows a combobox named "Priority" as the next form control after "Status", with options exactly Low, Normal, High, Urgent, in that order, and "Urgent" selected (scenario "Dropdown shows the current priority").
  - Opening ticket 1 (no tags): `#detail` `innerText` contains "Urgent" and does not match the case-sensitive `/\burgent\b/` (scenario "No lower-case "urgent" in the detail panel").
  - Setting "Typo in the welcome email" to Urgent changes the panel badge to "Urgent". Without a reload, it moves to row 1 with an "Urgent" badge, and "Can't log in after password reset" moves to row 2 (both are urgent, and ticket 14 is newer). After a page reload, row 1 is still "Typo in the welcome email" with an "Urgent" badge (scenario "Raising a ticket to urgent moves it up").
  - After re-seeding, setting "Wrong customer name on ticket" to Low makes it row 24 of 24, with a "Low" badge (scenario "Low goes below normal").
  - After re-seeding, open "Typo in the welcome email", stop the server, and choose "Urgent". The dropdown goes back to "Normal" and the panel badge reads "Normal". Restart the server and reload: ticket 14 still has a "Normal" badge (scenario "Failed save reverts the dropdown and badge").
  Then run `node --no-warnings --test checks/*.check.js` and confirm `# fail 0`, including `checks/tags-ui.check.js`.

## 5. Final checks

- [x] 5.1 Run `npm test` and confirm it ends with `# fail 0`: the existing tests unchanged, plus the new `test/priority.test.js`. Run `node --no-warnings --test checks/*.check.js` and confirm `# fail 0`. Then, on a freshly seeded database, run the `playwright-cli` browser check for every UI scenario in `specs/ticket-priority/spec.md`, and confirm each API scenario is covered by a passing test. That is 11 requirements and 33 scenarios; re-seed after each scenario that changes data. Record pass/fail per scenario in `verification.md`, using the scenario names from the spec, then delete `data/priority-check.db`.

## Workflow follow-up

- Archive the change after review, so `specs/ticket-priority/spec.md` becomes `openspec/specs/ticket-priority/spec.md`.
