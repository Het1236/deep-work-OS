import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { stravaConfigured } from '@/lib/fitness/strava'
import { syncStrava } from '@/lib/fitness/sync'

export const maxDuration = 60

export async function POST() {
  if (!stravaConfigured()) return NextResponse.json({ error: 'Strava is not configured.' }, { status: 503 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  try {
    const result = await syncStrava(supabase, user.id)
    await supabase.from('strava_accounts').update({ last_error: null }).eq('user_id', user.id)
    return NextResponse.json({ ok: true, ...result })
  } catch (err) {
    // Database errors are plain objects, not Error instances.
    const e = err as { message?: string; code?: string; details?: string; hint?: string }
    console.error('[strava/sync]', { message: e?.message, code: e?.code, details: e?.details, hint: e?.hint })
    return NextResponse.json({ error: e?.message || 'Sync failed', code: e?.code ?? null }, { status: e?.message === 'Strava not connected' ? 400 : 502 })
  }
}
