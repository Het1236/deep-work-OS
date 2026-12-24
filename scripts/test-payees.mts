// Run: node scripts/test-payees.mts
import { allPayees, isRawNote, payeesToSort } from '../src/lib/payees.ts'
import { lifeScore } from '../src/lib/life-score.ts'
import { indiaClock, indiaDate } from '../src/lib/dates.ts'
import { localYmd } from '../src/lib/nutrition.ts'
import { filePayments } from '../src/lib/autolog/category.ts'

let failed = 0
function eq(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a === e) console.log(`  ok  ${name}`)
  else { failed++; console.log(`FAIL  ${name}\n      expected ${e}\n      actual   ${a}`) }
}
/* eslint-disable @typescript-eslint/no-explicit-any */
const cats: any[] = [['food', 'Food & Dining', 'expense'], ['fuel', 'Fuel', 'expense'], ['misc', 'Misc', 'expense'], ['other', 'Other', 'income'], ['gift', 'Gifts', 'income'], ['old', 'Closed', 'expense', true]].map(([id, name, kind, is_archived = false]) => ({ id, name, kind, is_archived }))
let n = 0
const tx = (merchant: string | null, category_id: string | null, o: any = {}): any => ({ id: `t${n++}`, type: 'expense', amount: 100, merchant, category_id, note: merchant && `a/c ${merchant.toUpperCase()}`, txn_date: '2026-12-01', goal_id: null, ...o })

console.log('payees to sort')
const list = [tx('xx1111', 'misc'), tx('xx1111', null, { txn_date: '2026-12-09', amount: 50.5 }), tx('xx2222', 'misc', { amount: 900 }), tx('xx3333', 'food'), tx(null, 'misc'), tx('xx4444', 'misc', { type: 'transfer' }), tx('xx5555', 'misc', { note: 'Balance adjustment' }), tx('xx6666', 'misc', { goal_id: 'g' })]
const g = payeesToSort(list, cats, [])
eq('most payments first; sorted, moved, corrections and goals left out', g.map(p => p.merchant), ['xx1111', 'xx2222'])
eq('newest first, exact total', [g[0].payments[0].txn_date, g[0].total, g[0].name, g[0].nameless], ['2026-12-09', 150.5, 'XX1111', true])
eq('filed under Misc on purpose is not asked again', payeesToSort(list, cats, [{ match: 'xx1111', category_id: 'misc' }]).map(p => p.merchant), ['xx2222'])
const known = payeesToSort(list, cats, [{ match: 'xx1111', category_id: 'fuel', label: 'Petrol pump' }])[0]
eq('a remembered payee is prefilled', [known.suggest, known.name, known.nameless], ['fuel', 'Petrol pump', false])
eq('suggests what it was before', payeesToSort([tx('a', 'food'), tx('a', 'food'), tx('a', 'fuel'), tx('a', 'misc')], cats, [])[0].suggest, 'food')
eq('never suggests a closed category', payeesToSort([tx('a', 'old'), tx('a', 'misc')], cats, [{ match: 'a', category_id: 'old' }])[0].suggest, '')
const both = payeesToSort([tx('xx1111', 'misc'), tx('xx1111', 'other', { type: 'income' })], cats, [{ match: 'xx1111', category_id: 'food' }])
eq('money in and out stay apart', both.map(p => [p.type, p.suggest]).sort(), [['expense', 'food'], ['income', '']])
eq('all payees keeps sorted ones', allPayees(list, cats, []).some(p => p.merchant === 'xx3333'), true)
eq('raw notes', ['a/c XX1111', 'XX1111', '', null, 'Chai', 'Petrol pump (XX1111)'].map(isRawNote), [true, true, true, true, false, false])

console.log('saving')
function fake(missing = 0) {
  const log: any[] = []
  const from = (table: string) => {
    const q: any = { table }
    const p: any = {
      update: (v: any) => { q.update = v; return p }, upsert: (v: any) => { q.upsert = v; return p }, eq: (k: string, v: any) => { q[k] = v; return p }, in: (k: string, v: any) => { q[k] = v; return p }, select: () => p,
      then: (f: any) => { log.push(q); return Promise.resolve({ data: (q.id ?? []).slice(missing).map((id: string) => ({ id })), error: null }).then(f) },
    }
    return p
  }
  return { log, from }
}
const pays = [tx('xx1111', 'misc', { id: 'a' }), tx('xx1111', 'misc', { id: 'b', note: 'Birthday cake' })]
let db = fake()
await filePayments(db, 'me', pays, 'food', 'Canteen', true)
eq('only bank text is renamed', db.log.filter(q => q.table === 'transactions').map(q => [q.id, q.update, q.user_id]), [[['a'], { category_id: 'food', note: 'Canteen' }, 'me'], [['b'], { category_id: 'food' }, 'me']])
eq('remembered once', db.log.filter(q => q.upsert).map(q => q.upsert), [{ user_id: 'me', match: 'xx1111', category_id: 'food', label: 'Canteen' }])
db = fake()
await filePayments(db, 'me', pays, 'food', '', false)
eq('not remembered when told not to', db.log.some(q => q.upsert), false)
db = fake()
await filePayments(db, 'me', Array.from({ length: 230 }, (_, i) => tx('m', 'misc', { id: `x${i}` })), 'food', '', true)
eq('long lists go in parts', db.log.filter(q => q.table === 'transactions').map(q => q.id.length), [100, 100, 30])
eq('a payment that did not change is reported', await filePayments(fake(1), 'me', pays, 'food', '', true).then(() => 'silent', () => 'told'), 'told')

console.log('life score')
eq('all four parts', lifeScore({ focus: 100, habits: 50, money: 80, goals: 20 }), 68)
eq('empty parts do not pull it down', lifeScore({ focus: null, habits: null, money: 100, goals: 100 }), 100)
eq('a real zero still counts', lifeScore({ focus: 0, habits: null, money: 100, goals: null }), 45)
eq('one part is not a score', lifeScore({ focus: null, habits: null, money: 100, goals: null }), null)

console.log('days in India')
const late = new Date('2026-12-24T20:00:00Z') // 1:30 am on the 25th in India
eq('after midnight is the new day', [indiaDate(late), localYmd(indiaClock(late)), indiaClock(late).getHours()], ['2026-12-25', '2026-12-25', 1])

console.log(failed ? `\n${failed} FAILED` : '\nall passed'); process.exit(failed ? 1 : 0)
