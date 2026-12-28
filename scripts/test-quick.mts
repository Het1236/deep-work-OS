// Run: node scripts/test-quick.mts
import { bankTwin, makeKit, press, typedTwin } from '../src/lib/phone/quick.ts'
let failed = 0
const eq = (name: string, a: unknown, e: unknown) => { const ok = JSON.stringify(a) === JSON.stringify(e); if (!ok) failed++; console.log(`${ok ? '  ok ' : 'FAIL '} ${name}${ok ? '' : `\n  expected ${JSON.stringify(e)}\n  actual   ${JSON.stringify(a)}`}`) }
/* eslint-disable @typescript-eslint/no-explicit-any */
const type = (keys: string) => [...keys].reduce((s, k) => press(s, k === '<' ? 'back' : k), '')
eq('number pad', ['120', '.5', '12.345', '007', '1..2', '12345678', '45<', '0.05', '<'].map(type), ['120', '0.5', '12.34', '7', '1.2', '1234567', '4', '0.05', ''])
const T = '2026-12-27T10:00:00Z', at = (m: number) => new Date(Date.parse(T) + m * 60_000).toISOString()
const tx = (id: string, o: any = {}): any => ({ id, type: 'expense', amount: 120, account_id: 'k', source: 'manual', bank_ref: null, goal_id: null, recurring_id: null, note: '', created_at: at(0), ...o })
const sms = { type: 'expense', walletId: 'k', amount: 120, at: T }
eq('message finds the typed payment, nearest first', typedTwin([tx('far', { created_at: at(60) }), tx('near', { created_at: at(-3) })], sms)?.id, 'near')
eq('message ignores what is not the same payment', [{ amount: 121 }, { account_id: 'cash' }, { type: 'income' }, { source: 'sms' }, { bank_ref: '9' }, { created_at: at(-91) }, { note: 'Balance adjustment' }, { goal_id: 'g' }, { recurring_id: 'r' }].map(o => typedTwin([tx('x', o)], sms)?.id ?? null), Array(9).fill(null))
const draft: any = { type: 'expense', walletId: 'k', amount: 120 }
eq('typing finds the bank payment', bankTwin([tx('b', { source: 'sms', created_at: at(-10) })], { at: T, draft }, [])?.id, 'b')
eq('a second equal payment is not matched to the first', bankTwin([tx('b', { source: 'sms' })], { at: T, draft }, ['b']), undefined)
eq('typed ones do not match each other', bankTwin([tx('b')], { at: T, draft }, []), undefined)
const cats: any[] = [['food', 'Food'], ['fuel', 'Fuel'], ['misc', 'Misc'], ['pay', 'Salary', 'income'], ['old', 'Old', 'expense', true]].map(([id, name, kind = 'expense', is_archived = false], i) => ({ id, name, kind, is_archived, sort_order: i }))
eq('most used first, no Misc or closed on top', makeKit({ cats, wallets: [], txns: [tx('1', { category_id: 'fuel' }), tx('2', { category_id: 'fuel' }), tx('3', { category_id: 'food' })] }).top, { expense: ['fuel', 'food'], income: ['pay'] })
console.log(failed ? `${failed} FAILED` : 'all passed'); process.exit(failed ? 1 : 0)
