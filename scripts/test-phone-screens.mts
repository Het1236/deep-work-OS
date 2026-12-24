// Run: node scripts/test-phone-screens.mts
import { allowance, weekBars, payCards, dialEvents, eventAt, repeats, weekStory, noticed, clock, rupees, entries, exact, flow, sameAlready, walletChange } from '../src/lib/phone/compute.ts'
import { accountBalance } from '../src/lib/finance.ts'
import { answer, checkQuery } from '../src/lib/phone/ask.ts'

let failed = 0
function eq(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a === e) console.log(`  ok  ${name}`)
  else { failed++; console.log(`FAIL  ${name}\n      expected ${e}\n      actual   ${a}`) }
}
/* eslint-disable @typescript-eslint/no-explicit-any */
const T = '2026-12-23'
let n = 0
const tx = (date: string, amount: number, o: any = {}): any => ({ id: `t${n++}`, type: 'expense', amount, txn_date: date, category_id: 'food', scope: 'self', note: null, merchant: null, ...o })
const cats: any[] = [{ id: 'food', name: 'Food & Dining', kind: 'expense', monthly_budget: 3000, sort_order: 0 }, { id: 'trav', name: 'Travel', kind: 'expense', monthly_budget: null, sort_order: 1 }, { id: 'edu', name: 'Education', kind: 'expense', monthly_budget: 0, sort_order: 2 }, { id: 'misc', name: 'Misc', kind: 'expense', monthly_budget: null, sort_order: 3 }]
const wal: any[] = [{ balance: 900 }, { balance: 900 }]

console.log('what you can spend')
// 3000 - 1200 = 1800 left this morning, 9 days including today → 200 a day
let a = allowance(cats, wal, [tx('2026-12-02', 1200), tx(T, 80), tx(T, 500, { category_id: 'trav' }), tx('2026-11-30', 999), tx('2026-12-05', 700, { scope: 'family' })], T)
eq('from budgets', [a.perDay, a.todayLeft, a.basis, a.names, a.until, a.overBy], [200, 120, 'budget', ['Food & Dining'], '2026-12-31', 0])
a = allowance(cats, wal, [tx('2026-12-02', 3500)], T)
eq('over budget is never a negative allowance', [a.perDay, a.todayLeft, a.overBy], [0, 0, 500])
a = allowance(cats, wal, [tx('2026-12-02', 1200), tx(T, 250)], T)
eq('over for today', a.todayLeft, -50)
a = allowance(cats.map(c => ({ ...c, monthly_budget: null })), wal, [], T)
eq('no budgets → wallets', [a.basis, a.perDay], ['wallets', 200])
eq('last day of month', allowance(cats, wal, [], '2026-12-31').perDay, 3000)
eq('minus sign', rupees(-1234), '−₹1,234')
const bars = weekBars([tx(T, 80), tx(T, 5000, { note: 'Balance adjustment' }), tx('2026-12-17', 10), tx('2026-12-16', 99)], T)
eq('week bars skip corrections', [bars.length, bars[0].total, bars[6].total, bars[6].label], [7, 10, 80, 'Today'])

console.log('cards')
const pay = tx(T, 55, { id: 'p', merchant: 'xx4417', category_id: 'misc', note: 'a/c XX4417' })
const cards = payCards([{ transaction_id: 'p' }, { transaction_id: 'p' }, { transaction_id: null }] as any, [pay, tx('2026-12-01', 50, { category_id: 'trav' }), tx('2026-12-02', 52, { category_id: 'trav' }), tx('2026-12-02', 900)], cats)
eq('one card, best guess first, no Misc', [cards.length, cards[0].choices.map(c => c.id)], [1, ['trav', 'food', 'edu']])

console.log('day')
const ev = dialEvents({ blocks: [{ start: '05:00', end: '06:30', kind: 'routine', title: 'Morning' }, { start: '16:30', end: '17:30', kind: 'travel', title: 'To campus' }, { start: '17:30', end: '18:30', kind: 'lift', title: 'Pull day' }, { start: '22:00', end: '05:00', kind: 'sleep', title: 'Sleep' }] } as any)
eq('leave by', ev[2].sub.startsWith('Leave by 4:30 pm'), true)
eq('asleep at 2 am', eventAt(ev, 2).now?.title, 'Sleep')
eq('asleep at 11 pm', eventAt(ev, 23).now?.title, 'Sleep')
eq('free at noon, then', [eventAt(ev, 12).now, eventAt(ev, 12).next?.title], [null, 'To campus'])
eq('no plan', eventAt(dialEvents(null), 9), { now: null, next: null })
eq('clock', [clock(0), clock(12), clock(13.5), clock(23.999)], ['12:00 am', '12:00 pm', '1:30 pm', '12:00 am'])

console.log('repeating payments')
const m = { merchant: 'spotify india', note: 'Spotify' }
eq('monthly', repeats([tx('2026-09-28', 179, m), tx('2026-10-28', 179, m), tx('2026-11-28', 179, m)], T), [{ name: 'Spotify', amount: 179, due: '2026-12-28' }])
eq('weekly is not monthly', repeats([tx('2026-12-01', 179, m), tx('2026-12-08', 179, m), tx('2026-12-15', 179, m)], T), [])

console.log('week story')
eq('nothing recorded, no scenes', weekStory([], cats, [], [], T), [])
const st = weekStory([tx('2026-12-12', 500), tx('2026-12-20', 300)], cats, [{ date: '2026-12-21', title: 'Pull', minutes: 50, kg: 4000, km: 0 }], [{ date: '2026-12-22', minutes: 90 }], T)
eq('three scenes', st.map(s => s.title), ['You spent ₹200 less on food', 'You trained on 1 day', 'Tuesday was your clearest day'])

console.log('evening')
const H = (id: string, name: string): any => ({ id, name })
const no = noticed({ txns: [tx(T, 80)], meals: [], proteinGoal: 135, trained: [{ date: T, title: 'Pull', minutes: 50, kg: 1, km: 0 }], focus: [{ date: T, minutes: 60 }], tasksDone: [], habits: [H('1', 'Gym'), H('2', '90-min Deep Work Block'), H('3', '90-min Deep Work Block'), H('4', 'Deep Work Book Reading')], logs: [], journal: false, today: T })
eq('proof only where there is proof', no.habits.map(h => [h.habit.name, h.because]), [['Gym', 'You trained today'], ['90-min Deep Work Block', null], ['Deep Work Book Reading', null]])

console.log('ask')
eq('refuses unknown', checkQuery({ metric: 'delete everything' }, [], T), null)
eq('fixes dates', checkQuery({ metric: 'spent', from: '2027-01-01', to: '2026-12-01', category: 'travel' }, ['Travel'], T), { metric: 'spent', from: '2026-12-01', to: T, category: 'Travel', text: null })
eq('adds up', answer(checkQuery({ metric: 'spent', from: '2026-12-01', to: T }, [], T)!, [{ date: T, title: 'a', value: 100 }, { date: T, title: 'b', value: 50.4 }]).headline, '₹150')
eq('nothing', answer(checkQuery({ metric: 'spent' }, [], T)!, []).headline, 'Nothing found')

console.log('adding and editing by hand')
const k = { account_id: 'k' }, all = [
  tx(T, 80.5, { ...k, note: 'Chai', created_at: '2' }), tx(T, 1200, { ...k, type: 'income', note: 'Allowance', created_at: '3' }), tx('2026-12-20', 300, { ...k, to_account_id: 'c', type: 'transfer', category_id: null, created_at: '1' }),
  tx('2026-12-19', 500, { ...k, type: 'lend', person: 'Rohan', category_id: null, created_at: '1' }), tx('2026-12-22', 200, { account_id: null, to_account_id: 'c', type: 'repayment', person: 'Rohan', category_id: null, created_at: '1' }),
]
for (const w of ['k', 'c']) eq(`wallet ${w} agrees with the website`, all.reduce((s, t) => s + walletChange(t, w), 0), accountBalance({ id: w, opening_balance: 0 } as any, all))
eq('newest first', entries(all, cats, '', '').map(t => t.note ?? t.type), ['Allowance', 'Chai', 'repayment', 'transfer', 'lend'])
eq('search by name, category, person and amount', ['chai', 'dining', 'ROHAN', '₹1,200', 'zzz'].map(q => entries(all, cats, q, '').length), [1, 2, 2, 1, 0])
eq('one wallet, both sides of a move', entries(all, cats, '', 'c').length, 2)
eq('signs', all.map(flow), ['−', '+', '', '−', '+'])
eq('paise only when there are some', [exact(80.5), exact(1200), exact(-15.34)], ['₹80.50', '₹1,200', '−₹15.34'])
const draft: any = { type: 'expense', amount: 80.5, walletId: 'k', toId: '', date: '2026-12-21', categoryId: 'food', note: '', family: false }
eq('warns about the same payment', [sameAlready(all, draft)?.note, sameAlready(all, { ...draft, date: '2026-12-20' }), sameAlready(all, { ...draft, walletId: 'c' })], ['Chai', undefined, undefined])

if (failed) { console.log(`\n${failed} failed`); process.exit(1) } else console.log('\nall passed')
