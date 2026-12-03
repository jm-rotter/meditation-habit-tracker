// Everything is synthesised with Web Audio / SpeechSynthesis, so the app ships no audio files.
let ctx
export const audioCtx = () => {
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return null
  ctx ??= new AC()
  if (ctx.state === 'suspended') ctx.resume()
  return ctx
}

function noiseBuffer(c, type) {
  const len = c.sampleRate * 6
  const buf = c.createBuffer(1, len, c.sampleRate)
  const d = buf.getChannelData(0)
  let b0 = 0, b1 = 0, b2 = 0, last = 0
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1
    if (type === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5 }
    else if (type === 'pink') { b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2 }
    else d[i] = w
  }
  // short crossfade so the loop point is inaudible
  const fade = Math.floor(c.sampleRate * 0.05)
  for (let i = 0; i < fade; i++) { const t = i / fade; d[i] = d[i] * t + d[len - fade + i] * (1 - t) }
  return buf
}

export const AMBIENTS = {
  none: { label: 'Silence', icon: '🔇' },
  rain: { label: 'Rain', icon: '🌧️' },
  ocean: { label: 'Ocean', icon: '🌊' },
  wind: { label: 'Wind', icon: '🍃' },
  drone: { label: 'Drone', icon: '🕉️' },
  brown: { label: 'Deep', icon: '🌑' },
}

let current = null
export function startAmbient(kind, volume = 0.5) {
  stopAmbient(0.2)
  if (!kind || kind === 'none') return
  const c = audioCtx(); if (!c) return
  const master = c.createGain(); master.gain.value = 0
  master.connect(c.destination)
  const nodes = []
  const lfo = (freq, amount, target) => {
    const o = c.createOscillator(), g = c.createGain()
    o.frequency.value = freq; g.gain.value = amount
    o.connect(g).connect(target); o.start(); nodes.push(o)
  }
  const noise = type => { const s = c.createBufferSource(); s.buffer = noiseBuffer(c, type); s.loop = true; s.start(); nodes.push(s); return s }

  if (kind === 'rain') {
    const f1 = c.createBiquadFilter(); f1.type = 'highpass'; f1.frequency.value = 500
    const f2 = c.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = 9000
    noise('pink').connect(f1).connect(f2).connect(master)
  } else if (kind === 'ocean') {
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 800
    const swell = c.createGain(); swell.gain.value = 0.55
    noise('brown').connect(f).connect(swell).connect(master)
    lfo(0.09, 0.4, swell.gain)
    lfo(0.07, 300, f.frequency)
  } else if (kind === 'wind') {
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 600; f.Q.value = 0.8
    const g = c.createGain(); g.gain.value = 0.6
    noise('pink').connect(f).connect(g).connect(master)
    lfo(0.13, 0.3, g.gain); lfo(0.05, 250, f.frequency)
  } else if (kind === 'drone') {
    const g = c.createGain(); g.gain.value = 0.35; g.connect(master)
    ;[110, 164.8, 220.5, 329.6].forEach((fr, i) => {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = fr; o.detune.value = (i - 1.5) * 4
      const og = c.createGain(); og.gain.value = [0.5, 0.3, 0.2, 0.1][i]
      o.connect(og).connect(g); o.start(); nodes.push(o)
    })
    lfo(0.1, 0.12, g.gain)
  } else if (kind === 'brown') {
    noise('brown').connect(master)
  }
  master.gain.linearRampToValueAtTime(volume, c.currentTime + 2)
  current = { master, nodes, c }
}
export function setAmbientVolume(v) {
  if (current) current.master.gain.linearRampToValueAtTime(v, current.c.currentTime + 0.2)
}
export function stopAmbient(fade = 1.5) {
  if (!current) return
  const { master, nodes, c } = current
  current = null
  master.gain.cancelScheduledValues(c.currentTime)
  master.gain.setValueAtTime(master.gain.value, c.currentTime)
  master.gain.linearRampToValueAtTime(0, c.currentTime + fade)
  setTimeout(() => { nodes.forEach(n => { try { n.stop() } catch { /* already stopped */ } }); master.disconnect() }, fade * 1000 + 100)
}

export function bell(strength = 1) {
  const c = audioCtx(); if (!c) return
  const now = c.currentTime
  ;[[1, 0.5], [2.01, 0.22], [2.76, 0.12], [4.1, 0.06]].forEach(([mult, amp]) => {
    const o = c.createOscillator(), g = c.createGain()
    o.type = 'sine'; o.frequency.value = 396 * mult
    g.gain.setValueAtTime(0.0001, now)
    g.gain.exponentialRampToValueAtTime(amp * 0.5 * strength, now + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, now + 5 / Math.sqrt(mult))
    o.connect(g).connect(c.destination); o.start(now); o.stop(now + 5.5)
  })
}

// --- guided voice ---
let voicePick
function pickVoice() {
  if (voicePick) return voicePick
  const vs = window.speechSynthesis?.getVoices?.() || []
  const en = vs.filter(v => /^en/i.test(v.lang))
  voicePick = en.find(v => /natural|google|samantha|aria|jenny|female/i.test(v.name)) || en[0] || null
  return voicePick
}
export const voiceAvailable = () => 'speechSynthesis' in window
export function speak(text, rate = 0.85) {
  if (!voiceAvailable()) return
  const synth = window.speechSynthesis
  synth.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.rate = rate; u.pitch = 0.95; u.volume = 1
  const v = pickVoice(); if (v) u.voice = v
  synth.speak(u)
}
export const cancelSpeech = () => { try { window.speechSynthesis?.cancel() } catch { /* ignore */ } }
if (voiceAvailable()) window.speechSynthesis.onvoiceschanged = () => { voicePick = null }
