---
name: test-driven-development
description: Use when writing or changing pure logic in Calm Habits (task parsing, dates, habit stats, streaks, suggestions, search, stats helpers): write the failing test in tests/*.test.mjs first, watch it fail, then write the minimal code to pass.
---

# Test-driven development (Calm Habits)

**Core principle:** if you didn't watch the test fail, you don't know it tests the right thing.

## When
- Always for pure logic modules (`src/*.js` without JSX: `taskParse`, `taskDates`, `habitStats`, `suggest`, `weeklyStats`, `taskSearch`, …) and for every bug fix in them.
- UI components (`*.jsx`) are proved by the screenshot gate instead. Push logic out of components into a pure module so it can be tested.

## Red, green, refactor
1. **Red:** add one test for one behaviour to `tests/<module>.test.mjs` (plain Node, no framework: follow the existing files' `t(name, fn)` / assert style). Use a clear name and real code, no mocks.
2. **Verify red:** `node tests/<module>.test.mjs`. It must fail, *for the reason you expect* (not a typo or import error). If it passes, you're testing existing behaviour: fix the test.
3. **Green:** write the simplest code that passes. No extra options or "while I'm here" features.
4. **Verify green:** run the test file and then `scripts/check.sh --fast`. Everything passes, with no new warnings.
5. **Refactor** with the tests green, then repeat for the next behaviour.

## Good tests here
- Edge cases this app actually hits: day boundaries and DST, midnight, weeks starting Monday, empty stores, old backups missing new fields, habits with `days`/weekly schedules, rest days, recurring tasks.
- Dates: pass `now` / day keys in explicitly; never depend on the real clock.
- One behaviour per test; the name says what should happen.

## Red flags: stop and start the test first
- Code written before its test, or a test that passed the first time you ran it.
- "I'll add tests after": tests written afterwards pass immediately and prove nothing.
- Testing a mock instead of the module.

---
Adapted from obra/superpowers `test-driven-development` (MIT License, Copyright (c) 2025 Jesse Vincent).
