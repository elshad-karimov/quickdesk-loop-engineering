# Proposal

## Why

The ticket list shows every ticket (24 sample tickets already, newest first) with no way to narrow it. Agents who want "the invoice ticket from Leo" have to scan the whole list by eye. A live search box lets them find a ticket by what they remember: words from the subject, the body or the customer's name.

## What Changes

- Add a search box above the ticket list in `public/index.html`.
- Filter the list live as the user types (no submit button, no page reload).
- Match each ticket's subject, body and customer name:
  - case-insensitive;
  - partial matches (a word can match part of a longer word, e.g. `inv` matches "Invoice");
  - every word in the query must match somewhere in the ticket (AND across words; each word may match a different field).
- An empty or whitespace-only query shows all tickets.
- When nothing matches, show the message "No tickets match your search." in place of the list.
- The ticket count shows how many tickets are listed after filtering.
- The search text and filtering stay in place when a ticket's status is changed and the list reloads.

### Out of scope

- Server-side search or a new/changed API endpoint (`GET /api/tickets` stays as it is).
- Filtering by status, date or any other field; sorting changes.
- Fuzzy matching, typo tolerance, quoted phrases, or operators (OR, NOT).
- Highlighting matched text.
- Remembering the search across page reloads or in the URL.
- Pagination or performance work for large ticket volumes.
- New npm dependencies.

## Capabilities

### New Capabilities
- `ticket-search`: Live, client-side filtering of the ticket list by subject, body and customer, including the no-results message and keeping the query across list reloads.

### Modified Capabilities
<!-- None: no existing specs in openspec/specs/. -->

## Impact

- `public/index.html`: search input (with an accessible label) above the list, and a place for the no-results message.
- `public/app.js`: keep the fetched tickets in memory, filter them on input, re-apply the current query after `loadTickets()` runs (including after a status change).
- `public/style.css`: styles for the search box and the no-results message.
- `src/app.js` and the API: no change. `npm test` must stay green.
- Dependencies: none added.
