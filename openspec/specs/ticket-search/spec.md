# ticket-search Specification

## Purpose

Lets support agents narrow the ticket list to the tickets they are looking for by typing words from a ticket's subject, body or customer name.

## Requirements

### Requirement: Search box above the ticket list
The ticket list page SHALL show a text search box above the ticket list. The box SHALL have the accessible name "Search tickets". When the box is empty, the list SHALL show every ticket.

#### Scenario: Search box is shown on page load
- **GIVEN** the app is running with the sample tickets
- **WHEN** the user opens the ticket list page
- **THEN** a text box named "Search tickets" is visible above the ticket list
- **AND** the box is empty and all 24 sample tickets are listed

### Requirement: Live filtering as the user types
The ticket list SHALL update as the user types or deletes text in the search box, without a submit button, key press or page reload. Only tickets matching the current query SHALL be listed. Clearing the box SHALL list every ticket again.

#### Scenario: List narrows while typing
- **GIVEN** the ticket list page shows all sample tickets
- **WHEN** the user types "header" into the search box without pressing Enter
- **THEN** the list shows only the ticket "Export to CSV is empty"

#### Scenario: Clearing the search restores the full list
- **GIVEN** the search box contains "header" and one ticket is listed
- **WHEN** the user clears the search box
- **THEN** all 24 sample tickets are listed again

#### Scenario: Whitespace-only query shows every ticket
- **GIVEN** the ticket list page shows all sample tickets
- **WHEN** the user types only spaces into the search box
- **THEN** all 24 sample tickets are listed

### Requirement: Match on subject, body or customer
A ticket SHALL match a search word when the word appears in the ticket's subject, body or customer name. Other fields (status, date, id) SHALL NOT be searched.

#### Scenario: Match on subject
- **WHEN** the user searches for "wrong"
- **THEN** the list shows exactly "Invoice shows the wrong amount", "Timezone is wrong on replies" and "Wrong customer name on ticket"

#### Scenario: Match on body only
- **WHEN** the user searches for "header"
- **THEN** the list shows "Export to CSV is empty", whose body contains "header row" but whose subject and customer do not

#### Scenario: Match on customer
- **WHEN** the user searches for "Leo"
- **THEN** the list shows only "Invoice shows the wrong amount" (customer Leo Martins)

#### Scenario: Status is not searched
- **WHEN** the user searches for "pending"
- **THEN** the list shows "No tickets match your search." because no subject, body or customer contains "pending"

### Requirement: Case-insensitive partial matching
Matching SHALL ignore letter case, and a search word SHALL match when it appears anywhere inside the text, including inside a longer word.

#### Scenario: Upper-case query matches mixed-case text
- **WHEN** the user searches for "INVOICE"
- **THEN** the list shows exactly "Invoice shows the wrong amount" and "Change billing email" (whose body says "invoices")

#### Scenario: Part of a word matches
- **WHEN** the user searches for "martin"
- **THEN** the list shows exactly "Invoice shows the wrong amount" (Leo Martins) and "Password rules too strict" (Chloe Martin)

### Requirement: Every word must match
The query SHALL be split into words on whitespace. A ticket SHALL be listed only when every word matches somewhere in that ticket; different words MAY match different fields. Word order SHALL NOT matter.

#### Scenario: Two words matched in different fields
- **WHEN** the user searches for "martin password"
- **THEN** the list shows only "Password rules too strict" ("password" in the subject, "martin" in the customer)

#### Scenario: Word order does not matter
- **WHEN** the user searches for "password martin"
- **THEN** the list shows only "Password rules too strict"

#### Scenario: One word with no match hides the ticket
- **WHEN** the user searches for "invoice zzz"
- **THEN** no tickets are listed and "No tickets match your search." is shown

### Requirement: No-results message
When the current query matches no tickets, the page SHALL show the message "No tickets match your search." in the ticket list area and list no tickets. The message SHALL disappear as soon as at least one ticket matches.

#### Scenario: Nothing matches
- **WHEN** the user searches for "zzz"
- **THEN** the text "No tickets match your search." is visible
- **AND** no tickets are listed

#### Scenario: Message goes away when the query matches again
- **GIVEN** the search box contains "zzz" and the no-results message is shown
- **WHEN** the user changes the query to "leo"
- **THEN** the no-results message is not shown
- **AND** "Invoice shows the wrong amount" is listed

### Requirement: Count reflects the filtered list
The ticket count next to the list heading SHALL show the number of tickets currently listed, as "1 ticket" when exactly one ticket is listed and "N tickets" otherwise (including "0 tickets").

#### Scenario: Count updates with the filter
- **WHEN** the user searches for "martin"
- **THEN** the count reads "2 tickets"

#### Scenario: Count with no matches
- **WHEN** the user searches for "zzz"
- **THEN** the count reads "0 tickets"

#### Scenario: Count with exactly one match uses the singular
- **WHEN** the user searches for "REF"
- **THEN** exactly one ticket is listed
- **AND** the count reads "1 ticket", not "1 tickets"

### Requirement: Search is kept when a ticket status changes
Changing a ticket's status from the detail panel SHALL NOT clear the search box or the filter. After the change, the list SHALL show the tickets matching the same query, with updated statuses.

#### Scenario: Status change keeps the query and filter
- **GIVEN** the user has searched for "martin" and two tickets are listed
- **WHEN** the user opens "Password rules too strict" and changes its status from "closed" to "open"
- **THEN** the search box still contains "martin"
- **AND** the list still shows exactly the two matching tickets
- **AND** "Password rules too strict" shows the status "open" in the list
