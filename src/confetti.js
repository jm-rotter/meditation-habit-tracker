const COLORS = ['#7ee0c3', '#a78bfa', '#ffd166', '#ff8a8a', '#5eead4', '#c4a6ff', '#7cc6ff']

/** lightweight confetti burst: absolutely positioned pieces in a fixed overlay, removed after the animation */
export function confetti({ x = innerWidth / 2, y = innerHeight * 0.4, count = 70 } = {}) {
  if (typeof document === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const root = Object.assign(document.createElement('div'), { className: 'confetti' })
  root.setAttribute('aria-hidden', 'true')
  for (let i = 0; i < count; i++) {
    const p = document.createElement('i'), a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.1, v = 120 + Math.random() * 220
    p.style.cssText = `left:${x}px;top:${y}px;background:${COLORS[i % COLORS.length]};--x:${Math.cos(a) * v}px;--y:${Math.sin(a) * v}px;--f:${160 + Math.random() * 260}px;`
      + `--r:${(Math.random() - 0.5) * 1440}deg;animation-delay:${Math.random() * 90}ms;animation-duration:${1100 + Math.random() * 700}ms;${i % 3 ? '' : 'border-radius:50%;width:7px;height:7px;'}`
    root.appendChild(p)
  }
  document.body.appendChild(root)
  setTimeout(() => root.remove(), 2200)
}
