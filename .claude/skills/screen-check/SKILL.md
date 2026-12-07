---
name: screen-check
description: Use when you need to see Calm Habits' UI (building, reviewing or merging a UI change): run the screenshot smoke test safely in parallel with other agents, read the right screenshots, and reach screens or states the smoke test doesn't cover.
---

# Screen check

## Run it (one command, your own ports)
```bash
SCREENS_PORT=<p> SCREENS_CDP=<c> scripts/check.sh          # full gate incl. screenshots
SCREENS_PORT=<p> SCREENS_CDP=<c> node --experimental-websocket scripts/screens.mjs --no-build   # screenshots only, after npm run build
```
- Always pass ports. The defaults (4318/9334) are shared, and other agents run at the same time; the CDP port uses `c` (dark) and `c+1` (light).
- If it fails with "vite preview … exited", your port is taken: pick another one. Never screenshot a server you didn't start.
- It fails on any JS exception or console error. Treat that as a blocker and find the cause (see `systematic-debugging`).
- Use `--fast` for everything else: it takes about 3s, while the full screenshot run is slow, so run it when you need to look, and once at the end.

## What you get
`.screens/<name>-<theme>.png` at 390px for `onboarding`, `today`, `habits`, `journal`, `focus`, `tasks`, `mind`, `insights-review-week`, `insights-review-month`, `insights-phone`, in `dark` and `light`. The data is seeded (`SEED` in `scripts/screens.mjs`): 4 habits (daily, days-schedule, weekly-count), tasks with subtasks, tags and recurrence, mood, focus logs.
- Open the files with the Read tool; look at both themes for every screen you touched.
- Check `ls -l --time-style=+%T .screens/`: images older than your last build are stale.

## States the smoke test doesn't reach (sheets, detail views, after a tap)
Copy `scripts/screens.mjs` to a temp dir (never edit or commit it for a one-off) and add steps after the seed, using its helpers:
- `ev(js)` runs JS in the page, for example to click: `ev("[...document.querySelectorAll('button')].find(b => b.textContent.includes('Rest today')).click()")`, then `await sleep(400)`.
- Change seed entries to create the state you need (an empty list, a long title, 7 subtasks, a rested day), or `localStorage.setItem` and `location.reload()`.
- `shot(name)` saves a screenshot. Use distinct names so you don't overwrite the standard set.

Run the copy with your ports from the worktree root (so it serves that worktree's `dist/`). Keep it to the states that matter for the change.

## What to look for
Overflow or clipping at 390px, truncation of long titles, alignment with neighbouring cards, light-theme contrast (faint tints vanish on white), tap target size, empty states with a next action, and toasts with Undo after destructive actions. See `calm-ui-design`.
