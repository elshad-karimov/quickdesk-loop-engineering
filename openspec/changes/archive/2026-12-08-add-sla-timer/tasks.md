# Tasks

API tests go in a new `test/sla.test.js`. Every test that changes data builds its own fresh server first (`openDb(':memory:')`, `seed(db)`, `createApp(db).listen(0)`), using a `freshServer()` helper like the one in `test/priority.test.js`, and closes it at the end. Do not edit existing tests or anything in `checks/`.

Browser checks use `playwright-cli` against a fresh database: `QUICKDESK_DB=data/sla-check.db npm run seed`, then `QUICKDESK_DB=data/sla-check.db PORT=3002 npm start`, then open http://localhost:3002. Stop the server and re-seed before any scenario that follows a data change. "Fresh" tickets are created with a `POST http://localhost:3002/api/tickets` right before the page reload. To move the browser clock, use `playwright-cli eval` to wrap `Date.now` (design decision 4).

## 1. API: response deadline

- [x] 1.1 In `src/app.js`, add `SLA_HOURS` (urgent 4, high 8, normal 24, low 72) and a `withSla(row)` helper that adds `sla_due_at` (design decision 1): `null` when closed, otherwise `created_at` read as UTC plus the target, formatted `YYYY-MM-DDTHH:MM:SSZ`. Use it in `getTicket` and in the `GET /api/tickets` row mapping. Do not change the SQL order. Add tests to `test/sla.test.js` for the scenarios "New tickets get the target for their priority", "Default priority gets the normal target", "Seeded deadlines" and "Single ticket and tag responses include the deadline". Verify with `npm test`: the new tests pass and all existing tests still pass unedited.
- [x] 1.2 Add tests, each on a fresh server, for "Lowering the priority moves the deadline" (ticket 5 → `low` → `2026-11-08T13:28:00Z`, also on `GET`) and "Closing and reopening" (ticket 1 → closed → `null`, → pending → `2026-11-01T13:00:00Z`). Fix `withSla` if either fails. Verify with `npm test` and `node --no-warnings --test checks/*.check.js` (both `# fail 0`).

## 2. UI: list order

- [x] 2.1 In `public/app.js`, change the `renderTickets()` comparator to priority rank, then closed last, then `sla_due_at` ascending, then id descending (design decision 2), and update the comment above `PRIORITY_RANK`. Verify with `playwright-cli` on a fresh database: "All tab order with sample data" (rows 1–4: ticket 1, 6, 17, 4), "Closed tickets come after open and pending ones of the same priority" (row 18 is ticket 24, rows 19–24 are 21, 10, 8, 7, 3, 2), "Open tab keeps priority order" (1, 17, 5), "Pending tab keeps priority order" (6, 4), "Search results keep priority order" ("login": 1 then 23), and "API order is unchanged" (already covered by `test/priority.test.js`).
- [x] 2.2 Verify the order after data changes with `playwright-cli`, re-seeding before each: "A ticket with time left goes below overdue ones" (a new normal ticket is row 19 of 25), "Low goes below normal" (ticket 24 → Low is row 24 of 24), and "Raising a ticket to urgent moves it up" (ticket 14 → Urgent: row 1 is ticket 1, row 2 is ticket 14 with an "Urgent" badge, the same after a reload). Also re-run "Dropdown shows the current priority" and "Failed save reverts the dropdown and badge" from the modified `ticket-priority` spec to confirm they still pass.

## 3. UI: timer on rows and in the panel

- [x] 3.1 In `public/app.js`, add `slaTimer(t)` and `paintTimer(el, now)` (design decision 3) and render the timer in each row's `.meta` after the status and in a `.sla-slot` in the detail panel's meta line. Paint right after each render. In `public/style.css`, add `.sla` (muted) and `.sla-overdue` (`#b91c1c`, bold) (design decision 6). Verify with `playwright-cli`: "One timer per open or pending row" (18 rows with exactly one `.sla`, 6 without), "Seeded open ticket is overdue" (row and panel read "Overdue", row colour `rgb(185, 28, 28)`), "Pending tickets are timed too" (6 × "Overdue"), "Closed tab has no timers", "Fresh tickets count down from their target" ("3h 59m left", "23h 59m left", "2d 23h left", none red), and "Timer in the detail panel" ("3h 59m left"). Also confirm "No lower-case "urgent" in the detail panel" from `ticket-priority` still passes on ticket 1.
- [x] 3.2 Add the 15-second `setInterval` that repaints every `.sla[data-due]` in place from `Date.now()` (design decision 4). Verify with `playwright-cli` on a fresh urgent ticket, wrapping `Date.now` from `eval`: "Under an hour shows minutes only" (clock at due − 30m30s → "30m left" within 30 s, no reload) and "A ticket turns overdue while the page is open" (+4 h → "Overdue" in red within 30 s, row order unchanged, no reload: check with a `window` marker set before and still present after).

## 4. UI: timer follows changes in the panel

- [x] 4.1 In the status `change` handler, read the PATCH response and, when OK, set `.sla-slot` from it before reloading the list (design decision 5). Verify with `playwright-cli`, freshly seeded: "Closing removes the timer, reopening brings it back" (ticket 5 → closed: no timer in the panel or on the row; → open: "Overdue" in both, no reload).
- [x] 4.2 In the priority `change` handler, set `.sla-slot` from the response on success and leave it alone on failure. Verify with `playwright-cli`: "Lowering a fresh urgent ticket to low" (panel and row read "2d 23h left"), "Raising an old ticket makes it overdue" (ticket 14 → Urgent: panel "Overdue" in red), and "Failed save keeps the old timer" (server stopped, choose Low: panel still "3h 59m left" or "3h 58m left", and the dropdown and badge revert as before).

## 5. Final checks

- [ ] 5.1 Run `npm test` and confirm `# fail 0`: the existing tests unchanged, plus `test/sla.test.js`. Run `node --no-warnings --test checks/*.check.js` and confirm `# fail 0` (including `checks/tags-ui.check.js` and `checks/ui.check.js`). Then, on a freshly seeded `data/sla-check.db`, run the `playwright-cli` browser check for every UI scenario in `specs/ticket-sla/spec.md` and `specs/ticket-priority/spec.md`, and confirm each API scenario is covered by a passing test. That is 9 requirements and 29 scenarios in this change's delta specs, plus a re-check of the unchanged `ticket-priority` UI scenarios (badges, capitalisation). Re-seed after each scenario that changes data. Record pass/fail per scenario in `verification.md` using the scenario names from the specs, then delete `data/sla-check.db`.

## Workflow follow-up

- Archive the change after review. That creates `openspec/specs/ticket-sla/spec.md`, renames the list-order requirement in `openspec/specs/ticket-priority/spec.md` and replaces the two modified requirement blocks.
