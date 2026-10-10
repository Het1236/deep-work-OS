// The Haveli Library engine: an imperative port of the approved prototype
// (docs/superpowers/specs/assets/library-prototype/index.html), driven by real data.
// Imperative on purpose: camera moves and shelf animations never trigger React re-renders.
import type { LibraryData, LibBook, CuratedBook, LibCategory } from '@/lib/library/types'
import {
  WINGS, WALL_W, COMPS, LANTERNS, CENTRE_X, wingOf, nicheIndex, cameraTransform, nicheCentre,
  doorCentre, walkTarget, compBox, clampLabelX,
} from '@/lib/library/geometry'
import { planBays, bookWidth, type ShelfBook } from '@/lib/library/shelf'
import { OBJECTS, OLD_LEATHER } from './objects'
import { createDust, createPetals } from './effects'

export type LibraryHooks = {
  onFinish(book: LibBook, isoDate: string): Promise<void>
  onRate(book: LibBook, rating: number): Promise<void>
  onExit(): void
}

const DOOR_MS = 3200
const todayIST = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
const prettyDate = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
const esc = (s: string | null | undefined) => (s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
function rnd(seed: string) { let s = 0; for (const ch of seed) s = (s * 31 + ch.charCodeAt(0)) | 0; return () => ((s = (s * 1103515245 + 12345) | 0) >>> 0) / 4294967296 }
const picture = (base: string, eager: boolean) =>
  `<picture><source type="image/avif" srcset="${base}-1600.avif 1600w, ${base}-2752.avif 2752w" sizes="100vw">` +
  `<source type="image/webp" srcset="${base}-1600.webp 1600w, ${base}-2752.webp 2752w" sizes="100vw">` +
  `<img alt="" src="${base}-1600.webp" decoding="async" ${eager ? 'fetchpriority="high"' : 'fetchpriority="low"'}></picture>`

// Everything the shelf and the card need, whichever kind of book it is.
type View = {
  key: string; kind: 'mine' | 'curated'; title: string; author: string; pages: number | null; year: number | null
  blurb: string; cover: string | null; spine: { c1: string; c2: string; c3?: string; ink?: string }
  status: 'want' | 'reading' | 'read' | 'abandoned' | 'sug'; book?: LibBook
}
function viewOf(s: ShelfBook): View {
  if (s.kind === 'mine') {
    const b = s.book
    return { key: b.id, kind: 'mine', title: b.title, author: b.authors.join(', ') || 'Unknown author', pages: b.page_count,
      year: b.published_year, blurb: b.description ? b.description.slice(0, 420) : '', cover: b.cover_url, spine: b.spine, status: b.status, book: b }
  }
  const c: CuratedBook = s.book
  return { key: c.id, kind: 'curated', title: c.title, author: c.author, pages: c.page_count, year: c.published_year,
    blurb: c.blurb, cover: c.cover_url, spine: c.spine, status: 'sug' }
}

export function mountLibrary(root: HTMLElement, data: LibraryData, hooks: LibraryHooks): () => void {
  const cats: LibCategory[] = [0, 1, 2, 3, 4, 5, 6, 7].map(slot => {
    const c = data.categories.find(x => x.slot === slot)
    if (!c) throw new Error(`Library genre slot ${slot} is missing`)
    return c
  })
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches

  /* ───── lifecycle bookkeeping: every timer/listener is released on unmount ───── */
  const timers = new Set<ReturnType<typeof setTimeout>>()
  const later = (fn: () => void, ms = 0) => { const t = setTimeout(() => { timers.delete(t); fn() }, ms); timers.add(t); return t }
  const offs: (() => void)[] = []
  const on = <K extends keyof WindowEventMap>(type: K, fn: (e: WindowEventMap[K]) => void, opts?: AddEventListenerOptions) => {
    window.addEventListener(type, fn as EventListener, opts); offs.push(() => window.removeEventListener(type, fn as EventListener, opts))
  }

  /* ───── markup (same structure as the prototype; .card/.btn renamed to avoid global CSS) ───── */
  root.classList.add('hv-root')
  root.innerHTML = `
  <div id="par"></div><canvas id="dust"></canvas><div class="grade"></div><div class="vignette"></div>
  <div id="tip"></div><div id="doorlight"></div>
  <div id="wingcard"><div class="k" data-r="wcK"></div><h2 data-r="wcH"></h2></div>
  <button class="hv-exit glass" data-r="exit">‹ Life OS</button>
  <div class="chrome brand"><div class="kicker">Life OS · Library</div><h1>The <em>Haveli</em> Library</h1>
    <div class="stats" data-r="stats"></div><div class="wingname"><i></i><span data-r="wingName"></span></div></div>
  <div class="chrome actions"><button class="hv-btn primary" data-r="addBtn">＋ <span>Add book</span></button></div>
  <div class="chrome dock glass"><button class="arrow" data-r="prev" aria-label="Previous genre">‹</button>
    <div class="chips" data-r="chips"><div class="pill" data-r="pill"></div></div>
    <button class="arrow" data-r="next" aria-label="Next genre">›</button></div>
  <div class="chrome hint"><kbd>←</kbd><kbd>→</kbd> walk <kbd>↵</kbd> open</div>
  <section id="shelf"><button class="back glass" data-r="back">‹ Back to the hall</button>
    <div class="sh-head"><div class="kicker" data-r="shKick"></div><h2 data-r="shName"></h2><p data-r="shSub"></p></div>
    <div id="nwrap"><div id="nstage">${picture('/library/wall', false).replace('<img ', '<img class="wallimg" ')}
      <div class="grade2"></div><div data-r="lanterns"></div><div data-r="case"></div></div></div>
    <div class="panhint">← drag to walk along the bookcase →</div></section>
  <div id="focus"><div class="veil"></div>
    <div class="hv-card" data-r="card"><div class="stage3"><div class="float"><div class="book3d" data-r="b3d">
      <div class="face front" data-r="front"></div><div class="face back"></div><div class="face spine"></div><div class="face pages"></div>
    </div></div><div class="shadow3d"></div></div><div class="info" data-r="info"></div></div>
    <div class="close-hint">Click anywhere outside to close · Esc</div>
    <button class="fclose glass" data-r="fclose" aria-label="Close">✕</button></div>
  <canvas id="petals"></canvas><div id="toast" class="glass"></div>`
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => root.querySelector(sel) as T
  const R = <T extends HTMLElement = HTMLElement>(name: string) => $<T>(`[data-r="${name}"]`)
  const par = $('#par'), tip = $('#tip'), doorLight = $('#doorlight'), wingcard = $('#wingcard'), shelf = $('#shelf')
  const nwrap = $('#nwrap'), nstage = $('#nstage'), focus = $('#focus'), toastEl = $('#toast')
  const caseEl = R('case'), chips = R('chips'), pill = R('pill'), card = R('card'), b3d = R('b3d'), front = R('front'), info = R('info')
  const inShelf = () => root.classList.contains('in-shelf'), travelling = () => root.classList.contains('travelling')

  /* ───── effects ───── */
  const dust = createDust($<HTMLCanvasElement>('#dust'), () => inShelf())
  const petals = createPetals($<HTMLCanvasElement>('#petals'))
  if (!reduced) dust.start()

  /* ───── per-genre books ───── */
  const minesOf = (slot: number) => data.books.filter(b => b.primary_category_id === cats[slot].id)
  const curatedOf = (slot: number) => data.curated.filter(c => c.category_slot === slot)

  function renderStats(bump?: 'read' | 'reading' | 'want') {
    const n = (k: 'read' | 'reading' | 'want') => data.books.filter(b => b.status === k).length
    const owned = new Set(data.books.flatMap(b => [b.ol_work_key, b.google_volume_id]).filter(Boolean))
    const discover = data.curated.filter(c => !(c.ol_work_key && owned.has(c.ol_work_key)) && !(c.google_volume_id && owned.has(c.google_volume_id))).length
    const cell = (k: 'read' | 'reading' | 'want', label: string) => `<span><b class="${bump === k ? 'bump' : ''}">${n(k)}</b>${label}</span>`
    R('stats').innerHTML = cell('read', 'read') + cell('reading', 'reading') + cell('want', 'on your list') + `<span><b>${discover}</b>to discover</span>`
  }
  renderStats()

  /* ═════════════ THE HALL ═════════════ */
  const wingEls = WINGS.map((w, wi) => {
    const el = document.createElement('div'); el.className = 'wing'; el.style.width = w.W + 'px'; el.style.height = w.H + 'px'
    el.innerHTML = picture(w.img, wi === 0) +
      w.glows.map(g => `<div class="glow" style="left:${g.x - g.d / 2}px;top:${g.y - g.d / 2}px;width:${g.d}px;height:${g.d}px"></div>`).join('') +
      (w.rays ? `<div class="rays" style="left:${w.rays.x}px;top:${w.rays.y}px;width:${w.rays.w}px;height:${w.rays.h}px"></div>` : '')
    w.niches.forEach((n, k) => {
      const slot = wi * 4 + k, d = document.createElement('div'); d.className = 'niche'
      Object.assign(d.style, { left: n.x + 'px', top: n.y + 'px', width: n.w + 'px', height: n.h + 'px' })
      d.style.setProperty('--bs', Math.max(14, n.w * 0.14) + 'px'); d.style.setProperty('--dl', k * 0.4 + 's')
      d.innerHTML = '<div class="lit"></div><div class="rim"></div><div class="beacon"></div>'
      d.addEventListener('mouseenter', () => showTip(slot)); d.addEventListener('mouseleave', () => { if (slot !== cur) hideTip() })
      d.addEventListener('click', () => openShelf(slot)); el.appendChild(d)
    })
    const dr = document.createElement('div'); dr.className = 'door'
    Object.assign(dr.style, { left: w.door.x + 'px', top: w.door.y + 'px', width: w.door.w + 'px', height: w.door.h + 'px' })
    dr.innerHTML = '<div class="spill"></div><div class="rim"></div><div class="beacon"></div>'
    dr.addEventListener('mouseenter', () => showDoorTip(wi)); dr.addEventListener('mouseleave', hideTip)
    dr.addEventListener('click', e => { e.stopPropagation(); if (!travelling()) go((1 - wi) * 4) })
    el.appendChild(dr); par.appendChild(el); return el
  })
  const nicheEl = (slot: number) => wingEls[wingOf(slot)].querySelectorAll<HTMLElement>('.niche')[nicheIndex(slot)]

  const cams = WINGS.map(w => ({ fx: w.W / 2, fy: w.H / 2, z: 1 }))
  function setCam(wi: number, fx: number, fy: number, z: number, instant = false) {
    cams[wi] = { fx, fy, z }
    if (!innerWidth || !innerHeight) return   // zero-size viewport: the resize handler re-applies the camera later
    const { ox, oy, s } = cameraTransform({ w: innerWidth, h: innerHeight }, WINGS[wi], fx, fy, z)
    wingEls[wi].classList.toggle('instant', instant || reduced)
    wingEls[wi].style.transform = `translate3d(${ox}px,${oy}px,0) scale(${s})`
  }
  const walkCam = (slot: number) => { const t = walkTarget(WINGS[wingOf(slot)], slot); setCam(wingOf(slot), t.fx, t.fy, t.z) }

  let cur = 0, curWing = 0, opening = false
  function showWing(wi: number, first: boolean, onArrive?: () => void) {
    const prev = curWing; curWing = wi
    R('wingName').textContent = WINGS[wi].name + ' · ' + WINGS[wi].sub
    if (first) { wingEls[wi].classList.add('on'); return }
    if (prev === wi) return
    hideTip(); root.classList.add('travelling')
    const pw = WINGS[prev], pd = doorCentre(pw), nw = WINGS[wi], nd = doorCentre(nw)
    setCam(prev, pd.x, pd.y, Math.min(5.5, (pw.crop.h * 0.9) / pw.door.h))      // 1 — walk into the doorway
    later(() => doorLight.classList.add('on'), reduced ? 0 : 850)                 // 2 — light floods through
    later(() => {                                                                  // 3 — arrive in the other wing
      wingEls[prev].classList.add('instant'); wingEls[prev].classList.remove('on')
      setCam(wi, nd.x, nd.y, 2.2, true); wingEls[wi].classList.add('instant', 'on')
      void wingEls[wi].offsetWidth; wingEls[wi].classList.remove('instant'); wingEls[prev].classList.remove('instant')
      R('wcK').textContent = nw.sub; R('wcH').textContent = nw.name
      wingcard.classList.add('on'); later(() => wingcard.classList.remove('on'), 1800)
      later(() => { doorLight.classList.remove('on'); if (onArrive) onArrive(); else setCam(wi, nw.W / 2, nw.H / 2, 1) }, 80)
      later(() => { setCam(prev, pw.W / 2, pw.H / 2, 1, true); root.classList.remove('travelling') }, 1700)
    }, reduced ? 400 : 1500)
  }

  function showTip(slot: number) {
    if (inShelf() || travelling() || opening) return
    const r = nicheEl(slot).getBoundingClientRect(), c = cats[slot]
    if (!r.width || !innerWidth) return   // hidden/zero-size viewport (background tab): no meaningful position yet
    const mine = minesOf(slot).filter(b => b.status !== 'abandoned').length
    tip.innerHTML = `<span class="em">${c.emoji}</span><b>${esc(c.name)}</b><small>${mine} of yours · ${curatedOf(slot).length} best-sellers · click to open</small><i></i>`
    tip.style.left = clampLabelX(r.left + r.width / 2, innerWidth) + 'px'
    tip.style.top = Math.max(240, Math.min(innerHeight - 170, r.top + r.height * 0.34)) + 'px'
    tip.classList.add('on')
    root.querySelectorAll('.niche').forEach(e => e.classList.remove('hot')); nicheEl(slot).classList.add('hot')
  }
  function showDoorTip(wi: number) {
    if (inShelf() || travelling()) return
    const r = wingEls[wi].querySelector('.door')!.getBoundingClientRect(), to = WINGS[1 - wi]
    tip.innerHTML = `<span class="em">🚪</span><b>Walk to ${to.name}</b><small>${to.sub} · click the door</small><i></i>`
    tip.style.left = clampLabelX(r.left + r.width / 2, innerWidth) + 'px'
    tip.style.top = Math.max(240, r.top - 10) + 'px'; tip.classList.add('on')
  }
  function hideTip() { tip.classList.remove('on'); root.querySelectorAll('.niche').forEach(e => e.classList.remove('hot')) }

  /* dock */
  cats.forEach((c, i) => {
    if (i === 4) { const s = document.createElement('div'); s.className = 'sep'; chips.appendChild(s) }
    const b = document.createElement('button'); b.className = 'chip'; b.dataset.i = String(i)
    b.innerHTML = `<span>${c.emoji}</span><span class="nm">${esc(c.name)}</span>`; b.onclick = () => go(i); chips.appendChild(b)
  })
  function placePill() { const o = chips.querySelector<HTMLElement>('.chip.on'); if (o) { pill.style.left = o.offsetLeft + 'px'; pill.style.width = o.offsetWidth + 'px' } }
  // The active chip's name slides open over ~0.8s; follow its real size instead of guessing with timers.
  const pillObserver = new ResizeObserver(placePill)
  chips.querySelectorAll('.chip').forEach(c => pillObserver.observe(c))
  offs.push(() => pillObserver.disconnect())
  function go(i: number) {
    if (travelling()) return
    hideTip(); cur = (i + 8) % 8
    const wi = wingOf(cur), crossing = wi !== curWing
    if (crossing) showWing(wi, false, () => walkCam(cur)); else walkCam(cur)   // crossing always uses the door
    chips.querySelectorAll<HTMLElement>('.chip').forEach(c => c.classList.toggle('on', +c.dataset.i! === cur))
    later(placePill, 16); later(placePill, 850); later(() => showTip(cur), crossing ? DOOR_MS + 300 : 1000)
  }
  R('prev').onclick = () => go(cur - 1); R('next').onclick = () => go(cur + 1)
  R('exit').onclick = () => hooks.onExit()
  R('addBtn').onclick = () => toast('Adding books arrives in the next update', 'Search, auto-filing and the arrival animation are being built now.')

  on('mousemove', e => {
    if (focusOn) { const nx = e.clientX / innerWidth - 0.5, ny = e.clientY / innerHeight - 0.5, base = card.classList.contains('left') ? 22 : -26
      b3d.style.setProperty('--ry', base + nx * 16 + 'deg'); b3d.style.setProperty('--rx', 4 - ny * 10 + 'deg'); return }
    if (inShelf() || reduced) return
    const mx = e.clientX / innerWidth - 0.5, my = e.clientY / innerHeight - 0.5
    par.style.transform = `translate3d(${-mx * 22}px,${-my * 14}px,0) scale(1.02)`
  })
  on('resize', () => { WINGS.forEach((_, wi) => { const c = cams[wi]; setCam(wi, c.fx, c.fy, c.z, true) }); placePill(); layoutCase(); dust.resize() })
  on('keydown', e => {
    if (e.key === 'Escape') { if (focusOn) hideFocus(); else if (inShelf()) closeShelf(); return }   // Esc in the hall does nothing
    if (inShelf() || focusOn) return
    if (e.key === 'ArrowRight') go(cur + 1); if (e.key === 'ArrowLeft') go(cur - 1); if (e.key === 'Enter') openShelf(cur)
  })

  /* ═════════════ THE BOOKCASE WALL ═════════════ */
  R('lanterns').innerHTML = LANTERNS.map(x => `<div class="lantern2" style="left:${x - 120}px;top:307px"></div><div class="pool" style="left:${x - 210}px;top:560px;width:420px;height:300px"></div>`).join('')
  let panX = 0, panMin = 0, panMax = 0
  function layoutCase(live = false) {
    const head = innerWidth < 760 ? 150 : 104, top = 330, bot = 1290, s = (innerHeight - head) / (bot - top)
    const base = innerWidth / 2 - CENTRE_X * s
    panMin = innerWidth - WALL_W * s + 40 - base; panMax = -40 - base     // keep the photo's edges just off-screen
    if (panMin > panMax) panMin = panMax = 0
    panX = Math.max(panMin, Math.min(panMax, panX))
    shelf.classList.toggle('pannable', WALL_W * s > innerWidth + 80); nstage.classList.toggle('live', live)
    nstage.style.transform = `translate3d(${base + panX}px,${head - top * s}px,0) scale(${s})`
  }
  layoutCase()
  nwrap.addEventListener('wheel', e => { if (focusOn) return; panX -= (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * 0.9; layoutCase(true) }, { passive: true })
  let dragX: number | null = null, startPan = 0, dragMoved = 0
  nwrap.addEventListener('pointerdown', e => { if (panMin === panMax) return; dragX = e.clientX; startPan = panX; dragMoved = 0; nwrap.classList.add('drag') })
  on('pointermove', e => { if (dragX == null) return; dragMoved = e.clientX - dragX; panX = startPan + dragMoved; layoutCase(true) })
  on('pointerup', () => { if (dragX == null) return; dragX = null; nwrap.classList.remove('drag'); layoutCase() })
  nwrap.addEventListener('click', e => { if (Math.abs(dragMoved) > 6) { e.stopPropagation(); e.preventDefault() } }, true)

  function spineEl(v: View, d: number, lean: number) {
    const el = document.createElement('div'); el.className = 'book' + (v.status === 'sug' ? ' sug' : '')
    const r = rnd(v.title), last = v.author.split(',')[0].trim().split(' ').slice(-1)[0]
    el.style.cssText = `--w:${bookWidth(v.pages)}px;--h:${80 + r() * 16}%;--c1:${v.spine.c1};--c2:${v.spine.c2};--d:${reduced ? 0 : d}s;` +
      `${v.spine.c3 ? `--c3:${v.spine.c3};` : ''}${v.spine.ink ? `--ink-c:${v.spine.ink};` : ''}${lean ? `--lean:${lean}deg;margin-left:6px;` : ''}`
    const st = Math.floor(rnd(v.author + v.title)() * 3)
    el.innerHTML = (v.spine.c3 && st !== 2 ? '<div class="block"></div>' : '') +
      (st === 0 ? '<div class="band" style="top:7px"></div><div class="band" style="top:11px;height:1px"></div><div class="band" style="bottom:17px"></div><div class="band" style="bottom:14px;height:1px"></div>' : '') +
      (st === 1 ? '<div class="ridge" style="top:16%"></div><div class="ridge" style="top:30%"></div><div class="ridge" style="bottom:18%"></div>' : '') +
      `<div class="tt">${esc(v.title)}</div><div class="au">${esc(last)}</div>` +
      (v.status === 'reading' ? '<div class="rib" style="background:#96fac2"></div>' : v.status === 'read' ? '<div class="rib" style="background:#e0bd7e"></div>' : '')
    el.addEventListener('click', e => { e.stopPropagation(); if (!focusOn) showFocus(el, v) })
    return el
  }
  function fillOld(box: HTMLElement, seed: string, room: number, d: number) {
    const r = rnd(seed); let used = 0
    for (;;) {
      const w = 10 + r() * 14; if (used + w + 2 > room) break
      const o = document.createElement('div'); o.className = 'old'
      o.style.cssText = `width:${w}px;height:${64 + r() * 30}%;--c1:${OLD_LEATHER[Math.floor(r() * OLD_LEATHER.length)]};--d:${reduced ? 0 : d + used / 1400}s`
      box.appendChild(o); used += w + 2
    }
  }
  type Decor = { el: HTMLElement; w: number }
  const objDecor = (kind: string, h: number, d: number): Decor => {
    const o = document.createElement('div'); o.className = 'obj'; o.style.cssText = `--d:${d}s;--oh:${h}px;margin:0 10px`
    o.innerHTML = OBJECTS[kind] ?? OBJECTS.plant; return { el: o, w: h * 0.9 + 20 }
  }
  const flatStack = (d: number): Decor => {
    const st = document.createElement('div'); st.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:1px;margin:0 8px'
    ;([['#4a2a14', 150], ['#2a1a10', 138], ['#5a3a1a', 160], ['#1f2a22', 144]] as const).forEach(([col, w], q) => {
      const f = document.createElement('div'); f.className = 'old'
      f.style.cssText = `width:${w}px;height:${12 + (q % 2) * 3}px;--c1:${col};--d:${d + q * 0.05}s;margin-left:${q % 2 ? 12 : 0}px`; st.appendChild(f)
    })
    return { el: st, w: 180 }
  }
  // old volumes | books (+ decor) | bookend | old volumes — books centred in the compartment
  function fillCompartment(bay: number, comp: number, books: ShelfBook[], seed: string, d: number, lean: boolean, decor: Decor | null) {
    const R0 = compBox(bay, comp), row = document.createElement('div'); row.className = 'row'
    Object.assign(row.style, { left: R0.x + 'px', top: R0.bottom - R0.h + 'px', width: R0.w + 'px', height: R0.h + 'px' })
    const L = document.createElement('div'), Rt = document.createElement('div')
    L.style.cssText = 'display:flex;align-items:flex-end;gap:2px;justify-content:flex-end;height:100%;flex:none'
    Rt.style.cssText = 'display:flex;align-items:flex-end;gap:2px;height:100%;flex:none'
    row.appendChild(L); let used = 0
    if (decor) { row.appendChild(decor.el); used += decor.w }
    books.forEach((s, j) => {
      const tilt = lean && j === books.length - 1 && books.length > 1 ? -6 : 0
      row.appendChild(spineEl(viewOf(s), d, tilt)); used += bookWidth(s.book.page_count) + 2 + (tilt ? 6 : 0); d += 0.05
    })
    if (books.length) { const be = document.createElement('div'); be.className = 'bookend'; be.style.width = '9px'; row.appendChild(be); used += 15 }
    row.appendChild(Rt); const room = Math.max(0, R0.w - 16 - used)
    fillOld(L, seed + 'L', room / 2, d); fillOld(Rt, seed + 'R', room / 2, d + 0.05); caseEl.appendChild(row)
    return d
  }

  function openShelf(slot: number) {
    if (travelling()) return
    opening = true; cur = slot; hideTip()
    const c = cats[slot], wi = wingOf(slot)
    if (wi !== curWing) { showWing(wi, true); wingEls[1 - wi].classList.remove('on') }
    const n = WINGS[wi].niches[nicheIndex(slot)], cc = nicheCentre(n)
    setCam(wi, cc.x, cc.y, Math.min(7, (WINGS[wi].crop.h * 0.95) / n.h))       // dive into the niche
    later(() => root.classList.add('in-shelf'), reduced ? 0 : 650)
    const mine = minesOf(slot).filter(b => b.status !== 'abandoned'), cur8 = curatedOf(slot)
    const { bays, hidden } = planBays(mine, cur8)
    R('shKick').textContent = `${c.emoji}  ${WINGS[wi].name}`
    R('shName').textContent = c.name
    R('shSub').textContent = `${mine.length} of yours · ${mine.filter(b => b.status === 'read').length} read · ${mine.filter(b => b.status === 'reading').length} reading · ` +
      `${bays.flat(2).filter(s => s.kind === 'curated').length} best-sellers to discover` + (hidden ? ` · +${hidden} more not shown` : '')
    caseEl.innerHTML = ''
    let d = 0.9
    ;[2, 1, 3, 0, 4].forEach(bay => COMPS.forEach((_, comp) => {
      let decor: Decor | null = null
      const books = bays[bay][comp]
      if (bay === 0 && comp === 0) decor = objDecor(c.object_kind, 92, d + 0.3)
      if (bay === 4 && comp === 0) decor = objDecor('plant', 100, d + 0.3)
      if ((bay === 0 || bay === 4) && comp === 3 && !books.length) decor = flatStack(d + 0.35)
      if (bay === 2 && comp === 3 && !books.length) decor = objDecor('lamp', 70, d + 0.3)
      d = fillCompartment(bay, comp, books, c.id + bay + comp, d, comp === 0 && bay === 2, decor)
    }))
    panX = 0; layoutCase(); later(() => shelf.classList.add('show'), reduced ? 100 : 780)
  }
  function closeShelf() {
    hideFocus(); shelf.classList.remove('show')
    later(() => { opening = false; root.classList.remove('in-shelf'); walkCam(cur); if (!reduced) dust.start() }, 350)
  }
  R('back').onclick = closeShelf

  /* ═════════════ THE BOOK CARD (click to open; outside click / Esc / ✕ to close) ═════════════ */
  let focusOn = false, curEl: HTMLElement | null = null
  const stars = (rating: number | null, interactive: boolean) =>
    `<div class="stars" data-r="stars">${[1, 2, 3, 4, 5].map(n => `<button data-n="${n}" class="${rating && n <= rating ? 'on' : ''}" style="animation-delay:${0.1 + n * 0.09}s" ${interactive ? '' : 'disabled'} aria-label="${n} stars">★</button>`).join('')}</div>`
  function statusHTML(v: View) {
    const b = v.book
    if (v.status === 'read' && b) return `<span class="tag read">✓ Finished${b.finished_on ? ' · ' + prettyDate(b.finished_on) : ''}</span>${stars(b.rating, true)}`
    if (v.status === 'reading' && b) {
      const pct = b.page_count ? Math.min(100, Math.round((b.current_page / b.page_count) * 100)) : null
      return `<span class="tag reading">● Reading</span><div class="prog"><div class="bar"><i data-r="pbar"></i></div>` +
        `<small>Page ${b.current_page}${b.page_count ? ` of ${b.page_count} · ${pct}%` : ''} · pace arrives with reading logs</small></div>` +
        `<button class="hv-btn primary" data-r="finishBtn" style="height:36px">✓ Mark as finished</button>`
    }
    if (v.status === 'want') return `<span class="tag want">☆ On your list</span><button class="hv-btn glass" style="height:32px" disabled title="Arrives with reading logs">Start reading →</button>`
    return `<span class="tag sug">★ Best-seller in this genre</span><button class="hv-btn glass" style="height:32px" disabled title="Arrives with Add book">＋ Want to read</button>`
  }
  function bindStars(v: View) {
    const box = info.querySelector<HTMLElement>('[data-r="stars"]'); if (!box || !v.book) return
    box.querySelectorAll<HTMLButtonElement>('button').forEach(btn => btn.onclick = async e => {
      e.stopPropagation(); const b = v.book!, prev = b.rating, n = +btn.dataset.n!
      const paint = (r: number | null) => box.querySelectorAll<HTMLElement>('button').forEach(x => x.classList.toggle('on', !!r && +x.dataset.n! <= r))
      b.rating = n; paint(n)
      try { await hooks.onRate(b, n) } catch { b.rating = prev; paint(prev); showError('Couldn’t save your rating — check your connection.') }
    })
  }
  function showError(msg: string) {
    info.querySelector('.hv-err')?.remove()
    info.insertAdjacentHTML('beforeend', `<div class="hv-err">${esc(msg)}</div>`)
    later(() => info.querySelector('.hv-err')?.remove(), 4000)
  }
  function showFocus(el: HTMLElement, v: View) {
    curEl = el; el.classList.add('active')
    const r = el.getBoundingClientRect(); card.classList.toggle('left', r.left + r.width / 2 > innerWidth * 0.52)
    b3d.style.setProperty('--c1', v.spine.c1); b3d.style.setProperty('--c2', v.spine.c2)
    front.style.cssText = `--c1:${v.spine.c1};--c2:${v.spine.c2};--ink-c:${v.spine.ink || '#f7efe2'}`
    front.innerHTML = `<div class="gen"><div class="gk">${v.year ?? ''}</div><div><div class="gt">${esc(v.title)}</div><div class="gr"></div><div class="ga">${esc(v.author)}</div></div></div>` +
      (v.cover ? `<img alt="" src="${esc(v.cover)}">` : '')
    const img = front.querySelector('img')
    if (img) { img.onload = () => { if (img.naturalWidth > 40) img.classList.add('ok') }; img.onerror = () => img.remove() }
    info.innerHTML = `<div class="kicker">${esc(cats[cur].name)}</div><h3>${esc(v.title)}</h3><div class="by">by <b>${esc(v.author)}</b>${v.year ? ' · ' + v.year : ''}</div>` +
      `<p class="blurb">${v.blurb ? esc(v.blurb) + (v.blurb.length >= 420 ? '…' : '') : '<span style="color:var(--ink-3)">No description yet.</span>'}</p>` +
      `<div class="meta"><div>Pages<b>${v.pages ?? '—'}</b></div><div>Est. read<b>${v.pages ? Math.round(v.pages / 42) + ' hrs' : '—'}</b></div><div>Published<b>${v.year ?? '—'}</b></div></div>` +
      `<div class="status">${statusHTML(v)}</div>`
    info.querySelector<HTMLElement>('[data-r="finishBtn"]')?.addEventListener('click', e => { e.stopPropagation(); finishFlow(v) })
    bindStars(v)
    b3d.classList.add('enter'); void b3d.offsetWidth; b3d.classList.remove('enter')
    // a timer, not requestAnimationFrame: rAF is paused in background tabs and the card would never appear
    focusOn = true
    later(() => {
      focus.classList.add('on')
      const pb = info.querySelector<HTMLElement>('[data-r="pbar"]'), b = v.book
      if (pb && b?.page_count) later(() => { pb.style.width = Math.min(100, (b.current_page / b.page_count!) * 100) + '%' }, 30)
    })
  }
  function hideFocus() {
    focus.classList.remove('on'); focusOn = false
    if (!curEl) return
    const el = curEl; el.classList.remove('active')
    if (el.dataset.finished) {   // a just-finished book gets its gold ribbon and a glint back on the shelf
      el.querySelector('.rib')?.remove(); el.insertAdjacentHTML('beforeend', '<div class="rib" style="background:#e0bd7e"></div>')
      later(() => { el.classList.add('glint'); later(() => el.classList.remove('glint'), 4200) }, 500); delete el.dataset.finished
    }
    curEl = null
  }
  focus.addEventListener('click', e => { if (!(e.target as HTMLElement).closest('.hv-card')) hideFocus() })
  R('fclose').addEventListener('click', e => { e.stopPropagation(); hideFocus() })

  /* finish: the animation runs immediately, the save happens alongside, and a failure rolls it back */
  function finishFlow(v: View) {
    const b = v.book; if (!b) return
    const iso = todayIST(), before = { status: b.status, finished_on: b.finished_on, current_page: b.current_page }
    // snapshot BEFORE disabling the button, so a rollback restores a clickable retry
    const statusBox = info.querySelector<HTMLElement>('.status')!, prevStatus = statusBox.innerHTML
    const btn = info.querySelector<HTMLButtonElement>('[data-r="finishBtn"]'); if (btn) btn.disabled = true
    if (!reduced) { b3d.classList.remove('spin'); void b3d.offsetWidth; b3d.classList.add('spin'); later(() => b3d.classList.remove('spin'), 1500) }
    later(() => {
      front.insertAdjacentHTML('beforeend', `<div class="seal">Finished<small>पूर्ण · ${prettyDate(iso)}</small></div>`)
      later(() => front.querySelector('.seal')?.classList.add('hit'), 16)
      if (innerWidth > 760 && !reduced) { card.classList.add('shake'); later(() => card.classList.remove('shake'), 500) }
    }, reduced ? 0 : 700)
    if (!reduced) later(() => petals.burst(), 760)
    // Settle the save immediately (it can fail before the animation ends) — an un-awaited rejected
    // promise would surface as an "Uncaught (in promise)" error.
    const saved = hooks.onFinish(b, iso).then(() => true, () => false)
    later(async () => {
      try {
        if (!(await saved)) throw new Error('save failed')
        b.status = 'read'; b.finished_on = iso; b.current_page = b.page_count ?? b.current_page
        if (curEl) curEl.dataset.finished = '1'
        statusBox.innerHTML = `<span class="tag read">✓ Finished · ${prettyDate(iso)}</span>${stars(null, true)}<span style="font-size:12px;color:var(--ink-3)">${b.page_count ? b.page_count + ' pages · ' : ''}rate it</span>`
        bindStars({ ...v, status: 'read', book: b }); renderStats('read')
      } catch {
        Object.assign(b, before); front.querySelector('.seal')?.remove(); statusBox.innerHTML = prevStatus
        statusBox.querySelector<HTMLElement>('[data-r="finishBtn"]')?.addEventListener('click', e => { e.stopPropagation(); finishFlow(v) })
        showError('Couldn’t save — check your connection and try again.')
      }
    }, reduced ? 200 : 1300)
  }

  /* toast */
  function toast(title: string, sub: string) {
    toastEl.innerHTML = `<div><b>${esc(title)}</b><small>${esc(sub)}</small></div>`
    toastEl.classList.add('on'); later(() => toastEl.classList.remove('on'), 4200)
  }

  /* ───── intro: settle on the first genre ───── */
  setCam(0, WINGS[0].W / 2, WINGS[0].H / 2, 1, true); showWing(0, true)
  later(() => go(0), 900)

  /* ───── teardown ───── */
  return () => {
    timers.forEach(clearTimeout); timers.clear(); offs.forEach(f => f()); dust.stop(); petals.stop()
    root.innerHTML = ''; root.classList.remove('hv-root', 'in-shelf', 'travelling')
  }
}
