# Tasks

Browser checks in this list use `playwright-cli` against a fresh database: `QUICKDESK_DB=data/search-check.db npm run seed`, then `QUICKDESK_DB=data/search-check.db PORT=3001 npm start`, then open http://localhost:3001. Re-seed before any check that follows a status change.

## 1. Search box markup

- [x] 1.1 In `public/index.html`, add `<input type="search" id="search" aria-label="Search tickets" placeholder="Search tickets" autocomplete="off">` between `.toolbar` and `#tickets`, and `<p id="no-results" class="empty" hidden>No tickets match your search.</p>` after `#tickets`. Verify with `playwright-cli` that a text box named "Search tickets" is visible above the list, empty, and that 24 tickets and "24 tickets" are shown (scenario "Search box is shown on page load").
- [x] 1.2 In `public/style.css`, style `#search` as a full-width input matching the ticket cards (border `var(--line)`, 10px radius, inherited font, focus border `var(--brand)`), with spacing above the list. Verify visually with a `playwright-cli` screenshot at desktop width and at 375px width (no horizontal scroll).

## 2. Filtering logic

- [x] 2.1 In `public/app.js`, split `loadTickets()` into fetch + render: store the fetched array in a module-level `tickets` variable, then call a new `renderTickets()` that builds the list exactly as today. Verify `npm test` passes and the page still lists 24 tickets and opens a ticket on click.
- [x] 2.2 Add `matches(ticket, query)` per design decision 3 (lower-case, split on whitespace, every word `includes` in `subject\nbody\ncustomer`; no RegExp). Use it in `renderTickets()` with the current `#search` value; set `#count` to the number of listed tickets. Verify with `playwright-cli`: "wrong" → 3 tickets, "header" → only "Export to CSV is empty", "Leo" → only "Invoice shows the wrong amount", "pending" → none, "INVOICE" → 2, "martin" → 2 and count "2 tickets", "martin password" and "password martin" → only "Password rules too strict", spaces only → 24.
- [x] 2.3 Wire the `input` event on `#search` to `renderTickets()` (no refetch). Verify with `playwright-cli` that typing "header" without Enter narrows the list, and clearing the box (including the native clear button) brings back 24 tickets.

## 3. No-results message

- [x] 3.1 In `renderTickets()`, when no ticket matches, leave `#tickets` empty and unhide `#no-results`; hide it otherwise. Add a muted style if `.empty` is not enough. Verify with `playwright-cli`: "zzz" and "invoice zzz" show "No tickets match your search.", no tickets and count "0 tickets"; changing the query to "leo" hides the message and lists "Invoice shows the wrong amount".

## 4. Keep search on status change

- [x] 4.1 Confirm the status `<select>` handler still awaits the PATCH and then calls `loadTickets()`, which re-renders using the current `#search` value; do not reset the input anywhere. Verify on a freshly seeded database with `playwright-cli`: search "martin", open "Password rules too strict", change status closed → open; the box still says "martin", exactly 2 tickets are listed, and that ticket shows "open".

## 5. Final checks

- [x] 5.1 Run `npm test` and confirm it ends with `# fail 0` (7 existing API tests, unchanged API). Then, on a freshly seeded database, run the `playwright-cli` browser check for every scenario in `specs/ticket-search/spec.md` (all 8 requirements, 18 scenarios, the status-change scenario last), and record pass/fail for each. Delete `data/search-check.db` afterwards.

## 6. Singular count text

- [x] 6.1 In `renderTickets()` in `public/app.js`, set `#count` to "1 ticket" when exactly one ticket is listed and "N tickets" otherwise. Verify `npm test` ends with `# fail 0`, then on a freshly seeded database with `playwright-cli`: "REF" → 1 ticket listed and count "1 ticket" (scenario "Count with exactly one match uses the singular"), "martin" → "2 tickets", "zzz" → "0 tickets". Record the results in `verification.md`.

## Workflow follow-up

- Archive the change after review, so `specs/ticket-search/spec.md` becomes `openspec/specs/ticket-search/spec.md`.
