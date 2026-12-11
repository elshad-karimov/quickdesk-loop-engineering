# Task: reject blank ticket fields

From the backlog (Hannah): "Someone created a ticket whose subject was just spaces. It shows up as an empty row and nobody knows what it is."

Today `POST /api/tickets` only checks that `subject`, `body` and `customer` are truthy, so `"   "` gets in.

## Goal
- `POST /api/tickets` trims `subject`, `body` and `customer`. If any of them is missing, not a string, or empty after trimming, answer 400 with `{ "error": "subject, body and customer are required" }` (the message the API already uses).
- Store the trimmed values (so `"  Login broken  "` is saved as `"Login broken"`).
- Everything else about creating a ticket stays the same (priority default and validation, 201 response shape).

## Rules
- Add tests for the new behaviour in `test/tickets.test.js`. Do not change or delete existing tests.
- Do not touch `checks/`, `package.json` or `package-lock.json`.
- Keep the change small: server code in `src/app.js` plus tests.

## Finish line
`npm test` and `node --no-warnings --test checks/*.check.js` both pass.
