# ticket-priority Specification

## Purpose

Lets support agents mark how important each ticket is, see the most important tickets at the top of the list, and lets managers count open work by priority.

## Requirements

### Requirement: Every ticket has exactly one priority
Every ticket SHALL have exactly one priority, one of `low`, `normal`, `high` or `urgent` (lower-case). Every ticket object returned by the API (list, single ticket, create, update, tag changes) SHALL include a `priority` field with that value.

#### Scenario: List and detail responses include priority
- **GIVEN** freshly seeded sample tickets
- **WHEN** a client requests `GET /api/tickets` and `GET /api/tickets/1`
- **THEN** all 24 tickets in the list have a `priority` that is one of `low`, `normal`, `high`, `urgent`
- **AND** the `GET /api/tickets/1` response ("Can't log in after password reset") has `priority` `urgent`

### Requirement: New tickets default to normal
`POST /api/tickets` SHALL accept an optional `priority`. When `priority` is omitted, the new ticket SHALL get `normal`. When a valid `priority` is given, the ticket SHALL be stored with it.

#### Scenario: Create without priority
- **WHEN** a client posts `{ "subject": "Hello", "body": "Test body", "customer": "Test User" }` to `/api/tickets`
- **THEN** the response status is 201
- **AND** the returned ticket has `priority` `normal` and `status` `open`

#### Scenario: Create with a priority
- **WHEN** a client posts `{ "subject": "Hello", "body": "Test body", "customer": "Test User", "priority": "high" }` to `/api/tickets`
- **THEN** the response status is 201
- **AND** the returned ticket, and `GET /api/tickets/<new id>`, have `priority` `high`

### Requirement: Unknown priority on create is rejected
A valid priority is a string exactly matching `low`, `normal`, `high` or `urgent`; wrong case, `""`, `null` and non-strings are invalid. For an invalid `priority`, `POST /api/tickets` SHALL respond 400 `{ "error": "priority must be one of low, normal, high, urgent" }` and SHALL NOT create a ticket. A missing `subject`, `body` or `customer` SHALL still get the existing required-fields error first.

#### Scenario: Unknown value on create
- **GIVEN** freshly seeded sample tickets (24 tickets)
- **WHEN** a client posts `{ "subject": "Hello", "body": "Test body", "customer": "Test User", "priority": "critical" }` to `/api/tickets`
- **THEN** the response status is 400 with body `{ "error": "priority must be one of low, normal, high, urgent" }`
- **AND** `GET /api/tickets` still returns 24 tickets

#### Scenario: Wrong case, empty, null and non-string are rejected on create
- **GIVEN** freshly seeded sample tickets (24 tickets)
- **WHEN** a client posts `{ "subject": "Hello", "body": "Test body", "customer": "Test User" }` with `"priority"` set to `"Urgent"`, then `""`, then `null`, then `3`
- **THEN** each of the four responses is 400 with body `{ "error": "priority must be one of low, normal, high, urgent" }`
- **AND** `GET /api/tickets` still returns 24 tickets

#### Scenario: Required fields are checked before priority on create
- **GIVEN** freshly seeded sample tickets (24 tickets)
- **WHEN** a client posts `{ "body": "Test body", "customer": "Test User", "priority": "critical" }` (no `subject`) to `/api/tickets`
- **THEN** the response status is 400 with body `{ "error": "subject, body and customer are required" }`
- **AND** `GET /api/tickets` still returns 24 tickets

### Requirement: Agents change priority through the API
`PATCH /api/tickets/:id` SHALL accept `priority`, `status`, or both, and return the updated ticket. Each field whose key is present (even as `null`) SHALL be validated, `priority` with the same rule as on create, and nothing SHALL change unless every present field is valid. An invalid priority SHALL return 400 with the priority error message. A body with neither field SHALL return 400 `{ "error": "status or priority is required" }`. An unknown id SHALL return 404.

#### Scenario: Change priority only
- **GIVEN** freshly seeded sample tickets, where ticket 5 ("Dark mode text is hard to read") has `status` `open` and `priority` `normal`
- **WHEN** a client sends `PATCH /api/tickets/5` with `{ "priority": "low" }`
- **THEN** the response status is 200 and the returned ticket has `priority` `low` and `status` `open`
- **AND** `GET /api/tickets/5` returns `priority` `low` and `status` `open`

#### Scenario: Change status only keeps priority
- **GIVEN** freshly seeded sample tickets, where ticket 1 has `priority` `urgent`
- **WHEN** a client sends `PATCH /api/tickets/1` with `{ "status": "pending" }`
- **THEN** the ticket has `status` `pending` and still has `priority` `urgent`

#### Scenario: Unknown priority on update changes nothing
- **GIVEN** freshly seeded sample tickets, where ticket 9 ("Change billing email") has `status` `open` and `priority` `normal`
- **WHEN** a client sends `PATCH /api/tickets/9` with `{ "status": "closed", "priority": "critical" }`
- **THEN** the response is 400 with `{ "error": "priority must be one of low, normal, high, urgent" }`
- **AND** `GET /api/tickets/9` still returns `status` `open` and `priority` `normal`

#### Scenario: Wrong case, empty, null and non-string are rejected on update
- **GIVEN** freshly seeded sample tickets, where ticket 9 ("Change billing email") has `priority` `normal`
- **WHEN** a client sends `PATCH /api/tickets/9` with `"priority"` set to `"Urgent"`, then `""`, then `null`, then `3`
- **THEN** each of the four responses is 400 with body `{ "error": "priority must be one of low, normal, high, urgent" }`
- **AND** `GET /api/tickets/9` still returns `priority` `normal`

#### Scenario: Empty update body
- **GIVEN** freshly seeded sample tickets
- **WHEN** a client sends `PATCH /api/tickets/5` with `{}`
- **THEN** the response is 400 with `{ "error": "status or priority is required" }`

#### Scenario: Unknown ticket
- **GIVEN** freshly seeded sample tickets (ids 1 to 24)
- **WHEN** a client sends `PATCH /api/tickets/999` with `{ "priority": "high" }`
- **THEN** the response status is 404

### Requirement: Priority dropdown in the detail panel
The detail panel SHALL show a dropdown named "Priority" next to the Status dropdown, offering Low, Normal, High and Urgent with the current priority selected. Choosing a value SHALL save it and, without a page reload, re-sort the list and show the new priority on the panel badge and the list row. If the save fails (an error response or a network error), the dropdown and panel badge SHALL revert to the previous priority and the list SHALL stay unchanged.

#### Scenario: Dropdown shows the current priority
- **GIVEN** the app is running with freshly seeded sample tickets
- **WHEN** the user opens "Can't log in after password reset"
- **THEN** the detail panel has a combobox named "Priority", and it is the next form control after the combobox named "Status"
- **AND** its options are exactly "Low", "Normal", "High", "Urgent", in that order, with "Urgent" selected

#### Scenario: Failed save reverts the dropdown and badge
- **GIVEN** the app is running with freshly seeded sample tickets, and "Typo in the welcome email" (ticket 14, `normal`) is open in the detail panel
- **WHEN** the server is stopped and the user chooses "Urgent" in the Priority dropdown
- **THEN** the Priority dropdown shows "Normal" again and the panel badge reads "Normal"
- **AND** after the server is restarted and the page reloaded, ticket 14 still has a "Normal" badge

#### Scenario: Raising a ticket to urgent moves it up
- **GIVEN** freshly seeded sample tickets on the All tab
- **WHEN** the user opens "Typo in the welcome email" (ticket 14) and chooses "Urgent" in the Priority dropdown
- **THEN** the detail panel badge reads "Urgent"
- **AND** without a page reload, row 1 of the list is "Can't log in after password reset" and row 2 is "Typo in the welcome email" with an "Urgent" badge (both urgent and overdue; ticket 1's deadline is earlier)
- **AND** after reloading the page, row 2 is still "Typo in the welcome email" and its badge reads "Urgent"

### Requirement: Priority text in the detail panel is capitalised
Dropdown option text and badge text SHALL be capitalised words in the DOM ("Urgent"), not lower-case text styled with CSS `text-transform`. The priority dropdown and badge SHALL NOT put the lower-case word "urgent" into the detail panel's visible text (`#detail` `innerText`). A lower-case "urgent" in the panel may only come from a tag chip or from the ticket's own subject or body.

#### Scenario: No lower-case "urgent" in the detail panel
- **GIVEN** the app is running with freshly seeded sample tickets, where ticket 1 ("Can't log in after password reset") has no tags
- **WHEN** the user opens "Can't log in after password reset"
- **THEN** `document.querySelector('#detail').innerText` contains "Urgent"
- **AND** it does not match the case-sensitive pattern `/\burgent\b/`

### Requirement: List is sorted by priority, then by response deadline
The ticket list in the UI SHALL show tickets in priority order urgent, high, normal, low. Within the same priority, open and pending tickets SHALL come first, earliest `sla_due_at` first (newest first on a tie), then closed tickets, newest first. This order SHALL apply on every status tab, while a search is active, and after any status or priority change. `GET /api/tickets` SHALL keep returning tickets newest first.

#### Scenario: All tab order with sample data
- **GIVEN** freshly seeded sample tickets
- **WHEN** the user opens the ticket list on the All tab
- **THEN** the first three rows are "Can't log in after password reset", "Refund for duplicate charge", "API key not working" (both high tickets are overdue; ticket 6's deadline is earlier than ticket 17's)
- **AND** the fourth row is "How do I add a teammate?", the open or pending normal ticket with the earliest deadline (ticket 4)

#### Scenario: Closed tickets come after open and pending ones of the same priority
- **GIVEN** freshly seeded sample tickets
- **WHEN** the user opens the ticket list on the All tab
- **THEN** row 18 is "Wrong customer name on ticket", the open or pending normal ticket with the latest deadline
- **AND** rows 19 to 24 are the closed tickets, newest first: "Password rules too strict", "Search does not find old tickets", "Attachment upload fails over 10 MB", "Email notifications stopped", "Export to CSV is empty", "Invoice shows the wrong amount"

#### Scenario: A ticket with time left goes below overdue ones
- **GIVEN** freshly seeded sample tickets on the All tab
- **WHEN** a client posts `{ "subject": "Fresh normal ticket", "body": "Test body", "customer": "Test User" }` to `/api/tickets` and the user reloads the page
- **THEN** "Fresh normal ticket" is row 19 of 25: after the 15 overdue open and pending normal tickets and before the 6 closed ones, even though it is the newest ticket

#### Scenario: Open tab keeps priority order
- **GIVEN** freshly seeded sample tickets
- **WHEN** the user clicks the "Open" tab
- **THEN** the first two rows are "Can't log in after password reset" and "API key not working", then "Dark mode text is hard to read" (ticket 5, the open normal ticket with the earliest deadline)

#### Scenario: Pending tab keeps priority order
- **GIVEN** freshly seeded sample tickets
- **WHEN** the user clicks the "Pending" tab
- **THEN** the first row is "Refund for duplicate charge", followed by "How do I add a teammate?" (ticket 4, the pending normal ticket with the earliest deadline)

#### Scenario: Search results keep priority order
- **GIVEN** freshly seeded sample tickets
- **WHEN** the user searches for "login"
- **THEN** the list shows exactly 2 rows: "Can't log in after password reset" first and "Two-factor login request" second, even though the second ticket (23) is newer than the first (1)

#### Scenario: Low goes below normal
- **GIVEN** freshly seeded sample tickets on the All tab
- **WHEN** the user opens "Wrong customer name on ticket" and chooses "Low" in the Priority dropdown
- **THEN** "Wrong customer name on ticket" becomes row 24 of 24, the last row of the list, with a "Low" badge

#### Scenario: API order is unchanged
- **GIVEN** freshly seeded sample tickets
- **WHEN** a client requests `GET /api/tickets`
- **THEN** the tickets are ordered newest first by id (ticket 24 first, ticket 1 last), regardless of priority

### Requirement: Priority badge on list rows and detail panel
Every list row and the detail panel SHALL show a badge with the ticket's priority as visible text: "Low", "Normal", "High" or "Urgent". The Urgent badge SHALL use red, and its text SHALL still say "Urgent", so urgency is never shown by colour alone. The other badges SHALL NOT be red.

#### Scenario: Badges on list rows
- **GIVEN** freshly seeded sample tickets
- **WHEN** the user opens the ticket list
- **THEN** the "Can't log in after password reset" row shows a badge with the text "Urgent"
- **AND** the "API key not working" row shows "High", and the "Typo in the welcome email" row shows "Normal"
- **AND** each of the 24 rows shows exactly one priority badge

#### Scenario: Urgent badge is red and labelled
- **GIVEN** freshly seeded sample tickets
- **WHEN** the user opens the ticket list
- **THEN** the badge on the "Can't log in after password reset" row has the text "Urgent" and a computed `background-color` of `rgb(185, 28, 28)`
- **AND** neither the `background-color` nor the `color` of the "High" badge ("API key not working" row) or the "Normal" badge ("Typo in the welcome email" row) is `rgb(185, 28, 28)`

#### Scenario: Badge in the detail panel
- **GIVEN** freshly seeded sample tickets
- **WHEN** the user opens "API key not working"
- **THEN** the detail panel shows a badge with the text "High"

### Requirement: Priority counts exclude closed tickets
`GET /api/tickets/priority-counts` SHALL return a JSON object with exactly the keys `urgent`, `high`, `normal`, `low`. Each value SHALL be the number of tickets with that priority whose status is not `closed`. A priority with no tickets SHALL return 0. The existing `GET /api/tickets/counts` response SHALL stay unchanged.

#### Scenario: Counts for the sample data
- **GIVEN** freshly seeded sample tickets (18 not closed)
- **WHEN** a client requests `GET /api/tickets/priority-counts`
- **THEN** the response is 200 with `{ "urgent": 1, "high": 2, "normal": 15, "low": 0 }`

#### Scenario: Closing a ticket removes it from the counts
- **GIVEN** freshly seeded sample tickets
- **WHEN** ticket 1 is changed to `status` `closed`
- **THEN** `GET /api/tickets/priority-counts` returns `{ "urgent": 0, "high": 2, "normal": 15, "low": 0 }`

#### Scenario: Empty database
- **GIVEN** a database with no tickets
- **WHEN** a client requests `GET /api/tickets/priority-counts`
- **THEN** the response is `{ "urgent": 0, "high": 0, "normal": 0, "low": 0 }`

#### Scenario: Status counts unchanged
- **GIVEN** freshly seeded sample tickets
- **WHEN** a client requests `GET /api/tickets/counts`
- **THEN** the response is still `{ "open": 12, "pending": 6, "closed": 6 }`

### Requirement: Existing databases are migrated
When the app opens a database whose tickets table has no priority column, it SHALL add the column without losing data. Every existing ticket SHALL get `normal`. Opening an already-migrated database again SHALL succeed and change nothing.

#### Scenario: Old database gains the column
- **GIVEN** a database file created with the old schema (no priority column) containing 2 tickets: id 1 "Can't log in after password reset" (`open`, `2026-11-01 09:00:00`) and id 2 "Refund for duplicate charge" (`pending`, `2026-11-06 14:35:00`)
- **WHEN** the app opens it
- **THEN** `GET /api/tickets` returns exactly those 2 tickets with the same subject, status and created_at, both with `priority` `normal`
- **AND** `PATCH /api/tickets/2` with `{ "priority": "urgent" }` returns 200 with `priority` `urgent`

#### Scenario: Opening twice is safe
- **GIVEN** the migrated database from the previous scenario, with ticket 2 set to `urgent`
- **WHEN** the app opens it again
- **THEN** `openDb` does not throw
- **AND** `GET /api/tickets` returns 2 tickets: ticket 2 `urgent` and ticket 1 `normal`

### Requirement: Sample data shows priority sorting
The sample tickets SHALL include "Can't log in after password reset" (Maya Patel, ticket 1) as `urgent`, and "API key not working" (ticket 17) and "Refund for duplicate charge" (ticket 6) as `high`. All other sample tickets SHALL be `normal`. Urgency SHALL NOT be guessed from ticket text: the "Need an SLA report" ticket, whose body says "urgent tickets", SHALL be `normal`.

#### Scenario: Seeded priorities
- **GIVEN** a freshly seeded database
- **WHEN** a client requests `GET /api/tickets`
- **THEN** exactly one ticket is `urgent` (ticket 1, customer Maya Patel), exactly two are `high` (tickets 6 and 17), and the other 21 are `normal`

#### Scenario: The word "urgent" does not set priority
- **GIVEN** a freshly seeded database
- **WHEN** a client requests `GET /api/tickets/13` ("Need an SLA report", whose body contains "urgent tickets")
- **THEN** its `priority` is `normal`
