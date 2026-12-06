// Progressive disclosure for the Tasks screen: hide Logbook / tag chips until they are useful.
export const CHROME_MIN = 20

export const RECENT_MS = 7 * 864e5

export function chromeFlags(tasks, now = Date.now()) {
  const list = tasks || []
  const grown = list.length >= CHROME_MIN || list.some(t => t.tags?.length)
  return {
    showTags: grown,
    showLogbook: list.some(t => t.done && (grown || now - (t.doneAt || 0) < RECENT_MS)),
    showSearch: list.length > 0,
  }
}
