// node scripts/library-seed-sql.mjs <user_id> > out.sql — genres + Het's books from library-seed.json.
import { readFileSync } from 'node:fs'
const uid = process.argv[2]
const q = s => s == null ? 'null' : `'${String(s).replace(/'/g, "''")}'`
const arr = a => `array[${a.map(q).join(',')}]::text[]`
const CATS = [
  [0, 'Spirituality & Hindu Thought', '🕉️', 'diya', ['spirituality','spiritual','hinduism','hindu','vedanta','yoga','meditation','bhagavad gita','upanishads','karma','dharma','enlightenment','mindfulness']],
  [1, 'Mental Toughness', '🔥', 'hourglass', ['self-discipline','mental toughness','resilience','motivation','perseverance','grit','self-help','success','willpower','stoicism']],
  [2, 'Endurance & Sport Science', '🏃', 'medal', ['running','marathon','ultramarathon','triathlon','ironman','endurance','exercise physiology','training','sports science','cycling']],
  [3, 'Athlete Memoirs', '🏆', 'ball', ['athletes','biography','autobiography','memoir','sports','basketball','cricket','tennis','olympic']],
  [4, 'Focus & Productivity', '🧠', 'plant', ['productivity','focus','habits','time management','attention','work','concentration']],
  [5, 'Power, Strategy & Psychology', '♟️', 'chess', ['power','strategy','psychology','persuasion','influence','manipulation','human behavior','decision making','war']],
  [6, 'Indian Fiction & Mythology', '📖', 'lamp', ['mythology','fiction','hindu mythology','mahabharata','ramayana','indian fiction','fantasy','shiva']],
  [7, 'Science & Health', '🔬', 'plant', ['health','sleep','nutrition','longevity','science','medicine','brain','gut','breathing','exercise']],
]
const seed = JSON.parse(readFileSync('scripts/library-seed.json', 'utf8'))
const sql = ['begin;']
sql.push(`insert into lib_categories (user_id,slot,name,emoji,object_kind,keywords) values ` +
  CATS.map(([s, n, e, o, k]) => `('${uid}',${s},${q(n)},${q(e)},${q(o)},${arr(k)})`).join(',') + ` on conflict (user_id,slot) do nothing;`)
const authors = [...new Set(seed.map(b => b.author))]
sql.push(`insert into authors (user_id,name,name_key) values ` + authors.map(a => `('${uid}',${q(a)},${q(a.toLowerCase())})`).join(',') + ` on conflict (user_id,name_key) do nothing;`)
for (const b of seed) {
  const cur = b.status === 'reading' ? 198 : b.status === 'read' ? (b.page_count ?? 0) : 0   // Mindset: p.198
  sql.push(`with nb as (insert into books (user_id,title,primary_category_id,status,isbn13,ol_work_key,cover_url,page_count,published_year,subjects,spine,current_page)
    select '${uid}',${q(b.title)},c.id,${q(b.status)},${q(b.isbn13)},${q(b.ol_work_key)},${q(b.cover_url)},${b.page_count ?? 'null'},${b.published_year ?? 'null'},${arr(b.subjects || [])},${q(JSON.stringify(b.spine || {}))}::jsonb,${cur}
    from lib_categories c where c.user_id='${uid}' and c.slot=${b.slot} returning id)
  insert into book_authors (book_id,author_id,position) select nb.id,a.id,0 from nb, authors a where a.user_id='${uid}' and a.name_key=${q(b.author.toLowerCase())};`)
}
// Hidden Hindu also counts as Spirituality (secondary genre: insights + suggestions only)
sql.push(`insert into book_categories (book_id,category_id) select b.id,c.id from books b, lib_categories c
  where b.user_id='${uid}' and b.title like 'The Hidden Hindu%' and c.user_id='${uid}' and c.slot=0 on conflict do nothing;`)
sql.push('commit;')
console.log(sql.join('\n'))
