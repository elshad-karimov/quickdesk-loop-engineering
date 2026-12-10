# Proposal

## Why

Important tickets get lost. Yesterday Maya Patel, one of our biggest customers, waited almost a day because her "can't log in" ticket was buried under 11 other open tickets in a list that only sorts newest first (Hannah, support lead). Marcus (support manager) also needs to know how many tickets are at each priority for the weekly report. A priority on every ticket, with the most urgent at the top of the list, fixes both problems.

## What Changes

- Every ticket has exactly one priority: `low`, `normal`, `high` or `urgent`.
- New tickets default to `normal`. `POST /api/tickets` accepts an optional `priority`; an unknown value returns 400.
- `PATCH /api/tickets/:id` accepts `priority` (alone or together with `status`); an unknown value returns 400. Every ticket response includes `priority`.
- In the detail panel, agents change the priority from a "Priority" dropdown next to the Status dropdown.
- The ticket list sorts by priority (urgent, high, normal, low), newest first within the same priority. This applies on every status tab and while searching.
- Each list row and the detail panel show a priority badge with the priority as text. Urgent is red, and also says "Urgent", so it is never shown by colour alone.
- New endpoint `GET /api/tickets/priority-counts` returns `{ urgent, high, normal, low }`, counting only tickets that are not closed.
- Existing databases get the new `priority` column through `ALTER TABLE` when the app starts. Existing tickets become `normal`.
- Sample data: ticket #1 (Maya Patel, "Can't log in after password reset") is `urgent`. #17 "API key not working" and #6 "Refund for duplicate charge" are `high`. Every other sample ticket is `normal`.
- Not breaking: `GET /api/tickets` keeps its current newest-first order, and `GET /api/tickets/counts` keeps its current shape. The priority order is applied in the list UI.

### Out of scope

- Working out urgency automatically from the words in a ticket. The SLA-report ticket that contains "urgent" stays `normal`.
- Slack or any other notification when an urgent ticket arrives.
- Weekly history or reports over time. The counts endpoint returns current counts only.
- A VIP flag or tier for customers.
- Priority filter tabs or any other way to filter the list by priority.
- Sorting the JSON from `GET /api/tickets` by priority, and adding priority counts to the UI.
- Showing priority anywhere else in the UI, such as the page header.
- New npm dependencies.

## Capabilities

### New Capabilities
- `ticket-priority`: The priority field (allowed values, default, validation on create and update, storage and migration), changing it in the UI, priority-first ordering of the ticket list, the priority badge, and the priority counts endpoint.

### Modified Capabilities
<!-- None: openspec/specs/ is empty. The in-flight add-ticket-search change only says "sorting changes" are out of scope for search and does not specify an order, so it does not conflict. -->

## Impact

- `src/db.js`: `priority TEXT NOT NULL DEFAULT 'normal'` in `CREATE TABLE`; an `ALTER TABLE` migration for databases created without the column; `seed()` inserts `priority`.
- `data/seed.json`: `"priority"` on every sample ticket (1 urgent, 2 high, 21 normal).
- `src/app.js`: a `PRIORITIES` list; validation in POST and PATCH; the new `GET /api/tickets/priority-counts` route, registered before `/:id`.
- `public/app.js`, `public/style.css`: client-side sort in `renderTickets()`, badges on list rows and in the detail panel, and the Priority dropdown.
- Tests: new `test/priority.test.js`. Existing tests and `checks/*.check.js` need no edits and must stay green.
- Dependencies: none added.
