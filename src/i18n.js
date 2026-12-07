// Translations. The English text itself is the key: tr('Add habit') returns the English text unless a
// language file (src/locales/<code>.json: { "English text": "translation" }) has it. Missing keys fall back
// to English, so a half-translated language still works. Files are made ahead of time by scripts/translate.mjs
// (Gemini) and ship inside the app: nothing is translated, or sent anywhere, while the app runs.
import { useSyncExternalStore } from 'react'

const files = import.meta.glob('./locales/*.json', { import: 'default' })
export const LANGS = Object.keys(files).map(p => p.slice(10, -5)).filter(c => !c.startsWith('_')).sort()
/** native names for the picker; a language with no entry shows its code */
export const LANG_NAMES = { en: 'English', ja: '日本語', es: 'Español', fr: 'Français', de: 'Deutsch', pt: 'Português', zh: '中文', ko: '한국어', it: 'Italiano', hi: 'हिन्दी', id: 'Indonesia', tr: 'Türkçe', ru: 'Русский', nl: 'Nederlands', pl: 'Polski', vi: 'Tiếng Việt', th: 'ไทย' }

let dict = {}, code = 'en'
const subs = new Set()
const listen = f => { subs.add(f); return () => subs.delete(f) }

/** translate; {name} placeholders are filled from vars */
export const tr = (s, vars) => {
  const r = dict[s] ?? s
  return vars ? r.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m)) : r
}
/** marks a string in a constant for translation (the extractor finds it); show it with tr(value) where it is displayed */
export const tx = s => s
/** re-render the calling component when the language changes; returns the active code */
export const useLang = () => useSyncExternalStore(listen, () => code)

/** the language to use for a setting ('auto' = the phone's) */
export const resolveLang = pref => {
  if (pref && pref !== 'auto') return files[`./locales/${pref}.json`] ? pref : 'en'
  for (const l of (typeof navigator !== 'undefined' && navigator.languages) || ['en']) {
    const c = l.toLowerCase().split('-')[0]
    if (c === 'en') return 'en'
    if (files[`./locales/${c}.json`]) return c
  }
  return 'en'
}

export async function setLang(pref) {
  const c = resolveLang(pref)
  if (c === code && (c === 'en' || Object.keys(dict).length)) return
  dict = c === 'en' ? {} : (await files[`./locales/${c}.json`]().catch(() => ({}))) || {}
  code = c
  if (typeof document !== 'undefined') document.documentElement.lang = c
  subs.forEach(f => f())
}

/** call before the first render so the app never flashes English: reads the saved language setting directly */
export function initLang() {
  let pref = 'auto'
  try { pref = JSON.parse(localStorage.getItem('ch.settings') || '{}').lang || 'auto' } catch { /* ignore */ }
  return setLang(pref)
}
