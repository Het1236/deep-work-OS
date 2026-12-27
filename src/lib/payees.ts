// Who the unsorted payments went to. Pure, tested in scripts/test-payees.mts.
// The bank usually names only an account ending, so one name given here sorts many payments.
import type { FinanceCategory, Transaction } from './types.ts'

export type PayeeRule = { match: string; category_id: string; label?: string | null }
export type Payee = {
  key: string
  merchant: string
  name: string
  // The name saved with this payee, if any.
  label: string
  // The bank gave an account ending and nobody has named it yet.
  nameless: boolean
  type: 'expense' | 'income'
  payments: Transaction[]
  unsorted: Transaction[]
  total: number
  suggest: string
}

const ADJUSTMENT = 'Balance adjustment'
const VAGUE = /^(misc|other)$/i
const ACCOUNT = /^x+\d{3,4}$/i

// A note that is only what the bank wrote, so a real name may replace it.
export const isRawNote = (note: string | null | undefined) => !note?.trim() || /^a\/c\b/i.test(note.trim()) || ACCOUNT.test(note.trim())

export const payeeKey = (t: Pick<Transaction, 'type' | 'merchant'>) => `${t.type}:${t.merchant}`

const vagueIds = (cats: FinanceCategory[]) => new Set(cats.filter(c => VAGUE.test(c.name)).map(c => c.id))

// Every payee, newest payment first inside each one.
export function allPayees(txns: Transaction[], cats: FinanceCategory[], rules: PayeeRule[]): Payee[] {
  const vague = vagueIds(cats), open = new Map(cats.filter(c => !c.is_archived).map(c => [c.id, c]))
  const groups = new Map<string, Transaction[]>()
  for (const t of txns) {
    if ((t.type !== 'expense' && t.type !== 'income') || !t.merchant || t.goal_id || t.note === ADJUSTMENT) continue
    const k = payeeKey(t)
    groups.set(k, [...(groups.get(k) ?? []), t])
  }
  return [...groups].map(([key, list]) => {
    const payments = [...list].sort((a, b) => b.txn_date.localeCompare(a.txn_date))
    const { type, merchant } = payments[0] as { type: Payee['type']; merchant: string }
    const rule = rules.find(r => r.match === merchant && open.get(r.category_id)?.kind === type)
    // Filed under Misc on purpose: that is an answer, so stop asking.
    const settled = !!rule && vague.has(rule.category_id)
    const unsorted = settled ? [] : payments.filter(t => !t.category_id || vague.has(t.category_id))
    const used = new Map<string, number>()
    for (const t of payments) if (t.category_id && !vague.has(t.category_id) && open.has(t.category_id)) used.set(t.category_id, (used.get(t.category_id) ?? 0) + 1)
    // Words written on one payment do not name an account, but they do name a shop the bank already named.
    const named = rule?.label || (ACCOUNT.test(merchant) ? null : payments.find(t => !isRawNote(t.note))?.note)
    return {
      key, merchant, type, payments, unsorted,
      label: rule?.label ?? '',
      name: named || merchant.replace(ACCOUNT, m => m.toUpperCase()),
      nameless: !named && ACCOUNT.test(merchant),
      total: Math.round(unsorted.reduce((s, t) => s + Number(t.amount), 0) * 100) / 100,
      suggest: rule?.category_id ?? [...used].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '',
    }
  })
}

// Those with something to sort. The one that clears the most payments comes first.
export const payeesToSort = (txns: Transaction[], cats: FinanceCategory[], rules: PayeeRule[]) =>
  allPayees(txns, cats, rules).filter(p => p.unsorted.length).sort((a, b) => b.unsorted.length - a.unsorted.length || b.total - a.total)

// Payments with no payee at all, like cash. Each one is sorted on its own, so its "payee" is just itself.
export const looseToSort = (txns: Transaction[], cats: FinanceCategory[], kept: Set<string> = new Set()): Payee[] => {
  const vague = vagueIds(cats)
  return txns.filter(t => (t.type === 'expense' || t.type === 'income') && !t.merchant && !t.goal_id && t.note !== ADJUSTMENT && (!t.category_id || vague.has(t.category_id)) && !kept.has(t.id))
    .sort((a, b) => b.txn_date.localeCompare(a.txn_date))
    .map(t => ({ key: `one:${t.id}`, merchant: '', name: isRawNote(t.note) ? 'No name from the bank' : t.note!, label: '', nameless: false, type: t.type as Payee['type'], payments: [t], unsorted: [t], total: Number(t.amount), suggest: '' }))
}

export const isVague = (cats: FinanceCategory[], id: string) => vagueIds(cats).has(id)

// The likeliest categories: what this payee was before, then what is paid in amounts like these, then what is used most.
export function likely(targets: Pick<Transaction, 'id' | 'type' | 'amount' | 'merchant'>[], txns: Transaction[], cats: FinanceCategory[], n = 3): FinanceCategory[] {
  const mine = new Set(targets.map(t => t.id)), score = new Map<string, number>(), type = targets[0]?.type
  for (const t of txns) {
    if (mine.has(t.id) || t.type !== type || !t.category_id || t.note === ADJUSTMENT) continue
    const near = targets.filter(x => Math.abs(Number(t.amount) - Number(x.amount)) <= Math.max(10, Number(x.amount) * .2)).length
    const same = targets.some(x => !!x.merchant && t.merchant === x.merchant)
    score.set(t.category_id, (score.get(t.category_id) ?? 0) + (same ? 50 : 0) + near / targets.length * 3 + 1)
  }
  return cats.filter(c => c.kind === type && !c.is_archived && !VAGUE.test(c.name))
    .sort((a, b) => (score.get(b.id) ?? 0) - (score.get(a.id) ?? 0) || a.sort_order - b.sort_order).slice(0, n)
}

// Loose payments left in Misc on purpose. Kept on this device, because the payment itself has nowhere to say so.
const KEPT = 'lifeos-misc-on-purpose'
export const keptLoose = (): Set<string> => { try { return new Set(JSON.parse(localStorage.getItem(KEPT) ?? '[]')) } catch { return new Set() } }
export const keepLoose = (id: string, keep = true) => { const k = keptLoose(); if (keep) k.add(id); else k.delete(id); try { localStorage.setItem(KEPT, JSON.stringify([...k])) } catch { /* private window */ } }
