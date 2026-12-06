# Play Store listing (en-US)

Limits: title 30, short description 80, full description 4000. Checked by the command at the bottom.

## Title
Calm Habits: Tasks & Focus

## Short description
Plan your day, build habits, focus and breathe. Private, free, works offline.

## Full description
Calm Habits is one quiet place for your day: tasks, habits, a focus timer, meditation, a journal and gentle insights about your phone use. It is free, has no ads and no account, and everything stays on your phone.

PLAN A CALM DAY
- Type a task the way you say it ("call the dentist tomorrow 3pm") and it sets the date and time for you.
- Today shows what matters now. Fit unscheduled tasks into the free time in your day, or move one to tomorrow with a tap and Undo if you change your mind.
- Subtasks, tags and repeating tasks, with reminders at the time you choose.
- A short evening wrap-up to close the day and carry tomorrow's list forward.

BUILD HABITS THAT BEND
- Daily, certain days of the week, or a number of times per week.
- Rest days that keep a streak honest instead of breaking it.
- Reminders per habit, and a home-screen widget with today's rings.

FOCUS WITHOUT FRICTION
- A focus timer tied to a task, with breaks and rounds that end on time even when the screen is off.
- Park a stray thought in one tap and see it again in the recap.
- Optional app blocker: a short breathing pause before the apps you choose to limit. You decide which apps, and you can switch it off at any time.

MIND
- Guided meditations for focus, mornings, anxiety, stress, gratitude, kindness and sleep, with a calm voice.
- Breathing exercises (Calm Breath, Box, 4-7-8) and a silent timer with a bell.
- A journal with mood tracking and simple prompts, such as three good things.

INSIGHTS, NOT PRESSURE
- Weekly and monthly reviews of habits, focus, mood and sleep.
- Phone-use insights from Android's Usage access, if you choose to allow it: see where your screen time goes and set a gentle daily goal. This is analysed on your phone and never leaves it.

OPTIONAL ON-DEVICE AI COACH
Download a small language model once (about 1.5 GB, Wi-Fi by default) and ask for ideas and reflections. It runs fully offline on your phone, so your words are never sent anywhere. Needs a phone with about 6 GB of memory or more. The rest of the app does not need it.

PRIVATE BY DESIGN
- No account, no ads, no analytics, no tracking.
- Your data lives only on your device. Export a backup file any time and import it on a new phone.
- The only network use is the optional model download.

Free and not for profit. Built to be used every day, not to keep you in the app.

## Notes for the console
- Category: Health & Fitness (alternative: Productivity). Tags: habit tracker, to-do list, meditation, focus timer.
- Contact email: the developer's public support address (the console requires one; not stored in this repo).
- Website: https://github.com/jm-rotter/meditation-habit-tracker
- Privacy policy URL: https://jm-rotter.github.io/meditation-habit-tracker/privacy.html (served from `public/privacy.html` on GitHub Pages; open it in a browser before submitting).
- Do not claim medical benefits. The app is not a medical device and the listing says so nowhere it could be read as treatment.
- Graphics still to make by hand: 512x512 icon (`public/icon-512.png` works), 1024x500 feature graphic.
- Screenshots: `store/shots/` from `node --experimental-websocket scripts/store-shots.mjs`.

## Length check
    awk '/^## Title/{getline;print "title",length($0)} /^## Short/{getline;print "short",length($0)}' store/listing.md
    awk '/^## Full/{f=1;next} /^## Notes/{f=0} f' store/listing.md | wc -m
