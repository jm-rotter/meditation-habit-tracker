// Generates branded Android splash screens (night gradient + soft glowing orb) at every size
// Capacitor created, with no dependencies. Run: node scripts/make-splash.mjs
import { deflateSync } from 'node:zlib'
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs'

function crc32(buf) {
  let c, crc = ~0
  for (let i = 0; i < buf.length; i++) { c = (crc ^ buf[i]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c }
  return ~crc >>> 0
}
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}
function splash(w, h) {
  const raw = Buffer.alloc((w * 3 + 1) * h)
  const cx = w / 2, cy = h / 2, r = Math.min(w, h) * 0.13
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0
    for (let x = 0; x < w; x++) {
      const t = y / h
      let R = 35 - 22 * t, G = 44 - 28 * t, B = 102 - 54 * t // #232c66 -> #0d1030
      const d = Math.hypot(x - cx, y - cy)
      const glow = Math.exp(-((d / (r * 2.6)) ** 2)) * 0.55          // soft halo
      R += (126 - R) * glow; G += (224 - G) * glow; B += (195 - B) * glow
      if (d < r) { const a = Math.min(1, (r - d) / 2.5), k = d / r; const cr = 230 - 104 * k, cg = 255 - 31 * k, cb = 246 - 51 * k; R += (cr - R) * a; G += (cg - G) * a; B += (cb - B) * a }
      const o = y * (w * 3 + 1) + 1 + x * 3
      raw[o] = R; raw[o + 1] = G; raw[o + 2] = B
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))])
}
const res = 'android/app/src/main/res'
for (const dir of readdirSync(res).filter(d => d.startsWith('drawable'))) {
  const f = `${res}/${dir}/splash.png`
  if (!existsSync(f)) continue
  const b = readFileSync(f), w = b.readUInt32BE(16), h = b.readUInt32BE(20)
  writeFileSync(f, splash(w, h)); console.log(f, w, h)
}
