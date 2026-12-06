// Apps to offer in the habit editor: real apps (not system/this app), most used in the last week first.
export function autoApps(phone, n = 7) {
  const apps = phone?.apps || {}, days = Object.keys(phone?.days || {}).sort().slice(-n)
  const use = pkg => days.reduce((t, k) => t + (phone.days[k]?.apps?.[pkg]?.ms || 0), 0)
  return Object.entries(apps).filter(([, a]) => a && !a.system && !a.self)
    .map(([pkg, a]) => ({ pkg, label: a.label || pkg, ms: use(pkg) }))
    .sort((a, b) => b.ms - a.ms || a.label.localeCompare(b.label))
}

// Known apps per habit category (package names; labels catch regional builds). Used to link habits and spot new ones.
export const APP_CATS = {
  reading: { name: 'Read', icon: '📚', color: '#9be15d', min: 10, re: /kindle|libby|kobo|play books|pocket|goodreads/i,
    pkgs: ['com.amazon.kindle', 'com.overdrive.mobile.android.libby', 'com.kobobooks.android', 'com.google.android.apps.books', 'com.ideashower.readitlater.pro'] },
  language: { name: 'Language practice', icon: '🗣️', color: '#8ab4ff', min: 5, re: /duolingo|babbel|memrise|busuu|rosetta|anki/i,
    pkgs: ['com.duolingo', 'com.babbel.mobile.android.en', 'com.memrise.android.memrisecompanion', 'com.busuu.android.enc', 'com.rosettastone.mobile.CoursePlayer', 'com.ichi2.anki'] },
  fitness: { name: 'Move', icon: '🏃', color: '#ffcf7a', min: 10, re: /strava|google fit|nike run|garmin|fitbit|samsung health|adidas running/i,
    pkgs: ['com.strava', 'com.google.android.apps.fitness', 'com.nike.plusgps', 'com.garmin.android.apps.connectmobile', 'com.fitbit.FitbitMobile', 'com.samsung.android.app.shealth', 'com.nike.ntc'] },
  mind: { name: 'Meditate', icon: '🧘', color: '#7ee0c3', min: 5, re: /headspace|insight timer|^calm$/i,
    pkgs: ['com.getsomeheadspace.android', 'com.calm.android', 'com.spotlightsix.zentimerlite2'] },
  social: { re: /instagram|tiktok|twitter|^x$|reddit|facebook|snapchat|youtube|threads|pinterest/i,
    pkgs: ['com.instagram.android', 'com.zhiliaoapp.musically', 'com.ss.android.ugc.trill', 'com.twitter.android', 'com.reddit.frontpage', 'com.facebook.katana', 'com.snapchat.android', 'com.google.android.youtube', 'com.instagram.barcelona', 'com.pinterest'] },
}
/** the category key of an app, or null */
export const catOf = (pkg, label = '') => Object.keys(APP_CATS).find(c => APP_CATS[c].pkgs.includes(pkg) || APP_CATS[c].re.test(label)) || null
