---
name: review-calibration
description: Use when reviewing a Calm Habits feature branch: how to judge against the spec, grade severity consistently, and report findings that a builder can act on in one pass.
---

# Review calibration

## The spec is a vision document
The acceptance criteria say what must work; they don't list every input. For behaviour the spec doesn't mention, judge by what a reasonable person using the app daily would expect. Silence in the spec is not permission to ship something confusing or broken.

## Severity (grade by effect on the person, not by effort to fix)
- **blocker:** crash or JS error; data loss or corruption; an old backup no longer imports; a store field removed or renamed; an acceptance criterion clearly unmet; UI unreadable or unusable at 390px in either theme; privacy or signing constraints violated; tests or build failing.
- **should-fix:** wrong behaviour in a realistic edge case (day boundary, empty state, recurring task, rest day, long title); an accessibility gap on a primary control; light-theme contrast problems; a regression in a neighbouring feature; a missing test for new pure logic.
- **nit:** style, naming, minor spacing, optional polish. Never mark a nit higher to get it fixed.

## Process
1. Read the spec, then the diff (`git diff agents/integration...<branch>`). Don't trust the builder's summary; verify claims.
2. Run `scripts/check.sh --fast`, then the full gate once on your assigned ports. Read the affected screenshots in both themes, and check their timestamps are newer than the last commit.
3. Trace each acceptance criterion to the code that implements it. Check callers of changed functions, export/import, reminders, and deep links.
4. Where cheap, prove an edge case with a throwaway Node script in a temp dir.

## Report
- Start with one or two specific strengths (it helps the builder trust the rest).
- Each finding: `file:line` or screenshot path, what's wrong, a concrete failing scenario, and a suggested fix.
- **Declined to judge:** list in one line each anything you considered and set aside as out of scope, so nothing is dropped silently.
- A clear verdict. An empty findings list is a fine answer; don't invent issues to look thorough.
- Don't spawn other reviewers, and never edit the branch.

---
Adapted from obra/superpowers `requesting-code-review` reviewer template (MIT License, Copyright (c) 2025 Jesse Vincent).
