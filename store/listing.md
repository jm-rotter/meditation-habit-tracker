# Play Store listing (en-US)

Limits: title 30, short description 80, full description 4000. Checked by the command at the bottom.

## Title
Daylily: Habits & Day Planner

## Short description
Habits that track themselves, a day that plans itself. Private, free, offline.

## Full description
Daylily is one quiet place for your day: habits, tasks, a focus timer, meditation, a journal and gentle insights about your phone use. It does as much as it can for you, so there is less to log. It is free, has no ads and no account, and everything stays on your phone.

PLAN A CALM DAY
- Type or say your day ("gym at 7, report till lunch, call mum after 5") and get a timed plan in one tap. Type a single task the way you say it ("call the dentist tomorrow 3pm") and it sets the date and time.
- Today is one list: timed items first, the rest under Any time. Unscheduled tasks fit into the free time in your day, around your calendar events (read-only, optional).
- Every change the app makes for you can be undone, and a short evening recap closes the day and carries tomorrow's list forward.
- Subtasks, tags and repeating tasks, with reminders at the time you choose.

HABITS THAT TRACK THEMSELVES
- Add a habit in one line: "Read 20 pages every evening" or "Gym mon wed fri 7am".
- Walking habits tick themselves from your phone's step counter. Reading or screen-time habits can link to the apps you use, and sleep fills itself in when it looks like your usual night.
- A habit board, a week view, rest days that keep progress honest, and reminders that stay quiet once you are done.
- A home-screen widget with today's rings, what's next, and habits you can tick right from it.

FOCUS WITHOUT FRICTION
- A focus timer tied to a task, with breaks and rounds that end on time even when the screen is off.
- Park a stray thought in one tap and see it again in the recap.
- Optional app blocker: a short breathing pause before the apps you choose to limit. You decide which apps, and you can switch it off at any time.

MIND
- Guided meditations for focus, mornings, anxiety, stress, gratitude, kindness and sleep, with a calm voice.
- Breathing exercises (Calm Breath, Box, 4-7-8) and a silent timer with a bell.
- A journal with mood tracking and simple prompts, such as three good things.

INSIGHTS, NOT PRESSURE
- One review for your week or month, a year of consistency at a glance, and sleep insights such as your typical bedtime and how short nights change your mood.
- Phone-use insights from Android's Usage access, if you choose to allow it: see where your screen time goes and set a gentle daily goal. This is analysed on your phone and never leaves it.

OPTIONAL ON-DEVICE AI COACH
Download a small language model once (about 1.5 GB, Wi-Fi by default) and ask for ideas and reflections. It runs fully offline on your phone, so your words are never sent anywhere. Needs a phone with about 6 GB of memory or more. The rest of the app does not need it.

PRIVATE BY DESIGN
- No account, no ads, no analytics, no tracking.
- Your data lives only on your device. Export a backup file any time and import it on a new phone.
- The only network use is the optional model download.
- An automatic weekly backup file is saved on your phone in Documents; you can restore it any time.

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
