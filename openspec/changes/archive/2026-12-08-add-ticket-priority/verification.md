# Verification: add-ticket-priority

Date: 2026-12-08. Branch: `openspec-section`.

## Summary

| Check | Result |
|---|---|
| `npm test` | **# pass 42, # fail 0** (21 existing tests unchanged + 21 in `test/priority.test.js`) |
| `node --no-warnings --test checks/*.check.js` | **# pass 16, # fail 0** (includes `checks/tags-ui.check.js`) |
| Browser checks (`playwright-cli`, `data/priority-check.db`, port 3001) | **12/12 UI scenarios pass** |
| Spec coverage | 11 requirements, 33 scenarios: **33 pass, 0 fail** |

How each scenario was checked:
- **API**: a test in `test/priority.test.js` with the same name as the scenario. Every test that changes data builds its own fresh in-memory seeded server.
- **UI**: `playwright-cli` against a freshly seeded `data/priority-check.db`. The database was re-seeded and the server restarted before each scenario that changes data ("Raising a ticket to urgent moves it up", "Low goes below normal", "Failed save reverts the dropdown and badge"). "Without a page reload" was checked with a `window` marker set before the action and still present afterwards.

## Results per scenario

### Requirement: Every ticket has exactly one priority
| Scenario | How | Result |
|---|---|---|
| List and detail responses include priority | API test | PASS |

### Requirement: New tickets default to normal
| Scenario | How | Result |
|---|---|---|
| Create without priority | API test | PASS |
| Create with a priority | API test | PASS |

### Requirement: Unknown priority on create is rejected
| Scenario | How | Result |
|---|---|---|
| Unknown value on create | API test | PASS |
| Wrong case, empty, null and non-string are rejected on create | API test | PASS |
| Required fields are checked before priority on create | API test | PASS |

### Requirement: Agents change priority through the API
| Scenario | How | Result |
|---|---|---|
| Change priority only | API test | PASS |
| Change status only keeps priority | API test | PASS |
| Unknown priority on update changes nothing | API test | PASS |
| Wrong case, empty, null and non-string are rejected on update | API test | PASS |
| Empty update body | API test | PASS |
| Unknown ticket | API test | PASS |

### Requirement: Priority dropdown in the detail panel
| Scenario | How | Result |
|---|---|---|
| Dropdown shows the current priority | Browser: `getByRole('combobox', { name: 'Priority' })` resolves; it is the next form control after Status; options Low, Normal, High, Urgent; "Urgent" selected | PASS |
| Failed save reverts the dropdown and badge | Browser: server stopped, Urgent chosen → dropdown and badge back to "Normal", list unchanged; after restart + reload ticket 14 shows "Normal". (Also checked by hand: a 500 response reverts the same way.) | PASS |
| Raising a ticket to urgent moves it up | Browser: panel badge "Urgent"; with no reload, row 1 "Typo in the welcome email" (Urgent), row 2 "Can't log in after password reset"; still row 1 after reload | PASS |

### Requirement: Priority text in the detail panel is capitalised
| Scenario | How | Result |
|---|---|---|
| No lower-case "urgent" in the detail panel | Browser: ticket 1 has 0 tags; `#detail` `innerText` contains "Urgent" and does not match `/\burgent\b/` | PASS |

### Requirement: List is sorted by priority, then newest first
| Scenario | How | Result |
|---|---|---|
| All tab order with sample data | Browser: rows 1–4 are Can't log in after password reset / API key not working / Refund for duplicate charge / Wrong customer name on ticket | PASS |
| Open tab keeps priority order | Browser: 12 rows, first 3 are Can't log in after password reset / API key not working / Wrong customer name on ticket | PASS |
| Pending tab keeps priority order | Browser: 6 rows, first 2 are Refund for duplicate charge / Customer can't see my reply | PASS |
| Search results keep priority order | Browser: "login" gives exactly 2 rows, Can't log in after password reset then Two-factor login request | PASS |
| Low goes below normal | Browser: with no reload, "Wrong customer name on ticket" is row 24 of 24 with a "Low" badge | PASS |
| API order is unchanged | API test | PASS |

### Requirement: Priority badge on list rows and detail panel
| Scenario | How | Result |
|---|---|---|
| Badges on list rows | Browser: 24 rows, each with exactly one `.priority`; Urgent / High / Normal on the named rows | PASS |
| Urgent badge is red and labelled | Browser: Urgent `background-color` `rgb(185, 28, 28)`; High bg `rgb(255, 255, 255)` / color `rgb(146, 64, 14)`; Normal bg `rgb(241, 243, 247)` / color `rgb(107, 115, 133)` | PASS |
| Badge in the detail panel | Browser: "API key not working" panel badge "High" | PASS |

### Requirement: Priority counts exclude closed tickets
| Scenario | How | Result |
|---|---|---|
| Counts for the sample data | API test | PASS |
| Closing a ticket removes it from the counts | API test | PASS |
| Empty database | API test | PASS |
| Status counts unchanged | API test | PASS |

### Requirement: Existing databases are migrated
| Scenario | How | Result |
|---|---|---|
| Old database gains the column | API test (temp-dir file database with the old schema) | PASS |
| Opening twice is safe | API test | PASS |

### Requirement: Sample data shows priority sorting
| Scenario | How | Result |
|---|---|---|
| Seeded priorities | API test | PASS |
| The word "urgent" does not set priority | API test | PASS |

## Notes

- Task order: the 1.1 migration tests call `PATCH {priority}`, which only exists after task 2.2. The migration assertions passed when 1.1 was implemented, but 1.1 was ticked only after its tests passed in full, once 2.2 was done.
- No existing test or file in `checks/` was edited. No npm dependencies were added.
- No server or browser session started for these checks is still running (port 3001 free, `playwright-cli list` shows no browsers).
- `data/priority-check.db` has **not** been deleted yet: the delete command was denied in this session. It is git-ignored (`data/*.db`). Delete it with `rm data/priority-check.db` to finish task 5.1.
