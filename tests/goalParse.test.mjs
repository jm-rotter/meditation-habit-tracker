import { parseGoal, parseGoalDetailed, resolveApps, normName, describeRule } from '../src/goalParse.js'

let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
// pick a subset of fields so tests state only what they mean
const pick = (r, ...ks) => (r ? Object.fromEntries(ks.map(k => [k, r[k]])) : r)
const P = (text, ...ks) => pick(parseGoal(text), ...ks)
const WD = [1, 2, 3, 4, 5]

// ---- app limit per day ----
eq('under 1h of YouTube', P('under 1h of YouTube', 'kind', 'apps', 'minutes', 'days'), { kind: 'appLimit', apps: ['YouTube'], minutes: 60, days: null })
eq('max 30 min TikTok on weekdays', P('max 30 min TikTok on weekdays', 'kind', 'apps', 'minutes', 'days'), { kind: 'appLimit', apps: ['TikTok'], minutes: 30, days: WD })
eq('less than 2 hours on instagram a day', P('less than 2 hours on instagram a day', 'kind', 'apps', 'minutes'), { kind: 'appLimit', apps: ['Instagram'], minutes: 120 })
eq('limit reddit to 45m', P('Limit Reddit to 45m', 'kind', 'apps', 'minutes'), { kind: 'appLimit', apps: ['Reddit'], minutes: 45 })
eq('no more than 1.5h netflix', P('no more than 1.5h netflix', 'kind', 'apps', 'minutes'), { kind: 'appLimit', apps: ['Netflix'], minutes: 90 })
eq('1h30 compound', P('at most 1h 30m of youtube', 'minutes'), { minutes: 90 })
eq('an hour', P('less than an hour of tiktok per day', 'minutes', 'apps'), { minutes: 60, apps: ['TikTok'] })
eq('half an hour', P('under half an hour of x', 'minutes', 'apps'), { minutes: 30, apps: ['X'] })
eq('two apps', P('under 1h of YouTube and TikTok', 'apps'), { apps: ['YouTube', 'TikTok'] })
eq('screen time limit is whole phone', P('screen time under 3 hours', 'kind', 'apps', 'minutes'), { kind: 'appLimit', apps: [], minutes: 180 })
eq('phone under 2h a day', P('less than 2h on my phone a day', 'kind', 'apps', 'minutes'), { kind: 'appLimit', apps: [], minutes: 120 })
eq('no tiktok at all = 0 min', P('no TikTok on weekends', 'kind', 'apps', 'minutes', 'days'), { kind: 'appLimit', apps: ['TikTok'], minutes: 0, days: [0, 6] })
eq('unknown app name kept', P('under 20 min of Duolingo', 'kind', 'apps', 'pkgs'), { kind: 'appLimit', apps: ['Duolingo'], pkgs: [] })
eq('accented name', P('max 30 min of Pokémon GO', 'apps'), { apps: ['Pokémon GO'] })
eq('specific days', P('max 1h youtube on mon, wed and fri', 'days'), { days: [1, 3, 5] })

// ---- app not before / after a time ----
eq('no Instagram before 11am', P('no Instagram before 11am', 'kind', 'apps', 'before', 'after'), { kind: 'appWindow', apps: ['Instagram'], before: '11:00', after: null })
eq('no tiktok after 9pm', P('No TikTok after 9pm', 'kind', 'apps', 'after', 'before'), { kind: 'appWindow', apps: ['TikTok'], after: '21:00', before: null })
eq('bare hour before = morning', P("don't open instagram before 10", 'kind', 'before'), { kind: 'appWindow', before: '10:00' })
eq('until noon', P('stay off twitter until noon', 'kind', 'apps', 'before'), { kind: 'appWindow', apps: ['Twitter'], before: '12:00' })
eq('no phone before 8am', P('no phone before 8am', 'kind', 'apps', 'before'), { kind: 'appWindow', apps: [], before: '08:00' })
eq('24h clock', P('no youtube after 21:30', 'after'), { after: '21:30' })

// ---- phone down ----
eq('phone down by 10:30pm', P('phone down by 10:30pm', 'kind', 'before'), { kind: 'phoneDown', before: '22:30' })
eq('no phone after 10pm', P('no phone after 10pm', 'kind', 'before'), { kind: 'phoneDown', before: '22:00' })
eq('bare hour phone down = evening', P('phone away by 10', 'kind', 'before'), { kind: 'phoneDown', before: '22:00' })
eq('screens off by 11', P('screens off by 11 on weeknights', 'kind', 'before', 'days'), { kind: 'phoneDown', before: '23:00', days: [0, 1, 2, 3, 4] })
eq('in bed by', P('in bed by 11pm', 'kind', 'before'), { kind: 'phoneDown', before: '23:00' })
eq('midnight', P('phone down by midnight', 'before'), { before: '00:00' })

// ---- wake ----
eq('wake by 7am', P('wake up by 7am', 'kind', 'before'), { kind: 'wake', before: '07:00' })
eq('up by 6:30', P('up by 6:30 on weekdays', 'kind', 'before', 'days'), { kind: 'wake', before: '06:30', days: WD })
eq('get up before 7', P('get up before 7', 'kind', 'before'), { kind: 'wake', before: '07:00' })

// ---- sleep ----
eq('sleep 8h', P('sleep 8h', 'kind', 'minutes'), { kind: 'sleep', minutes: 480 })
eq('sleep 8 hours', P('Sleep 8 hours', 'kind', 'minutes'), { kind: 'sleep', minutes: 480 })
eq('7.5 hours of sleep', P('get 7.5 hours of sleep', 'kind', 'minutes'), { kind: 'sleep', minutes: 450 })
eq('sleep at least 7h', P('sleep at least 7 hrs a night', 'kind', 'minutes'), { kind: 'sleep', minutes: 420 })

// ---- habit-style goals defer to habits ----
eq('meditate every morning', P('meditate every morning', 'kind', 'name', 'part'), { kind: 'habit', name: 'Meditate', part: 'morning' })
eq('read daily', P('read 20 minutes daily', 'kind', 'name'), { kind: 'habit', name: 'Read 20 minutes' })
eq('walk on weekdays', P('walk every weekday', 'kind', 'name', 'days'), { kind: 'habit', name: 'Walk', days: WD })
eq('journal each evening', P('journal each evening', 'kind', 'name', 'part'), { kind: 'habit', name: 'Journal', part: 'evening' })

// ---- text is kept ----
eq('text kept trimmed', P('  under 1h of YouTube  ', 'text'), { text: 'under 1h of YouTube' })

// ---- unknown text: null with a reason ----
eq('gibberish is null', parseGoal('be a better person'), null)
const d1 = parseGoalDetailed('be a better person')
eq('gibberish has reason', [d1.rule, typeof d1.reason, d1.reason.length > 10], [null, 'string', true])
eq('empty is null', parseGoalDetailed('   ').rule, null)
eq('duration without app explains', /which app/i.test(parseGoalDetailed('under 1 hour').reason), true)
eq('non-app thing not tracked', parseGoalDetailed('no coffee after 2pm').rule, null)
eq('non-app reason suggests habit', /habit/i.test(parseGoalDetailed('no coffee after 2pm').reason), true)
eq('time without subject', parseGoalDetailed('before 11am').rule, null)

// ---- app name resolution ----
const apps = {
  'com.instagram.android': { label: 'Instagram' },
  'com.google.android.youtube': { label: 'YouTube' },
  'com.zhiliaoapp.musically': { label: 'TikTok' },
  'com.nianticlabs.pokemongo': { label: 'Pokémon GO' },
  'com.twitter.android': { label: 'X' },
  'com.reddit.frontpage': { label: 'Reddit' },
}
eq('normName strips case, accents, spaces', normName(' Pokémon GO! '), 'pokemongo')
eq('exact label', resolveApps(['instagram'], apps), { pkgs: ['com.instagram.android'], missing: [] })
eq('case + accent insensitive', resolveApps(['POKEMON go'], apps), { pkgs: ['com.nianticlabs.pokemongo'], missing: [] })
eq('alias insta', resolveApps(['insta'], apps), { pkgs: ['com.instagram.android'], missing: [] })
eq('alias twitter -> X', resolveApps(['Twitter'], apps), { pkgs: ['com.twitter.android'], missing: [] })
eq('typo instagarm', resolveApps(['instagarm'], apps), { pkgs: ['com.instagram.android'], missing: [] })
eq('prefix youtub', resolveApps(['youtub'], apps), { pkgs: ['com.google.android.youtube'], missing: [] })
eq('unresolved kept', resolveApps(['Duolingo', 'Reddit'], apps), { pkgs: ['com.reddit.frontpage'], missing: ['Duolingo'] })
eq('no apps list', resolveApps(['YouTube'], {}), { pkgs: [], missing: ['YouTube'] })
eq('short name does not fuzzy-match', resolveApps(['Xbox'], apps), { pkgs: [], missing: ['Xbox'] })
eq('parse with apps resolves pkgs', P2('under 1h of youtube'), { pkgs: ['com.google.android.youtube'], missing: [], apps: ['YouTube'] })
function P2(t) { return pick(parseGoal(t, apps), 'pkgs', 'missing', 'apps') }

// ---- plain words back ----
eq('describe limit', describeRule(parseGoal('max 30 min TikTok on weekdays')), 'At most 30m of TikTok a day, on weekdays')
eq('describe window', describeRule(parseGoal('no Instagram before 11am')), 'No Instagram before 11:00 am')
eq('describe after', describeRule(parseGoal('no TikTok after 9pm')), 'No TikTok after 9:00 pm')
eq('describe phone down', describeRule(parseGoal('phone down by 10:30pm')), 'Phone down by 10:30 pm')
eq('describe wake', describeRule(parseGoal('wake up by 7am')), 'Up by 7:00 am')
eq('describe sleep', describeRule(parseGoal('sleep 7.5 hours')), 'Sleep at least 7h 30m')
eq('describe whole phone', describeRule(parseGoal('screen time under 3h')), 'At most 3h of screen time a day')
eq('describe no phone before', describeRule(parseGoal('no phone before 8am')), 'No phone before 8:00 am')
eq('describe zero', describeRule(parseGoal('no TikTok on weekends')), 'No TikTok, on weekends')
eq('describe habit', describeRule(parseGoal('meditate every morning')), 'Meditate every morning (as a habit)')


// ---- categories ----
eq('social media is a category', P('under 1h of social media', 'kind', 'apps', 'cats'), { kind: 'appLimit', apps: ['Social media'], cats: ['Social'] })
eq('games before noon', P('no games before noon', 'kind', 'apps', 'cats', 'before'), { kind: 'appWindow', apps: ['Games'], cats: ['Games'], before: '12:00' })
eq('categories are not missing', P('under 1h of social media', 'missing'), { missing: [] })
eq('describe category', describeRule(parseGoal('no social media before 11am')), 'No social media before 11:00 am')
eq('describe weekly habit keeps its count', describeRule(parseGoal('run 3 times a week')), 'Run 3 times a week (as a habit)')

console.log(`${fail ? '✗' : '✓'} goalParse: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
