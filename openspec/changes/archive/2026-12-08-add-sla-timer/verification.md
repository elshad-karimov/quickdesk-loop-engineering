# Verification: add-sla-timer

Date: 2026-12-08. Branch: `openspec-section`.

## Summary

| Check | Result |
|---|---|
| `npm test` | **# pass 48, # fail 0** (42 existing tests unchanged + 6 in `test/sla.test.js`) |
| `node --no-warnings --test checks/*.check.js` | **# pass 16, # fail 0** (includes `checks/tags-ui.check.js` and `checks/ui.check.js`) |
| Browser checks (`playwright-cli` 0.1.25, Chromium, `data/sla-check.db`, port 3002) | **23/23 UI scenarios pass**, plus 4 re-checked unchanged `ticket-priority` UI scenarios. Browser console: 0 errors, 0 warnings |
| Spec coverage (delta specs) | 9 requirements, 29 scenarios: **29 pass, 0 fail** |

How each scenario was checked:
- **API**: a test in `test/sla.test.js` (or, for "API order is unchanged", the existing test of that name in `test/priority.test.js`) with the same name as the scenario. Every test builds its own fresh seeded in-memory server.
- **UI**: `playwright-cli run-code` / `eval` against a freshly seeded `data/sla-check.db` (`QUICKDESK_DB=data/sla-check.db npm run seed`, then `QUICKDESK_DB=data/sla-check.db PORT=3002 npm start`). The final pass used six seeds (A–F below). The server was stopped before each re-seed and restarted after it. Fresh tickets were created with `fetch('/api/tickets', { method: 'POST', … })` from the page, right before the reload. `curl` is denied in this project's settings. "Without a page reload" was checked with a `window` marker set before the action and still present afterwards. After a real reload the marker was gone. The browser clock was moved by wrapping `Date.now` inside `eval` (design decision 4).
- Clock during the run: 2026-12-08 ~14:30–14:40 UTC, after 2026-11-27 16:41 UTC, so every open and pending seed ticket is past its deadline.

Seeds used in the final pass: **A** read-only scenarios, then scenarios that only add fresh tickets; **B** "A ticket with time left goes below overdue ones"; **C** "Low goes below normal"; **D** "Raising a ticket to urgent moves it up" + "Raising an old ticket makes it overdue"; **E** "Closing removes the timer, reopening brings it back", "Lowering a fresh urgent ticket to low", "Failed save keeps the old timer"; **F** "Failed save reverts the dropdown and badge".

## Results per scenario: `specs/ticket-sla/spec.md`

### Requirement: Response targets per priority
| Scenario | How | Observed | Result |
|---|---|---|---|
| New tickets get the target for their priority | API test | urgent/high/normal/low → 4/8/24/72 h after `created_at`, format `YYYY-MM-DDTHH:MM:SSZ` | PASS |
| Default priority gets the normal target | API test | `priority` `normal`, `sla_due_at` = `created_at` + 24 h | PASS |

### Requirement: Every ticket in the API carries its response deadline
| Scenario | How | Observed | Result |
|---|---|---|---|
| Seeded deadlines | API test | 24/24 have the key; #1 `2026-11-01T13:00:00Z`, #6 `2026-11-06T22:35:00Z`, #5 `2026-11-06T13:28:00Z`; `null` exactly for 2, 3, 7, 8, 10, 21; 18 non-null; order still 24…1 | PASS |
| Single ticket and tag responses include the deadline | API test | `GET /api/tickets/1` and `POST /api/tickets/1/tags {vip}` both `2026-11-01T13:00:00Z` | PASS |

### Requirement: The deadline follows priority and status changes
| Scenario | How | Observed | Result |
|---|---|---|---|
| Lowering the priority moves the deadline | API test | PATCH #5 `low` → `2026-11-08T13:28:00Z`; `GET /api/tickets/5` the same | PASS |
| Closing and reopening | API test | PATCH #1 `closed` → `null`; then `pending` → `2026-11-01T13:00:00Z` | PASS |

### Requirement: Open and pending tickets show the time left
| Scenario | How | Observed | Result |
|---|---|---|---|
| Fresh tickets count down from their target | UI, seed A | After the reload: "SLA urgent" "3h 59m left", "SLA normal" "23h 59m left", "SLA low" "2d 23h left", all `rgb(107, 115, 133)` (not red) | PASS |
| Under an hour shows minutes only | UI, seed A | Clock set to due − 30m30s → row "30m left" after 14 s, marker still set (no reload) | PASS |
| Timer in the detail panel | UI, seed A | Opened "SLA urgent" → panel "3h 59m left" | PASS |
| One timer per open or pending row | UI, seed A | 18 rows with exactly one `.sla`, 0 rows with more; the 6 without are 21, 10, 8, 7, 3, 2 (all closed) | PASS |

### Requirement: Missed deadlines show Overdue in red
| Scenario | How | Observed | Result |
|---|---|---|---|
| Seeded open ticket is overdue | UI, seed A | "Can't log in after password reset" row: "Overdue", `rgb(185, 28, 28)`; panel: "Overdue" (also `rgb(185, 28, 28)`) | PASS |
| Pending tickets are timed too | UI, seed A | Pending tab: 6 rows, each "Overdue" | PASS |
| A ticket turns overdue while the page is open | UI, seed A | "SLA urgent" "3h 59m left" → clock +4 h → "Overdue" `rgb(185, 28, 28)` after 15 s; row order identical; marker still set | PASS |

### Requirement: Changing priority in the detail panel updates the timer
| Scenario | How | Observed | Result |
|---|---|---|---|
| Lowering a fresh urgent ticket to low | UI, seed E | Panel "3h 59m left" → chose Low → panel and row both "2d 23h left", marker still set | PASS |
| Raising an old ticket makes it overdue | UI, seed D | Ticket 14 → Urgent: panel "Overdue", `rgb(185, 28, 28)` | PASS |
| Failed save keeps the old timer | UI, seed E | "SLA urgent 2" open with "3h 59m left"; server stopped; chose Low → panel "3h 59m left", dropdown and badge "Urgent" | PASS |

### Requirement: Closed tickets show no timer
| Scenario | How | Observed | Result |
|---|---|---|---|
| Closed tab has no timers | UI, seed A | 6 rows, 0 `.sla`, 0 rows with "Overdue" or "left" | PASS |
| Closing removes the timer, reopening brings it back | UI, seed E | Ticket 5 "Overdue" in panel and row → `closed`: no timer in either (row "Normal closed · Sofia Rossi") → `open`: "Overdue" in both; marker still set | PASS |

## Results per scenario: `specs/ticket-priority/spec.md` (delta)

### Requirement: List is sorted by priority, then by response deadline
| Scenario | How | Observed | Result |
|---|---|---|---|
| All tab order with sample data | UI, seed A | Rows 1–4: "Can't log in after password reset", "Refund for duplicate charge", "API key not working", "How do I add a teammate?" | PASS |
| Closed tickets come after open and pending ones of the same priority | UI, seed A | Row 18 "Wrong customer name on ticket"; rows 19–24 "Password rules too strict", "Search does not find old tickets", "Attachment upload fails over 10 MB", "Email notifications stopped", "Export to CSV is empty", "Invoice shows the wrong amount" | PASS |
| A ticket with time left goes below overdue ones | UI, seed B | "Fresh normal ticket" is row 19 of 25 (after #24, before #21; all 6 rows after it closed) | PASS |
| Open tab keeps priority order | UI, seed A | "Can't log in after password reset", "API key not working", "Dark mode text is hard to read" | PASS |
| Pending tab keeps priority order | UI, seed A | "Refund for duplicate charge", "How do I add a teammate?" | PASS |
| Search results keep priority order | UI, seed A | Typed "login": exactly #1 "Can't log in after password reset", then #23 "Two-factor login request" | PASS |
| Low goes below normal | UI, seed C | Ticket 24 → Low: row 24 of 24, badge "Low", marker still set | PASS |
| API order is unchanged | API test (`test/priority.test.js`) | 24 first, 1 last, strictly descending | PASS |

### Requirement: Priority dropdown in the detail panel
| Scenario | How | Observed | Result |
|---|---|---|---|
| Dropdown shows the current priority | UI, seed A | combobox "Priority" is the next form control after combobox "Status"; options Low, Normal, High, Urgent; "Urgent" selected | PASS |
| Failed save reverts the dropdown and badge | UI, seed F | Ticket 14 open, server stopped, chose Urgent → dropdown "Normal", badge "Normal"; server restarted, reload → row badge "Normal" | PASS |
| Raising a ticket to urgent moves it up | UI, seed D | Panel badge "Urgent"; row 1 "Can't log in after password reset", row 2 "Typo in the welcome email" [Urgent], marker still set; after the reload (marker gone) row 2 still "Typo in the welcome email" [Urgent] | PASS |

## Re-check of unchanged `ticket-priority` UI scenarios (seed A)

| Requirement | Scenario | Observed | Result |
|---|---|---|---|
| Priority text in the detail panel is capitalised | No lower-case "urgent" in the detail panel | Ticket 1 (0 tags): `#detail` `innerText` contains "Urgent", no match for `/\burgent\b/` | PASS |
| Priority badge on list rows and detail panel | Badges on list rows | #1 "Urgent", #17 "High", #14 "Normal"; all 24 rows have exactly one badge | PASS |
| Priority badge on list rows and detail panel | Urgent badge is red and labelled | #1 "Urgent", background `rgb(185, 28, 28)`; High: bg `rgb(255, 255, 255)` / color `rgb(146, 64, 14)`; Normal: bg `rgb(241, 243, 247)` / color `rgb(107, 115, 133)` | PASS |
| Priority badge on list rows and detail panel | Badge in the detail panel | "API key not working" → panel badge "High" | PASS |

## Notes

- "Raising an old ticket makes it overdue" can't tell a refreshed timer from an unchanged one with seed data: ticket 14 was already Overdue as a normal ticket (due 2026-11-15). "Lowering a fresh urgent ticket to low" is the scenario that shows the panel timer refreshes after a priority save.
- The server on port 3002 was stopped and the browser closed after the run.
- `data/sla-check.db` was **not** deleted: `rm` is on this project's deny list (`.claude/settings.json`). The file is gitignored (`data/*.db`). Remove it by hand with `rm data/sla-check.db`.

**Result: 29/29 delta-spec scenarios PASS, 4/4 re-checked scenarios PASS.**
