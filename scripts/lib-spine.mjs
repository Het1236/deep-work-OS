// Spine colours from a book cover. The cover's *most common* colour is usually its background
// (often near-black), so instead average the most vivid, mid-brightness pixels — the colour
// people recognise the book by — then derive a lit face (c1) and a shadowed edge (c2).
import sharp from 'sharp'

const hex = (r, g, b) => '#' + [r, g, b].map(n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')).join('')

export async function spineFromCover(url) {
  const buf = Buffer.from(await (await fetch(url)).arrayBuffer())
  const { data } = await sharp(buf).resize(40, 60, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const px = []
  for (let i = 0; i < data.length; i += 3) {
    const r = data[i], g = data[i + 1], b = data[i + 2]
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 510
    const sat = max === min ? 0 : (max - min) / (255 - Math.abs(max + min - 255))
    px.push({ r, g, b, score: sat * (1 - Math.abs(l - 0.42) * 1.6) })
  }
  px.sort((a, b) => b.score - a.score)
  const top = px.slice(0, Math.max(20, Math.floor(px.length * 0.15)))
  // A mostly grey/white cover has no vivid pixels: fall back to a calm warm grey.
  const vivid = top[0].score > 0.12
  const avg = k => top.reduce((s, p) => s + p[k], 0) / top.length
  let [r, g, b] = vivid ? [avg('r'), avg('g'), avg('b')] : [120, 110, 98]
  // keep spines in a rich, readable range: not too pale, not black
  const l = (Math.max(r, g, b) + Math.min(r, g, b)) / 510
  const k = l > 0.55 ? 0.55 / l : l < 0.22 ? 0.22 / Math.max(l, 0.01) : 1
  r *= k; g *= k; b *= k
  // bright spines (gold, yellow) need dark lettering to stay readable
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return { c1: hex(r, g, b), c2: hex(r * 0.42, g * 0.42, b * 0.42), ink: lum > 140 ? '#1f1608' : '#f3e2bf' }
}
