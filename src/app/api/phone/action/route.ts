import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { phoneFromRequest } from '@/lib/phone/devices'

// Buttons on the payment notification: right / undo. Changing the category opens the app.
export async function POST(request: Request) {
  const admin = createAdminClient()
  const phone = await phoneFromRequest(admin, request)
  if (!phone) return NextResponse.json({ ok: false }, { status: 401 })
  let b: { action?: string; txId?: string }
  try { b = await request.json() } catch { return NextResponse.json({ ok: false }, { status: 400 }) }
  if (!/^[0-9a-f-]{36}$/.test(b.txId ?? '')) return NextResponse.json({ ok: false }, { status: 400 })

  if (b.action === 'right') {
    await admin.from('inbound_signals').update({ status: 'logged' }).eq('transaction_id', b.txId).eq('user_id', phone.userId).eq('status', 'needs_review')
    return NextResponse.json({ ok: true })
  }
  if (b.action === 'undo') {
    await admin.from('inbound_signals').update({ status: 'ignored' }).eq('transaction_id', b.txId).eq('user_id', phone.userId)
    // Only entries that came from a bank message can be removed with a phone token.
    const { error } = await admin.from('transactions').delete().eq('id', b.txId).eq('user_id', phone.userId).eq('source', 'sms')
    return error ? NextResponse.json({ ok: false }, { status: 500 }) : NextResponse.json({ ok: true })
  }
  return NextResponse.json({ ok: false }, { status: 400 })
}
