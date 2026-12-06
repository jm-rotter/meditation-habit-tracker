// Apps to offer in the habit editor: real apps (not system/this app), most used in the last week first.
export function autoApps(phone, n = 7) {
  const apps = phone?.apps || {}, days = Object.keys(phone?.days || {}).sort().slice(-n)
  const use = pkg => days.reduce((t, k) => t + (phone.days[k]?.apps?.[pkg]?.ms || 0), 0)
  return Object.entries(apps).filter(([, a]) => a && !a.system && !a.self)
    .map(([pkg, a]) => ({ pkg, label: a.label || pkg, ms: use(pkg) }))
    .sort((a, b) => b.ms - a.ms || a.label.localeCompare(b.label))
}
