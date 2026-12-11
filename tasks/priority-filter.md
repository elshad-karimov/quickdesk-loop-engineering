# Task: filter the ticket list by priority

From the backlog (Marcus): "For the weekly report I want to pull just the urgent tickets from the API, the same way I can pull just the open ones."

## Goal
- `GET /api/tickets?priority=<p>` returns only tickets with that priority. Same rules as the existing `?status=` filter: case-insensitive (`URGENT` works), and an unknown value answers 400 with `{ "error": "priority must be one of low, normal, high, urgent" }`.
- It combines with `?status=` and `?tag=` (all filters must match).
- The list order stays newest first, as today.

## Rules
- Add a new test file `test/priority-filter.test.js` (look at `test/status-filter.test.js` for the style). Do not change or delete existing tests.
- Do not touch `checks/`, `package.json` or `package-lock.json`.
- Keep the change small: server code in `src/app.js` plus the new test.

## Finish line
`npm test` and `node --no-warnings --test checks/*.check.js` both pass.
