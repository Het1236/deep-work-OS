// node scripts/library-dev-fixture.mjs — snapshot of the library for the dev-only /dev/library page (git-ignored output).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
const env = Object.fromEntries(readFileSync('.env.local', 'utf8').split(/\r?\n/).filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]))
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
const uid = '24b299d4-9ef2-420d-b7ff-39a547e628b0'
const [c, b, k] = await Promise.all([
  sb.from('lib_categories').select('id,slot,name,emoji,object_kind,keywords').eq('user_id', uid).order('slot'),
  sb.from('books').select('*, book_authors(position, authors(name))').eq('user_id', uid),
  sb.from('curated_books').select('*').order('category_slot').order('rank'),
])
const books = b.data.map(x => ({ ...x, authors: x.book_authors.sort((p, q) => p.position - q.position).map(a => a.authors.name), book_authors: undefined }))
mkdirSync('public/dev', { recursive: true })
writeFileSync('public/dev/library-fixture.json', JSON.stringify({ categories: c.data, books, curated: k.data }))
console.log('fixture:', c.data.length, 'genres,', books.length, 'books,', k.data.length, 'curated')
