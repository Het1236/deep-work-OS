// Catch-up: sorts old bank messages into groups, and works out how to add them
// without moving today's balances. Pure, so scripts/test-phone.mts can prove the money adds up.
import type { ClassifyCtx } from '../autolog/classify.ts'
import type { Transaction } from '../types.ts'
import { classify } from '../autolog/classify.ts'
import { isNoise, parseBankSms } from '../autolog/parse.ts'
import { isOrdinaryNumber } from './sms.ts'

export type BackfillSignal = { id: string; sender: string | null; body: string; received_at: string }
export type BackfillGroup = 'new' | 'maybe' | 'unclear' | 'done'
export type BackfillRow = {
  id: string
  signalIds: string[]
  at: string
  group: BackfillGroup
  why: string | null
  type: 'income' | 'expense' | 'transfer'
  amount: number
  date: string
  accountId: string | null
  toAccountId: string | null
  categoryId: string | null
  merchant: string | null
  note: string
  ref: string | null
  match: { id: string; note: string | null; date: string; amount: number } | null
}

const ADJUSTMENT = 'Balance adjustment'
const r2 = (n: number) => Math.round(n * 100) / 100
const days = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000

// Money out of or into one wallet, whatever kind of entry it is.
function touches(t: Transaction, wallet: string, out: boolean): boolean {
  if (t.type === 'income') return !out && t.account_id === wallet
  if (t.type === 'expense') return out && t.account_id === wallet
  return out ? t.account_id === wallet : t.to_account_id === wallet
}

export function groupBackfill(signals: BackfillSignal[], ctx: ClassifyCtx, txns: Transaction[]): BackfillRow[] {
  const refs = new Set(txns.map(t => t.bank_ref).filter(Boolean))
  const rows: BackfillRow[] = []
  for (const s of [...signals].sort((a, b) => a.received_at.localeCompare(b.received_at))) {
    const p = isNoise(s.body) ? null : parseBankSms(s.body)
    const row: BackfillRow = {
      id: s.id, signalIds: [s.id], at: s.received_at, group: 'unclear', why: null,
      type: p?.direction === 'credit' ? 'income' : 'expense', amount: p?.amount ?? 0,
      date: p?.date ?? s.received_at.slice(0, 10), accountId: null, toAccountId: null, categoryId: null,
      merchant: null, note: p?.counterparty ?? p?.narration ?? s.body.slice(0, 80), ref: p?.ref ?? null, match: null,
    }
    rows.push(row)
    if (!p) { row.why = 'Could not read this message'; continue }
    if (isOrdinaryNumber(s.sender ?? '')) { row.why = 'Sent from an ordinary phone number. Could be a scam'; continue }
    if (p.ref && refs.has(p.ref)) { row.group = 'done'; continue }
    const d = classify(p, s.body, ctx)
    if (d.kind === 'review') { row.why = d.reason; continue }
    if (p.ref) refs.add(p.ref)
    Object.assign(row, { group: 'new', type: d.type, accountId: d.accountId, toAccountId: d.toAccountId, categoryId: d.categoryId, merchant: d.merchant, note: d.note })
  }

  // The two halves of a transfer between my own banks, within 15 minutes.
  const gone = new Set<string>()
  for (const a of rows) {
    if (a.group !== 'new' || a.type !== 'expense' || gone.has(a.id)) continue
    const b = rows.find(x => x.group === 'new' && x.type === 'income' && !gone.has(x.id) && x.amount === a.amount &&
      x.accountId !== a.accountId && Math.abs(Date.parse(x.at) - Date.parse(a.at)) <= 15 * 60_000)
    if (!b) continue
    gone.add(b.id)
    Object.assign(a, { type: 'transfer', toAccountId: b.accountId, categoryId: null, merchant: null, note: 'Self transfer', signalIds: [a.id, b.id] })
  }

  // Already typed by hand, or logged from an order email. One entry can explain only one payment.
  const used = new Set<string>()
  const out = rows.filter(r => !gone.has(r.id))
  for (const r of out) {
    if (r.group !== 'new' || !r.accountId) continue
    const hit = txns
      .filter(t => !used.has(t.id) && !t.bank_ref && t.note !== ADJUSTMENT && r2(Number(t.amount)) === r.amount && days(t.txn_date, r.date) <= 2)
      .filter(t => touches(t, r.accountId!, r.type !== 'income'))
      .sort((x, y) => days(x.txn_date, r.date) - days(y.txn_date, r.date))[0]
    if (!hit) continue
    used.add(hit.id)
    r.group = 'maybe'
    r.match = { id: hit.id, note: hit.note, date: hit.txn_date, amount: Number(hit.amount) }
  }
  return out
}

type Side = { type: 'income' | 'expense'; amount: number }
export type ImportPlan = {
  inserts: (Pick<Transaction, 'id' | 'type' | 'amount' | 'category_id' | 'account_id' | 'to_account_id' | 'txn_date' | 'note' | 'merchant' | 'bank_ref' | 'created_at'> & { signal_ids: string[] })[]
  adjustments: { id: string; wallet: string; date: string; from: Side; to: Side | null }[]
}

const correctionsOf = (wallet: string, txns: Transaction[]) => txns
  .filter(t => t.note === ADJUSTMENT && t.account_id === wallet && (t.type === 'income' || t.type === 'expense'))
  .sort((a, b) => a.created_at.localeCompare(b.created_at))

// True when the wallet was corrected by hand after this payment, so the correction already includes it.
export function adjustedSince(wallet: string, at: string, txns: Transaction[]): boolean {
  return correctionsOf(wallet, txns).some(t => Date.parse(t.created_at) > Date.parse(at))
}

// Adds the payments. The first correction made after each one gives the same amount back.
export function planImport(rows: BackfillRow[], txns: Transaction[]): ImportPlan {
  const value = new Map<string, number>()
  const seen = new Map<string, Transaction>()
  const shift = (wallet: string | null, delta: number, at: string) => {
    if (!wallet) return
    const c = correctionsOf(wallet, txns).find(t => Date.parse(t.created_at) > Date.parse(at))
    if (!c) return
    seen.set(c.id, c)
    const was = value.get(c.id) ?? (c.type === 'income' ? 1 : -1) * Number(c.amount)
    value.set(c.id, r2(was - delta))
  }
  const inserts = rows.map(r => {
    if (r.type === 'income') shift(r.accountId, r.amount, r.at)
    else { shift(r.accountId, -r.amount, r.at); if (r.type === 'transfer') shift(r.toAccountId, r.amount, r.at) }
    return {
      id: crypto.randomUUID(), type: r.type, amount: r.amount, category_id: r.categoryId, account_id: r.accountId,
      to_account_id: r.toAccountId, txn_date: r.date, note: r.note, merchant: r.merchant, bank_ref: r.ref,
      created_at: new Date(r.at).toISOString(), signal_ids: r.signalIds,
    }
  })
  const adjustments = [...value].map(([id, v]) => {
    const t = seen.get(id)!
    return {
      id, wallet: t.account_id!, date: t.txn_date, from: { type: t.type as Side['type'], amount: Number(t.amount) },
      to: v === 0 ? null : { type: (v > 0 ? 'income' : 'expense') as Side['type'], amount: Math.abs(v) },
    }
  })
  return { inserts, adjustments }
}
