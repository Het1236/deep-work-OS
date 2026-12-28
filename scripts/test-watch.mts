// Run: node scripts/test-watch.mts
import { bills, countDue, moneyWatch, morningText } from '../src/lib/phone/watch.ts'
let failed = 0
const eq = (name: string, a: unknown, e: unknown) => { const ok = JSON.stringify(a) === JSON.stringify(e); if (!ok) failed++; console.log(`${ok ? '  ok ' : 'FAIL '} ${name}${ok ? '' : `\n  expected ${JSON.stringify(e)}\n  actual   ${JSON.stringify(a)}`}`) }
/* eslint-disable @typescript-eslint/no-explicit-any */
const T = '2026-12-15'
let n = 0
const tx = (date: string, amount: number, o: any = {}): any => ({ id: `t${String(n++).padStart(3, '0')}`, type: 'expense', amount, txn_date: date, category_id: 'food', account_id: 'k', scope: 'self', note: 'Shop', merchant: null, recurring_id: null, created_at: `${date}T10:00:00Z`, ...o })
const cats: any[] = [{ id: 'food', name: 'Food', kind: 'expense', monthly_budget: 3000 }, { id: 'trav', name: 'Travel', kind: 'expense', monthly_budget: null }]
const wallets: any[] = [{ id: 'k', name: 'Bank', type: 'bank', balance: 150 }, { id: 'c', name: 'Cash', type: 'cash', balance: 40 }]
const run = (txns: any[], o: any = {}) => moneyWatch({ txns, cats, wallets, rules: [], today: T, ...o })
const kinds = (l: any[]) => l.map(w => w.kind)
const usual = Array.from({ length: 9 }, (_, i) => tx(`2026-11-${10 + i}`, 100 + i, { note: `Meal ${i}` }))

eq('nothing to say about a quiet day', run([...usual, tx(T, 120)]), [])
const big = tx(T, 900, { note: 'Dinner', merchant: 'dinner' })
eq('far above normal', run([...usual, big]).map(w => [w.kind, w.title, w.text]), [['big', '₹900 is a lot for Food', 'Dinner. You usually pay about ₹104 there.']])
eq('needs eight payments to know normal', run([...usual.slice(0, 7), big]), [])
eq('a payee who always costs this much is normal', run([...usual, tx('2026-10-20', 850, { merchant: 'dinner' }), big]), [])
eq('two others as large means it is not unusual', run([...usual, tx('2026-11-25', 800), tx('2026-11-28', 950), big]), [])
eq('one other as large still counts', kinds(run([...usual, tx('2026-11-25', 800), big])), ['big'])
eq('small ones are never big', run([...usual, tx(T, 450)]), [])
eq('last week is old news', run([...usual, tx('2026-12-10', 900)]), [])
const a = tx(T, 60, { merchant: 'x' }), at = (m: number) => `${T}T10:${String(m).padStart(2, '0')}:00Z`
eq('paid twice, said once', kinds(run([a, tx(T, 60, { merchant: 'x', created_at: at(3) })])), ['twice'])
eq('same second still counts once', kinds(run([a, tx(T, 60, { merchant: 'x' })])), ['twice'])
eq('an hour apart is two payments', run([a, tx(T, 60, { merchant: 'x', created_at: `${T}T11:30:00Z` })]), [])
eq('another payee is not a repeat', run([a, tx(T, 60, { merchant: 'y', created_at: at(3) })]), [])
eq('corrections and family are left out', run([...usual, tx(T, 5000, { note: 'Balance adjustment' }), tx(T, 5000, { scope: 'family' })]), [])
eq('over budget', run([tx('2026-12-02', 3200)]).map(w => [w.title, w.text]), [['Food is over budget', '₹3,200 of ₹3,000, with 16 days to go.']])
eq('nearly used too early', run([tx('2026-12-02', 2500)]).map(w => w.title), ['₹500 left for Food'])
eq('nearly used at the end is fine', run([tx('2026-12-02', 2500)], { today: '2026-12-28' }), [])
const rule = (o: any = {}): any => ({ id: 'r', type: 'expense', amount: 199, note: 'Recharge', account_id: 'k', frequency: 'monthly', next_run: '2026-12-16', is_active: true, ...o })
eq('bill tomorrow, and not enough for it', run([], { rules: [rule()] }).map(w => w.text), ['Due tomorrow. Bank holds ₹150, so it may fail.'])
eq('a bill next week only shows on the screen', [run([], { rules: [rule({ next_run: '2026-12-22' })] }).length, bills([], [rule({ next_run: '2026-12-22' })], wallets, T).length], [0, 1])
const music = ['2026-09-17', '2026-10-17', '2026-11-16'].map(d => tx(d, 179, { merchant: 'music', note: 'Music' }))
eq('learned bill', bills(music, [], wallets, T).map(b => [b.name, b.due]), [['Music', '2026-12-16']])
eq('not listed twice when you set it up too', bills(music, [rule({ amount: 179, note: 'Music' })], wallets, T).length, 1)
eq('a wallet below zero is shown, not sent', run([], { wallets: [{ id: 'c', name: 'Cash', type: 'cash', balance: -80 }] }).map(w => [w.kind, w.push]), [['minus', false]])

const none = { night: null, heart: null, first: null, leave: null, toSpend: null, start: '', due: [], bills: [], today: T }
eq('empty morning guesses nothing', morningText(none), { title: 'Good morning', text: 'Nothing is planned yet. Open Life OS to choose one thing for today.' })
eq('full morning', morningText({ ...none, night: { asleep: 425, nap: 0 } as any, heart: { diff: 8, high: true }, first: { title: 'Lecture', start: 9 } as any, leave: '8:00 am', toSpend: 220, start: 'Lab report', due: ['A', 'B', 'C'], bills: [{ name: 'Recharge', amount: 199, due: T, short: null }] }),
  { title: 'Good morning. You slept 7h 05m', text: 'Your heart rate at rest was 8 above normal, so take it easier today.\nFirst up: Lecture at 9:00 am, leave by 8:00 am.\nYou wanted to start with: Lab report\nDue: A, B and 1 more\n₹220 to spend today.\nRecharge, ₹199, is due today.' })
// 13 December 2026 is a Sunday
eq('cash count each week from Sunday', [countDue(null, T), countDue('2026-12-13', T), countDue('2026-12-12', T), countDue('2026-12-13', '2026-12-20')], [true, false, true, true])
console.log(failed ? `${failed} FAILED` : 'all passed'); process.exit(failed ? 1 : 0)
