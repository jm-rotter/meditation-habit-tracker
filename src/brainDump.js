// Brain dump: turn a pasted multi-line list (notes, email, chat, Markdown checklist) into separate tasks.
// Pure, no React. Every line still goes through buildTask, so "Call mom tomorrow 5pm #family" keeps its date, time and tag.
import { buildTask } from './taskParse.js'

// one optional bullet (- * + • –) or number (1. 2)) then one optional checkbox ([ ], [x]); each must be followed by a space or the line end
const PREFIX = /^\s*(?:(?:[-*+•–]|\d{1,3}[.)])(?=\s|$)\s*)?(?:\[([ xX]?)\](?=\s|$)\s*)?/

/** the task lines in a pasted text: prefixes stripped, checked boxes skipped, blanks and duplicates dropped, capped at max */
export function splitLines(text, max = 50) {
  const out = [], seen = new Set()
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const m = raw.match(PREFIX)
    if (m[1] === 'x' || m[1] === 'X') continue // already done
    const line = raw.slice(m[0].length).trim()
    const key = line.toLowerCase().replace(/\s+/g, ' ')
    if (!line || seen.has(key)) continue
    seen.add(key); out.push(line)
    if (out.length >= max) break
  }
  return out
}

/** one parsed task per line, in the pasted order; key is index-based and stable for the same text */
export function buildBatch(text, { defaults } = {}, now = new Date()) {
  return splitLines(text).map((line, i) => ({ key: `l${i}`, line, task: buildTask(line, { defaults }, now) }))
}

export const isBatch = text => splitLines(text).length >= 2
