# Proposal

## Why

Support promises customers a first answer within a set time per priority: Urgent 4 hours, High 8 hours, Normal 24 hours, Low 3 days (`notes/hannah-sla.md`). Agents can't see how close a ticket is to that deadline. Inside one priority the list puts the newest ticket on top, so the ticket nearest its deadline (or already past it) sinks to the bottom of its group. That is the same "buried ticket" problem the priority change set out to fix.

## What Changes

- Every ticket object from the API gets a new field, `sla_due_at`. For an open or pending ticket it is the response deadline: `created_at` plus the target for its priority, as an ISO 8601 UTC string. For a closed ticket it is `null`. The field is worked out when the ticket is read, so it follows priority and status changes at once and needs no new column or migration.
- Every open or pending list row, and the detail panel of an open or pending ticket, shows how much time is left ("3h 59m left", "2d 23h left") or **"Overdue"** in red once the deadline has passed. Closed tickets show no timer. The text counts down while the page is open, without a reload.
- **BREAKING (UI order, live behaviour):** inside each priority the list is ordered by deadline, soonest (or most overdue) first, instead of newest first. Closed tickets have no deadline and come after the open and pending tickets of the same priority, newest first. Priority still comes first (urgent, high, normal, low). `GET /api/tickets` stays newest first by id.
- **BREAKING (UI behaviour):** raising an older ticket to Urgent no longer puts it on row 1 when an urgent ticket with an earlier deadline already exists. With the sample data, ticket 14 raised to Urgent lands on row 2, under ticket 1.

## Capabilities

### New Capabilities
- `ticket-sla`: response-time targets per priority, the `sla_due_at` deadline in the API (and how it follows priority and status changes), and the time-left / Overdue timer on list rows and in the detail panel.

### Modified Capabilities
- `ticket-priority`:
  - "List is sorted by priority, then newest first" is renamed to "List is sorted by priority, then by response deadline", and its rule and scenarios change ("All tab order with sample data", "Open tab keeps priority order", "Pending tab keeps priority order" get new expected rows; "Search results keep priority order", "Low goes below normal" and "API order is unchanged" keep their results).
  - "Priority dropdown in the detail panel": the requirement text is unchanged, but its "Raising a ticket to urgent moves it up" scenario now expects ticket 14 on row 2 under ticket 1, so the whole block is carried as MODIFIED. Refreshing the timer after a priority change is a new requirement in `ticket-sla`.

No other requirement changes. "Every ticket has exactly one priority" still holds; the extra `sla_due_at` field is specified in `ticket-sla` rather than by editing it. `ticket-search` is unchanged: search filters the same way and the order rule lives in `ticket-priority`.

## Assumptions

Hannah's note leaves these open. No questions were asked, so each is a decision made here and can be changed in review:

1. **The clock starts at `created_at` and stops only when the ticket is closed.** QuickDesk records no replies, so there is no "first answer" event to stop it. Closing is the only signal available. Reopening a closed ticket brings its timer back with the same deadline (usually already Overdue).
2. **Pending tickets keep counting.** Hannah asked for a timer on "open or pending" tickets. Pausing while waiting on the customer is out of scope.
3. **Targets are wall-clock hours, 24/7.** No business hours, weekends or holidays. "3 days" is 72 hours.
4. **The deadline follows the current priority.** Changing priority recomputes the deadline from `created_at` with the new target; there is no history of earlier targets. Raising an old ticket to Urgent can make it Overdue at once; lowering it can take it out of Overdue.
5. **Times are UTC.** `created_at` values (SQLite `datetime('now')` and the seed data) are read as UTC. `sla_due_at` is returned as `YYYY-MM-DDTHH:MM:SSZ`.
6. **"Closest to running out" means earliest deadline first, including overdue tickets.** The most overdue ticket of a priority is on top. Equal deadlines are broken by newest (highest id) first.
7. **Closed tickets sort after open and pending ones in the same priority**, newest first, the same as before. They do not move into a separate group, and priority still wins over everything else.
8. **Time-left format:** rounded down to whole minutes. 24 hours or more: "Xd Yh left"; 1 to 24 hours: "Xh Ym left"; under an hour: "Ym left"; at or past the deadline: "Overdue". The countdown text uses the browser's clock and refreshes at least every 30 seconds. The order never needs refreshing, because deadlines don't move with time.
9. **Red means `rgb(185, 28, 28)`**, the same red as the Urgent badge, used as the text colour of "Overdue". Time-left text is not red. "Overdue" is a word, so the state is never shown by colour alone.
10. **The timer shows in two places:** each open/pending list row and the detail panel. It is a separate element from the priority badge, so the rule that only the Urgent priority badge is red still holds.
11. **Sample data stays as it is.** All sample tickets were created between 2026-11-01 and 2026-11-24, so from 2026-11-27 16:41 UTC every open and pending sample ticket is Overdue. Scenarios that use the seed data assume the clock is past that moment. Scenarios that need a ticket with time left create a fresh one through the API.
12. **No new npm dependencies, no schema change, no change to `checks/` or existing tests.**

## Out of scope

- Recording replies or a real "first response" time, and stopping the clock on that.
- Pausing the clock while pending or outside business hours; per-customer or per-plan targets; editing the targets in the UI (they are fixed in code).
- An SLA report, overdue counts or an "Overdue" filter/tab (ticket 13 "Need an SLA report" asks for a report; that stays a separate change). `GET /api/tickets/priority-counts` and `GET /api/tickets/counts` are unchanged.
- Notifications (Slack, email) when a ticket is near or past its deadline.
- Changing the API order of `GET /api/tickets`, or sorting on the server.

## Impact

- **Code:** `src/app.js` (SLA targets, `sla_due_at` on every ticket object), `public/app.js` (sort, timer rendering and tick, refresh after status/priority change), `public/style.css` (timer and Overdue styles). No change to `src/db.js` or `data/seed.json`.
- **API:** additive field `sla_due_at` on list, single ticket, create, update and tag responses. Order, status codes and error messages are unchanged.
- **Tests and checks:** a new `test/sla.test.js`. Every existing test and every file in `checks/` keeps passing unedited: they check API order, counts, filters, tags and the Open tab row count, none of which change. `checks/tags-ui.check.js` looks for lower-case "urgent" in the panel; the timer text ("Overdue", "… left") adds no such word.
- **Specs that will go out of date if not modified here:** four `ticket-priority` scenarios ("All tab order with sample data", "Open tab keeps priority order", "Pending tab keeps priority order", "Raising a ticket to urgent moves it up") would fail against the new order. They are updated in the delta spec.
- **Archived change** `2026-12-08-add-ticket-priority/verification.md` records the old row orders; it is history and is not edited.
