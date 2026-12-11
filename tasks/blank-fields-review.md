# Task: address the review on PR #1

A human reviewed the pull request for `tasks/blank-fields.md` and sent it back. Make the change the reviewer asks for,
keep everything else in that task true, and keep the finish line green. Do not reply to the reviewer; the PR shows your commit.

## The review

### Review comment from @elshad-karimov

Thanks, loop. Subject and customer trimming is right, and the 400 for blank fields is what we wanted. One change before I merge:

**Don't trim `body` when you store it.** Customers paste stack traces, log lines and code into the body, and the leading spaces and blank lines are part of what they sent. `"\n Cannot log in \t"` should be saved as typed.

So:
- `body` is still **rejected** if it is missing, not a string, or blank after trimming (keep that check).
- `body` is **stored exactly as sent**. `subject` and `customer` stay trimmed.
- Update the "stores trimmed subject, body and customer" test so it asserts the body is unchanged.

## The original task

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
