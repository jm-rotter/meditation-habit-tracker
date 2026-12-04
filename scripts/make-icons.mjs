// Generates simple PNG app icons (calm gradient + circle) with no dependencies.
import { deflateSync } from 'node:zlib'
import { writeFileSync, mkdirSync } from 'node:fs'

function crc32(buf) {
  let c, crc = ~0
  for (let i = 0; i < buf.length; i++) {
    c = (crc ^ buf[i]) & 0xff
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    crc = (crc >>> 8) ^ c
  }
  return ~crc >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}
function png(size, circleRatio, transparent = false) {
  const raw = Buffer.alloc((size * 4 + 1) * size)
  const cx = size / 2, r = size * circleRatio
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    for (let x = 0; x < size; x++) {
      const t = y / size
      let R = 30 + 20 * t, G = 41 + 50 * t, B = 90 + 60 * t // background gradient
      const d = Math.hypot(x - cx, y - cx)
      if (d < r) { const a = Math.max(0, Math.min(1, (r - d) / 2)); R += (180 - R) * a; G += (225 - G) * a; B += (210 - B) * a }
      const o = y * (size * 4 + 1) + 1 + x * 4
      const alpha = transparent ? Math.max(0, Math.min(1, (r - d) / 2)) * 255 : 255
      if (transparent) { R = 180; G = 225; B = 210 }
      raw[o] = R; raw[o + 1] = G; raw[o + 2] = B; raw[o + 3] = alpha
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}
mkdirSync('public', { recursive: true })
writeFileSync('public/icon-192.png', png(192, 0.3))
writeFileSync('public/icon-512.png', png(512, 0.3))
writeFileSync('public/icon-maskable-512.png', png(512, 0.22)) // extra padding for maskable safe zone

// Android launcher icons: adaptive foreground (transparent, inside the 66% safe zone) + legacy square/round fallbacks
const dpis = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 }
for (const [dpi, px] of Object.entries(dpis)) {
  const dir = `android/app/src/main/res/mipmap-${dpi}`
  mkdirSync(dir, { recursive: true })
  writeFileSync(`${dir}/ic_launcher_foreground.png`, png(px * 2.25, 0.2, true))
  writeFileSync(`${dir}/ic_launcher.png`, png(px, 0.3))
  writeFileSync(`${dir}/ic_launcher_round.png`, png(px, 0.3))
}
