# Daylily

A calm, all-in-one app for **guided meditation, habit building, prioritising (Eisenhower matrix) and understanding your phone use**.
React + Vite web app (installable PWA) that also ships as an **Android app** via Capacitor. Data stays on your device; export/import as JSON.

## Features
**Mind**
- 17 guided sessions + 2 sleep stories, narrated by a natural neural voice (Kokoro: Heart or George, pre-rendered, offline), with captions, breathing patterns with haptics, a silent timer and a singing-bowl bell.
- **Programs**: multi-day courses (7 days of calm, Sleep reset, Focus foundations, Under pressure) with progress.
- **Sleep**: layered sound mixer (rain, ocean, stream, wind, fire, crickets, drone, brown noise) with presets, a sleep timer that fades out, and a dim bedside clock.
- Mood check-ins with tags, plus a **Journal** with daily prompts.

**Focus & planning**
- **Tasks that keep up with you**: natural-language quick add ("email Sam tomorrow 5pm !"), Today / Upcoming / Anytime / Matrix views, recurring tasks, subtasks, notes, tags, time reminders with Done / Snooze, swipe to complete or move to tomorrow, undo everywhere.
- **Daily rituals**: plan your top tasks in the morning, wrap up in the evening (move what's left to tomorrow in one tap).
- **Capture from anywhere** (Android): share text from any app, long-press the app icon for New task / Focus / Coach, or tap ＋ Task on the widget.
- **Today planner**: a timeline of planned blocks next to what you actually did, with one-tap scheduling of important tasks.
- **Eisenhower matrix** with list view and due dates.
- **Focus timer** (25/5, 50/10, 90/15 or custom), linked to tasks, with focus sounds. Rounds are logged to your day automatically. Lock your phone and put it away: on Android an exact alarm rings when each study round ends and again when the break ends, a lock-screen countdown shows the time left, and the session resumes correctly if the app was closed.

**On-device AI coach** (Android, opt-in)
- A private coach that runs **entirely on your phone**: [Qwen2.5-1.5B-Instruct](https://huggingface.co/litert-community/Qwen2.5-1.5B-Instruct) (Apache-2.0) on Google's [LiteRT-LM](https://ai.google.dev/edge/litert-lm/android). One-time 1.6 GB download from Settings → AI coach (Wi-Fi only by default), verified by SHA-256. Needs ~6 GB RAM (e.g. Pixel 8).
- Chat with a coach that knows your habits, focus, mood, tasks and plans; habit ideas written for you; reflections on journal entries; a written weekly review. Nothing you write leaves the device.

**Habits & insights**
- Habits that **track themselves** (meditation, focus, journal, screen limit, phone-free nights, tasks, mood).
- **Suggestions that learn from you, on device**: ~60 ideas ranked by a small Bayesian model (Thompson sampling) that learns from what you add, dismiss and actually keep, plus your phone use, mood tags, sleep, tasks and time of day. Dismiss any idea with ×; nothing leaves your phone. See `src/suggest.js`.
- Day log, weekly review (with highlights and ideas for next week; shareable), 24 achievements, and activity rings on Home.
- **Phone insights** (Android): screen time, categories, top apps, pickups, late-night use, trends and plain-language findings. Read on-device; nothing is uploaded.

**Android extras**
- **Mindful app blocker**: a breathing pause before apps you choose, optional daily limits per app, and a hard block during focus rounds. Tracks how often you let go.
- **Home-screen widget** showing today's progress, with Breathe, Focus and Sleep shortcuts.
- Daily reminder, deep links (`calmhabits://breathe|focus|sleep|blocker`), and back-button support.

Everything is stored on the device. You can export and import it as JSON.

## Develop
    npm install
    npm run dev                 # web
    CAP=1 npm run build && npx cap sync android   # bundle for Android

Build the APK locally (JDK 21 + Android SDK 35): `cd android && ./gradlew assembleDebug`.
CI (the **Build Android APK** workflow) builds an unsigned release APK on every `v*` tag. Releases are published with `scripts/release.sh vX.Y.Z notes.md`, which tags, waits for CI, signs the APK locally and creates the GitHub release.

## Languages

The interface can be translated. Language files live in `src/locales/` and are made by Google Gemini ahead of time, never while the app runs (the app stays offline and private):

```
node scripts/i18n-extract.mjs                          # collect every tr('…') string
GEMINI_API_KEY=… node scripts/translate.mjs ja es fr   # or --all; add --dry to preview
```

Only the app's own English interface text is sent to Gemini, never anything a user wrote. Pick the language in Settings (it follows the phone by default). Review a few translations before releasing, since machine translation can be wrong or stiff. Not translated: task-parsing words ("tomorrow"), meditation scripts and voice, and the AI coach.

## Install on Android
1. On your phone, open the web app and tap **Download** on the banner (or get `CalmHabits.apk` directly: https://github.com/jm-rotter/meditation-habit-tracker/releases/latest/download/CalmHabits.apk), then open it. Allow "install unknown apps" for your browser/files app when asked.
2. Open the app, go to **Insights → Phone**, and grant **Usage access** when prompted.
3. Optional: in **Settings → Mindful app blocker**, allow "Display over other apps", then choose apps. If the pause stops appearing, set the app's battery usage to "Unrestricted".
4. Optional: long-press the home screen → Widgets → Daylily.

Note: the PWA you install from the website does not include the Android-only features (phone insights, blocker, widget). For those you need the APK.

Web version: https://jm-rotter.github.io/meditation-habit-tracker/

## Updates and signing
### Signing
Releases from v2.3.0 on are signed with a **private key that is not in the repo** (`signing/`, git-ignored, kept only on the maintainer's machine; back it up). Earlier builds used a public key (`android/app/calmhabits-sideload.keystore`); a key-rotation lineage (APK Signature Scheme v3, `signing/lineage.bin`) hands over from that key to the private one, so existing installs update in place on Android 9+. The old key no longer has rollback or permission rights. Debug builds are still signed with the old public key. Don't reuse either key for a Play Store release.

## Regenerating the narration
`tools/render_voice_kokoro.py` renders every script line with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0) and masters it with ffmpeg. `tools/render_voice.py` is the earlier Piper version. See `public/voice/CREDITS.txt`.
