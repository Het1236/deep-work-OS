// Run: node scripts/test-library.mts   (Node 22.18+ strips TS types)
import { WINGS, cameraTransform, walkTarget, compBox, clampLabelX, wingOf, nicheIndex, doorCentre } from '../src/lib/library/geometry.ts'
import { bookWidth, planBays, spineFallback } from '../src/lib/library/shelf.ts'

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

console.log('shelf')
const mk = (i: number, extra: Record<string, unknown> = {}) => ({ id: 'b' + i, title: 'Book ' + i, authors: ['A' + i], primary_category_id: 'c', status: 'read',
  cover_url: null, page_count: 300, published_year: 2020, description: null, spine: { c1: '#111', c2: '#000' }, current_page: 0,
  started_on: null, finished_on: '2026-01-0' + ((i % 9) + 1), rating: null, google_volume_id: 'v' + i, ...extra }) as any
const cur = (i: number, extra: Record<string, unknown> = {}) => ({ id: 'k' + i, category_slot: 1, rank: i, title: 'Best ' + i, author: 'Z' + i,
  google_volume_id: 'g' + i, cover_url: null, page_count: 250, published_year: 2010, blurb: 'x', spine: { c1: '#222', c2: '#000' }, ...extra }) as any
eq('book width real proportions', [bookWidth(300), bookWidth(50), bookWidth(2000), bookWidth(null)], [30, 22, 40, 30])
const p1 = planBays([], [cur(1), cur(2), cur(3), cur(4), cur(5)])
eq('no own books → centre bay shows 3 best-sellers', p1.bays[2].flat().map(s => s.book.id), ['k1', 'k2', 'k3'])
eq('…and the rest go to the side bays', [p1.bays[1].flat().length + p1.bays[3].flat().length, p1.hidden], [2, 0])
const p2 = planBays([mk(1, { status: 'want' }), mk(2, { status: 'reading' }), mk(3)], [cur(1)])
eq('reading first, then read, then want', p2.bays[2].flat().map(s => s.book.id), ['b2', 'b3', 'b1'])
const p3 = planBays([mk(7, { google_volume_id: 'g1' })], [cur(1), cur(2)])
eq('owned best-seller appears once', [p3.bays.flat(2).filter(s => s.book.id === 'k1').length, p3.bays.flat(2).length], [0, 2])
const p3b = planBays([mk(8, { title: 'Best 2', authors: ['Z2'], google_volume_id: null })], [cur(2)])
eq('owned best-seller matched by title+author when ids differ', p3b.bays.flat(2).map(s => s.book.id), ['b8'])
const many = Array.from({ length: 60 }, (_, i) => mk(i))
const p4 = planBays(many, [cur(1)])
eq('overflow fills side bays, nothing dropped', p4.bays.flat(2).filter(s => s.kind === 'mine').length + p4.hidden, 60)
eq('overflow never pushes curated ahead of mine', p4.bays[1].flat()[0]?.kind, 'mine')
const p3c = planBays([mk(9, { google_volume_id: null, ol_work_key: 'OL1W' })], [cur(3, { google_volume_id: null, ol_work_key: 'OL1W' })])
eq('owned best-seller matched by Open Library work key', p3c.bays.flat(2).map(s => s.book.id), ['b9'])
eq('abandoned books are not shelved', planBays([mk(1, { status: 'abandoned' })], []).bays.flat(2).length, 0)
eq('spine fallback is deterministic', spineFallback('Mindset'), spineFallback('Mindset'))

if (failed) { console.log(`\n${failed} failed`); process.exit(1) } else console.log('\nall passed')
