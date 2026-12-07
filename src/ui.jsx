import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import Icon from './Icon.jsx'
import { useBack } from './ux.jsx'
import { tr } from './i18n.js'

export function Sheet({ title, onClose, children, tall }) {
  useBack(true, onClose)
  useEffect(() => {
    const onKey = e => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return createPortal(
    <div className="sheet-root" role="dialog" aria-modal="true" aria-label={title}>
      <div className="backdrop" onClick={onClose} />
      <div className={`sheet ${tall ? 'tall' : ''}`}>
        <div className="grabber" />
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={tr("Close")}><Icon name="x" size={20} /></button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}

export function Ring({ value, size = 120, stroke = 10, children }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, v = Math.max(0, Math.min(1, value))
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--track)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="url(#ringGrad)" strokeWidth={stroke}
          strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v)} style={{ transition: 'stroke-dashoffset .8s ease' }} />
        <defs><linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="var(--accent)" /><stop offset="100%" stopColor="var(--accent2)" /></linearGradient></defs>
      </svg>
      <div className="ring-in">{children}</div>
    </div>
  )
}

export function Segmented({ options, value, onChange, render }) {
  return (
    <div className="segmented" role="tablist">
      {options.map(o => <button type="button" key={String(o)} role="tab" aria-selected={value === o} className={value === o ? 'on' : ''} onClick={() => onChange(o)}>{render ? render(o) : o}</button>)}
    </div>
  )
}

export const grad = ([a, b]) => `linear-gradient(135deg, hsl(${a} 55% 42%), hsl(${b} 60% 30%))`

export function Chips({ options, value, onChange, render }) {
  return (
    <div className="chips" role="tablist">
      {options.map(o => (
        <button type="button" key={String(o)} role="tab" aria-selected={value === o} className={`chip ${value === o ? 'on' : ''}`} onClick={() => onChange(o)}>
          {render ? render(o) : o}
        </button>
      ))}
    </div>
  )
}

export function Toggle({ on, onChange, label }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className={`switch ${on ? 'on' : ''}`} onClick={() => onChange(!on)}><i /></button>
}

export function Empty({ emoji, title, text, action }) {
  return <div className="empty"><div className="empty-emoji">{emoji}</div><strong>{title}</strong><p>{text}</p>{action}</div>
}

/** Activity-style concentric rings: [{ value 0..1, color }] outermost first */
export function Rings({ rings, size = 132, stroke = 12, gap = 4, children }) {
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        {rings.map((r, i) => {
          const rad = (size - stroke) / 2 - i * (stroke + gap), c = 2 * Math.PI * rad, v = Math.max(0, Math.min(1, r.value))
          return (
            <g key={i}>
              <circle cx={size / 2} cy={size / 2} r={rad} fill="none" stroke={r.color} strokeOpacity=".18" strokeWidth={stroke} />
              <circle cx={size / 2} cy={size / 2} r={rad} fill="none" stroke={r.color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v)} style={{ transition: 'stroke-dashoffset 1s cubic-bezier(.2,.8,.2,1)' }} />
            </g>
          )
        })}
      </svg>
      {children && <div className="ring-in">{children}</div>}
    </div>
  )
}
