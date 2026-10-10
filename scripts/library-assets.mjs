// node scripts/library-assets.mjs — converts the approved house photos for the web.
import sharp from 'sharp'
import { mkdirSync } from 'node:fs'

const SRC = 'docs/superpowers/specs/assets/library-prototype/'
const OUT = 'public/library/'
mkdirSync(OUT, { recursive: true })
const jobs = [['hallA.jpg', 'hall-surya'], ['hallB.jpg', 'hall-sandhya'], ['longshelf.jpg', 'wall']]
for (const [src, name] of jobs) for (const w of [2752, 1600]) {
  const img = sharp(SRC + src).resize({ width: w })
  // full-size photos are detail-rich (carving, frescoes); a lower quality still looks clean at 2752px
  await img.clone().avif({ quality: w > 2000 ? 44 : 52, effort: 6 }).toFile(`${OUT}${name}-${w}.avif`)
  await img.clone().webp({ quality: 74 }).toFile(`${OUT}${name}-${w}.webp`)
  console.log('wrote', name, w)
}
