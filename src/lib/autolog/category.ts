import type { Transaction } from '@/lib/types'

// Files a payment under a category, remembers the merchant, and clears it from review.
// Works with the admin client (Telegram, phone notification) or a signed-in one (app screens).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function applyCategory(client: any, userId: string, tx: Pick<Transaction, 'id' | 'merchant'>, categoryId: string, label?: string | null) {
  const { error } = await client.from('transactions')
    .update({ category_id: categoryId, ...(label ? { note: label } : {}) }).eq('id', tx.id).eq('user_id', userId)
  if (error) throw error
  if (tx.merchant) {
    const { error: e2 } = await client.from('merchant_rules')
      .upsert({ user_id: userId, match: tx.merchant, category_id: categoryId, ...(label ? { label } : {}) }, { onConflict: 'user_id,match' })
    if (e2) throw e2
  }
  await client.from('inbound_signals').update({ status: 'logged' }).eq('transaction_id', tx.id).eq('status', 'needs_review')
}
