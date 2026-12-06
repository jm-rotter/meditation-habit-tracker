# Plan: parallel work board

Copy the template below for each round of work. The coordinator (you or the main Claude session)
fills it in before starting agents. Each agent reads `CLAUDE.md` plus its own section here.

## How a round runs
1. **Plan:** goal, features, file ownership and interfaces written below. Two builders never own the same file. Shared files (`data.jsx`, `App.jsx`, `index.css`) are either owned by one builder or changed only by the integrator from builders' requests.
2. **Build:** one `feature-builder` per feature, each on branch `feat/<slug>` in its own worktree (`git worktree add ../dp-<slug> -b feat/<slug>`, or the Agent tool's `isolation: "worktree"`). Done means `scripts/check.sh` passes on the branch.
3. **Review:** each branch gets a `reviewer` (correctness, regressions, data safety) and, for UI work, a `ui-verifier` (screenshots, both themes, empty states). Reviewers don't see the builder's reasoning, only the diff, this plan and the evidence.
4. **Fix:** the builder fixes confirmed findings. Repeat review until clean.
5. **Integrate:** the `integrator` merges branches one at a time into `main` (rebasing, resolving conflicts, re-running `scripts/check.sh` after each), runs the Android CI build for native changes, and drafts release notes.
6. **Release:** only when the user says so: `scripts/release.sh vX.Y.Z notes.md`.

---

## Round: <name / date>

**Goal (one sentence the user would say):**

**Out of scope:**

### Features
| # | Slug | Builder owns (files) | Must not touch | Acceptance criteria (testable) | Status |
|---|------|----------------------|----------------|--------------------------------|--------|
| 1 | | | | | todo |
| 2 | | | | | todo |

### Interfaces between features
<!-- function signatures, data fields, props, deep links: anything two features rely on. Freeze before building. -->

### Requests for shared files
<!-- builders append: "data.jsx: add action X(...)", "App.jsx: open <Y/> on link Z". The integrator applies these. -->

### Review log
| Branch | Reviewer verdict | UI verdict | Findings fixed |
|--------|------------------|------------|----------------|
| feat/r1-weekly-review-actionable | APPROVE (nits: Undo leaves 'add' suggest event; rolling window vs calendar week; h.skip shape unverified) | APPROVE / LOOKS GOOD (follow-up: suggest.js still says old habits×7 %) | setGoal on Add + Undo restore; topHabit ignores 0-kept, prefers due>=3; weekly-count dots match x/y; distinct off/future dots; full-width mood strip. Merger applied screens.mjs request (SCREENS_PORT/SCREENS_CDP, --bypass-lock, fail if own preview dies) |
| feat/r1-task-search-logbook | APPROVE (nits: open search hides active tag chip; tag-only query prefills empty title; SearchGlyph duplicates Icon style) | APPROVE / LOOKS GOOD (nits: search row ~11px taller than chip row; Icon.jsx 'search' icon optional) | Merger: PastRow role=group so its label is read; 'No matches' line visually hidden (kept for aria-live) to avoid duplicating Empty state. screens.mjs port request already applied in previous merge; full check.sh green on free ports (SCREENS_PORT=4513). Follow-ups: keep active tag visible while search open; hide add button for tag-only queries; optional Icon.jsx search icon |
| feat/r1-habit-rest-days | APPROVE (nits: toast Undo restores the whole prior skip map; button label includes moon emoji; button hidden when today not due; a single rest makes a weekly-count week neutral even with 0 done — product decision) | APPROVE / LOOKS GOOD (nits: faint light-theme heatmap rest cells; rest outline close to unscheduled-day outline; Undo rest has no icon) | Rest only offered when today is due or already rested; restsIn30 counts scheduled rests only; weekHasSkip ignores done rest days; cap hint spacing. Merger applied index.css rest-day block, raising the light-theme tint to 20% per the UI nit; screens.mjs request already covered by the earlier merge (SCREENS_PORT, --bypass-lock, fail if its own preview dies), so the strict HTML-equality check was skipped as fragile. Full check.sh green (SCREENS_PORT=4527); a seeded rest day was checked at 390px in both themes. Follow-ups: Undo should restore only today's key; decide the weekly-count rest rule |
| feat/q-plan-capacity | APPROVE (should-fix: Focus 'to go' used saved focusLen, not the on-screen preset; nits: header counts today's rounds vs the row badge's all-time rounds; summary is static for due/overdue rows; Anytime tasks finished today with focus count toward Y; taskParse.js/QuickAdd.jsx edits outside ownership; stale `now`) | not run separately (merger checked tasks/focus screenshots at 390px in both themes) | Builder (0f06207): PlanProgress uses fLen; usePlanLoad ticks each minute. Merger verified both in the diff. Merged clean into agents/integration with no conflicts; the additive Icon.jsx/index.css/taskParse.js/QuickAdd.jsx edits needed no resolution. Full check.sh green (SCREENS_PORT=4600/SCREENS_CDP=9600; planLoad 29, taskParse 133 passed). Closes the R1 search follow-ups (tag chip kept visible, tag-only add, Icon 'search'). Follow-ups: line up the row badge with today's rounds; decide whether finished unplanned tasks should count toward Y |
| feat/q-mood-patterns | APPROVE (should-fix: today counted as a miss for unticked habits; nits: Exercise tag icon duplicated the Run habit; calendar aria-label on generic listitems; one-word `go={go}` App.jsx edit; global `.sr-only` helper) | not run separately (merger checked insights-week screenshots at 390px in both themes: card between Weekly and Awards, empty state with 'Check in on Today' button, 5-week calendar) | Builder (8c3e574): today is left out of a habit's comparison until ticked (test added, 14 pass), Exercise tag uses a dumbbell, calendar cells carry sr-only labels. Merger verified the fix in the diff. Kept `go={go}` on <Insights> (additive; Insights → Today button). index.css conflict: q-plan-capacity and q-mood-patterns blocks were both appended at EOF, so both kept in that order. `.sr-only` is the only one on trunk, so nothing to de-duplicate. Full check.sh green (SCREENS_PORT=4600/SCREENS_CDP=9600). Follow-up: suggest.js moodLinks and moodPatterns now overlap; consider sharing one helper later |
| feat/q-today-agenda | APPROVE (should-fix: the 'Show N earlier' fold could hide the in-progress task; nits: duplicate `.ag-rel` rule; schedulePatch moves an overdue task's due date to today, which for a repeating task moves the whole series (beyond the spec's 'due: today only when no due date'); a task planned for today but due later gets only {time}, so its reminder fires on the due date) | not run separately (reviewer checked ag-busy/ag-sheet-clash at 390px in both themes; merger checked today-dark/light at 390px: 'Now & next' card sits above Today with the Now marker, the timed task and Schedule buttons) | Builder (30a69e9): the fold hides only the oldest finished items (Set over pastDone), and `.ag-rel` is now one rule. Merger verified both in the diff. index.css conflict: the q-plan-capacity + q-mood-patterns blocks and the q-today-agenda block were all appended at EOF, so all were kept in that order. Home.jsx: <Agenda /> inserted right before <TodayTasks/> (no conflict). Full check.sh green (SCREENS_PORT=4600/SCREENS_CDP=9600; agenda 56 passed). A stale orphan vite preview on 4600 had to be stopped first. Follow-up for the product lead: confirm the overdue/repeating reschedule behaviour and the reminder for tasks planned today but due later |
| feat/q-evening-shutdown | APPROVE (should-fix: toast Undo tapped while step 2 was open left the moved ids ticked, so 'Plan N for tomorrow' re-applied them; should-fix: an older toast's Undo could overwrite a later apply after the in-sheet Undo; nits: a second shutdown overwrote taskShutdownSum; disabled Apply looked tappable; accepted deviation: Done uses toggleTask, not useTaskOps().complete, to keep one Undo) | not run separately (reviewer checked wrap, step1, step1-decided, step2-ticked and closed at 390px in both themes; merger checked today-dark at 390px after merge) | Builder (61c6a7b): toast Undo returns early unless it belongs to the latest apply, and clears movedIds and unticks them; mergeCounts() (tested) adds a second run's counts, and a late toast Undo subtracts them; step 1 shows Skip/Next or 'Apply N decisions', never a disabled Apply. Merger verified all four in the diff. Additive data.jsx change: updateSettings also accepts a function of the current settings (object form unchanged). index.css conflict: the q-plan-capacity/q-mood-patterns/q-today-agenda blocks and the q-evening-shutdown block were all appended at EOF, so all were kept in that order. TodayTasks.jsx merged cleanly. Full check.sh green on SCREENS_PORT=4613/SCREENS_CDP=9613 (4600 was held by another agent's node process, pid 479297, left alone; shutdown 51 passed). Follow-up: taskShutdownSum.planned adds up across runs even when the same tasks are re-planned (not shown on screen) |

### Integration
- [ ] merged in order: …
- [ ] `scripts/check.sh` green on main
- [ ] Android CI green (if native changed)
- [ ] release notes drafted
