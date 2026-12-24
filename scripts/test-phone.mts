// Run: node scripts/test-phone.mts   (Node 22.18+ strips TS types)
import { isBankPayment, isOrdinaryNumber, signalId } from '../src/lib/phone/sms.ts'
import { groupBackfill, planImport, adjustedSince } from '../src/lib/phone/backfill.ts'
import { healthDecision } from '../src/lib/phone/health.ts'
import { safeNext } from '../src/lib/phone/next.ts'

let failed = 0
function eq(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a === e) console.log(`  ok  ${name}`)
  else { failed++; console.log(`FAIL  ${name}\n      expected ${e}\n      actual   ${a}`) }
}

console.log('what may leave the phone')
const pay = 'A/c XX5678 debited by Rs.90.00 on 10-10-26 and credited to a/c XX0099 (RefNo 100000000001). - KCCBL'
eq('payment', isBankPayment(pay), true)
eq('OTP with debit wording', isBankPayment('Your OTP is 123456, Rs.500 will be debited -SBI'), false)
eq('one-time password', isBankPayment('One Time Password 4455 for Rs 20 debited KCCBL'), false)
eq('friend', isBankPayment('bro I credited 500 to you'), false)
eq('other bank', isBankPayment('HDFC: Rs 500 debited'), false)
eq('bank, no payment', isBankPayment('SBI wishes you a happy Diwali'), false)
eq('bank sender', isOrdinaryNumber('AD-KCCBNK-S'), false)
eq('10 digits', isOrdinaryNumber('98765 43210'), true)
eq('+91', isOrdinaryNumber('+919876543210'), true)
eq('short code', isOrdinaryNumber('567676'), false)
eq('id is fixed', signalId('AD-KCCBNK', 1791000000000, pay), signalId('AD-KCCBNK', 1791000000000, pay))
eq('id changes with time', signalId('A', 1, 'x') === signalId('A', 2, 'x'), false)
eq('id vector (same in Java)', signalId('AD-TEST', 1791000000000, 'नमस्ते Rs.1 debited KCCBL'), 'e7d835785a366119dfdf028da3c102c6a03a5ade2502878c9ef0ee1a628d5bdb')

console.log('catch-up')
const W = [{ id: 'k', name: 'Kalupur', type: 'bank', account_last4: '5678' }, { id: 's', name: 'SBI', type: 'bank', account_last4: '8642' }, { id: 'c', name: 'Cash', type: 'cash', account_last4: null }]
const ctx = { wallets: W, categories: [{ id: 'misc', name: 'Misc', kind: 'expense' as const }, { id: 'oth', name: 'Other', kind: 'income' as const }], rules: [], openLent: [] }
const at = (d: string, t = '10:00') => `2026-${d}T${t}:00.000Z`
const deb = (amt: number, day: string, ref: string, who = 'XX0099') => `A/c XX5678 debited by Rs.${amt}.00 on ${day}-26 and credited to a/c ${who} (RefNo ${ref}). - KCCBL`
const row = (id: string, body: string, when: string, sender = 'AD-KCCBNK') => ({ id, sender, body, received_at: when })
type T = { id: string; type: string; amount: number; account_id: string | null; to_account_id: string | null; txn_date: string; created_at: string; note: string | null; bank_ref?: string | null; category_id?: string | null }
const tx = (o: Partial<T>): T => ({ id: 'x', type: 'expense', amount: 1, account_id: 'k', to_account_id: null, txn_date: '2026-10-10', created_at: at('10-10'), note: null, bank_ref: null, ...o })
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const G = (rows: any[], txns: T[] = []) => groupBackfill(rows, ctx as any, txns as any)

let g = G([row('1', deb(500, '10-10', '111111111'), at('10-10'))])
eq('new payment', [g[0].group, g[0].type, g[0].amount, g[0].accountId], ['new', 'expense', 500, 'k'])
g = G([row('1', deb(500, '10-10', '111111111'), at('10-10'))], [tx({ id: 'h', amount: 500, txn_date: '2026-10-11' })])
eq('typed by hand already', [g[0].group, g[0].match?.id], ['maybe', 'h'])
g = G([row('1', deb(500, '10-10', '111111111'), at('10-10'))], [tx({ amount: 500, note: 'Balance adjustment' })])
eq('a correction is not a match', g[0].group, 'new')
g = G([row('1', deb(500, '10-10', '111111111'), at('10-10'))], [tx({ amount: 500, txn_date: '2026-10-14' })])
eq('four days apart is not a match', g[0].group, 'new')
g = G([row('1', deb(55, '10-10', '111111111'), at('10-10')), row('2', deb(55, '10-10', '111111112'), at('10-10', '11:00'))], [tx({ id: 'h', amount: 55 })])
eq('one typed entry covers one payment', g.map(r => r.group).sort(), ['maybe', 'new'])
g = G([row('1', deb(500, '10-10', '111111111'), at('10-10'))], [tx({ bank_ref: '111111111', amount: 500 })])
eq('same bank reference is done', g[0].group, 'done')
g = G([row('1', deb(500, '10-10', '111111111'), at('10-10'), '9876543210')])
eq('ordinary number is unclear', g[0].group, 'unclear')
g = G([row('1', 'A/c XX9999 debited by Rs.10.00 on 10-10-26 RefNo 1111111 - KCCBL', at('10-10'))])
eq('unknown wallet is unclear', g[0].group, 'unclear')
g = G([row('1', deb(2000, '10-10', '111111111', 'XX8642'), at('10-10')), row('2', 'Dear SBI User, your A/c X8642-credited by Rs.2000 on 10Oct26 transfer from HET Ref No 999999999 -SBI', at('10-10', '10:03'))])
eq('two halves make one transfer', [g.length, g[0].type, g[0].accountId, g[0].toAccountId, g[0].signalIds.length], [1, 'transfer', 'k', 's', 2])

console.log('balances stay put')
const bal = (w: string, txns: T[]) => Math.round(txns.reduce((b, t) => {
  if (t.type === 'income') return t.account_id === w ? b + t.amount : b
  if (t.type === 'expense') return t.account_id === w ? b - t.amount : b
  return b - (t.account_id === w ? t.amount : 0) + (t.to_account_id === w ? t.amount : 0)
}, 1000) * 100) / 100
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function apply(txns: T[], plan: any): T[] {
  const out = txns.flatMap(t => {
    const a = plan.adjustments.find((x: { id: string }) => x.id === t.id)
    return !a ? [t] : a.to ? [{ ...t, type: a.to.type, amount: a.to.amount }] : []
  })
  return [...out, ...plan.inserts]
}
const adj = [
  tx({ id: 'a1', type: 'expense', amount: 17.7, note: 'Balance adjustment', created_at: at('10-03', '20:11') }),
  tx({ id: 'a2', type: 'income', amount: 500, note: 'Balance adjustment', created_at: at('12-06', '03:26') }),
  tx({ id: 'a3', type: 'income', amount: 900, note: 'Balance adjustment', account_id: 's', created_at: at('12-06', '03:27') }),
]
const three = G([
  row('1', deb(100, '02-10', '111111101'), at('10-02')), row('2', deb(250.5 as number, '10-10', '111111102').replace('.5.00', '.50'), at('10-10')),
  row('3', deb(300, '11-11', '111111103', 'XX8642'), at('11-11')), row('4', 'Dear SBI User, your A/c X8642-credited by Rs.300 on 11Nov26 transfer from HET Ref No 999999991 -SBI', at('11-11', '10:02')),
], adj)
let plan = planImport(three, adj as never)
const after = apply(adj, plan)
eq('Kalupur same', bal('k', after), bal('k', adj))
eq('SBI same', bal('s', after), bal('s', adj))
eq('three entries added', plan.inserts.length, 3)
eq('each correction changed once', plan.adjustments.map(a => a.id).sort(), ['a1', 'a2', 'a3'])
const undone = after.filter(t => !plan.inserts.some(i => i.id === t.id)).map(t => { const a = plan.adjustments.find(x => x.id === t.id); return a ? { ...t, type: a.from.type, amount: a.from.amount } : t })
eq('undo restores', [bal('k', undone), bal('s', undone), undone.find(t => t.id === 'a1')?.amount], [bal('k', adj), bal('s', adj), 17.7])
const cr = 'A/C XX5678 IS CREDITED BY RS.500.00 ON 10-10-2026 BY TRANSFER. AVL BAL IS RS.1000.00.INFO: UPI/CR/100000000002/SOMEONE /UBIN -KCCBL'
plan = planImport(G([row('1', cr, at('10-10'))]), adj as never)
eq('correction that lands on zero is removed', plan.adjustments[0].to, null)
eq('zero keeps balance', bal('k', apply(adj, plan)), bal('k', adj))
plan = planImport(G([row('1', cr.replace('500.00', '800.00'), at('10-10'))]), adj as never)
eq('correction can change side', plan.adjustments[0].to, { type: 'expense', amount: 300 })
eq('side change keeps balance', bal('k', apply(adj, plan)), bal('k', adj))
plan = planImport(G([row('1', deb(100, '20-12', '111111109'), at('12-20'))]), adj as never)
eq('after the last correction, balance moves', [plan.adjustments.length, bal('k', apply(adj, plan)) - bal('k', adj)], [0, -100])
eq('late live payment before a correction', adjustedSince('k', at('12-05'), adj as never), true)
eq('payment after it', adjustedSince('k', at('12-07'), adj as never), false)

console.log('silence alarm')
const now = Date.parse(at('12-20'))
const dev = (h: number, sms = true, alerted: string | null = null) => ({ last_seen_at: new Date(now - h * 3600e3).toISOString(), sms_permission: sms, alerted_at: alerted })
eq('fine', healthDecision(dev(7), now), null)
eq('quiet a day', healthDecision(dev(25), now), 'alert')
eq('permission lost', healthDecision(dev(1, false), now), 'alert')
eq('told once', healthDecision(dev(60, true, at('12-19')), now), null)
eq('back', healthDecision(dev(1, true, at('12-19')), now), 'recovered')

console.log('after sign-in')
eq('phone page', safeNext('/m?v=money'), '/m?v=money')
eq('nothing', safeNext(null), '/')
eq('other site', safeNext('https://evil.example'), '/')
eq('two slashes', safeNext('//evil.example'), '/')
eq('backslash', safeNext('/\\evil.example'), '/')
eq('at sign', safeNext('@evil.example'), '/')
eq('login loop', safeNext('/login'), '/')

if (failed) { console.log(`\n${failed} failed`); process.exit(1) } else console.log('\nall passed')
