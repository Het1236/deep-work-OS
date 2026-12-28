import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { phoneFromRequest } from '@/lib/phone/devices'
import { readDays, readNights } from '@/lib/health/receive'

// Sleep, heart rate and steps from our Android app. Sending the same days again is safe: they replace themselves.
export const maxDuration = 60

export async function POST(request: Request) {
  const admin = createAdminClient()
  const phone = await phoneFromRequest(admin, request)
  if (!phone) return NextResponse.json({ ok: false }, { status: 401 })
  let p: Record<string, unknown>
  try { p = await request.json() } catch { return NextResponse.json({ ok: false, error: 'bad json' }, { status: 400 }) }

  const { data: zones } = await admin.from('hr_zones').select('max_hr,resting_hr').eq('user_id', phone.userId).maybeSingle()
  const at = new Date().toISOString(), user_id = phone.userId
  const nights = readNights(p.nights).map(n => ({ ...n, user_id, updated_at: at })), days = readDays(p.days, zones).map(d => ({ ...d, user_id, updated_at: at }))
  try {
    if (nights.length) {
      const { error } = await admin.from('health_nights').upsert(nights, { onConflict: 'user_id,start_at' })
      if (error) throw error
    }
    // Samsung Health can redraw a night with a new start time. The older copy of the same hours goes.
    for (const n of nights) {
      const { error } = await admin.from('health_nights').delete().eq('user_id', user_id).lt('start_at', n.end_at).gt('end_at', n.start_at).lt('updated_at', at)
      if (error) throw error
    }
    if (days.length) {
      const { error } = await admin.from('health_days').upsert(days, { onConflict: 'user_id,date' })
      if (error) throw error
    }
  } catch (e) { console.error('ingest/health: not saved', e); return NextResponse.json({ ok: false }, { status: 500 }) }
  return NextResponse.json({ ok: true, nights: nights.length, days: days.length })
}
