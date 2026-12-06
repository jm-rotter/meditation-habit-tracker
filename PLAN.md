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

### Integration
- [ ] merged in order: …
- [ ] `scripts/check.sh` green on main
- [ ] Android CI green (if native changed)
- [ ] release notes drafted
