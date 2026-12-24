import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { ingestSms, type LoggedPayment } from '@/lib/autolog/sms'
import { isBankPayment } from '@/lib/phone/sms'
import { chatIdOf, checkPhones, phoneFromRequest } from '@/lib/phone/devices'

// Our Android app posts a batch and only forgets a message once its ID comes back in `stored`.
export const maxDuration = 60

export async function POST(request: Request) {
  const admin = createAdminClient()
  const phone = await phoneFromRequest(admin, request)
  if (!phone) return NextResponse.json({ ok: false }, { status: 401 })

  let p: Record<string, unknown>
  try { p = await request.json() } catch { return NextResponse.json({ ok: false, error: 'bad json' }, { status: 400 }) }

  const lastSms = Number(p.lastSmsAt)
  await admin.from('capture_devices').update({
    last_seen_at: new Date().toISOString(), sms_permission: p.sms !== false, app_version: String(p.version ?? '').slice(0, 40),
    ...(lastSms > 0 ? { last_sms_at: new Date(lastSms).toISOString() } : {}),
  }).eq('id', phone.id)
  const chatId = await chatIdOf(admin, phone.userId)
  await checkPhones(admin, phone.userId, chatId)

  const list = (Array.isArray(p.messages) ? p.messages.slice(0, 100) : []) as Record<string, unknown>[]
  const stored: string[] = []
  const logged: (LoggedPayment & { id: string })[] = []
  for (const m of list) {
    const id = String(m?.id ?? ''), at = Number(m?.at), body = String(m?.body ?? '').slice(0, 2000)
    if (!/^[0-9a-f]{64}$/.test(id) || !(at > 0)) continue
    if (!isBankPayment(body)) { stored.push(id); continue }  // never kept, even if an old app sends it
    try {
      const r = await ingestSms(admin, phone.userId, chatId, String(m.sender ?? '').slice(0, 60), body,
        { id, at: new Date(Math.min(at, Date.now())).toISOString(), backfill: p.backfill === true })
      stored.push(id)
      if (r.logged) logged.push({ id, ...r.logged })
    } catch (err) { console.error('ingest/phone: could not store a message', err) }  // not in `stored`, so the phone retries
  }
  return NextResponse.json({ ok: true, stored, logged })
}
