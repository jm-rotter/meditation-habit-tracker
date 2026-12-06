---
name: calm-ui-design
description: Use when building or changing any screen, sheet, card or copy in Calm Habits: work inside the app's existing calm design system, design the empty/error states, write plain user-facing copy, and critique your own screenshots before calling UI done.
license: Apache-2.0 (adapted; see LICENSE.txt)
---

# Calm UI design

Calm Habits already has a visual identity, so your job is to **extend it, not reinvent it**. A new screen should look like it was always there.

## Work inside the system
- All styling lives in `src/index.css`: CSS variables, a dark and a light theme (`:root[data-theme='light']`). Reuse existing classes (`card`, `list-card`, `row-item`, `chip`, `small-chip`, `primary`, `ghost`, `glass-btn`, `section`, `muted`, `small`, `plan-row`, `stat-tile`, …) and UI kit components (`ui.jsx`: Sheet, Chips, Segmented, Toggle, Empty; `ux.jsx`: toast with Undo, haptic, useBack; `Icon.jsx`) before writing anything new.
- New CSS goes in one block headed `/* feature: <slug> */`, uses the theme variables (never hard-coded colours that break one theme), and keeps selector specificity low so it doesn't fight existing rules.
- Inline styles only for one-off layout tweaks; repeated styles become a class.

## Restraint
- Spend your boldness in one place. Let one element be the memorable thing (a ring, a number, a moment of feedback) and keep everything around it quiet.
- Before finishing, remove one thing: an extra label, divider, badge or line of helper text.
- Visual structure is information. Borders, numbering, dividers and labels must encode something real, not decorate.
- Motion only answers the person's action (open, complete, undo) or marks one moment. No entrance animations on every card. Respect `prefers-reduced-motion`.
- Avoid template tells: an ALL-CAPS eyebrow label above every heading, one word in a headline accented, identical rounded cards for everything, `→` appended to buttons.

## Quality floor (non-negotiable)
- 390px wide, both themes, no horizontal overflow, nothing clipped, long titles truncate on one line where a layout needs it.
- Tap targets of about 40px or more; real `<button type="button">`; `aria-label` on icon-only buttons; visible keyboard focus; sufficient contrast in light mode (faint `opacity` tints often vanish on white).
- Every list has an **empty state with a next action**. Every destructive action has **Undo** (a toast with `action`) rather than a confirm dialog.

## Words are design
- Name things by what people understand, not how the code works ("Rest day", not "skip flag").
- Buttons say exactly what happens ("Add habit", "Move to tomorrow"), and the same word carries through the flow (button "Rest today" → toast "Rested today · Undo").
- Sentence case, plain verbs, no filler, no exclamation marks. Errors say what happened and how to fix it; they never apologise or stay vague.
- Encouraging, never guilt-inducing: this is a calm app.

## Critique your own work
After the full gate, open the `.screens/*.png` for each affected screen in **both** themes with the Read tool and look as a picky user would. Check alignment with neighbouring cards, spacing rhythm, contrast and truncation. Fix anything you would flag in someone else's review before you report.

---
Adapted from Anthropic's `frontend-design` skill (github.com/anthropics/skills), Apache License 2.0; see LICENSE.txt. Changes: rewritten for an existing design system and a calm mobile app.
