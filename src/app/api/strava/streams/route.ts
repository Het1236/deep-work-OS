import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { stravaConfigured } from '@/lib/fitness/strava'
import { pullStreams } from '@/lib/fitness/sync'

export const maxDuration = 60
const MAX_RUNS_PER_CALL = 10        // At most 30 requests

export async function POST(req: Request) {
  if (!stravaConfigured()) return NextResponse.json({ error: 'Strava is not configured.' }, { status: 503 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const body = await req.json().catch(() => ({}))
  try {
    const r = await pullStreams(supabase, user.id, Math.min(Number(body.limit) || MAX_RUNS_PER_CALL, MAX_RUNS_PER_CALL))
    if (r.limited) return NextResponse.json({ error: 'Strava rate limit reached. Wait 15 minutes and try again.', fetched: r.fetched, remaining: r.remaining }, { status: 429 })
    return NextResponse.json({
      ok: true, fetched: r.fetched, withHeartRate: r.withHr, skipped: r.skipped, remaining: r.remaining, errors: r.errors.length ? r.errors : undefined,
      ...(r.fetched || r.remaining ? {} : { message: 'All runs already have streams.' }),
    })
  } catch (err) {
    const e = err as { message?: string }
    return NextResponse.json({ error: e?.message || 'Stream fetch failed' }, { status: e?.message === 'Strava not connected' ? 400 : 502 })
  }
}
