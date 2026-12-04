# Calm Habits

A calm, all-in-one app for **guided meditation, habit building, prioritising (Eisenhower matrix) and understanding your phone use**.
React + Vite web app (installable PWA) that also ships as an **Android app** via Capacitor. Data stays on your device; export/import as JSON.

## Features
- **Meditate**: 7 guided sessions narrated by a natural-sounding neural voice (Kokoro: Heart or George, pre-rendered, works offline), captions, 4 breathing patterns with haptics, a silent timer, ambient sounds, singing-bowl bell.
- **Priorities**: Eisenhower matrix + list view, due dates, drag & drop on desktop.
- **Routine → Habits**: streaks, best streak, 30-day rate, tap-to-backfill week strip. **Auto-generated suggestions** come from your phone use, meditation, mood, tasks and day log, and many habits **track themselves** (meditation, screen limit, phone-free night, tasks, mood).
- **Routine → Day log**: tap what you're doing to start a timer, or add past activities. 24-hour timeline with your phone use alongside, totals per category, weekly view. Meditation sessions appear automatically.
- **Insights → Practice**: meditation streaks, weekly chart, heatmap, mood trend.
- **Insights → Phone** (Android app only): screen time per day, categories, top apps with opens and time per open, time-of-day pattern, pickups and quick checks, late-night use, first/last use, trends vs the previous period, plain-language findings, and links to your meditation and mood. Read on-device via Android Usage Access; nothing is uploaded.
- Daily meditation reminder (Android app), light/dark/auto theme.

## Develop
    npm install
    npm run dev                 # web
    CAP=1 npm run build && npx cap sync android   # bundle for Android

Build the APK locally (JDK 21 + Android SDK 35): `cd android && ./gradlew assembleDebug`.
Or let CI do it: run the **Build Android APK** workflow (Actions tab), or push a tag like `v1.0.0` to publish `CalmHabits.apk` on the Releases page.

## Install on Android
1. Download `CalmHabits.apk` (Actions artifact or Release) and open it. Allow "install unknown apps" for your browser/files app when asked.
2. Open the app, go to **Insights → Phone**, and grant **Usage access** when prompted.

Web version: https://jm-rotter.github.io/meditation-habit-tracker/

## Regenerating the narration
`tools/render_voice_kokoro.py` renders every script line with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0) and masters it with ffmpeg. `tools/render_voice.py` is the earlier Piper version. See `public/voice/CREDITS.txt`.
