// Run: node scripts/test-library.mts   (Node 22.18+ strips TS types)
import { WINGS, cameraTransform, walkTarget, compBox, clampLabelX, wingOf, nicheIndex, doorCentre } from '../src/lib/library/geometry.ts'

let failed = 0
const eq = (name: string, a: unknown, e: unknown) => { const A = JSON.stringify(a), E = JSON.stringify(e)
  if (A === E) console.log('  ok  ' + name); else { failed++; console.log(`FAIL  ${name}\n      expected ${E}\n      actual   ${A}`) } }
const r = (n: number) => Math.round(n)

console.log('geometry')
eq('slot→wing', [0, 3, 4, 7].map(wingOf), [0, 0, 1, 1])
eq('slot→niche', [0, 3, 4, 7].map(nicheIndex), [0, 3, 0, 3])
const v = { w: 1440, h: 860 }
const t1 = cameraTransform(v, WINGS[0], WINGS[0].W / 2, WINGS[0].H / 2, 1)
eq('cover scale', +t1.s.toFixed(4), +(Math.max(1440 / 2620, 860 / 1470) * 1.04).toFixed(4))
eq('never shows past the crop (left/top ≤ 0)', [t1.ox <= 0, t1.oy <= 0], [true, true])
eq('never shows past the crop (right/bottom)', [r(t1.ox + 2620 * t1.s) >= 1440, r(t1.oy + 1470 * t1.s) >= 860], [true, true])
const far = cameraTransform(v, WINGS[0], 2600, 1500, 3)
eq('clamped at bottom-right edge', [r(far.ox), r(far.oy)], [r(1440 - 2620 * far.s), r(860 - 1470 * far.s)])
const phone = cameraTransform({ w: 390, h: 844 }, WINGS[1], 0, 0, 1)
eq('phone clamp top-left', [phone.ox, phone.oy], [0, 0])
eq('far niche walks deeper', walkTarget(WINGS[0], 3).z > walkTarget(WINGS[0], 0).z, true)
eq('door centre A', doorCentre(WINGS[0]), { x: 1362.5, y: 807 })
eq('compartment 2,0', compBox(2, 0), { x: 1220, w: 322, bottom: 764, h: 122 })
eq('label clamp desktop', [clampLabelX(10, 1440), clampLabelX(1430, 1440), clampLabelX(700, 1440)], [190, 1250, 700])
eq('label clamp phone', [clampLabelX(10, 280), clampLabelX(270, 280)], [140, 140])

if (failed) { console.log(`\n${failed} failed`); process.exit(1) } else console.log('\nall passed')
