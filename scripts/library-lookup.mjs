// node scripts/library-lookup.mjs <curated|seed>
// Verifies books on Google Books and computes spine colours from the real cover.
// A book is kept only if Google Books returns a volume whose title and author match — covers are
// never derived from guessed ISBNs (the prototype showed the wrong book that way).
import { spineFromCover } from './lib-spine.mjs'
import { readFileSync, writeFileSync } from 'node:fs'

const mode = process.argv[2]
const norm = s => (s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim()
const q = s => String(s).replace(/'/g, "''")
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function getJson(url, tries = 4) {
  for (let i = 0; i < tries; i++) {
    const res = await fetch(url, { headers: { 'User-Agent': 'LifeOS-Library/1.0 (personal reading app)' } })
    if (res.ok) return res.json()
    if (res.status === 429 || res.status >= 500) { await sleep(2000 * (i + 1)); continue }
    throw new Error(`openlibrary ${res.status}`)
  }
  throw new Error('openlibrary: retries exhausted')
}

// Title must match (allowing a subtitle after the main title); some author word must match.
// This rejects box sets and study guides that merely mention the book.
function matches(d, title, author) {
  const t = norm(d.title), want = norm(title)
  const titleOk = t === want || t.startsWith(want + ' ') || want.startsWith(t + ' ')
  const last = norm(author).split(' ').pop()
  const authorOk = (d.author_name || []).some(a => norm(a).split(' ').includes(last))
  return titleOk && authorOk
}

// Open Library search (free, no key, no shared daily quota — Google's keyless quota runs out).
async function lookup(title, author) {
  const url = `https://openlibrary.org/search.json?title=${encodeURIComponent(title)}&author=${encodeURIComponent(author)}&limit=10` +
    `&fields=key,title,author_name,cover_i,number_of_pages_median,first_publish_year,subject,isbn,edition_count`
  const docs = ((await getJson(url)).docs || []).filter(d => matches(d, title, author))
  // prefer the work with a cover, then the most editions (the canonical one)
  docs.sort((a, b) => (!!b.cover_i - !!a.cover_i) || ((b.edition_count || 0) - (a.edition_count || 0)))
  if (docs[0]) return docs[0]
  // "Raavan: Enemy of Aryavarta" is often catalogued as just "Raavan" — retry with the main title
  const main = title.split(/[:—–]/)[0].trim()
  return main !== title && main.length > 3 ? lookup(main, author) : null
}

const cover = d => (d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : null)
const isbn = d => (d.isbn || []).find(i => i.length === 13 && (i.startsWith('978') || i.startsWith('979'))) || null
const year = d => d.first_publish_year || null
const pages = d => d.number_of_pages_median || null
const workKey = d => (d.key || '').replace('/works/', '') || null
const spineOf = url => (url ? spineFromCover(url) : Promise.resolve(null))

if (mode === 'curated') {
  const src = JSON.parse(readFileSync('scripts/library-curated.source.json', 'utf8'))
  const rows = [], dropped = [], kept = {}
  for (const [slot, list] of Object.entries(src)) {
    let rank = 0
    for (const b of list) {
      await sleep(300)
      const d = await lookup(b.title, b.author).catch(e => (console.error('\n  err', b.title, e.message), null))
      if (!d || !cover(d)) { dropped.push(`${slot}: ${b.title} — ${b.author}${d ? ' (no cover)' : ''}`); continue }
      const sp = await spineOf(cover(d)).catch(() => null)
      rank++; kept[slot] = rank
      rows.push(`(${slot},${rank},'${q(b.title)}','${q(b.author)}',${isbn(d) ? `'${isbn(d)}'` : 'null'},'${workKey(d)}',` +
        `'${cover(d)}',${pages(d) || 'null'},${year(d) || 'null'},'${q(b.why)}','${JSON.stringify(sp || {})}'::jsonb)`)
      process.stdout.write('.')
    }
  }
  writeFileSync('scripts/library-curated.sql',
    `insert into curated_books (category_slot,rank,title,author,isbn13,ol_work_key,cover_url,page_count,published_year,blurb,spine) values\n` +
    rows.join(',\n') + `\non conflict do nothing;\n`)
  console.log(`\nkept per slot ${JSON.stringify(kept)} · dropped ${dropped.length}\n` + dropped.join('\n'))
}

if (mode === 'seed') {
  // [title, author, slot, status, overrides?]
  // Overrides were verified by eye (2026-10-10): Open Library merged the Hidden Hindu trilogy into one
  // work whose top cover is Book 3, so each book gets its correct edition cover explicitly; Endure's
  // median page count (161) is wrong, so it is left unknown rather than stored incorrectly.
  const HH_WORK = 'OL35603160W'
  const SEED = [
    ['The Hidden Hindu', 'Akshat Gupta', 6, 'read', { cover_i: 14620585, ol_work_key: HH_WORK }],
    ['The Hidden Hindu 2', 'Akshat Gupta', 6, 'read'],
    ['The Hidden Hindu 3', 'Akshat Gupta', 6, 'read', { cover_i: 15162057, ol_work_key: null, noLookup: true }],
    ['Deep Work', 'Cal Newport', 4, 'read'], ['Mindset', 'Carol Dweck', 1, 'reading'],
    ['The 48 Laws of Power', 'Robert Greene', 5, 'want'], ['The Art of Seduction', 'Robert Greene', 5, 'want'],
    ['Do Hard Things', 'Steve Magness', 1, 'want'], ['Endure', 'Alex Hutchinson', 2, 'want', { page_count: null }],
    ['The Science of Running', 'Steve Magness', 2, 'want'],
  ]
  const out = []
  for (const [title, author, slot, status, o = {}] of SEED) {
    await sleep(300)
    const d = o.noLookup ? null : await lookup(title, author).catch(e => (console.error('  err', title, e.message), null))
    const coverUrl = o.cover_i ? `https://covers.openlibrary.org/b/id/${o.cover_i}-L.jpg` : (d ? cover(d) : null)
    const sp = await spineOf(coverUrl).catch(() => null)
    out.push({ title, author: d?.author_name?.[0] || author, slot, status,
      ol_work_key: 'ol_work_key' in o ? o.ol_work_key : (d ? workKey(d) : null), isbn13: d ? isbn(d) : null,
      cover_url: coverUrl, page_count: 'page_count' in o ? o.page_count : (d ? pages(d) : null), published_year: d ? year(d) : null,
      subjects: (d?.subject || []).slice(0, 12), spine: sp })
    console.log(d ? `ok    ${title} → ${d.title} (${pages(d) || '?'}p, ${year(d) || '?'}, cover ${cover(d) ? 'yes' : 'no'})` : `MISS  ${title}`)
  }
  writeFileSync('scripts/library-seed.json', JSON.stringify(out, null, 2))
}
