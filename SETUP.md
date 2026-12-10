# QuickDesk setup guide

Follow these steps once, in order, before the Fast Track section. Each step ends with a check. If a check fails, see **Troubleshooting** at the bottom.

**Where everything lives:** the course project is the folder `~/quickdesk` (a folder called `quickdesk` in your home folder). **Run every command in this guide from `~/quickdesk`** unless a step says otherwise.

Versions used in the course (checked 6 Dec 2026): Node 22.22, Claude Code 2.1.323, OpenSpec 2.3.0, Playwright CLI 0.1.25 with Chromium, Codex CLI 0.172.0 (optional).

---

## Step 1: Check Node.js
QuickDesk needs Node.js 22.13 or newer (it uses the SQLite built into Node, so there is no database to install).

```bash
node -v
```
**Check:** it prints `v22.13.0` or higher. If not, install the current LTS from nodejs.org, then open a new terminal.

## Step 2: Put the project in `~/quickdesk`
Download `quickdesk.zip` from this lecture's resources and unzip it into your home folder, so the path is exactly `~/quickdesk`.

```bash
cd ~/quickdesk
ls
```
**Check:** you see `package.json`, `src`, `public`, `data`, `test` and this `SETUP.md`.

## Step 3: Install and test QuickDesk
```bash
npm install
npm test
```
**Check:** the last lines say `# pass 7` and `# fail 0`.

## Step 4: Run QuickDesk
```bash
npm start
```
Open http://localhost:3000 in your browser.
**Check:** the page shows **QuickDesk** and "24 tickets". Stop the app with `Ctrl+C` when you're done.

To get the sample tickets back at any time: stop the app, run `npm run seed`, then start it again.

## Step 5: Install Claude Code and sign in
```bash
npm install -g @anthropic-ai/claude-code
claude --version
claude
```
The last command opens Claude Code and asks you to sign in the first time. Type `/exit` to leave.
**Check:** the version is `2.1.139` or newer (needed for `/goal`).

## Step 6: Install OpenSpec
```bash
npm install -g @fission-ai/openspec@2.3.0
openspec --version
openspec config set telemetry.enabled false
```
**Check:** it prints `2.3.0`. (The last line turns off OpenSpec's anonymous usage stats. Optional.)

Don't run `openspec init` yet. We do that together at the start of the Fast Track.

## Step 7: Install Playwright CLI and its browser
```bash
npm install -g @playwright/cli@0.1.25
playwright-cli install-browser chromium
playwright-cli --version
```
The browser download is about 100 MB.
**Check:** it prints `0.1.25`. Then try it on QuickDesk (start it first with `npm start` in a second terminal):
```bash
playwright-cli open http://localhost:3000
playwright-cli close
```
**Check:** the first command prints `Page Title: QuickDesk`.

## Step 8 (optional): Install Codex
Only if you want to follow the Codex side-by-side parts. Every build also works with Claude Code alone.
```bash
npm install -g @openai/codex
codex --version
codex login
```
**Check:** `codex login status` says you're logged in, and the version is `0.128.0` or newer (needed for `/goal`).

---

## Installs that come later
You don't need these now. The lecture that uses each one will say "that's in the setup guide".

| What | Command | Lecture |
|---|---|---|
| OpenSpec in the project | `openspec init --tools claude --scope project` (add `,codex` if you use Codex) | Spec it: a one-screen OpenSpec change (explained in full in "Install OpenSpec, pick a profile, set project rules") |
| Playwright CLI skill for Claude Code | `playwright-cli install --skills` | Install the Playwright CLI skill |
| Playwright MCP (for the comparison) | `claude mcp add playwright npx @playwright/mcp@latest` | CLI vs MCP: the same test both ways, tokens counted |
| Playwright Test | `npm install -D @playwright/test` | From exploration to saved Playwright tests |
| Playwright test agents | `npx playwright init-agents --loop=claude` | Playwright's planner, generator and healer agents |
| GitHub CLI | `brew install gh` (macOS) | Run the loop in CI with GitHub Actions |

*(Commands in this table are re-checked before each of those lectures is recorded.)*

## Troubleshooting
| Problem | Fix |
|---|---|
| `npm test` fails with "Cannot find module" | You're not in `~/quickdesk`. Run `cd ~/quickdesk` and try again. |
| `node:sqlite` error or "ExperimentalWarning" | Your Node is older than 22.13. Update Node (Step 1). The warning alone is harmless; our scripts hide it. |
| Port 3000 already in use | Run `PORT=3001 npm start` and open http://localhost:3001 instead. |
| `command not found: openspec` / `playwright-cli` / `claude` | Close and reopen the terminal. If it still fails, check that `npm config get prefix` is on your PATH. |
| `npm install -g` says permission denied | Don't use `sudo`. Use a Node version manager (nvm, fnm) or fix npm's global folder, then retry. |
| `playwright-cli open` says the browser is missing | Run `playwright-cli install-browser chromium` again (Step 7). |
| Claude Code says the login expired | Run `claude` and sign in again (`/login`). |
| The ticket list is empty or changed | Stop the app, run `npm run seed` to put the 24 sample tickets back, then `npm start` again. |
| Changing a status fails after `npm run seed` | You re-seeded while the app was running. Stop it with `Ctrl+C` and run `npm start` again. |
