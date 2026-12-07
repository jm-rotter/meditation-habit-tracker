# Play Console: draft answers

Drafts to paste or tick in Play Console. Answers describe the app as of the manifest on `agents/integration` **plus `feat/q-play-policy`** (which removes QUERY_ALL_PACKAGES and USE_EXACT_ALARM and adds `<queries>`). Check the final merged `AndroidManifest.xml` before submitting. Wording of console questions changes; match intent, not text. Not legal advice.

Package: `com.jmrotter.daylily` (the Java package and `calmhabits://` links keep their old names on purpose). Free app, no in-app purchases, no ads.
Privacy policy URL: https://jm-rotter.github.io/meditation-habit-tracker/privacy.html

## 1. Data safety
- Does your app collect or share any of the required user data types? **No.**
- Reason: all data stays on the device. Nothing is sent to the developer or to any third party. There are no analytics, crash reporting, ads or accounts.
- Network use: only the optional AI model download from huggingface.co (a file download; no user data in the request). Not "collection" under the form's definition, but say so in the privacy policy (done).
- Data encrypted in transit: not applicable (nothing transmitted). The model URL is https.
- Data deletion: not applicable; users erase everything in Settings, Your data, or by uninstalling.
- Usage stats (PACKAGE_USAGE_STATS), notifications text and journal entries are processed on-device only, so they are not "collected".
- Console will show "No data collected". Re-check this answer if any SDK is added.

## 2. Health apps declaration
- Does the app have health features? **Yes**, wellbeing only: meditation, breathing exercises, mood and journal, sleep log, habit tracking.
- Select the closest categories (names vary; step counting is on-device only, not sent anywhere): mental wellbeing / meditation and relaxation; sleep (self-logged); activity and habit tracking.
- Not a medical device; no diagnosis, treatment or medical advice; no health-connect data; the only sensor is the phone's step counter (see below); no clinical-trial or regulated-device claims. Government-health-app and medical-device answers: **No.**
- Keep the listing free of treatment claims (it is; see `store/listing.md`).

## 3. Content rating (IARC questionnaire)
- Category: **Utility / Productivity / Reference** (not a game, not social).
- Violence, sexual content, language, controlled substances, gambling, horror: **No** to all.
- User-generated content shared with others: **No** (journal is private). Users interact or exchange content: **No**. Shares location: **No**. Digital purchases: **No**. Unrestricted internet access: **No** (no browser).
- Expected result: **Everyone / PEGI 3**. Email for certificate: developer's account email.

## 4. Target audience and content
- Target age groups: **18 and over** (alternatively 13+). Avoid ticking under-13 groups: that triggers the Families policy, which this app is not built for.
- Appeals to children: **No** (no characters, cartoons or kid themes).
- Ads: **No ads.** News app: **No.** Government app: **No.** Financial features: **No.**
- COVID-19 apps, data-deletion web form, account creation: not applicable (no accounts).

## 5. Permission and sensitive-feature declarations

Write the same justification in the console and in the review notes. Give reviewers a way to reach each feature: all of it works with no login.

### Usage access (`PACKAGE_USAGE_STATS`)
- Core feature: the Phone tab (Insights, Phone) shows daily screen time per app and a gentle daily goal, and the optional blocker needs to know which app just opened.
- Why no alternative: Android exposes per-app screen time only through Usage access.
- Handling: read on the device, never uploaded; the user grants it in system settings from a screen that explains why (Insights, Phone, button "Open usage access settings"). It is optional: the rest of the app works without it.
- Disclosure text in app: the gate in `src/Phone.jsx` states it reads "which apps were open and for how long, plus screen on/off and unlock counts" and that everything stays on the device.

### Display over other apps (`SYSTEM_ALERT_WINDOW`)
- Core feature: the optional mindful app blocker shows a short breathing pause on top of apps the user chose to limit.
- Why no alternative: the pause must appear over another app's screen at the moment it opens.
- Handling: opt-in, off by default, user grants "Display over other apps" in system settings from Insights, Phone, "Take back your attention" (screen lists both permissions with a one-line reason each). Shows only the app's own pause screen; does not read, record or alter content of other apps.

### Foreground service, special use (`FOREGROUND_SERVICE_SPECIAL_USE`, `BlockerService`)
- Subtype text in manifest: "User-enabled digital wellbeing: shows a mindful pause screen before apps the user chose to limit".
- Why: while the blocker is on, a service must keep checking the foreground app; a visible persistent notification shows it is running and the user can stop it from the app or the notification.
- No other foreground service types fit (not media, location, health, etc.). Runs only after the user turns the blocker on.
- Boot receiver (`RECEIVE_BOOT_COMPLETED`): restarts the service after reboot only if the user left the blocker on; it does nothing else (also runs after an app update).

### Exact alarms (`SCHEDULE_EXACT_ALARM`)
- Core feature: the focus timer must ring when a round ends, including with the screen off; habit and task reminders are inexact.
- Declare use case: **timers** (user-set countdown).
- Handling: the user can switch "Alarms & reminders" off in system settings; the timer then falls back to an inexact alarm and the app tells them (after `feat/q-play-policy`). `USE_EXACT_ALARM` is not requested: Play reserves it for alarm and calendar apps.
- If `feat/q-play-policy` is not merged, remove `USE_EXACT_ALARM` from the manifest before uploading.

### Physical activity (`ACTIVITY_RECOGNITION`)
- Core feature: walking habits tick themselves when the day's steps reach the target the user set.
- Handling: only the hardware step counter (`TYPE_STEP_COUNTER`) is read, at app open, after reboot and at 23:50; readings stay on the device; no Google Fit, Health Connect or network. Android 10+ asks first from a screen that explains it; the app works without it.
- If the console asks for a video, show: Habits, add a habit, Tracking, Walk, the permission row and the target.

### Calendar (`READ_CALENDAR`)
- Core feature: today's events show in Now & next and the day planner schedules tasks around them.
- Handling: read-only, optional, on-device only, never stored or sent. Shown from a screen that explains why; the rest of the app works without it.

### Package visibility
- `QUERY_ALL_PACKAGES` is **not** used (removed by `feat/q-play-policy`); `<queries>` for launchable apps provides names and icons for the usage list. No declaration needed. If the console still shows the permission, the merge is missing.

### Others (no declaration needed, mention in review notes if asked)
- `POST_NOTIFICATIONS` (reminders, focus timer), `VIBRATE` (haptics), `INTERNET` (model download only).
- No SMS, call log, contacts, location, camera, microphone, accessibility service or all-files access.

## 6. Video to record (permission review)
One screen recording (about 60 to 90 s, no voice needed, captions fine), uploaded to YouTube as **unlisted**, link pasted in the declaration form:
1. Open the app, tap Insights, Phone. Show the explanation, tap "Open usage access settings", toggle Daylily on in system settings, return and show the screen-time chart.
2. Insights, Phone, tap the "Take back your attention" card: show the two permissions. Tap "Allow" on Display over other apps, grant it.
3. Pick one app to limit, start the blocker; show the persistent notification.
4. Open the limited app: the breathing pause appears on top. Complete or dismiss it.
5. Stop the blocker from the app; the notification disappears.
6. Focus tab: start a 1-minute round, lock the screen, show the end alarm ringing (for the exact-alarm declaration).
Record on a real Android 14+ phone with the Play build. Show nothing personal (use seeded demo data).

## 7. Other forms
- App access: **All functionality available without special access** (no login).
- Ads: no. Government app: no. Financial features: no. Advertising ID: **No** (nothing uses it; declare it anyway since the form is required for target 33+).
- App category and tags: see `store/listing.md`.
- Data-safety and policy URLs: above.
