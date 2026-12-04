// Everything is synthesised with Web Audio / SpeechSynthesis, so the app ships no audio files.
let ctx
export const audioCtx = () => {
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return null
  ctx ??= new AC()
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx
}

function noiseBuffer(c, type) {
  const len = c.sampleRate * 8
  const buf = c.createBuffer(1, len, c.sampleRate)
  const d = buf.getChannelData(0)
  let b0 = 0, b1 = 0, b2 = 0, last = 0
  const sr = c.sampleRate
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1
    if (type === 'brown' || type === 'fire') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5 }
    else if (type === 'pink') { b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2 }
    else if (type === 'crickets') d[i] = 0
    else d[i] = w
  }
  if (type === 'fire') { // sparse crackles and pops on a low rumble
    for (let i = 0; i < len; i++) d[i] *= 0.5
    let i = 0
    while (i < len) {
      i += Math.floor(Math.random() * sr * 0.12)
      const amp = 0.2 + Math.random() * 0.8, dec = sr * (0.002 + Math.random() * 0.01)
      for (let k = 0; k < dec * 4 && i + k < len; k++) d[i + k] += (Math.random() * 2 - 1) * amp * Math.exp(-k / dec)
    }
  }
  if (type === 'crickets') { // chirp trains at ~4.5 kHz
    let i = 0
    while (i < len) {
      i += Math.floor(sr * (0.4 + Math.random() * 0.9))
      const f = 4300 + Math.random() * 500, pulses = 3 + Math.floor(Math.random() * 3), amp = 0.15 + Math.random() * 0.25
      for (let p = 0; p < pulses; p++) {
        const st = i + Math.floor(p * sr * 0.045), n = Math.floor(sr * 0.025)
        for (let k = 0; k < n && st + k < len; k++) d[st + k] += Math.sin(2 * Math.PI * f * k / sr) * amp * Math.sin(Math.PI * k / n)
      }
    }
  }
  const fade = Math.floor(sr * 0.05)
  for (let i = 0; i < fade; i++) { const t = i / fade; d[i] = d[i] * t + d[len - fade + i] * (1 - t) }
  return buf
}

export const AMBIENTS = {
  none: { label: 'Silence', icon: '🔇' },
  rain: { label: 'Rain', icon: '🌧️' },
  ocean: { label: 'Ocean', icon: '🌊' },
  stream: { label: 'Stream', icon: '💧' },
  wind: { label: 'Wind', icon: '🍃' },
  fire: { label: 'Fireplace', icon: '🔥' },
  crickets: { label: 'Night', icon: '🦗' },
  drone: { label: 'Drone', icon: '🕉️' },
  brown: { label: 'Deep', icon: '🌑' },
}
export const MIXES = [
  { id: 'cabin', name: 'Rainy cabin', icon: '🏡', layers: { rain: 0.7, fire: 0.5 } },
  { id: 'summer', name: 'Summer night', icon: '🌌', layers: { crickets: 0.5, stream: 0.4, wind: 0.2 } },
  { id: 'drift', name: 'Ocean drift', icon: '🌊', layers: { ocean: 0.7, drone: 0.25 } },
  { id: 'forest', name: 'Forest stream', icon: '🌲', layers: { stream: 0.6, wind: 0.35 } },
  { id: 'deep', name: 'Deep focus', icon: '🎧', layers: { brown: 0.6, rain: 0.3 } },
]

// Layered engine: each sound is a layer → bus (ducking/master) → destination
let bus = null
const layers = {}
function getBus(c) {
  if (!bus || bus.context !== c) { bus = c.createGain(); bus.gain.value = 1; bus.connect(c.destination) }
  return bus
}
function buildLayer(c, kind, out) {
  const nodes = []
  const lfo = (freq, amount, target) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = freq; g.gain.value = amount; o.connect(g).connect(target); o.start(); nodes.push(o) }
  const noise = type => { const s = c.createBufferSource(); s.buffer = noiseBuffer(c, type); s.loop = true; s.start(); nodes.push(s); return s }
  const filt = (type, f, q) => { const x = c.createBiquadFilter(); x.type = type; x.frequency.value = f; if (q) x.Q.value = q; return x }
  if (kind === 'rain') noise('pink').connect(filt('highpass', 500)).connect(filt('lowpass', 9000)).connect(out)
  else if (kind === 'ocean') { const f = filt('lowpass', 800), g = c.createGain(); g.gain.value = 0.55; noise('brown').connect(f).connect(g).connect(out); lfo(0.09, 0.4, g.gain); lfo(0.07, 300, f.frequency) }
  else if (kind === 'stream') { const f = filt('bandpass', 1800, 0.6), g = c.createGain(); g.gain.value = 0.7; noise('pink').connect(f).connect(g).connect(out); lfo(3.1, 0.12, g.gain); lfo(0.4, 400, f.frequency) }
  else if (kind === 'wind') { const f = filt('bandpass', 600, 0.8), g = c.createGain(); g.gain.value = 0.6; noise('pink').connect(f).connect(g).connect(out); lfo(0.13, 0.3, g.gain); lfo(0.05, 250, f.frequency) }
  else if (kind === 'fire') noise('fire').connect(filt('lowpass', 5000)).connect(out)
  else if (kind === 'crickets') { const g = c.createGain(); g.gain.value = 0.8; noise('crickets').connect(filt('highpass', 2500)).connect(g).connect(out); lfo(0.06, 0.25, g.gain) }
  else if (kind === 'drone') {
    const g = c.createGain(); g.gain.value = 0.35; g.connect(out)
    ;[110, 164.8, 220.5, 329.6].forEach((fr, i) => { const o = c.createOscillator(); o.frequency.value = fr; o.detune.value = (i - 1.5) * 4; const og = c.createGain(); og.gain.value = [0.5, 0.3, 0.2, 0.1][i]; o.connect(og).connect(g); o.start(); nodes.push(o) })
    lfo(0.1, 0.12, g.gain)
  } else if (kind === 'brown') noise('brown').connect(out)
  return nodes
}
export function startLayer(kind, volume = 0.5, fadeIn = 2) {
  if (!kind || kind === 'none' || !AMBIENTS[kind]) return
  const c = audioCtx(); if (!c) return
  if (layers[kind]) { setLayerVolume(kind, volume); return }
  const g = c.createGain(); g.gain.value = 0; g.connect(getBus(c))
  const nodes = buildLayer(c, kind, g)
  g.gain.linearRampToValueAtTime(volume, c.currentTime + fadeIn)
  layers[kind] = { g, nodes, c }
}
export function setLayerVolume(kind, v) { const l = layers[kind]; if (l) { l.g.gain.cancelScheduledValues(l.c.currentTime); l.g.gain.linearRampToValueAtTime(v, l.c.currentTime + 0.25) } }
export function stopLayer(kind, fade = 1.5) {
  const l = layers[kind]; if (!l) return
  delete layers[kind]
  const { g, nodes, c } = l
  g.gain.cancelScheduledValues(c.currentTime); g.gain.setValueAtTime(g.gain.value, c.currentTime); g.gain.linearRampToValueAtTime(0, c.currentTime + fade)
  setTimeout(() => { nodes.forEach(n => { try { n.stop() } catch { /* stopped */ } }); g.disconnect() }, fade * 1000 + 100)
}
export const activeLayers = () => Object.keys(layers)
export function stopAllLayers(fade = 1.5) { Object.keys(layers).forEach(k => stopLayer(k, fade)) }

// single-sound API used by the meditation player
let single = null
export function startAmbient(kind, volume = 0.5) {
  if (single && single !== kind) stopLayer(single, 0.4)
  single = kind === 'none' ? null : kind
  if (single) startLayer(single, volume)
}
export function setAmbientVolume(v) { if (single) setLayerVolume(single, v) }
export function stopAmbient(fade = 1.5) { if (single) { stopLayer(single, fade); single = null } }

export function bell(strength = 1) {
  const c = audioCtx(); if (!c) return
  const now = c.currentTime
  const out = c.createGain(); out.gain.value = 0.9 * strength
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200
  out.connect(lp).connect(c.destination)
  // singing-bowl: inharmonic partials, each as a slightly detuned pair for a slow shimmer
  ;[[1, 0.5, 9], [2.71, 0.22, 6], [5.4, 0.08, 3.5]].forEach(([mult, amp, dec]) => {
    ;[0, 1.2].forEach(beat => {
      const o = c.createOscillator(), g = c.createGain()
      o.type = 'sine'; o.frequency.value = 294 * mult + beat * mult
      g.gain.setValueAtTime(0.0001, now)
      g.gain.exponentialRampToValueAtTime(amp * 0.5, now + 0.06)
      g.gain.exponentialRampToValueAtTime(0.0001, now + dec)
      o.connect(g).connect(out); o.start(now); o.stop(now + dec + 0.2)
    })
  })
}

// --- guided voice: pre-rendered neural narration (public/voice), real clip durations ---
export const VOICES = {
  af_heart: { label: 'Heart', desc: 'Warm · female · American' },
  bm_george: { label: 'George', desc: 'Calm · male · British' },
}
// older saved settings may name a retired voice
export const resolveVoice = n => (VOICES[n] ? n : 'af_heart')
const base = import.meta.env.BASE_URL
let manifestPromise
export function loadVoices() {
  manifestPromise ??= fetch(`${base}voice/manifest.json`).then(r => (r.ok ? r.json() : null)).catch(() => null)
  return manifestPromise
}
export const clipFor = (manifest, text, voice) => manifest?.clips?.[text]?.[voice] || null

let el = null, onEnd = null
export function playClip(voice, clip, { onDone } = {}) {
  stopClip()
  if (!clip) { onDone?.(); return }
  el = new Audio(`${base}voice/${voice}/${clip.f}`)
  el.preload = 'auto'
  onEnd = onDone
  el.onended = () => { const cb = onEnd; onEnd = null; cb?.() }
  el.onerror = () => { const cb = onEnd; onEnd = null; cb?.() }
  el.play().catch(() => { const cb = onEnd; onEnd = null; cb?.() })
}
export const pauseClip = () => el?.pause()
export const resumeClip = () => { if (el && !el.ended) el.play().catch(() => {}) }
export function stopClip() { if (el) { el.onended = el.onerror = null; el.pause(); el = null } onEnd = null }
export function preloadClips(manifest, voice, texts) {
  texts.forEach(t => { const c = clipFor(manifest, t, voice); if (c) fetch(`${base}voice/${voice}/${c.f}`).catch(() => {}) })
}
