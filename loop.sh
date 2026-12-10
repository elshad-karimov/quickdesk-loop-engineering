#!/usr/bin/env bash
# loop.sh: the course's full loop. Run: ./loop.sh TASK.md [claude|codex]
# Finish line: npm test + checks/*.check.js. Exit rules: goal met, turn cap, budget cap, no progress, agent asks for a human.
# Memory: progress.md (this task) and lessons.md (across tasks), one git commit per turn.
# Guardrails: never on main, .claude/settings.json allow/deny lists, checks/ and package.json may not change.
set -u
TASK=${1:-TASK.md}; AGENT=${2:-claude}
MAX_TURNS=${MAX_TURNS:-8}; MAX_USD=${MAX_USD:-3.00}; MAX_STUCK=2
spent=0; stuck=0; feedback=""
touch progress.md lessons.md

branch=$(git branch --show-current)
if [ "$branch" = "main" ]; then echo "STOP: refusing to run on main. git switch -c loop/<task> first."; exit 2; fi

for turn in $(seq 1 "$MAX_TURNS"); do
  echo "=== turn $turn/$MAX_TURNS  (spent \$$spent of \$$MAX_USD) ==="
  prompt="$(cat "$TASK")

## Memory
progress.md (what earlier turns did on this task):
$(cat progress.md)

lessons.md (lessons from earlier tasks):
$(cat lessons.md)

## This turn
Do the next most useful step, run npm test, then append 2-4 lines to progress.md: what you did, what's left.
If you learn something a future task should know, add one line to lessons.md.
If you are blocked and need a person, write a line starting with NEEDS HUMAN: in progress.md and stop.
$feedback"

  if [ "$AGENT" = "codex" ]; then
    codex exec --sandbox workspace-write "$prompt" > turn.log 2>&1
    cost=0
  else
    claude -p "$prompt" --output-format json --settings .claude/settings.json \
      --allowedTools "Read Edit Write Glob Grep Bash(npm test) Bash(node --test:*) Bash(node --no-warnings --test:*) Bash(git status) Bash(git diff:*)" > turn.json
    cost=$(node -e 'const r=JSON.parse(require("fs").readFileSync("turn.json","utf8"));process.stdout.write(String(r.total_cost_usd??0))')
    node -e 'const r=JSON.parse(require("fs").readFileSync("turn.json","utf8"));console.log((r.result||"").split("\n").slice(-4).join("\n"))'
  fi
  spent=$(node -e "process.stdout.write((+$spent + +$cost).toFixed(2))")

  # Guardrail: output check. The agent may not touch the finish line or add packages.
  if ! git diff --quiet -- checks/ package.json package-lock.json; then
    echo "STOP: the agent changed checks/ or package files. Reverting and handing to a human."
    git checkout -- checks/ package.json package-lock.json; exit 4
  fi

  # Memory: one commit per turn, so every step can be read or undone.
  git add -A && git commit -qm "loop turn $turn: $(tail -1 progress.md | cut -c1-60)" || true

  # Exit rule: goal met.
  if npm test --silent >/dev/null 2>&1 && node --no-warnings --test checks/*.check.js > checks.log 2>&1; then
    echo ">>> DONE: finish line passed on turn $turn (\$$spent)"; exit 0
  fi
  failing=$(grep -c '^not ok' checks.log)
  feedback="The finish line is not met: $failing check(s) failing.
$(grep -E '^not ok|AssertionError|expected|actual' checks.log | head -20)"

  # Exit rule: the agent asks for a human.
  if grep -q '^NEEDS HUMAN:' progress.md; then echo ">>> HAND-OFF: $(grep '^NEEDS HUMAN:' progress.md | tail -1)"; exit 3; fi

  # Exit rule: no progress (no file changed in this turn's commit) twice in a row.
  if git diff --quiet HEAD~1 HEAD -- . ':!progress.md' ':!lessons.md' 2>/dev/null; then stuck=$((stuck+1)); else stuck=0; fi
  if [ "$stuck" -ge "$MAX_STUCK" ]; then echo ">>> STOP: no code changed for $MAX_STUCK turns"; exit 5; fi

  # Exit rule: budget cap.
  if node -e "process.exit(+$spent >= +$MAX_USD ? 0 : 1)"; then echo ">>> STOP: budget cap \$$MAX_USD reached"; exit 6; fi
done
echo ">>> STOP: turn cap ($MAX_TURNS) reached"; exit 7
