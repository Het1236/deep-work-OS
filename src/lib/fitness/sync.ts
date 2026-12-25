// Pulls runs and gym sessions from Strava, for the button and for the daily job. SERVER ONLY.
import { indiaDate } from '../dates.ts'
import { isGym, newSessions, parseHevyText, provesHabit, sameVisit, type Session } from './gym.ts'
import { classifyRun, ensureFreshToken, fetchActivities, fetchDetail, fetchLaps, fetchStreams, isRun, StravaRateLimit } from './strava.ts'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any
const DAY = 86_400_000
const DETAILS = 30          // One request each. Strava allows about 100 every 15 minutes.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ok = <T>(r: { data: any; error: any }): T => { if (r.error) throw r.error; return r.data as T }

export type SyncResult = { found: number; imported: number; gym: number; gymLeft: number; habits: number }

async function token(db: Db, userId: string) {
  const account = ok<{ access_token: string; refresh_token: string; expires_at: string; last_synced_at: string | null } | null>(
    await db.from('strava_accounts').select('*').eq('user_id', userId).maybeSingle())
  if (!account) throw new Error('Strava not connected')
  const access = await ensureFreshToken(account, async t => {
    ok(await db.from('strava_accounts').update({ access_token: t.access_token, refresh_token: t.refresh_token, expires_at: t.expires_at }).eq('user_id', userId))
  })
  return { access, account }
}

export async function syncStrava(db: Db, userId: string): Promise<SyncResult> {
  const { access, account } = await token(db, userId)
  // Look back two days past the last sync, because a watch can upload late.
  const ago = (iso: string | null | undefined, days: number) => iso ? Date.parse(iso) - days * DAY : Date.now() - 180 * DAY
  const lastGym = ok<{ started_at: string }[]>(await db.from('workouts').select('started_at').eq('user_id', userId).eq('source', 'hevy_api').order('started_at', { ascending: false }).limit(1))[0]
  const runsFrom = ago(account.last_synced_at, 2), gymFrom = ago(lastGym?.started_at, 2)
  const activities = await fetchActivities(access, Math.floor(Math.min(runsFrom, gymFrom) / 1000))

  // Runs already here stay as they are, so a corrected run type is not undone.
  const runs = activities.filter(a => isRun(a) && Date.parse(a.start_date) >= runsFrom)
  const added = runs.length ? ok<{ id: string }[]>(await db.from('runs').upsert(runs.map(a => ({
    user_id: userId, source: 'strava', external_id: String(a.id), started_at: new Date(a.start_date).toISOString(), name: a.name,
    distance_m: Math.round(a.distance), moving_time_s: Math.round(a.moving_time), elapsed_time_s: Math.round(a.elapsed_time),
    avg_hr: a.average_heartrate ? Math.round(a.average_heartrate) : null, max_hr: a.max_heartrate ? Math.round(a.max_heartrate) : null,
    elevation_gain_m: Math.round(a.total_elevation_gain || 0), run_type: classifyRun(a.distance, a.moving_time),
  })), { onConflict: 'user_id,external_id', ignoreDuplicates: true }).select('id')).length : 0

  const gym = await addGym(db, userId, access, activities.filter(a => isGym(a) && Date.parse(a.start_date) >= gymFrom), gymFrom)
  ok(await db.from('strava_accounts').update({ last_synced_at: new Date().toISOString() }).eq('user_id', userId))
  return { found: runs.length, imported: added, gym: gym.added, gymLeft: gym.left, habits: await tickTraining(db, userId) }
}

async function addGym(db: Db, userId: string, access: string, all: Awaited<ReturnType<typeof fetchActivities>>, from: number) {
  if (!all.length) return { added: 0, left: 0 }
  const logged = ok<{ id: string; source: string; started_at: string; external_id: string | null; workout_sets: { count: number }[] }[]>(
    await db.from('workouts').select('id,source,started_at,external_id,workout_sets(count)').eq('user_id', userId).gte('started_at', new Date(from - DAY).toISOString()))
    .map(w => ({ id: w.id, source: w.source, started_at: w.started_at, external_id: w.external_id, sets: w.workout_sets[0]?.count ?? 0 }))
  const known = new Set(logged.map(l => l.external_id))
  // Oldest first, so a long backlog carries on from the newest one stored.
  const waiting = all.filter(a => !known.has(String(a.id))).sort((a, b) => a.start_date.localeCompare(b.start_date))
  const found: Session[] = []
  let read = 0
  for (const a of waiting.slice(0, DETAILS)) {
    try {
      const d = await fetchDetail(access, String(a.id))
      if (!d) continue
      found.push({ id: String(a.id), title: a.name || 'Gym', start: new Date(a.start_date).toISOString(), seconds: Math.round(a.elapsed_time || a.moving_time || 0), sets: parseHevyText(d.description) })
      read++
    } catch (e) {
      // One that did not load is left for the next sync, not stored without its sets.
      if (e instanceof StravaRateLimit) break
      console.error('gym session not read', a.id, e)
    }
  }

  const fresh = newSessions(found, logged)
  const exercises = fresh.length ? ok<{ id: string; name: string }[]>(await db.from('exercises').select('id,name').or(`user_id.is.null,user_id.eq.${userId}`)) : []
  const idOf = new Map(exercises.map(e => [e.name.toLowerCase(), e.id]))
  let added = 0
  for (const s of fresh) {
    const ended = new Date(Date.parse(s.start) + s.seconds * 1000).toISOString()
    const row = { user_id: userId, title: s.title, started_at: s.start, ended_at: ended, duration_seconds: s.seconds, source: 'hevy_api', external_id: s.id }
    // The watch's copy came in earlier without sets: fill that one in instead of adding a second.
    const bare = s.sets.length ? logged.find(l => l.source === 'hevy_api' && !l.sets && sameVisit(l.started_at, s.start)) : undefined
    const made = bare ? { id: bare.id } : ok<{ id: string }[]>(await db.from('workouts').upsert(row, { onConflict: 'user_id,started_at,title', ignoreDuplicates: true }).select('id'))[0]
    if (!made) continue
    const sets = s.sets.length ? await db.from('workout_sets').insert(s.sets.map(x => ({ ...x, workout_id: made.id, user_id: userId, exercise_id: idOf.get(x.exercise_title.toLowerCase()) ?? null, completed_at: ended }))) : { error: null }
    // Half a session would never be tried again, so take back the one just made.
    if (sets.error) { if (!bare) await db.from('workouts').delete().eq('id', made.id); throw sets.error }
    if (bare) ok(await db.from('workouts').update(row).eq('id', bare.id))
    added++
  }
  return { added, left: waiting.length - read }
}

// Ticks training habits for the last seven days. A habit you already answered, yes or no, is left alone.
export async function tickTraining(db: Db, userId: string): Promise<number> {
  const from = new Date(Date.now() - 7 * DAY).toISOString()
  const [h, w, r] = await Promise.all([
    db.from('habits').select('id,name').eq('user_id', userId).eq('is_active', true),
    db.from('workouts').select('started_at,duration_seconds').eq('user_id', userId).eq('is_synthetic', false).gte('started_at', from),
    db.from('runs').select('started_at,moving_time_s,distance_m').eq('user_id', userId).eq('is_synthetic', false).gte('started_at', from),
  ])
  const habits = ok<{ id: string; name: string }[]>(h), lifts = ok<{ started_at: string; duration_seconds: number | null }[]>(w), runs = ok<{ started_at: string; moving_time_s: number; distance_m: number }[]>(r)
  const days = new Map<string, { minutes: number; km: number }[]>()
  const put = (at: string, s: { minutes: number; km: number }) => { const d = indiaDate(new Date(at)); days.set(d, [...(days.get(d) ?? []), s]) }
  lifts.forEach(w => put(w.started_at, { minutes: Math.round((w.duration_seconds ?? 0) / 60), km: 0 }))
  runs.forEach(r => put(r.started_at, { minutes: Math.round((r.moving_time_s || 0) / 60), km: Number(r.distance_m) / 1000 }))
  const rows = [...days].flatMap(([log_date, s]) => habits.filter(h => provesHabit(h.name, s)).map(h => ({ user_id: userId, habit_id: h.id, log_date, completed: true })))
  if (!rows.length) return 0
  return ok<{ id: string }[]>(await db.from('habit_logs').upsert(rows, { onConflict: 'habit_id,log_date', ignoreDuplicates: true }).select('id')).length
}

export type StreamResult = { fetched: number; withHr: number; skipped: number; remaining: number; errors: string[]; limited: boolean }

// Per-second detail for the newest runs that lack it. Up to three requests a run, so always a small batch.
export async function pullStreams(db: Db, userId: string, limit: number): Promise<StreamResult> {
  const q = await db.from('runs').select('id, external_id', { count: 'exact' }).eq('user_id', userId).eq('source', 'strava').eq('has_streams', false)
    .not('external_id', 'is', null).order('started_at', { ascending: false }).limit(limit)
  const pending = ok<{ id: string; external_id: string }[]>(q)
  const r: StreamResult = { fetched: 0, withHr: 0, skipped: 0, remaining: q.count ?? 0, errors: [], limited: false }
  if (!pending.length) return r
  const { access } = await token(db, userId)
  try {
    for (const run of pending) {
      const streams = await fetchStreams(access, run.external_id)
      if (!streams) { r.skipped++; continue }
      const hr = streams.heartrate?.data ?? []
      if (hr.length > 0) r.withHr++
      const { error } = await db.from('run_streams').upsert({
        run_id: run.id, user_id: userId, time_s: streams.time?.data ?? [], heartrate: hr, velocity_ms: streams.velocity_smooth?.data ?? [],
        cadence: streams.cadence?.data ?? [], altitude: streams.altitude?.data ?? [], distance_m: streams.distance?.data ?? [], fetched_at: new Date().toISOString(),
      })
      if (error) { r.errors.push(`${run.external_id}: ${error.message}`); continue }
      // Laps matter for interval sessions, where each repeat stands alone.
      const laps = await fetchLaps(access, run.external_id)
      if (laps && laps.length > 1) {
        await db.from('run_laps').delete().eq('run_id', run.id)
        await db.from('run_laps').insert(laps.map(l => ({
          run_id: run.id, user_id: userId, lap_index: l.lap_index, distance_m: l.distance, moving_time_s: l.moving_time,
          avg_hr: l.average_heartrate ? Math.round(l.average_heartrate) : null, max_hr: l.max_heartrate ? Math.round(l.max_heartrate) : null, avg_speed_ms: l.average_speed ?? null,
        })))
      }
      const detail = await fetchDetail(access, run.external_id)
      ok(await db.from('runs').update({
        has_streams: true, splits_metric: detail?.splits_metric ?? null, suffer_score: detail?.suffer_score ?? null,
        avg_cadence: detail?.average_cadence ?? null, calories: detail?.calories ?? null,
      }).eq('id', run.id))
      r.fetched++
    }
  } catch (e) { if (!(e instanceof StravaRateLimit)) throw e; r.limited = true }
  r.remaining = Math.max(0, r.remaining - r.fetched)
  return r
}
