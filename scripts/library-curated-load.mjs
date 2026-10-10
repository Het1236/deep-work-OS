// node scripts/library-curated-load.mjs — loads scripts/library-curated.sql rows via the service role.
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
const env = Object.fromEntries(readFileSync('.env.local', 'utf8').split(/\r?\n/).filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]))
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
// split one "(a,'b''c',null,'{..}'::jsonb)" tuple into values, honouring '' escapes
function fields(line) {
  const s = line.replace(/^\(/, '').replace(/\),?$/, ''), out = []; let i = 0
  while (i < s.length) {
    if (s[i] === "'") { let v = ''; i++; for (;;) { if (s[i] === "'" && s[i + 1] === "'") { v += "'"; i += 2 } else if (s[i] === "'") { i++; break } else v += s[i++] }
      if (s.startsWith('::jsonb', i)) { i += 7; out.push(JSON.parse(v)) } else out.push(v) }
    else { let j = s.indexOf(',', i); if (j < 0) j = s.length; const raw = s.slice(i, j).trim(); out.push(raw === 'null' ? null : Number(raw)); i = j }
    if (s[i] === ',') i++
  }
  return out
}
const rows = readFileSync('scripts/library-curated.sql', 'utf8').split(/\r?\n/).filter(l => l.startsWith('(')).map(fields).map(f => ({
  category_slot: f[0], rank: f[1], title: f[2], author: f[3], isbn13: f[4], ol_work_key: f[5], cover_url: f[6],
  page_count: f[7] != null && f[7] < 40 ? null : f[7],   // Open Library sometimes reports 1–3 pages; store unknown instead
  published_year: f[8], blurb: f[9], spine: f[10] }))
const bad = rows.filter(r => typeof r.title !== 'string' || typeof r.blurb !== 'string' || !r.spine?.c1)
if (bad.length) { console.error('parse problem', bad.slice(0, 2)); process.exit(1) }
const { error } = await sb.from('curated_books').insert(rows)
if (error) { console.error(error); process.exit(1) }
console.log('inserted', rows.length, 'curated books')
