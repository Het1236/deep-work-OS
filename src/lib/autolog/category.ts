import type { Transaction } from '../types.ts'
import { isRawNote, type PayeeRule } from '../payees.ts'

// Files payments under a category and remembers the payee.
// Works with the admin client (Telegram, phone notification) or a signed-in one (app screens).
/* eslint-disable @typescript-eslint/no-explicit-any */

// The next payment to this payee is filed the same way by itself.
export async function rememberPayee(client: any, userId: string, merchant: string, categoryId: string, label?: string | null) {
  const { error } = await client.from('merchant_rules')
    .upsert({ user_id: userId, match: merchant, category_id: categoryId, ...(label ? { label } : {}) }, { onConflict: 'user_id,match' })
  if (error) throw error
}

export async function applyCategory(client: any, userId: string, tx: Pick<Transaction, 'id' | 'merchant'>, categoryId: string, label?: string | null) {
  const { error } = await client.from('transactions')
    .update({ category_id: categoryId, ...(label ? { note: label } : {}) }).eq('id', tx.id).eq('user_id', userId)
  if (error) throw error
  if (tx.merchant) await rememberPayee(client, userId, tx.merchant, categoryId, label)
  await client.from('inbound_signals').update({ status: 'logged' }).eq('transaction_id', tx.id).eq('status', 'needs_review')
}

// Many payments to one payee at once. A name replaces only what the bank wrote, never the user's own words.
// Safe to repeat if it stops half way.
export async function filePayments(client: any, userId: string, txs: Pick<Transaction, 'id' | 'merchant' | 'note'>[], categoryId: string, name: string, remember: boolean) {
  const label = name.trim()
  const change = async (list: typeof txs, set: Record<string, string>) => {
    for (let i = 0; i < list.length; i += 100) {
      const ids = list.slice(i, i + 100).map(t => t.id)
      const { data, error } = await client.from('transactions').update(set).in('id', ids).eq('user_id', userId).select('id')
      if (error) throw error
      if ((data ?? []).length !== ids.length) throw new Error('Some payments did not change. Refresh and try again')
      const { error: e2 } = await client.from('inbound_signals').update({ status: 'logged' }).in('transaction_id', ids).eq('status', 'needs_review')
      if (e2) throw e2
    }
  }
  await change(txs.filter(t => label && isRawNote(t.note)), { category_id: categoryId, note: label })
  await change(txs.filter(t => !label || !isRawNote(t.note)), { category_id: categoryId })
  if (remember && txs[0]?.merchant) await rememberPayee(client, userId, txs[0].merchant, categoryId, label)
}

// Puts payments, and what was remembered about their payee, back as they were before filePayments.
export async function unfilePayments(client: any, userId: string, before: Pick<Transaction, 'id' | 'merchant' | 'category_id' | 'note'>[], rule: PayeeRule | null) {
  const groups = new Map<string, typeof before>()
  for (const t of before) { const k = JSON.stringify([t.category_id, t.note]); groups.set(k, [...(groups.get(k) ?? []), t]) }
  for (const list of groups.values()) {
    const { error } = await client.from('transactions').update({ category_id: list[0].category_id, note: list[0].note }).in('id', list.map(t => t.id)).eq('user_id', userId)
    if (error) throw error
  }
  const merchant = before[0]?.merchant
  if (!merchant) return
  const { error } = rule
    ? await client.from('merchant_rules').upsert({ user_id: userId, match: merchant, category_id: rule.category_id, label: rule.label ?? null }, { onConflict: 'user_id,match' })
    : await client.from('merchant_rules').delete().eq('user_id', userId).eq('match', merchant)
  if (error) throw error
}
