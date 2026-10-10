# Haveli Library — Plan A: Foundation + the House

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship `/library` as a full-screen photographic haveli showing Het's real books from Supabase, with door travel, the five-bay bookcase, the click-to-open book card, and a persisted finish-and-rate flow.

**Architecture:**
- **Data:** Supabase tables. Curated best-sellers are verified against Google Books by a script. Het's 10 books are seeded through the same lookup.
- **Rendering:** the approved prototype's imperative DOM engine is ported to TypeScript (`engine/`). A thin React page mounts it into a full-screen route group, so camera moves and animations never trigger React re-renders.
- **Pure logic** (geometry, packing, camera, labels, spine fallback) lives in `src/lib/library/` with no imports, and is tested with Node fixtures.

**Tech Stack:** Next.js 16 App Router, React 19, Supabase, plain CSS (ported from the prototype), `sharp` (dev-only scripts), Google Books API.

**Spec:** `docs/superpowers/specs/2026-10-10-haveli-library-design.md`
**Visual/motion source of truth:** `docs/superpowers/specs/assets/library-prototype/index.html`

**Later plans:** B = add-book flow (search, classify, spine palette API, arrival animation); C = reading sessions, the Telegram `reading` module, suggestions and insights.

## Global Constraints

- Exactly 8 genres with slots 0–7, mapped Surya Mahal slots 0–3 and Sandhya Mahal slots 4–7, as in the spec's table.
- Photo-pixel geometry is copied verbatim from the prototype (`WINGS`, `door`, `BAYS`, `COMPS`, `LANTERNS`). Never re-measure by eye.
- Book card: opens on **click** only; closes on a click outside, Esc, or ✕ on phones. Hover only lifts the spine.
- Covers come only from Google Books / Open Library lookup results, **never from guessed ISBNs**.
- Performance rules from the spec:
  - no full-screen `backdrop-filter` mounted while hidden
  - pause dust, float and petals when hidden
  - `visibility:hidden` on a fully covered layer
  - overlays open via `setTimeout`, not `requestAnimationFrame`
- `prefers-reduced-motion`: cross-fades only, no dust, no petals, no spin.
- IST dates: `toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'})`.
- Groq model `openai/gpt-oss-120b` (not used in Plan A).
- Migrations through Supabase MCP `apply_migration`, then `get_advisors security`.
- Verify with `node scripts/test-library.mts`, `npx tsc --noEmit` and `npm run build` (with `$env:NODE_OPTIONS="--max-old-space-size=6144"` and the dev server stopped).
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Pushing to `main` deploys, so push only with Het's go-ahead.

## Review Focus

1. **A genre with zero of your books** (e.g. Athlete Memoirs). The centre bay must fall back to best-sellers, not render an empty bright bay. *Test: `planBays` fixture in Task 3.*
2. **More of your books than the centre bay holds** (>~40). Overflow must continue into the side bays' empty compartments, never be dropped silently. *Test: `planBays` overflow fixture in Task 3.*
3. **A curated best-seller you already own** must appear once (in your bay), not twice. *Test: `planBays` dedupe fixture in Task 3.*
4. **Window resize or phone rotation mid-shelf.** Camera and bookcase re-layout without misaligning hotspots. *Test: `cameraTransform` clamp fixtures plus a browser check in Task 8.*
5. **Finishing a book while offline or on a failed write.** The UI must roll back the seal and stars and show an error, not pretend it saved. *Test: browser check with a forced failure in Task 9.*

## File Map

| File | Responsibility |
|---|---|
| `src/lib/library/geometry.ts` (new, pure) | Photo constants (wings, doors, niches, bays, compartments, lanterns), `cameraTransform`, `walkTarget`, `nicheCentre`, `clampLabelX` |
| `src/lib/library/shelf.ts` (new, pure) | `bookWidth`, `planBays`, `packBay`, `spineFallback` |
| `src/lib/library/types.ts` (new) | `LibCategory`, `LibBook`, `CuratedBook`, `LibraryData` |
| `src/lib/library/data.ts` (new, client) | `getLibrary`, `finishBook`, `rateBook` |
| `scripts/test-library.mts` (new) | Node fixtures for geometry and shelf |
| `scripts/library-assets.mjs` (new) | Photos → WebP/AVIF in `public/library/` |
| `scripts/library-lookup.mjs` (new) | Google Books lookup and verification, plus spine colours via sharp. Emits seed SQL |
| `scripts/library-curated.source.json` (new) | Researched best-seller candidates (input to the lookup) |
| `src/app/(immersive)/layout.tsx` (new) | Auth check plus `UserProvider` without the sidebar |
| `src/app/(immersive)/library/page.tsx` (new) | Loads data and mounts the engine |
| `src/app/(immersive)/library/library.css` (new) | Styles ported from the prototype |
| `src/app/(immersive)/library/engine/*.ts` (new) | `hall.ts`, `bookcase.ts`, `card.ts`, `petals.ts`, `dust.ts`, `index.ts` |
| `src/components/layout/Sidebar.tsx`, `src/components/CommandPalette.tsx` (modify) | Library entry |
| `public/library/*` (new) | Converted photos |

---

### Task 1: Schema

**Files:** Supabase migration `library_schema`; `src/lib/library/types.ts`.

**Interfaces — Produces:** the tables from the spec, plus the TS types below.

- [ ] **Step 1: Apply the migration** (`apply_migration`, name `library_schema`)

```sql
create table public.lib_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  slot smallint not null check (slot between 0 and 7),
  name text not null, emoji text not null, object_kind text not null,
  keywords text[] not null default '{}',
  created_at timestamptz not null default now(),
  unique (user_id, slot)
);
create table public.authors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null, name_key text not null,
  created_at timestamptz not null default now(),
  unique (user_id, name_key)
);
create table public.books (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null, subtitle text,
  primary_category_id uuid not null references public.lib_categories(id) on delete restrict,
  status text not null check (status in ('want','reading','read','abandoned')),
  isbn13 text, google_volume_id text, ol_work_key text, cover_url text,
  page_count int, published_year int, description text, subjects text[] not null default '{}',
  spine jsonb not null default '{}'::jsonb,
  current_page int not null default 0, started_on date, finished_on date,
  rating smallint check (rating between 1 and 5), notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index books_user_volume_uniq on public.books(user_id, google_volume_id) where google_volume_id is not null;
create index books_user_cat_idx on public.books(user_id, primary_category_id);
create table public.book_authors (
  book_id uuid not null references public.books(id) on delete cascade,
  author_id uuid not null references public.authors(id) on delete cascade,
  position smallint not null default 0,
  primary key (book_id, author_id)
);
create index book_authors_author_idx on public.book_authors(author_id);
create table public.book_categories (
  book_id uuid not null references public.books(id) on delete cascade,
  category_id uuid not null references public.lib_categories(id) on delete cascade,
  primary key (book_id, category_id)
);
create index book_categories_cat_idx on public.book_categories(category_id);
create table public.reading_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  read_on date not null,
  from_page int, to_page int,
  pages int generated always as (to_page - from_page) stored,
  minutes int, source text not null default 'app' check (source in ('app','telegram')),
  created_at timestamptz not null default now(),
  check (to_page is not null or minutes is not null)
);
create index reading_sessions_user_day_idx on public.reading_sessions(user_id, read_on);
create index reading_sessions_book_idx on public.reading_sessions(book_id);
create table public.curated_books (
  id uuid primary key default gen_random_uuid(),
  category_slot smallint not null check (category_slot between 0 and 7),
  rank smallint not null,
  title text not null, author text not null, isbn13 text, google_volume_id text not null,
  cover_url text, page_count int, published_year int, blurb text not null,
  spine jsonb not null default '{}'::jsonb,
  verified_at timestamptz not null default now(),
  unique (category_slot, google_volume_id)
);

alter table public.lib_categories enable row level security;
alter table public.authors enable row level security;
alter table public.books enable row level security;
alter table public.book_authors enable row level security;
alter table public.book_categories enable row level security;
alter table public.reading_sessions enable row level security;
alter table public.curated_books enable row level security;

create policy "lib_categories own" on public.lib_categories for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "authors own" on public.authors for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "books own" on public.books for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "reading_sessions own" on public.reading_sessions for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "book_authors via book" on public.book_authors for all
  using (exists (select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid())))
  with check (exists (select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid())));
create policy "book_categories via book" on public.book_categories for all
  using (exists (select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid())))
  with check (exists (select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid())));
create policy "curated readable" on public.curated_books for select to authenticated using (true);
```

- [ ] **Step 2:** Run `get_advisors security`. Expect no new warnings for these tables (the pre-existing group/auth/password ones are ignored).

- [ ] **Step 3: `src/lib/library/types.ts`**

```ts
export type Spine = { c1: string; c2: string; c3?: string; ink?: string }
export type BookStatus = 'want' | 'reading' | 'read' | 'abandoned'
export type LibCategory = { id: string; slot: number; name: string; emoji: string; object_kind: string; keywords: string[] }
export type LibBook = {
  id: string; title: string; authors: string[]; primary_category_id: string; status: BookStatus
  cover_url: string | null; page_count: number | null; published_year: number | null; description: string | null
  spine: Spine; current_page: number; started_on: string | null; finished_on: string | null; rating: number | null
  google_volume_id: string | null
}
export type CuratedBook = {
  id: string; category_slot: number; rank: number; title: string; author: string; google_volume_id: string
  cover_url: string | null; page_count: number | null; published_year: number | null; blurb: string; spine: Spine
}
export type LibraryData = { categories: LibCategory[]; books: LibBook[]; curated: CuratedBook[] }
```

- [ ] **Step 4:** `npx tsc --noEmit` → clean. Commit `Library: schema and types`.

---

### Task 2: Pure geometry (+ fixture harness)

**Files:** Create `src/lib/library/geometry.ts` and `scripts/test-library.mts`.

**Interfaces — Produces:**
```ts
type Rect = { x: number; y: number; w: number; h: number }
type Wing = { name: string; sub: string; img: string; W: number; H: number; crop: { w: number; h: number }
  vp: { x: number; y: number }; glows: { x: number; y: number; d: number }[]; rays?: Rect; door: Rect; niches: Rect[] }
WINGS: Wing[]; BAYS: { x: number; w: number }[]; COMPS: { bottom: number; h: number; inset: number }[]; LANTERNS: number[]
WALL_W = 2752; CENTRE_X: number
wingOf(slot: number): 0 | 1; nicheIndex(slot: number): number
cameraTransform(view: {w:number;h:number}, wing: Wing, fx: number, fy: number, z: number): { ox: number; oy: number; s: number }
nicheCentre(n: Rect): { x: number; y: number }
walkTarget(wing: Wing, slot: number): { fx: number; fy: number; z: number }
doorCentre(wing: Wing): { x: number; y: number }
compBox(bay: number, comp: number): { x: number; w: number; bottom: number; h: number }
clampLabelX(x: number, viewW: number): number
```

- [ ] **Step 1: Failing fixtures** `scripts/test-library.mts`

```ts
// Run: node scripts/test-library.mts
import { WINGS, cameraTransform, walkTarget, compBox, clampLabelX, wingOf, nicheIndex, doorCentre } from '../src/lib/library/geometry.ts'
let failed = 0
const eq = (name: string, a: unknown, e: unknown) => { const A = JSON.stringify(a), E = JSON.stringify(e)
  if (A === E) console.log('  ok  ' + name); else { failed++; console.log(`FAIL  ${name}\n      expected ${E}\n      actual   ${A}`) } }
const r = (n: number) => Math.round(n)

console.log('geometry')
eq('slot→wing', [0,3,4,7].map(wingOf), [0,0,1,1])
eq('slot→niche', [0,3,4,7].map(nicheIndex), [0,3,0,3])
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
```

- [ ] **Step 2:** `node scripts/test-library.mts` → FAIL (module not found).

- [ ] **Step 3: Implement `src/lib/library/geometry.ts`.** The constants are copied verbatim from the prototype; the functions are the prototype's `setCam` / `walkCam` / `compBox` / `clampX` maths made pure.

```ts
// Photo-pixel geometry for the Haveli Library. Values measured on the source photos —
// copied verbatim from docs/superpowers/specs/assets/library-prototype/index.html. Pure: no imports.
export type Rect = { x: number; y: number; w: number; h: number }
export type Wing = { name: string; sub: string; img: string; W: number; H: number; crop: { w: number; h: number }
  vp: { x: number; y: number }; glows: { x: number; y: number; d: number }[]; rays?: Rect; door: Rect; niches: Rect[] }

export const WINGS: Wing[] = [
  { name: 'Surya Mahal', sub: 'The east wing · morning light', img: '/library/hall-surya', W: 2752, H: 1536, crop: { w: 2620, h: 1470 }, vp: { x: 1369, y: 760 },
    glows: [{ x: 1376, y: 344, d: 340 }, { x: 1373, y: 578, d: 160 }, { x: 1369, y: 654, d: 96 }], rays: { x: 330, y: 420, w: 560, h: 820 },
    door: { x: 1295, y: 696, w: 135, h: 222 },
    niches: [{ x: 2174, y: 330, w: 365, h: 1160 }, { x: 1912, y: 484, w: 190, h: 800 }, { x: 1784, y: 544, w: 122, h: 668 }, { x: 1700, y: 597, w: 76, h: 524 }] },
  { name: 'Sandhya Mahal', sub: 'The west wing · dusk', img: '/library/hall-sandhya', W: 2752, H: 1536, crop: { w: 2620, h: 1470 }, vp: { x: 1775, y: 760 },
    glows: [{ x: 1582, y: 262, d: 340 }, { x: 1703, y: 509, d: 160 }, { x: 1750, y: 601, d: 96 }],
    door: { x: 1700, y: 680, w: 130, h: 215 },
    niches: [{ x: 468, y: 330, w: 406, h: 1046 }, { x: 1135, y: 530, w: 131, h: 560 }, { x: 1404, y: 598, w: 66, h: 372 }, { x: 1502, y: 634, w: 42, h: 300 }] },
]
export const WALL_W = 2752
export const BAYS = [{ x: 344, w: 348 }, { x: 773, w: 353 }, { x: 1204, w: 354 }, { x: 1637, w: 351 }, { x: 2071, w: 348 }]
export const COMPS = [{ bottom: 764, h: 122, inset: 16 }, { bottom: 922, h: 142, inset: 6 }, { bottom: 1076, h: 138, inset: 6 }, { bottom: 1229, h: 130, inset: 6 }]
export const LANTERNS = [424, 901, 1376, 1853, 2339]
export const CENTRE_X = BAYS[2].x + BAYS[2].w / 2

export const wingOf = (slot: number): 0 | 1 => (slot < 4 ? 0 : 1)
export const nicheIndex = (slot: number) => slot % 4

export function cameraTransform(view: { w: number; h: number }, wing: Wing, fx: number, fy: number, z: number) {
  const s = Math.max(view.w / wing.crop.w, view.h / wing.crop.h) * 1.04 * z
  let ox = view.w / 2 - fx * s, oy = view.h / 2 - fy * s
  ox = Math.min(0, Math.max(view.w - wing.crop.w * s, ox))
  oy = Math.min(0, Math.max(view.h - wing.crop.h * s, oy))
  return { ox, oy, s }
}
export const nicheCentre = (n: Rect) => ({ x: n.x + n.w / 2, y: n.y + n.h * 0.46 })
export const doorCentre = (w: Wing) => ({ x: w.door.x + w.door.w / 2, y: w.door.y + w.door.h / 2 })
// Drift toward the niche; farther (narrower) niches get a deeper push-in.
export function walkTarget(wing: Wing, slot: number) {
  const n = wing.niches[nicheIndex(slot)], c = nicheCentre(n), depth = 1 - Math.min(1, n.w / 380), k = 0.3 + depth * 0.3
  return { fx: wing.W / 2 + (c.x - wing.W / 2) * k, fy: wing.H / 2 + (c.y - wing.H / 2) * k * 0.5, z: 1.06 + depth * 0.42 }
}
export function compBox(bay: number, comp: number) {
  const B = BAYS[bay], C = COMPS[comp]
  return { x: B.x + C.inset, w: B.w - C.inset * 2, bottom: C.bottom, h: C.h }
}
export function clampLabelX(x: number, viewW: number) {
  const m = Math.min(190, viewW / 2)
  return Math.min(viewW - m, Math.max(m, x))
}
```

- [ ] **Step 4:** `node scripts/test-library.mts` → `all passed`. Also add `"scripts"` is already in `tsconfig` `exclude` (done in the auto-logging work); confirm `npx tsc --noEmit` is clean.
- [ ] **Step 5:** Commit `Library: pure photo geometry with fixtures`.

---

### Task 3: Pure shelf planning

**Files:** Create `src/lib/library/shelf.ts`; extend `scripts/test-library.mts`.

**Interfaces:**
- Consumes: `compBox`, `COMPS`, and `LibBook` / `CuratedBook` (type-only imports).
- Produces:
```ts
type ShelfBook = { kind: 'mine'; book: LibBook } | { kind: 'curated'; book: CuratedBook }
bookWidth(pages: number | null): number
packBay(items: ShelfBook[], bay: number, cap?: number): { comps: ShelfBook[][]; overflow: ShelfBook[] }   // 4 compartments
planBays(mine: LibBook[], curated: CuratedBook[]): { bays: ShelfBook[][][]; hidden: number }
spineFallback(title: string): Spine
```

`planBays` rules:
- Bay order of fill: centre bay 2 gets your books (status ≠ abandoned; `reading` first, then `read` by `finished_on` desc, then `want`).
- If you own nothing in this genre, bay 2 gets the first 3 curated books.
- Curated books whose `google_volume_id` (or normalised title + author) matches one of yours are removed (dedupe).
- Remaining curated books are split between bays 1 and 3.
- Your overflow continues into bays 1 and 3 before curated books, then into bays 0 and 4.
- Anything still left over is counted in `hidden`, never dropped silently.

- [ ] **Step 1: Failing fixtures.** Append to `scripts/test-library.mts` (before the final `if (failed)`), and add `import { bookWidth, planBays, spineFallback } from '../src/lib/library/shelf.ts'` at the top:

```ts
console.log('shelf')
const mk = (i: number, extra: Partial<any> = {}) => ({ id: 'b' + i, title: 'Book ' + i, authors: ['A' + i], primary_category_id: 'c', status: 'read',
  cover_url: null, page_count: 300, published_year: 2020, description: null, spine: { c1: '#111', c2: '#000' }, current_page: 0,
  started_on: null, finished_on: '2026-01-0' + ((i % 9) + 1), rating: null, google_volume_id: 'v' + i, ...extra })
const cur = (i: number, extra: Partial<any> = {}) => ({ id: 'k' + i, category_slot: 1, rank: i, title: 'Best ' + i, author: 'Z' + i,
  google_volume_id: 'g' + i, cover_url: null, page_count: 250, published_year: 2010, blurb: 'x', spine: { c1: '#222', c2: '#000' }, ...extra })
eq('book width real proportions', [bookWidth(300), bookWidth(50), bookWidth(2000), bookWidth(null)], [30, 22, 40, 30])
const p1 = planBays([], [cur(1), cur(2), cur(3), cur(4), cur(5)])
eq('no own books → centre bay shows 3 best-sellers', p1.bays[2].flat().map(s => s.book.id), ['k1', 'k2', 'k3'])
eq('…and the rest go to the side bays', [p1.bays[1].flat().length + p1.bays[3].flat().length, p1.hidden], [2, 0])
const p2 = planBays([mk(1, { status: 'want' }), mk(2, { status: 'reading' }), mk(3)], [cur(1)])
eq('reading first, then read, then want', p2.bays[2].flat().map(s => s.book.id), ['b2', 'b3', 'b1'])
const p3 = planBays([mk(7, { google_volume_id: 'g1' })], [cur(1), cur(2)])
eq('owned best-seller appears once', [p3.bays.flat(2).filter(s => s.book.id === 'k1').length, p3.bays.flat(2).length], [0, 2])
const many = Array.from({ length: 60 }, (_, i) => mk(i))
const p4 = planBays(many, [cur(1)])
eq('overflow fills side bays, nothing dropped', p4.bays.flat(2).filter(s => s.kind === 'mine').length + p4.hidden, 60)
eq('overflow never pushes curated ahead of mine', p4.bays[1].flat()[0]?.kind, 'mine')
eq('spine fallback is deterministic', spineFallback('Mindset'), spineFallback('Mindset'))
```

- [ ] **Step 2:** Run → FAIL (module not found).

- [ ] **Step 3: Implement `src/lib/library/shelf.ts`**

```ts
// Which book stands in which compartment of the five-bay wall. Pure: type-only imports.
import type { LibBook, CuratedBook, Spine } from './types'
import { compBox } from './geometry'

export type ShelfBook = { kind: 'mine'; book: LibBook } | { kind: 'curated'; book: CuratedBook }

// Real spine proportions on longshelf.jpg (~0.26 cm per photo pixel): 300 pages ≈ 30px.
export const bookWidth = (pages: number | null) => Math.max(22, Math.min(40, Math.round(16 + (pages ?? 300) / 22)))

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const STATUS_ORDER: Record<string, number> = { reading: 0, read: 1, want: 2 }

// Fill compartments top-down; move to the next one at ~75% (≈ how a person shelves books).
export function packBay(items: ShelfBook[], bay: number, cap = 0.75): { comps: ShelfBook[][]; overflow: ShelfBook[] } {
  const comps: ShelfBook[][] = [[], [], [], []]
  let c = 0, used = 0
  const overflow: ShelfBook[] = []
  for (const it of items) {
    const w = bookWidth(it.book.page_count) + 2
    while (c < 4 && used + w > compBox(bay, c).w * cap) { c++; used = 0 }
    if (c >= 4) { overflow.push(it); continue }
    comps[c].push(it); used += w
  }
  return { comps, overflow }
}

export function planBays(mine: LibBook[], curated: CuratedBook[]) {
  const own = mine.filter(b => b.status !== 'abandoned').sort((a, b) =>
    (STATUS_ORDER[a.status] - STATUS_ORDER[b.status]) || (b.finished_on ?? '').localeCompare(a.finished_on ?? ''))
  const ownIds = new Set(own.map(b => b.google_volume_id).filter(Boolean))
  const ownKeys = new Set(own.map(b => norm(b.title) + '|' + norm(b.authors[0] ?? '')))
  const cur = curated.filter(c => !ownIds.has(c.google_volume_id) && !ownKeys.has(norm(c.title) + '|' + norm(c.author)))
    .sort((a, b) => a.rank - b.rank)

  const bays: ShelfBook[][][] = [[[], [], [], []], [[], [], [], []], [[], [], [], []], [[], [], [], []], [[], [], [], []]]
  let queueMine: ShelfBook[] = own.map(book => ({ kind: 'mine', book }))
  let queueCur: ShelfBook[] = cur.map(book => ({ kind: 'curated', book }))
  if (!queueMine.length) { queueMine = queueCur.slice(0, 3); queueCur = queueCur.slice(3) }

  const fill = (bay: number, items: ShelfBook[]) => { const r = packBay(items, bay); bays[bay] = r.comps; return r.overflow }
  let rest = fill(2, queueMine)
  // side bays: your overflow first, then best-sellers split evenly
  const half = Math.ceil(queueCur.length / 2)
  rest = fill(1, [...rest.slice(0, Math.ceil(rest.length / 2)), ...queueCur.slice(0, half)]).concat(rest.slice(Math.ceil(rest.length / 2)))
  rest = fill(3, [...rest, ...queueCur.slice(half)])
  // end bays only take your books (the house's decor stays otherwise)
  const mineLeft = rest.filter(s => s.kind === 'mine')
  rest = fill(0, mineLeft.slice(0, Math.ceil(mineLeft.length / 2))).concat(fill(4, mineLeft.slice(Math.ceil(mineLeft.length / 2))))
  return { bays, hidden: rest.length }
}

const LEATHER: [string, string][] = [['#6b2a1a', '#2e0f08'], ['#1f3a5f', '#0b1a2e'], ['#3a2f1e', '#14100a'], ['#5c0f1c', '#22050a'],
  ['#1d3a2a', '#0a1a11'], ['#7a5210', '#2e1e05'], ['#2d2d2d', '#0f0f0f'], ['#4a2a6a', '#1a0e26']]
export function spineFallback(title: string): Spine {
  let h = 0; for (const ch of title) h = (h * 31 + ch.charCodeAt(0)) | 0
  const [c1, c2] = LEATHER[Math.abs(h) % LEATHER.length]
  return { c1, c2, ink: '#f3e2bf' }
}
```

- [ ] **Step 4:** Run → `all passed`. If the "overflow never pushes curated ahead of mine" fixture fails, fix `planBays` (bay 1 must start with your overflow).
- [ ] **Step 5:** Commit `Library: shelf planning with fixtures`.

---

### Task 4: Photos → web assets

**Files:** Create `scripts/library-assets.mjs`; output `public/library/{hall-surya,hall-sandhya,wall}-{2752,1600}.{avif,webp}`.

- [ ] **Step 1: Script**

```js
// node scripts/library-assets.mjs — converts the approved photos for the web.
import sharp from 'sharp'
import { mkdirSync } from 'node:fs'
const SRC = 'docs/superpowers/specs/assets/library-prototype/'
const OUT = 'public/library/'
mkdirSync(OUT, { recursive: true })
const jobs = [['hallA.jpg', 'hall-surya'], ['hallB.jpg', 'hall-sandhya'], ['longshelf.jpg', 'wall']]
for (const [src, name] of jobs) for (const w of [2752, 1600]) {
  const img = sharp(SRC + src).resize({ width: w })
  await img.clone().avif({ quality: 52, effort: 6 }).toFile(`${OUT}${name}-${w}.avif`)
  await img.clone().webp({ quality: 74 }).toFile(`${OUT}${name}-${w}.webp`)
  console.log('wrote', name, w)
}
```

- [ ] **Step 2:** `node scripts/library-assets.mjs`, then list sizes. Expect each AVIF ≤ ~350 KB at 2752 px. Open one in the browser pane to confirm it's sharp and the colours are unchanged.
- [ ] **Step 3:** Commit `Library: web-optimised house photos`.

---

### Task 5: Curated best-sellers + Het's seed books (verified)

**Files:** Create `scripts/library-curated.source.json` and `scripts/library-lookup.mjs`; Supabase data inserts.

- [ ] **Step 1: Research (Sonnet subagent, per Het's model rule).** Dispatch an `Explore`-free `general-purpose` agent with `model: sonnet`. Prompt: *"For each of these 8 genres, list 20 well-established, widely-read books (long-running best-seller or canon status, English editions available in India). Taste context: spiritual and Hindu literature, hardcore self-help (Goggins, Kobe), endurance sport (Ironman, Hyrox, ultrarunning). Genres: [the 8 names]. Output JSON only: `{ "<slot>": [{"title","author","why"}] }` with `why` being one original sentence (≤22 words) on what the book is about — no quotes from the books. Do not invent books; skip a genre slot rather than guess."* Save the result as `scripts/library-curated.source.json`.

- [ ] **Step 2: Lookup and verify script** `scripts/library-lookup.mjs`

```js
// node scripts/library-lookup.mjs <curated|seed> — verifies books on Google Books and emits SQL.
// A book is kept only if Google Books returns a volume whose title and first author match.
import sharp from 'sharp'
import { readFileSync, writeFileSync } from 'node:fs'
const mode = process.argv[2]
const norm = s => (s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim()
const q = s => s.replace(/'/g, "''")
async function lookup(title, author) {
  const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(`intitle:${title} inauthor:${author}`)}&maxResults=5&printType=books&langRestrict=en`
  const res = await fetch(url); if (!res.ok) throw new Error('google ' + res.status)
  const items = (await res.json()).items || []
  return items.map(i => i.volumeInfo && { id: i.id, v: i.volumeInfo }).find(x => x && norm(x.v.title).startsWith(norm(title).slice(0, 12))
    && (x.v.authors || []).some(a => norm(a).includes(norm(author).split(' ').pop())))
}
async function spineOf(coverUrl) {
  if (!coverUrl) return null
  const buf = Buffer.from(await (await fetch(coverUrl)).arrayBuffer())
  const { dominant } = await sharp(buf).stats()
  const hex = (r, g, b) => '#' + [r, g, b].map(n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')).join('')
  const c1 = hex(dominant.r * 0.85, dominant.g * 0.85, dominant.b * 0.85), c2 = hex(dominant.r * 0.35, dominant.g * 0.35, dominant.b * 0.35)
  const lum = 0.2126 * dominant.r + 0.7152 * dominant.g + 0.0722 * dominant.b
  return { c1, c2, ink: lum > 150 ? '#1c140c' : '#f3e2bf' }
}
const cover = v => (v.imageLinks?.thumbnail || v.imageLinks?.smallThumbnail || '').replace('http://', 'https://').replace('&edge=curl', '') || null
const isbn = v => (v.industryIdentifiers || []).find(i => i.type === 'ISBN_13')?.identifier || null
const year = v => parseInt((v.publishedDate || '').slice(0, 4)) || null
const sleep = ms => new Promise(r => setTimeout(r, ms))

if (mode === 'curated') {
  const src = JSON.parse(readFileSync('scripts/library-curated.source.json', 'utf8'))
  const rows = [], dropped = []
  for (const [slot, list] of Object.entries(src)) { let rank = 0
    for (const b of list) { await sleep(250)
      const hit = await lookup(b.title, b.author).catch(() => null)
      if (!hit || !cover(hit.v)) { dropped.push(`${slot}: ${b.title} — ${b.author}`); continue }
      const sp = await spineOf(cover(hit.v)).catch(() => null)
      rows.push(`(${slot},${++rank},'${q(hit.v.title)}','${q(b.author)}',${isbn(hit.v) ? `'${isbn(hit.v)}'` : 'null'},'${hit.id}',` +
        `'${q(cover(hit.v))}',${hit.v.pageCount || 'null'},${year(hit.v) || 'null'},'${q(b.why)}','${JSON.stringify(sp || {})}'::jsonb)`) } }
  writeFileSync('scripts/library-curated.sql', `insert into curated_books (category_slot,rank,title,author,isbn13,google_volume_id,cover_url,page_count,published_year,blurb,spine) values\n${rows.join(',\n')}\non conflict (category_slot, google_volume_id) do nothing;\n`)
  console.log(`kept ${rows.length}, dropped ${dropped.length}\n` + dropped.join('\n'))
}
if (mode === 'seed') {
  const SEED = [
    ['The Hidden Hindu', 'Akshat Gupta', 6, 'read'], ['The Hidden Hindu 2', 'Akshat Gupta', 6, 'read'], ['The Hidden Hindu 3', 'Akshat Gupta', 6, 'read'],
    ['Deep Work', 'Cal Newport', 4, 'read'], ['Mindset', 'Carol Dweck', 1, 'reading'],
    ['The 48 Laws of Power', 'Robert Greene', 5, 'want'], ['The Art of Seduction', 'Robert Greene', 5, 'want'],
    ['Do Hard Things', 'Steve Magness', 1, 'want'], ['Endure', 'Alex Hutchinson', 2, 'want'], ['The Science of Running', 'Steve Magness', 2, 'want'],
  ]
  const out = []
  for (const [title, author, slot, status] of SEED) { await sleep(250)
    const hit = await lookup(title, author).catch(() => null)
    const v = hit?.v || {}; const sp = await spineOf(hit ? cover(v) : null).catch(() => null)
    out.push({ title: v.title || title, author, slot, status, google_volume_id: hit?.id || null, isbn13: hit ? isbn(v) : null,
      cover_url: hit ? cover(v) : null, page_count: v.pageCount || null, published_year: year(v), description: v.description?.slice(0, 1200) || null,
      subjects: v.categories || [], spine: sp })
    console.log(hit ? 'ok  ' : 'MISS', title) }
  writeFileSync('scripts/library-seed.json', JSON.stringify(out, null, 2))
}
```

- [ ] **Step 3:** Run `node scripts/library-lookup.mjs curated`. Read the dropped list; if a genre ends below 12 verified books, re-ask the subagent for replacements for that genre and rerun. Then run `node scripts/library-lookup.mjs seed`. For any `MISS` (likely Hidden Hindu 2/3), keep the row with null volume id and cover; it uses the fallback spine. Open 5 random `cover_url`s in the browser to confirm they're the right books.
- [ ] **Step 4: Insert.** Apply `scripts/library-curated.sql` through `execute_sql`. Then seed for user `24b299d4-9ef2-420d-b7ff-39a547e628b0`:
  1. Insert the 8 `lib_categories` (slots and names from the spec table; `object_kind`: diya, hourglass, medal, ball, plant, chess, lamp, plant; `keywords`: starter lists, e.g. slot 2 = `{running,marathon,ultramarathon,triathlon,ironman,endurance,training,exercise physiology}`).
  2. For each entry in `library-seed.json`: upsert the author (`name_key` = lowercased), insert the book (`primary_category_id` from the slot; `current_page` 198 for Mindset; `finished_on` null), then link `book_authors`. Also link secondary genre slot 0 for the three Hidden Hindu books.
  
  Verify: `select status, count(*) from books group by 1` → read 4, reading 1, want 5.
- [ ] **Step 5:** Commit the scripts plus `library-curated.source.json` (not the generated SQL/JSON, which are added to `.gitignore`) with `Library: verified curated lists and seed`.

---

### Task 6: Client data access

**Files:** Create `src/lib/library/data.ts`.

**Interfaces — Produces:**
```ts
getLibrary(userId: string): Promise<LibraryData>
finishBook(bookId: string, finishedOn: string): Promise<void>   // status read, finished_on, current_page = page_count
rateBook(bookId: string, rating: number): Promise<void>
```

- [ ] **Step 1: Implement**

```ts
import { createClient } from '@/lib/supabase/client'
import type { LibraryData, LibBook, LibCategory, CuratedBook } from './types'
import { spineFallback } from './shelf'

const supabase = createClient()

export async function getLibrary(userId: string): Promise<LibraryData> {
  const [cats, books, cur] = await Promise.all([
    supabase.from('lib_categories').select('id,slot,name,emoji,object_kind,keywords').eq('user_id', userId).order('slot'),
    supabase.from('books').select('*, book_authors(position, authors(name))').eq('user_id', userId),
    supabase.from('curated_books').select('*').order('category_slot').order('rank'),
  ])
  if (cats.error) throw cats.error; if (books.error) throw books.error; if (cur.error) throw cur.error
  const mapped: LibBook[] = (books.data || []).map((b: Record<string, any>) => ({
    id: b.id, title: b.title, primary_category_id: b.primary_category_id, status: b.status, cover_url: b.cover_url,
    page_count: b.page_count, published_year: b.published_year, description: b.description, current_page: b.current_page,
    started_on: b.started_on, finished_on: b.finished_on, rating: b.rating, google_volume_id: b.google_volume_id,
    authors: (b.book_authors || []).sort((x: any, y: any) => x.position - y.position).map((x: any) => x.authors?.name).filter(Boolean),
    spine: b.spine?.c1 ? b.spine : spineFallback(b.title),
  }))
  const curated = (cur.data || []).map((c: Record<string, any>) => ({ ...c, spine: c.spine?.c1 ? c.spine : spineFallback(c.title) })) as CuratedBook[]
  return { categories: (cats.data || []) as LibCategory[], books: mapped, curated }
}

export async function finishBook(bookId: string, finishedOn: string) {
  const { data: b, error: e1 } = await supabase.from('books').select('page_count').eq('id', bookId).single()
  if (e1) throw e1
  const { error } = await supabase.from('books').update({ status: 'read', finished_on: finishedOn, current_page: b?.page_count ?? 0, updated_at: new Date().toISOString() }).eq('id', bookId)
  if (error) throw error
}
export async function rateBook(bookId: string, rating: number) {
  const { error } = await supabase.from('books').update({ rating, updated_at: new Date().toISOString() }).eq('id', bookId)
  if (error) throw error
}
```

- [ ] **Step 2:** `npx tsc --noEmit` → clean. Commit `Library: client data access`.

---

### Task 7: Full-screen route + engine port

**Files:**
- Create `src/app/(immersive)/layout.tsx`
- Create `src/app/(immersive)/library/page.tsx`
- Create `src/app/(immersive)/library/library.css`
- Create `src/app/(immersive)/library/engine/{index,hall,bookcase,card,petals,dust}.ts`

**Interfaces:**
- Consumes: Tasks 2, 3 and 6.
- Produces: `mountLibrary(root: HTMLElement, data: LibraryData, hooks: { onFinish(b: LibBook, date: string): Promise<void>; onRate(b: LibBook, n: number): Promise<void>; onExit(): void }): () => void` (returns an unmount function).

- [ ] **Step 1: Immersive layout.** Same auth and onboarding guard as `(dashboard)/layout.tsx`, without the Sidebar or Topbar:

```tsx
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { UserProvider } from '@/components/UserContext'
import DashboardProviders from '@/components/DashboardProviders'

// Full-screen experiences (no sidebar/topbar) that still require a signed-in, onboarded user.
export default async function ImmersiveLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: profile } = await supabase.from('profiles').select('identity_statement').eq('id', user.id).single()
  if (!profile || !profile.identity_statement) redirect('/onboarding')
  return <UserProvider initialUser={user}><DashboardProviders>{children}</DashboardProviders></UserProvider>
}
```

- [ ] **Step 2: Page**

```tsx
'use client'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useUser } from '@/components/UserContext'
import { getLibrary, finishBook, rateBook } from '@/lib/library/data'
import { mountLibrary } from './engine'
import './library.css'

export default function LibraryPage() {
  const { userId } = useUser()
  const router = useRouter()
  const root = useRef<HTMLDivElement>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!userId || !root.current) return
    let unmount = () => {}, cancelled = false
    getLibrary(userId).then(data => {
      if (cancelled || !root.current) return
      unmount = mountLibrary(root.current, data, {
        onFinish: (b, d) => finishBook(b.id, d), onRate: (b, n) => rateBook(b.id, n), onExit: () => router.push('/'),
      })
    }).catch(e => setError(String(e?.message || e)))
    return () => { cancelled = true; unmount() }
  }, [userId, router])
  return <div className="hv-root" ref={root}>{error && <div className="hv-error">Couldn’t open the library: {error}</div>}</div>
}
```

- [ ] **Step 3: CSS port.** Copy the prototype's `<style>` block into `library.css` with these exact changes:
  1. Scope everything under `.hv-root`, replacing the `html,body` rules with `.hv-root{position:fixed;inset:0;overflow:hidden;background:#070504;…}`.
  2. Rename the generic ids and classes with an `hv-` prefix where they could clash with app CSS (`#tip`→`.hv-tip`, `.chip`→`.hv-chip`, `.btn`→`.hv-btn`, `.glass`→`.hv-glass`, `.card`→`.hv-card`, `.row`→`.hv-row`).
  3. Swap the `body.in-shelf` / `body.travelling` selectors for `.hv-root.in-shelf` / `.hv-root.travelling`.
  4. Add the reduced-motion block:
```css
@media (prefers-reduced-motion: reduce){
  .hv-root *{animation-duration:.001ms!important;animation-iteration-count:1!important}
  .hv-wing,.hv-nstage,.hv-shelf,#hv-doorlight{transition-duration:.35s!important;transition-timing-function:ease!important}
  .hv-dust,.hv-petals{display:none}
}
```
- [ ] **Step 4: Engine port.** Port the prototype `<script>` into the engine modules: hall + camera + doors + dock + tip → `hall.ts`; bookcase → `bookcase.ts`; focus card + finish → `card.ts`; `petals.ts`; `dust.ts`; wiring → `index.ts`. Port faithfully, with these required changes:
  - **Data:** build the 8 genres from `data.categories` (by `slot`). For each genre, books = `data.books` with that `primary_category_id`, and curated = `data.curated` with that `category_slot`. Replace the prototype's `CATS`, `bookEl` input and `packBay` / `fillRow` placement with `planBays()` from `src/lib/library/shelf.ts`: render each `bays[k][c]` into `compBox(k,c)`, using the house's old volumes and decor for empty space exactly as the prototype does. If `hidden > 0`, show a small "+N more" brass tag on the centre bay.
  - **Geometry:** import every constant and camera function from `src/lib/library/geometry.ts`. Delete the inline copies. `setCam` becomes `cameraTransform` plus applying the style.
  - **Images:** the photos use `<picture>` with AVIF, then WebP sources, at 1600 / 2752 `srcset` (`/library/hall-surya-1600.avif 1600w, …-2752.avif 2752w`, `sizes="100vw"`). The other wing's image and the wall get `loading="lazy"` and are preloaded after the first wing's image loads.
  - **Status and labels:** `want` → "On your list", `reading` → progress from `current_page/page_count` with an ETA of "—" (pace arrives in Plan C), `read` → "✓ Finished · {finished_on}" and stars if rated, curated → "★ Best-seller in this genre" (its "Want to read" button is disabled with the tooltip "Arrives with Add book").
  - **Covers:** the card's front uses `cover_url` (upgrade `zoom=1` to `zoom=2` for Google thumbnails), with the generated typographic cover underneath as the fallback.
  - **Finish:** run the prototype's animation, then `await hooks.onFinish(book, today)`. On rejection: remove the seal, restore the previous status HTML, and show an inline error "Couldn’t save — check your connection" for 4 s (Review Focus #5). Stars call `hooks.onRate` with the same rollback.
  - **Exit:** add a `‹ Life OS` glass button top-left (above the brand), calling `hooks.onExit`. Esc in the hall (with nothing open) does nothing, so nobody leaves by accident.
  - **Teardown:** the unmount function cancels the dust and petals rAF loops and all pending timeouts (track them in a `Set`), removes window listeners, and empties `root`.
  - **No Add book yet:** the "＋ Add book" button shows a toast "Coming in the next update" (Plan B replaces it).
  - **No Insights yet:** hide the Insights button until Plan C.
- [ ] **Step 5:** `npx tsc --noEmit` and `node scripts/test-library.mts` → clean. Commit `Library: full-screen haveli route`.

---

### Task 8: Navigation entries + browser verification

**Files:** Modify `src/components/layout/Sidebar.tsx` and `src/components/CommandPalette.tsx`.

- [ ] **Step 1:** Sidebar: add `{ icon: Library, label: 'Library', href: '/library' }` after Budget (`Library` from `lucide-react`). CommandPalette: add `{ label: 'Library', href: '/library', icon: Library, keywords: 'books reading haveli' }` after Budget.
- [ ] **Step 2: Browser check.** Stop the dev server, run `npm run build`, then preview_start and open `/library`. Check:
  - Hall A renders sharp. Hover each niche: the rim aligns with the photo bookcase. The door rim aligns.
  - Door travel A→B→A works. Dock walking and the ← → keys work.
  - Open Mental Toughness: Mindset is in the centre bay with a mint ribbon, Do Hard Things beside it, and best-sellers in the side bays from `curated_books`. No duplicates of owned books.
  - Open Athlete Memoirs (no books of yours): the centre bay shows 3 best-sellers (Review Focus #1).
  - Click a book → card. Moving the mouse doesn't change it. A click outside closes it. Esc closes it.
  - Resize the window while a shelf is open: the wall re-centres and the compartments stay aligned (Review Focus #4).
  - At phone width (`resize_window` mobile): compact chrome, ✕ on the card, labels on-screen.
  - Reduced motion (DevTools rendering emulation, or `javascript_tool` overriding `matchMedia`): no petals or dust.
  - `‹ Life OS` returns to the dashboard.
- [ ] **Step 3:** Commit `Library: navigation entries`.

---

### Task 9: Finish flow persistence check + ship

- [ ] **Step 1:** In the browser: open Mindset → Mark as finished. Check the animation runs, `books.status` = `read` and `finished_on` = today (via `execute_sql`), and a 5-star rating saves to `rating`.
- [ ] **Step 2: Failure path (Review Focus #5).** With `javascript_tool`, monkey-patch `window.fetch` to reject requests to `/rest/v1/books`, finish another book, and confirm the rollback and error message appear. Then restore the data with `update books set status='reading', finished_on=null, rating=null where title='Mindset'`. Het is still reading it, so the test must not leave it finished.
- [ ] **Step 3:** Run `npm run build`, then ask Het before pushing to `main`.
