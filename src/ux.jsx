import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { tr } from './i18n.js'

// ---------- Android back button: a stack of "close" handlers ----------
const backStack = []
export function useBack(active, handler) {
  const ref = useRef(handler)
  useEffect(() => { ref.current = handler })
  useEffect(() => {
    if (!active) return
    const entry = () => ref.current()
    backStack.push(entry)
    return () => { const i = backStack.lastIndexOf(entry); if (i >= 0) backStack.splice(i, 1) }
  }, [active])
}
/** returns true if something handled the back press */
export function handleBack() {
  const top = backStack[backStack.length - 1]
  if (!top) return false
  top()
  return true
}

// ---------- haptics ----------
export const haptic = (ms = 12) => { try { navigator.vibrate?.(ms) } catch { /* unsupported */ } }

// ---------- toasts + confirm dialogs ----------
const UXCtx = createContext(null)
export const useUX = () => useContext(UXCtx)

export function UXProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const [dialog, setDialog] = useState(null)
  const timers = useRef({})
  // opts.id: a toast with the same id replaces the one on screen (and restarts its timer)
  const toast = useCallback((text, opts = {}) => {
    const id = opts.id || Math.random().toString(36).slice(2), item = { id, text, icon: opts.icon, tone: opts.tone, action: opts.action }
    clearTimeout(timers.current[id])
    setToasts(t => (t.some(x => x.id === id) ? t.map(x => (x.id === id ? item : x)) : [...t, item]))
    timers.current[id] = setTimeout(() => { delete timers.current[id]; setToasts(t => t.filter(x => x.id !== id)) }, opts.ms || (opts.action ? 5000 : 2800))
  }, [])
  const confirm = useCallback(opts => new Promise(resolve => setDialog({ ...opts, resolve })), [])
  const close = v => { dialog?.resolve(v); setDialog(null) }
  useBack(!!dialog, () => close(false))
  return (
    <UXCtx.Provider value={{ toast, confirm }}>
      {children}
      {createPortal(
        <>
          <div className="toasts" aria-live="polite">
            {toasts.map(t => <div key={t.id} className={`toast-pill ${t.tone || ''}`}>{t.icon && <span>{t.icon}</span>}{t.text}
              {t.action && <button className="toast-action" onClick={() => { t.action.onClick(); setToasts(l => l.filter(x => x.id !== t.id)) }}>{t.action.label}</button>}</div>)}
          </div>
          {dialog && (
            <div className="dialog-root" role="alertdialog" aria-modal="true">
              <div className="backdrop" onClick={() => close(false)} />
              <div className="dialog">
                {dialog.icon && <div className="dialog-icon">{dialog.icon}</div>}
                <h2>{dialog.title}</h2>
                {dialog.body && <p className="muted">{dialog.body}</p>}
                <div className="btn-row">
                  <button className="ghost grow" onClick={() => close(false)}>{dialog.cancel || tr("Cancel")}</button>
                  <button className={`${dialog.danger ? 'danger solid' : 'primary'} grow`} onClick={() => close(true)}>{dialog.ok || tr("OK")}</button>
                </div>
              </div>
            </div>
          )}
        </>, document.body)}
    </UXCtx.Provider>
  )
}
