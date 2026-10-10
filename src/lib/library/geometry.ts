// Photo-pixel geometry for the Haveli Library. Values were measured on the source photos and are
// copied verbatim from docs/superpowers/specs/assets/library-prototype/index.html — never re-measure by eye.
// Pure: no imports, so scripts/test-library.mts can run it directly with node.

export type Rect = { x: number; y: number; w: number; h: number }
export type Wing = {
  name: string; sub: string; img: string; W: number; H: number
  crop: { w: number; h: number }            // crop hides the generator's watermark (bottom-right)
  vp: { x: number; y: number }              // vanishing point
  glows: { x: number; y: number; d: number }[]
  rays?: Rect; door: Rect; niches: Rect[]
}

export const WINGS: Wing[] = [
  {
    name: 'Surya Mahal', sub: 'The east wing · morning light', img: '/library/hall-surya', W: 2752, H: 1536,
    crop: { w: 2620, h: 1470 }, vp: { x: 1369, y: 760 },
    glows: [{ x: 1376, y: 344, d: 340 }, { x: 1373, y: 578, d: 160 }, { x: 1369, y: 654, d: 96 }],
    rays: { x: 330, y: 420, w: 560, h: 820 },
    door: { x: 1295, y: 696, w: 135, h: 222 },
    niches: [{ x: 2174, y: 330, w: 365, h: 1160 }, { x: 1912, y: 484, w: 190, h: 800 }, { x: 1784, y: 544, w: 122, h: 668 }, { x: 1700, y: 597, w: 76, h: 524 }],
  },
  {
    name: 'Sandhya Mahal', sub: 'The west wing · dusk', img: '/library/hall-sandhya', W: 2752, H: 1536,
    crop: { w: 2620, h: 1470 }, vp: { x: 1775, y: 760 },
    glows: [{ x: 1582, y: 262, d: 340 }, { x: 1703, y: 509, d: 160 }, { x: 1750, y: 601, d: 96 }],
    door: { x: 1700, y: 680, w: 130, h: 215 },
    niches: [{ x: 468, y: 330, w: 406, h: 1046 }, { x: 1135, y: 530, w: 131, h: 560 }, { x: 1404, y: 598, w: 66, h: 372 }, { x: 1502, y: 634, w: 42, h: 300 }],
  },
]

// The five-bay carved teak wall (wall.jpg, 2752×1536).
export const WALL_W = 2752
export const BAYS = [{ x: 344, w: 348 }, { x: 773, w: 353 }, { x: 1204, w: 354 }, { x: 1637, w: 351 }, { x: 2071, w: 348 }]
// bottom = top of the shelf board books stand on. The arch compartment is kept low so tall
// books never poke into the carved spandrels.
export const COMPS = [{ bottom: 764, h: 122, inset: 16 }, { bottom: 922, h: 142, inset: 6 }, { bottom: 1076, h: 138, inset: 6 }, { bottom: 1229, h: 130, inset: 6 }]
export const LANTERNS = [424, 901, 1376, 1853, 2339]
export const CENTRE_X = BAYS[2].x + BAYS[2].w / 2

export const wingOf = (slot: number): 0 | 1 => (slot < 4 ? 0 : 1)
export const nicheIndex = (slot: number) => slot % 4

// Cover-fit the photo, zoom by z around (fx,fy), and clamp so the crop edge never shows.
export function cameraTransform(view: { w: number; h: number }, wing: Wing, fx: number, fy: number, z: number) {
  const s = Math.max(view.w / wing.crop.w, view.h / wing.crop.h) * 1.04 * z
  let ox = view.w / 2 - fx * s, oy = view.h / 2 - fy * s
  ox = Math.min(0, Math.max(view.w - wing.crop.w * s, ox))
  oy = Math.min(0, Math.max(view.h - wing.crop.h * s, oy))
  return { ox, oy, s }
}

export const nicheCentre = (n: Rect) => ({ x: n.x + n.w / 2, y: n.y + n.h * 0.46 })
export const doorCentre = (w: Wing) => ({ x: w.door.x + w.door.w / 2, y: w.door.y + w.door.h / 2 })

// "Walking": drift toward the niche; farther (narrower) niches get a deeper push-in.
export function walkTarget(wing: Wing, slot: number) {
  const n = wing.niches[nicheIndex(slot)], c = nicheCentre(n)
  const depth = 1 - Math.min(1, n.w / 380), k = 0.3 + depth * 0.3
  return { fx: wing.W / 2 + (c.x - wing.W / 2) * k, fy: wing.H / 2 + (c.y - wing.H / 2) * k * 0.5, z: 1.06 + depth * 0.42 }
}

// One compartment (bay × shelf level) in wall photo pixels.
export function compBox(bay: number, comp: number) {
  const B = BAYS[bay], C = COMPS[comp]
  return { x: B.x + C.inset, w: B.w - C.inset * 2, bottom: C.bottom, h: C.h }
}

// Keep a centred hover label fully on-screen (labels are ~380px wide, narrower on phones).
export function clampLabelX(x: number, viewW: number) {
  const m = Math.min(190, viewW / 2)
  return Math.min(viewW - m, Math.max(m, x))
}
