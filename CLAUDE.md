# Daylily: project brief for Claude (and every agent)

A free, private, offline-first productivity + wellbeing app: tasks, habits, focus timer, meditation,
journal, phone-use insights and an on-device AI coach. React 19 + Vite web app (PWA on GitHub Pages)
that also ships as an Android app via Capacitor 7. **Goal: an app people actually use daily, better
than basic paid apps. Not monetised. Everything stays on the device.**

## Commands
- `scripts/check.sh` runs **the gate every change must pass**: lint, unit tests, build, UI smoke test (screenshots in `.screens/`). `--fast` skips screenshots.
- `npm run dev` / `npm run build` / `npm run lint` / `npm test`
- Android/Java **only compiles in CI** (needs JDK 21; this machine has JDK 17): `gh workflow run android.yml --ref <branch>` then `gh run watch`.
- Release: `scripts/release.sh vX.Y.Z notes.md` (tags, waits for CI, signs locally, publishes). **Only when the user asks.**

## Map
- `src/data.jsx`: every persisted store (`STORES`) and all actions via `useData()`. Personal project: **no backwards compatibility**. Change, rename or drop stores and fields freely, with no migrations, fallbacks or legacy code paths.
- Screens: `Home.jsx` (Today), `Habits.jsx`, `FocusTab.jsx` (`Focus.jsx` timer + `Tasks.jsx`), `Meditate.jsx` (Mind), `Progress.jsx` (Insights: `Weekly.jsx`, `Phone.jsx`); overlays are wired in `App.jsx`.
- Tasks: `taskParse.js` (natural language), `taskDates.js` (pure date logic), `QuickAdd.jsx`, `TaskItem.jsx`, `TaskEditor.jsx`, `TodayTasks.jsx`, `taskReminders.js`.
- Habits: `habitStats.js` (schedules and streaks), `habitReminders.js`, `habitToggle.js`, `suggest.js` (on-device recommender).
- AI coach: `ai.js` (data digest, prompts, hooks), `Coach.jsx`, `AIIdeas.jsx`; native `LocalAIPlugin.java` (LiteRT-LM, Qwen2.5-1.5B).
- Adaptive tuning: `adapt.js` + `Tuned.jsx`. Native bridge: `native.js` → `PhoneUsagePlugin.java`, `LocalAIPlugin.java`. Widget: `widgetData.js` (pure payload) → `CalmWidgetProvider.java`. `CalendarPlugin.java` (read-only events via `calendar.js`, never stored).
- Translations: `i18n.js` (`tr('English text')` shows the translation; `tx('…')` marks a string in a constant, shown with `tr(value)`). Language files are `src/locales/<code>.json` made **ahead of time** by `scripts/translate.mjs` (Gemini; needs `GEMINI_API_KEY`; only UI text is sent, never user data; the app itself never translates or goes online for it). New user-facing text must use `tr()`: run `node scripts/i18n-wrap.mjs` on new JSX, then `node scripts/i18n-extract.mjs`, then `node scripts/translate.mjs <codes>`. `_pseudo.json` (« ») is test-only. Not translated yet: natural-language parsing (taskParse etc.), meditation scripts and voice audio, the AI coach's replies, dates and times use the phone's own locale.
- UI kit: `ui.jsx` (Sheet, Chips, Segmented, Toggle, Empty), `ux.jsx` (toast with `action` for Undo, confirm, haptic, useBack), `Icon.jsx`. All CSS is in `index.css` (CSS variables, dark + light).

## Hard constraints
- `litertlm-android` is pinned to **0.19.1**: 0.20+ ships Java 25 bytecode that AGP 8.7 can't dex. minSdk is 24.
- **Never read, print, move or commit `signing/`** (private release key). Never change `android/app/calmhabits-sideload.keystore` or `signing/lineage.bin`.
- Notification id ranges: bedtime nudge 4110, focus 7401–7402, digest 4102–4104, habits 50000–89999, tasks 90000–99999.
- Deep links `calmhabits://home|breathe|focus|focusrun|sleep|blocker|coach|add?text=` are used by the widget, shortcuts and notifications. Don't rename them.
- Privacy: no network calls with user data, no analytics, no accounts.

## Quality bar
- Phone-first: check at 390px width in **both themes**; accessible (aria-labels on icon buttons, real buttons, `type="button"` inside forms).
- Fast and calm: no clutter, an empty state with a next action, Undo instead of confirm where possible.
- Small, focused modules; match the existing terse style; no new dependencies without a reason.
- Report results with evidence: command output, screenshot paths. Never claim something works without having run it.

## Working with many agents
See `PLAN.md`. One feature per agent, each on its own branch in its own git worktree, owning the files listed for it. Builders don't edit files they don't own; they write down what they need in their report. Reviewers are read-only. The integrator merges, runs `scripts/check.sh` plus the Android CI build, and only releases when the user says so.
