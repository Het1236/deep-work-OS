// Which book stands in which compartment of the five-bay wall.
// Pure (type-only imports + geometry.ts), so scripts/test-library.mts can run it with node.
import type { LibBook, CuratedBook, Spine } from './types'
import { compBox } from './geometry.ts'

export type ShelfBook = { kind: 'mine'; book: LibBook } | { kind: 'curated'; book: CuratedBook }

// Real spine proportions on the wall photo (~0.26 cm per photo pixel): 300 pages ≈ 30px thick.
export const bookWidth = (pages: number | null) => Math.max(22, Math.min(40, Math.round(16 + (pages ?? 300) / 22)))

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const STATUS_ORDER: Record<string, number> = { reading: 0, read: 1, want: 2 }

// Fill a bay's compartments top-down, moving to the next one at ~75% full —
// roughly how a person shelves books, so a few books stand together.
export function packBay(items: ShelfBook[], bay: number, cap = 0.75): { comps: ShelfBook[][]; overflow: ShelfBook[] } {
  const comps: ShelfBook[][] = [[], [], [], []]
  const overflow: ShelfBook[] = []
  let c = 0, used = 0
  for (const it of items) {
    const w = bookWidth(it.book.page_count) + 2
    while (c < 4 && used + w > compBox(bay, c).w * cap) { c++; used = 0 }
    if (c >= 4) { overflow.push(it); continue }
    comps[c].push(it); used += w
  }
  return { comps, overflow }
}

// Bays: [house] [best-sellers] [YOURS] [best-sellers] [house].
// Your overflow spills into the side bays ahead of best-sellers, then into the end bays.
// Whatever still doesn't fit is reported in `hidden` — never silently dropped.
export function planBays(mine: LibBook[], curated: CuratedBook[]) {
  const own = mine.filter(b => b.status !== 'abandoned').sort((a, b) =>
    (STATUS_ORDER[a.status] - STATUS_ORDER[b.status]) || (b.finished_on ?? '').localeCompare(a.finished_on ?? ''))
  // Dedupe owned best-sellers by Google id, Open Library work, or normalised title + first author.
  const ownIds = new Set(own.flatMap(b => [b.google_volume_id, b.ol_work_key]).filter(Boolean))
  const ownKeys = new Set(own.map(b => norm(b.title) + '|' + norm(b.authors[0] ?? '')))
  const owned = (c: CuratedBook) => (!!c.google_volume_id && ownIds.has(c.google_volume_id)) ||
    (!!c.ol_work_key && ownIds.has(c.ol_work_key)) || ownKeys.has(norm(c.title) + '|' + norm(c.author))
  const cur = curated
    .filter(c => !owned(c))
    .sort((a, b) => a.rank - b.rank)

  const empty = (): ShelfBook[][] => [[], [], [], []]
  const bays: ShelfBook[][][] = [empty(), empty(), empty(), empty(), empty()]
  let queueMine: ShelfBook[] = own.map(book => ({ kind: 'mine', book }))
  let queueCur: ShelfBook[] = cur.map(book => ({ kind: 'curated', book }))
  // No books of yours in this genre yet: the lit centre bay shows the top best-sellers instead.
  if (!queueMine.length) { queueMine = queueCur.slice(0, 3); queueCur = queueCur.slice(3) }

  const fill = (bay: number, items: ShelfBook[]) => { const r = packBay(items, bay); bays[bay] = r.comps; return r.overflow }
  const spill = fill(2, queueMine)
  const half = Math.ceil(queueCur.length / 2), spillHalf = Math.ceil(spill.length / 2)
  const left1 = fill(1, [...spill.slice(0, spillHalf), ...queueCur.slice(0, half)])
  const left3 = fill(3, [...spill.slice(spillHalf), ...queueCur.slice(half)])
  // End bays take only your books; otherwise they keep the house's decor.
  const mineLeft = [...left1, ...left3].filter(s => s.kind === 'mine')
  const mHalf = Math.ceil(mineLeft.length / 2)
  const rest = [...fill(0, mineLeft.slice(0, mHalf)), ...fill(4, mineLeft.slice(mHalf))]
  return { bays, hidden: rest.length }
}

const LEATHER: [string, string][] = [['#6b2a1a', '#2e0f08'], ['#1f3a5f', '#0b1a2e'], ['#3a2f1e', '#14100a'], ['#5c0f1c', '#22050a'],
  ['#1d3a2a', '#0a1a11'], ['#7a5210', '#2e1e05'], ['#2d2d2d', '#0f0f0f'], ['#4a2a6a', '#1a0e26']]
// Deterministic leather colours for books without a cover to sample.
export function spineFallback(title: string): Spine {
  let h = 0
  for (const ch of title) h = (h * 31 + ch.charCodeAt(0)) | 0
  const [c1, c2] = LEATHER[Math.abs(h) % LEATHER.length]
  return { c1, c2, ink: '#f3e2bf' }
}
