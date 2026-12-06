---
name: feature-proposal
description: Use when proposing the next features for the Calm Habits dev team: pick high-value work for daily users, size it for one agent, write testable acceptance criteria and disjoint file ownership so builders can work in parallel without conflicts.
---

# Feature proposal

The goal (CLAUDE.md): **an app people actually use daily, better than basic paid apps.** Calm, private, offline.

## Find the best next work
1. Look at what's there: `git log --oneline -20 agents/integration`, the screens in your area, `.screens/*.png` if present, and recent outcomes (merged, rejected, open review findings, builder follow-up ideas).
2. Ask, as a daily user: what is the friction, the missing step, or the reason I'd stop opening this app? Prefer:
   - **Finishing and refining** what exists (the flows people hit every day: capture, today, habits tick, focus start) over brand-new surfaces.
   - **Follow-ups** that turn valuable open review findings into proper features.
   - Features that compete with good paid apps (things/Todoist/Streaks/Headspace patterns), done the calm, private way.
3. Avoid: features that need a network or account; Android/Java (not verifiable this run); vanity stats; anything that adds clutter to Today.

## Size it right
One agent, about 15–30 minutes of focused building: a coherent, user-visible improvement plus tests. Not a one-line tweak, not a rewrite. If it's bigger, split it into features that each stand alone.

## Write it so a builder can't misread it
- **why:** the user value in one or two sentences, from a real usage moment.
- **owns:** the exact non-shared files the builder may edit or create (new pure logic goes in a new `src/<name>.js` with `tests/<name>.test.mjs`). Lists must be **disjoint** from every other queued or in-flight feature. Shared files (`index.css`, `Icon.jsx`, `ui.jsx`, `ux.jsx`, `data.jsx`, `App.jsx`) are allowed for additive edits and aren't owned.
- **acceptance:** 3–6 criteria a reviewer can check from the diff, tests or screenshots ("tapping X with an empty list shows Y", "an old backup without field Z still loads"). Include the empty state and at least one edge case.
- **spec:** concrete guidance: data shape (additive only), function signatures, where it appears in the UI, the copy for key buttons and toasts, what not to change.
