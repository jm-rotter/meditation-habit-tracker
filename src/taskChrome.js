// Progressive disclosure for the Tasks screen: hide Logbook / tag chips until they are useful.
export const CHROME_MIN = 20

export function chromeFlags(tasks) {
  const list = tasks || []
  const grown = list.length >= CHROME_MIN || list.some(t => t.tags?.length)
  return {
    showTags: grown,
    showLogbook: grown && list.some(t => t.done),
    showSearch: list.length > 0,
  }
}
