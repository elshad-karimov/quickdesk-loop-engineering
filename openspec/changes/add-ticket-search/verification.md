# Verification: add-ticket-search

Run on 2026-12-06 with `playwright-cli` 0.1.25 (Chromium, 1280×800) against a freshly seeded database:
`QUICKDESK_DB=data/search-check.db npm run seed`, then `QUICKDESK_DB=data/search-check.db PORT=3001 npm start`, then http://localhost:3001.
All 18 scenarios ran in one pass in spec order, with the status-change scenario last. The browser console showed 0 errors afterwards.

Each query was typed into the "Search tickets" box with real keystrokes (`click` + `type`, no Enter). The state was then read from the page: the box value, `#count`, the listed subjects with their status, whether `#no-results` is visible, and whether the box sits above the list.

`npm test`: 7 tests, `# pass 7`, `# fail 0`.

| # | Requirement | Scenario | Observed | Result |
|---|---|---|---|---|
| 1 | Search box above the ticket list | Search box is shown on page load | Searchbox "Search tickets" visible above the list, value empty, 24 tickets listed, count "24 tickets" | PASS |
| 2 | Live filtering as the user types | List narrows while typing | Typed "header" without Enter → only "Export to CSV is empty" | PASS |
| 3 | Live filtering as the user types | Clearing the search restores the full list | Clicked the native clear (×) button with "header" in the box → 24 tickets. Clearing with Backspace also gave 24 | PASS |
| 4 | Live filtering as the user types | Whitespace-only query shows every ticket | "   " → 24 tickets, count "24 tickets" | PASS |
| 5 | Match on subject, body or customer | Match on subject | "wrong" → exactly "Wrong customer name on ticket", "Timezone is wrong on replies", "Invoice shows the wrong amount" | PASS |
| 6 | Match on subject, body or customer | Match on body only | "header" → only "Export to CSV is empty". API data: the word is only in its body ("…only has the header row."), not in its subject or customer | PASS |
| 7 | Match on subject, body or customer | Match on customer | "Leo" → only "Invoice shows the wrong amount" (Leo Martins) | PASS |
| 8 | Match on subject, body or customer | Status is not searched | "pending" → 0 tickets, "No tickets match your search." shown | PASS |
| 9 | Case-insensitive partial matching | Upper-case query matches mixed-case text | "INVOICE" → exactly "Change billing email" and "Invoice shows the wrong amount" | PASS |
| 10 | Case-insensitive partial matching | Part of a word matches | "martin" → exactly "Password rules too strict" and "Invoice shows the wrong amount" | PASS |
| 11 | Every word must match | Two words matched in different fields | "martin password" → only "Password rules too strict" | PASS |
| 12 | Every word must match | Word order does not matter | "password martin" → only "Password rules too strict" | PASS |
| 13 | Every word must match | One word with no match hides the ticket | "invoice zzz" → 0 tickets, "No tickets match your search." shown | PASS |
| 14 | No-results message | Nothing matches | "zzz" → message visible, 0 tickets listed | PASS |
| 15 | No-results message | Message goes away when the query matches again | From "zzz" (message shown), changed the query to "leo" → message hidden, "Invoice shows the wrong amount" listed | PASS |
| 16 | Count reflects the filtered list | Count updates with the filter | "martin" → count "2 tickets" | PASS |
| 17 | Count reflects the filtered list | Count with no matches | "zzz" → count "0 tickets" | PASS |
| 18 | Search is kept when a ticket status changes | Status change keeps the query and filter | Searched "martin" (2 listed), opened "Password rules too strict" (status closed), selected "open" → box still "martin", exactly the same 2 tickets listed, "Password rules too strict [open]" in the list. The API confirms status `open` | PASS |

**Result: 18/18 PASS.**

Layout check (task 1.2): screenshots at 1280px and at 375px. At 375px the search box is 327px wide and `scrollWidth` equals `clientWidth` (375), so there is no horizontal scroll.

Note: re-seed only while the server is stopped. `npm run seed` deletes and recreates the DB file, so a running server keeps a stale read-only handle and the PATCH returns 500. This happened in an earlier attempt. Those results were thrown away, and the run above used a server started after seeding.

## Task 6.1: singular count text

Run on 2026-12-06 with `playwright-cli` 0.1.25 (Chromium) against a freshly seeded database (`QUICKDESK_DB=data/search-check.db npm run seed`, then `QUICKDESK_DB=data/search-check.db PORT=3001 npm start`, http://localhost:3001). For each query the box was cleared with `fill e10 ""`, then clicked, and the query was typed with real keystrokes (`type`, no Enter). The state was then read from the page. The browser console showed 0 errors and 0 warnings afterwards. The server was stopped and `data/search-check.db` deleted after the run.

`npm test`: 7 tests, `# pass 7`, `# fail 0`.

| # | Requirement | Scenario | Query | Observed | Result |
|---|---|---|---|---|---|
| 19 | Count reflects the filtered list | Count with exactly one match uses the singular | "REF" | 1 ticket listed ("Refund for duplicate charge"), count "1 ticket" | PASS |
| 16 | Count reflects the filtered list | Count updates with the filter (re-check) | "martin" | "Password rules too strict", "Invoice shows the wrong amount", count "2 tickets" | PASS |
| 17 | Count reflects the filtered list | Count with no matches (re-check) | "zzz" | 0 tickets, "No tickets match your search." shown, count "0 tickets" | PASS |

**Result: 3/3 PASS.**
