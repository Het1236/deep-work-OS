import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { sessionUser } from '@/lib/phone/devices'
import { loadLedgerContext } from '@/lib/autolog/context'
import { allRows } from '@/lib/phone/rows'
import { groupBackfill, planImport, type BackfillSignal } from '@/lib/phone/backfill'
import type { Transaction } from '@/lib/types'

const no = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

async function load(userId: string) {
  const admin = createAdminClient()
  const [ctx, txns, signals] = await Promise.all([
    loadLedgerContext(admin, userId),
    allRows<Transaction>((a, b) => admin.from('transactions').select('*').eq('user_id', userId).order('id').range(a, b)),
    allRows<BackfillSignal>((a, b) => admin.from('inbound_signals').select('id,sender,body,received_at').eq('user_id', userId).eq('status', 'backfill').order('id').range(a, b)),
  ])
  return { admin, ctx, txns, rows: groupBackfill(signals, ctx, txns) }
}

export async function GET() {
  const user = await sessionUser()
  if (!user) return no()
  try {
    const { admin, rows } = await load(user.id)
    const { data: last } = await admin.from('backfill_imports').select('id,created_at,tx_ids').eq('user_id', user.id).is('undone_at', null)
      .order('created_at', { ascending: false }).limit(1).maybeSingle()
    return NextResponse.json({ rows: rows.filter(r => r.group !== 'done'), last: last && { id: last.id, at: last.created_at, count: last.tx_ids.length } })
  } catch (e) { console.error('backfill list failed', e); return NextResponse.json({ error: 'Could not load the list' }, { status: 500 }) }
}

// { picks: [{ id, categoryId? }], dryRun? }. The server rebuilds the list, so the browser only names rows.
export async function POST(request: Request) {
  const user = await sessionUser()
  if (!user) return no()
  let picks: { id: string; categoryId?: string | null }[] = [], dryRun = false
  try { const b = await request.json(); picks = Array.isArray(b.picks) ? b.picks : []; dryRun = !!b.dryRun } catch { /* empty */ }
  try {
    const { admin, ctx, txns, rows } = await load(user.id)
    const want = new Map(picks.map(p => [String(p.id), p.categoryId]))
    const chosen = rows.filter(r => want.has(r.id) && (r.group === 'new' || r.group === 'maybe')).map(r => {
      const cat = ctx.categories.find(c => c.id === want.get(r.id) && c.kind === r.type)
      return cat ? { ...r, categoryId: cat.id } : r
    })
    if (!chosen.length) return NextResponse.json({ error: 'Nothing selected' }, { status: 400 })
    const plan = planImport(chosen, txns)
    if (dryRun) return NextResponse.json({ adjustments: plan.adjustments })
    const { data, error } = await admin.rpc('apply_sms_backfill', { p_user: user.id, p_plan: plan })
    if (error) throw error
    return NextResponse.json({ ok: true, importId: data, count: plan.inserts.length })
  } catch (e) { console.error('backfill add failed', e); return NextResponse.json({ error: 'Nothing was added. Reload the list and try again.' }, { status: 500 }) }
}

export async function DELETE(request: Request) {
  const user = await sessionUser()
  if (!user) return no()
  const { error } = await createAdminClient().rpc('undo_sms_backfill', { p_user: user.id, p_import: new URL(request.url).searchParams.get('id') })
  return error ? NextResponse.json({ error: `Could not undo: ${error.message}` }, { status: 409 }) : NextResponse.json({ ok: true })
}
