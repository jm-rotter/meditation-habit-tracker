// Onboarding: free text ("what do you want to change?") -> a short list of goals and habits to confirm.
// Pure. Reads goalParse; unparseable lines become plain habits so nothing the person typed is lost.
import { parseGoalDetailed } from './goalParse.js'

export const EXAMPLES = ['Sleep 8 hours', 'No Instagram before 11am', 'Meditate every morning', 'Under 2h of YouTube', 'Phone down by 10:30pm', 'Walk every day']
const MAX = 6, NAME = 40

export const splitSentences = text =>
  String(text ?? '').split(/[.!?;\n]+(?!\d)/).map(s => s.trim().replace(/\s+/g, ' ')).filter(Boolean).slice(0, MAX)

const cap = s => s[0].toUpperCase() + s.slice(1)
const short = s => (s.length > NAME ? s.slice(0, NAME - 1).trimEnd() + '…' : s)

/** text -> [{ key, kind: 'goal' | 'habit', text, rule | null, name? }] (goals are trackable rules; habits get a name) */
export function planFromText(text, apps) {
  const seen = new Set(), out = []
  for (const line of splitSentences(text)) {
    const key = line.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    const { rule } = parseGoalDetailed(line, apps)
    if (rule && rule.kind !== 'habit') out.push({ key, kind: 'goal', text: rule.text, rule })
    else out.push({ key, kind: 'habit', text: line, rule: rule || null, name: short(rule ? rule.name : cap(line)) })
  }
  return out
}
