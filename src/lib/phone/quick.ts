// Adding a payment in a few taps, and making sure it is not counted again when the bank message for it arrives.
import type { FinanceAccount, FinanceCategory, Transaction } from '../types.ts'
import type { EntryDraft } from './compute.ts'
import { likely } from '../payees.ts'

// `id` becomes the payment's own id, so sending it twice can never add it twice.
export type QuickPay = { id: string; at: string; draft: EntryDraft }
// `before` is set when the bank had already added this payment, and only its category was filled in.
export type QuickSaved = { tx: Transaction; before: Transaction | null }

export const SAME_MS = 90 * 60_000
const ADJUSTMENT = 'Balance adjustment'
const same = (t: Transaction, type: string, wallet: string, amount: number, at: number) => t.type === type && t.account_id === wallet
  && Math.abs(Number(t.amount) - amount) < .005 && Math.abs(Date.parse(t.created_at) - at) <= SAME_MS && !t.goal_id && !t.recurring_id && t.note !== ADJUSTMENT
const nearest = (list: Transaction[], at: number) => list.sort((a, b) => Math.abs(Date.parse(a.created_at) - at) - Math.abs(Date.parse(b.created_at) - at))[0] as Transaction | undefined

/** A bank message arrived: the payment typed by hand for the same money, if there is one. */
export function typedTwin(txns: Transaction[], m: { type: string; walletId: string; amount: number; at: string }): Transaction | undefined {
  const at = Date.parse(m.at)
  return nearest(txns.filter(t => t.source === 'manual' && !t.bank_ref && same(t, m.type, m.walletId, m.amount, at)), at)
}

/** Typing by hand: the payment a bank message already added. `mine` are ones typed or matched before, which are other payments. */
export function bankTwin(txns: Transaction[], p: Pick<QuickPay, 'at' | 'draft'>, mine: string[]): Transaction | undefined {
  const at = Date.parse(p.at)
  return nearest(txns.filter(t => t.source === 'sms' && !mine.includes(t.id) && same(t, p.draft.type, p.draft.walletId, p.draft.amount, at)), at)
}

/** One press on the number pad. At most seven digits and two decimals. */
export function press(s: string, key: string): string {
  if (key === 'back') return s.slice(0, -1)
  const next = key === '.' && !s ? '0.' : s === '0' && key !== '.' ? key : s + key
  return /^\d{1,7}(\.\d{0,2})?$/.test(next) ? next : s
}

// What the screen needs to open at once, before anything has loaded.
export type Kit = { cats: FinanceCategory[]; wallets: Pick<FinanceAccount, 'id' | 'name' | 'type'>[]; top: Record<'expense' | 'income', string[]> }
export const makeKit = (m: { cats: FinanceCategory[]; wallets: FinanceAccount[]; txns: Transaction[] }): Kit => {
  const top = (type: 'expense' | 'income') => likely([{ id: '', type, amount: 0, merchant: null }], m.txns, m.cats, 6).map(c => c.id)
  return { cats: m.cats.filter(c => !c.is_archived), wallets: m.wallets.map(({ id, name, type }) => ({ id, name, type })), top: { expense: top('expense'), income: top('income') } }
}

const read = <T,>(key: string, none: T): T => { try { return JSON.parse(localStorage.getItem(key) ?? 'null') ?? none } catch { return none } }
const write = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* storage is full or blocked */ } }
export const kit = { get: () => read<Kit | null>('lifeos.phone.quick', null), set: (k: Kit) => write('lifeos.phone.quick', k) }
export const lastWallet = { get: () => read<string>('lifeos.phone.wallet', ''), set: (id: string) => write('lifeos.phone.wallet', id) }
export const mine = { get: () => read<string[]>('lifeos.phone.typed', []), add: (id: string) => write('lifeos.phone.typed', [...mine.get(), id].slice(-60)) }
export const kept = {
  get: () => read<QuickPay[]>('lifeos.phone.pays', []),
  add: (p: QuickPay) => { write('lifeos.phone.pays', [...kept.get(), p]); return kept.get().some(x => x.id === p.id) },
  drop: (id: string) => write('lifeos.phone.pays', kept.get().filter(p => p.id !== id)),
}

let sending: Promise<number> | null = null
/** Sends payments that were kept while there was no internet. Returns how many were saved. */
export const sendKept = (add: (p: QuickPay, mine: string[]) => Promise<QuickSaved>) => sending ??= (async () => {
  let n = 0
  try { for (const p of kept.get()) { const r = await add(p, mine.get()); mine.add(r.tx.id); kept.drop(p.id); n++ } }
  catch (e) { console.error('kept payments', e) } finally { sending = null }
  return n
})()
