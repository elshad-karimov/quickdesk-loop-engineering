# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: List is sorted by priority, then newest first`
- TO: `### Requirement: List is sorted by priority, then by response deadline`

## MODIFIED Requirements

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
