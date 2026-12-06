---
name: systematic-debugging
description: Use when a test, lint, build, screenshot run or merge fails, or behaviour is unexpected, before proposing any fix: find the root cause first.
---

# Systematic debugging

**Iron law:** no fixes without root-cause investigation first. Guess-and-check thrashing costs more time than it saves.

## 1. Investigate
- Read the whole error: stack trace, file:line, exit code. In `scripts/check.sh` the failing step is the last `▶` header printed.
- Reproduce it with the smallest command: one `node tests/x.test.mjs`, `npx oxlint src/File.jsx`, `npm run build`.
- What changed? `git diff agents/integration...HEAD`, `git log -5`. Merges: compare both sides (`git diff MERGE_HEAD...HEAD -- <file>`).
- Trace bad data backwards through the call chain to where it first goes wrong; fix it at the source, not where it shows up.

## 2. Compare with something that works
Find similar working code in the repo (another screen, store or helper) and list every difference.

## 3. One hypothesis at a time
State it ("X is undefined because the store loads after first render"), make the smallest change that tests it, and check. If it's wrong, revert before trying the next one.

## 4. Fix
Write a failing regression test first where the logic is testable, fix the root cause, then run the full gate.

**If 3 fixes have failed, stop.** The approach or architecture is wrong: report what you learned rather than stacking a 4th fix.

## Known traps in this repo
- Screenshot run shows old UI: another agent's `vite preview` holds the port. Use your own `SCREENS_PORT`/`SCREENS_CDP`, and check `.screens/*.png` timestamps.
- `no-undef` lint errors: a browser or Node global is missing in `.oxlintrc.json` env, or there's a missing import.
- Data looks empty after an import: a new field isn't defaulted for old backups (store changes must be additive).

---
Adapted from obra/superpowers `systematic-debugging` (MIT License, Copyright (c) 2025 Jesse Vincent).
