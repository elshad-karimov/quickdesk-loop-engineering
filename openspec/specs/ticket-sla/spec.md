# ticket-sla Specification

## Purpose

Shows support agents how long they have left to give each open or pending ticket its first answer, based on the response-time target for the ticket's priority, and flags tickets that have missed it.

## Requirements

### Requirement: Response targets per priority
Each priority SHALL have a fixed response target: `urgent` 4 hours, `high` 8 hours, `normal` 24 hours, `low` 72 hours. The targets are wall-clock hours counted from the ticket's `created_at`, read as UTC, with no pause for nights, weekends or the pending status.

#### Scenario: New tickets get the target for their priority
- **GIVEN** the app is running with freshly seeded sample tickets
- **WHEN** a client posts `{ "subject": "Hello", "body": "Test body", "customer": "Test User" }` to `/api/tickets` four times, with `"priority"` set to `"urgent"`, `"high"`, `"normal"` and `"low"`
- **THEN** for each returned ticket, `sla_due_at` minus `created_at` (read as UTC) is exactly 4, 8, 24 and 72 hours respectively

#### Scenario: Default priority gets the normal target
- **WHEN** a client posts `{ "subject": "Hello", "body": "Test body", "customer": "Test User" }` (no priority) to `/api/tickets`
- **THEN** the returned ticket has `priority` `normal` and its `sla_due_at` is exactly 24 hours after its `created_at`

### Requirement: Every ticket in the API carries its response deadline
Every ticket object returned by the API (list, single ticket, create, update, tag changes) SHALL include `sla_due_at`. For an `open` or `pending` ticket it SHALL be `created_at` plus the target for its current priority, formatted `YYYY-MM-DDTHH:MM:SSZ` (UTC). For a `closed` ticket it SHALL be `null`. The order of `GET /api/tickets` and all existing fields SHALL stay unchanged.

#### Scenario: Seeded deadlines
- **GIVEN** freshly seeded sample tickets
- **WHEN** a client requests `GET /api/tickets`
- **THEN** all 24 tickets have an `sla_due_at` key
- **AND** ticket 1 (`urgent`, created `2026-11-01 09:00:00`) has `2026-11-01T13:00:00Z`, ticket 6 (`high`, created `2026-11-06 14:35:00`) has `2026-11-06T22:35:00Z`, and ticket 5 (`normal`, created `2026-11-05 13:28:00`) has `2026-11-06T13:28:00Z`
- **AND** the 6 closed tickets (2, 3, 7, 8, 10, 21) have `null`, and the 18 open or pending tickets have a non-null value

#### Scenario: Single ticket and tag responses include the deadline
- **GIVEN** freshly seeded sample tickets
- **WHEN** a client requests `GET /api/tickets/1`, then posts `{ "tag": "vip" }` to `/api/tickets/1/tags`
- **THEN** both responses have `sla_due_at` `2026-11-01T13:00:00Z`

### Requirement: The deadline follows priority and status changes
When a ticket's priority changes, its `sla_due_at` SHALL be recomputed from `created_at` with the new target. Closing a ticket SHALL make `sla_due_at` `null`. Reopening it (to `open` or `pending`) SHALL bring back the deadline for its current priority. The PATCH response SHALL already show the new value.

#### Scenario: Lowering the priority moves the deadline
- **GIVEN** freshly seeded sample tickets, where ticket 5 is `normal` with `sla_due_at` `2026-11-06T13:28:00Z`
- **WHEN** a client sends `PATCH /api/tickets/5` with `{ "priority": "low" }`
- **THEN** the response has `sla_due_at` `2026-11-08T13:28:00Z`
- **AND** `GET /api/tickets/5` returns the same value

#### Scenario: Closing and reopening
- **GIVEN** freshly seeded sample tickets
- **WHEN** a client sends `PATCH /api/tickets/1` with `{ "status": "closed" }`
- **THEN** the response has `sla_due_at` `null`
- **AND** after `PATCH /api/tickets/1` with `{ "status": "pending" }`, the response has `sla_due_at` `2026-11-01T13:00:00Z` again

### Requirement: Open and pending tickets show the time left
Every open or pending list row, and the detail panel of an open or pending ticket, SHALL show exactly one timer with the time left until `sla_due_at`, rounded down to whole minutes, as "Xd Yh left" when 24 hours or more remain, "Xh Ym left" from 1 to 24 hours, and "Ym left" under an hour. The time-left text SHALL NOT be red.

#### Scenario: Fresh tickets count down from their target
- **GIVEN** the app is running with freshly seeded sample tickets
- **WHEN** a client creates "SLA urgent" with `priority` `urgent`, "SLA normal" with no priority, and "SLA low" with `priority` `low`, and within one minute the user reloads the page
- **THEN** the "SLA urgent" row shows "3h 59m left", the "SLA normal" row shows "23h 59m left", and the "SLA low" row shows "2d 23h left"
- **AND** none of those timers has a computed `color` of `rgb(185, 28, 28)`

#### Scenario: Under an hour shows minutes only
- **GIVEN** a ticket "SLA urgent" created through the API with `priority` `urgent`, shown in the list
- **WHEN** the browser clock is set to 30 minutes 30 seconds before its `sla_due_at`
- **THEN** within 30 seconds, without a page reload, its row shows "30m left"

#### Scenario: Timer in the detail panel
- **GIVEN** a ticket "SLA urgent" created through the API with `priority` `urgent` less than a minute ago
- **WHEN** the user opens it
- **THEN** the detail panel shows "3h 59m left"

#### Scenario: One timer per open or pending row
- **GIVEN** freshly seeded sample tickets on the All tab
- **WHEN** the user looks at the list
- **THEN** each of the 18 open or pending rows shows exactly one timer, and the 6 closed rows show none

### Requirement: Missed deadlines show Overdue in red
When the current time is at or past `sla_due_at`, the timer SHALL read "Overdue" instead of a time left, with a computed text `color` of `rgb(185, 28, 28)`. The word "Overdue" SHALL always be present, so the state is never shown by colour alone.

#### Scenario: Seeded open ticket is overdue
- **GIVEN** freshly seeded sample tickets, and the clock is after 2026-11-27 16:41 UTC
- **WHEN** the user opens the ticket list
- **THEN** the "Can't log in after password reset" row shows a timer with the text "Overdue" and a computed `color` of `rgb(185, 28, 28)`
- **AND** opening that ticket shows "Overdue" in the detail panel

#### Scenario: Pending tickets are timed too
- **GIVEN** freshly seeded sample tickets
- **WHEN** the user clicks the "Pending" tab
- **THEN** all 6 rows show "Overdue"

#### Scenario: A ticket turns overdue while the page is open
- **GIVEN** a ticket "SLA urgent" created through the API with `priority` `urgent`, whose row shows "3h 59m left"
- **WHEN** the browser clock moves forward 4 hours
- **THEN** within 30 seconds, without a page reload, its row reads "Overdue" in red, and the order of the list rows is unchanged

### Requirement: Changing priority in the detail panel updates the timer
After a priority change from the detail panel is saved, the panel timer and the ticket's list row timer SHALL show the new deadline without a page reload. If the save fails, the panel timer SHALL keep showing the previous deadline.

#### Scenario: Lowering a fresh urgent ticket to low
- **GIVEN** a ticket "SLA urgent" created through the API with `priority` `urgent` less than a minute ago, open in the detail panel showing "3h 59m left"
- **WHEN** the user chooses "Low" in the Priority dropdown
- **THEN** without a page reload, the panel timer and the "SLA urgent" list row timer both read "2d 23h left"

#### Scenario: Raising an old ticket makes it overdue
- **GIVEN** freshly seeded sample tickets, and "Typo in the welcome email" (ticket 14, `normal`, open) is open in the detail panel
- **WHEN** the user chooses "Urgent" in the Priority dropdown
- **THEN** the panel timer reads "Overdue" in red

#### Scenario: Failed save keeps the old timer
- **GIVEN** a ticket "SLA urgent" created through the API with `priority` `urgent` less than a minute ago, open in the detail panel showing "3h 59m left"
- **WHEN** the server is stopped and the user chooses "Low" in the Priority dropdown
- **THEN** the panel timer still reads "3h 59m left" (or "3h 58m left" if a minute boundary passed)

### Requirement: Closed tickets show no timer
A closed ticket SHALL show no timer on its list row or in the detail panel. Closing a ticket from the detail panel SHALL remove its timer from the panel and the list without a page reload; reopening it SHALL show the timer again.

#### Scenario: Closed tab has no timers
- **GIVEN** freshly seeded sample tickets
- **WHEN** the user clicks the "Closed" tab
- **THEN** none of the 6 rows shows a timer, and no row contains the text "Overdue" or "left"

#### Scenario: Closing removes the timer, reopening brings it back
- **GIVEN** freshly seeded sample tickets on the All tab, with "Dark mode text is hard to read" (ticket 5, open) open in the detail panel showing "Overdue"
- **WHEN** the user changes its Status to "closed"
- **THEN** without a page reload, neither the detail panel nor its list row shows a timer
- **AND** after changing its Status back to "open", both show "Overdue" again
