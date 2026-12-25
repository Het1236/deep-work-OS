// Run: node scripts/test-training.mts   Made-up sessions only.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { isGym, newSessions, parseHevyText, provesHabit } from '../src/lib/fitness/gym.ts'
import { noticed } from '../src/lib/phone/compute.ts'
import { eveningText } from '../src/lib/phone/evening.ts'
import { syncStrava } from '../src/lib/fitness/sync.ts'
import { indiaDate } from '../src/lib/dates.ts'

let failed = 0
function eq(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a === e) console.log(`  ok  ${name}`)
  else { failed++; console.log(`FAIL  ${name}\n      got  ${a}\n      want ${e}`) }
}

console.log('reading Hevy text')
const sets = parseHevyText('Logged with hevyapp.com\n\nPull Up\n"Band 7"\nSet 1: 6 reps \nSet 2: 3 reps \n\nShoulder Press (Dumbbell)\nSet 1: 25 kg x 8 \nSet 2: 17.5 kg x 7 [Drop]\nSet 3: 10 kg x 5 [Warm-up]\n\nHollow Rock\nSet 1: 24s\nSet 2: 1min 10s\n\nPlank\nSet 1: 1:05\n\nRow\nSet 1: 100 lbs x 5\n\nTreadmill\nSet 1: 2.5 km - 15:00\n')
const short = sets.map(s => [s.exercise_title, s.set_index, s.weight_kg, s.reps, s.duration_seconds, s.set_type])
eq('sets', short, [
  ['Pull Up', 0, null, 6, null, 'normal'], ['Pull Up', 1, null, 3, null, 'normal'],
  ['Shoulder Press (Dumbbell)', 0, 25, 8, null, 'normal'], ['Shoulder Press (Dumbbell)', 1, 17.5, 7, null, 'dropset'], ['Shoulder Press (Dumbbell)', 2, 10, 5, null, 'warmup'],
  ['Hollow Rock', 0, null, null, 24, 'normal'], ['Hollow Rock', 1, null, null, 70, 'normal'], ['Plank', 0, null, null, 65, 'normal'],
  ['Row', 0, 45.36, 5, null, 'normal'], ['Treadmill', 0, null, null, 900, 'normal'],
])
eq('distance', sets.at(-1)!.distance_km, 2.5)
eq('windows line ends', parseHevyText('Curl\r\nSet 1: 5 kg x 9\r\n').length, 1)
eq('nothing to read', [parseHevyText(null), parseHevyText('Felt good today.\nSet 1: maybe'), parseHevyText('Set 1: 5 kg x 9')], [[], [], []])
eq('kinds', ['WeightTraining', 'Workout', 'Run', 'Ride', 'Walk'].map(sport_type => isGym({ sport_type })), [true, true, false, false, false])

console.log('one visit, one session')
const S = (id: string, start: string, n: number): any => ({ id, title: id, start: `2026-01-05T${start}:00Z`, seconds: 60, sets: Array(n).fill({}) })
const L = (start: string, sets: number, external_id: string | null = null) => ({ started_at: `2026-01-05T${start}:00Z`, external_id, sets })
const ids = (f: any[], l: any[] = []) => newSessions(f, l).map(s => s.id)
eq('watch and Hevy together keep the sets', ids([S('watch', '03:20', 0), S('hevy', '03:18', 12)]), ['hevy'])
eq('two without sets keep one', ids([S('a', '03:00', 0), S('b', '03:10', 0)]), ['a'])
eq('same start without sets keeps both rather than none', ids([S('a', '03:00', 0), S('b', '03:00', 0)]).length > 0, true)
eq('morning and evening are two', ids([S('a', '03:00', 5), S('b', '12:00', 5)]), ['a', 'b'])
eq('logged in the app already', ids([S('hevy', '03:18', 12)], [L('03:30', 9)]), [])
eq('synced already', ids([S('x', '03:18', 12)], [L('09:00', 12, 'x')]), [])
eq('watch after a logged session', ids([S('watch', '03:18', 0)], [L('03:30', 0)]), [])

console.log('what training proves')
const gym = [{ minutes: 55, km: 0 }], run = [{ minutes: 28, km: 4 }], cases = ['Gym', '30-min Health & Exercise Activity', 'Morning run', 'Deep Work Block', 'Brunch', 'Gym or run']
eq('gym day', cases.map(c => provesHabit(c, gym)), [true, true, false, false, false, true])
eq('short run', cases.map(c => provesHabit(c, run)), [false, false, true, false, false, true])
eq('both add up', provesHabit('30-min exercise', [{ minutes: 10, km: 0 }, ...run]), true)
eq('rest day', cases.map(c => provesHabit(c, [])), [false, false, false, false, false, false])
const T = '2026-01-05', day = (logs: any[]) => noticed({ txns: [], meals: [], proteinGoal: 0, trained: [{ date: T, title: 'Pull', minutes: 50, kg: 1, km: 0 }], focus: [], tasksDone: [], habits: [{ id: 'g', name: 'Gym' } as any], logs, journal: false, today: T }).habits[0]
eq('suggested', [day([]).done, day([]).because], [false, 'You trained today'])
eq('your no is kept', [day([{ habit_id: 'g', completed: false }]).done, day([{ habit_id: 'g', completed: false }]).because], [false, null])

console.log('evening message')
eq('full', eveningText({ payments: [1200, 40.4], trained: ['Pull', '4.0 km run'], habitsDone: 2, habits: 9, url: 'U' }).split('\n').slice(1, 5), ['💸 2 payments, ₹1,240', '💪 Pull', '💪 4.0 km run', '✅ 2 of 9 habits'])
eq('empty day', eveningText({ payments: [], trained: [], habitsDone: 0, habits: 0, url: 'U' }).split('\n')[1], '')

console.log('a whole sync, against a made-up Strava and an in-memory database')
const U = 'user', DAY = 86_400_000, now = Date.now(), iso = (ms: number) => new Date(ms).toISOString()
const tables: Record<string, any[]> = {
  strava_accounts: [{ user_id: U, access_token: 'old', refresh_token: 'r', expires_at: iso(now - DAY), last_synced_at: iso(now - 10 * DAY) }],
  runs: [], workouts: [], workout_sets: [], exercises: [{ id: 'ex-row', name: 'Row', user_id: null }],
  habits: [{ id: 'gym', name: 'Gym', user_id: U, is_active: true }, { id: 'move', name: '30-min Exercise', user_id: U, is_active: true }, { id: 'read', name: 'Reading', user_id: U, is_active: true }], habit_logs: [],
}
let ids2 = 0, breakSets = false
const db = { from(name: string) {
  const t = tables[name], tests: ((r: any) => boolean)[] = []
  let act: 'read' | 'insert' | 'update' | 'delete' = 'read', rows: any[] = [], opt: any = {}, one = false, max = Infinity
  const go = () => {
    if (act === 'insert') {
      if (name === 'workout_sets' && breakSets) return { data: null, error: { message: 'sets refused' } }
      const added = rows.filter(r => !opt.onConflict || !t.some(x => opt.onConflict.split(',').every((k: string) => x[k] === r[k]))).map(r => ({ id: `${name}${ids2++}`, is_synthetic: false, ...r }))
      t.push(...added); return { data: added, error: null }
    }
    const hit = t.filter(r => tests.every(f => f(r)))
    if (act === 'update') hit.forEach(r => Object.assign(r, rows[0]))
    if (act === 'delete') tables[name].splice(0, t.length, ...t.filter(r => !hit.includes(r)))
    const out = hit.slice(0, max).map(r => name === 'workouts' ? { ...r, workout_sets: [{ count: tables.workout_sets.filter(s => s.workout_id === r.id).length }] } : r)
    return { data: one ? out[0] ?? null : out, error: null }
  }
  const q: any = {
    select: () => q, or: () => q, order: (k: string) => { t.sort((a, b) => String(b[k]).localeCompare(String(a[k]))); return q }, limit: (n: number) => { max = n; return q }, maybeSingle: () => { one = true; return q },
    eq: (k: string, v: any) => { tests.push(r => r[k] === v); return q }, gte: (k: string, v: any) => { tests.push(r => r[k] >= v); return q },
    insert: (r: any) => { act = 'insert'; rows = [r].flat(); return q }, upsert: (r: any, o: any) => { act = 'insert'; rows = [r].flat(); opt = o; return q },
    update: (r: any) => { act = 'update'; rows = [r]; return q }, delete: () => { act = 'delete'; return q },
    then: (a: any, b: any) => Promise.resolve().then(go).then(a, b),
  }
  return q
} }
process.env.STRAVA_CLIENT_ID = process.env.STRAVA_CLIENT_SECRET = 'made-up'
const act = (id: number, sport_type: string, ago: number, o: any = {}) => ({ id, name: `${sport_type} ${id}`, sport_type, type: sport_type, start_date: iso(now - ago * DAY), distance: 0, moving_time: 3300, elapsed_time: 3300, total_elevation_gain: 0, ...o })
let feed: any[] = [], text: Record<number, string | null> = {}, refresh = 200
globalThis.fetch = (async (url: any) => {
  const u = String(url), json = (b: any, status = 200) => new Response(JSON.stringify(b), { status })
  if (u.includes('oauth/token')) return json({ access_token: 'new', refresh_token: 'r2', expires_at: Math.floor(now / 1000) + 20_000 }, refresh)
  if (u.includes('/athlete/activities')) return json(feed)
  const id = Number(u.match(/activities\/(\d+)/)?.[1])
  return text[id] === null ? json({}, 500) : json({ description: text[id] ?? '' })
}) as any
const HEVY = 'Row\nSet 1: 40 kg x 8\nSet 2: 45 kg x 6\n\nPlank\nSet 1: 40s'
feed = [act(1, 'WeightTraining', 1), act(2, 'Run', 1.5, { distance: 4000, moving_time: 1500 }), act(3, 'Ride', 3), act(4, 'WeightTraining', 3)]
text = { 1: HEVY, 4: null }
const first = await syncStrava(db, U)
eq('one run, one session, one left to retry', [first.imported, first.gym, first.gymLeft], [1, 1, 1])
eq('new sign-in kept', [tables.strava_accounts[0].access_token, tables.strava_accounts[0].refresh_token], ['new', 'r2'])
eq('sets joined to the exercise', tables.workout_sets.map(s => [s.exercise_title, s.exercise_id, s.weight_kg, s.reps, s.duration_seconds]), [['Row', 'ex-row', 40, 8, null], ['Row', 'ex-row', 45, 6, null], ['Plank', null, null, null, 40]])
const dayOf = (ago: number) => indiaDate(new Date(now - ago * DAY)), ticks = () => tables.habit_logs.map(l => `${l.habit_id} ${l.log_date}`).sort()
eq('only what was proved is ticked', ticks(), [`gym ${dayOf(1)}`, `move ${dayOf(1)}`].sort())
tables.habit_logs.find(l => l.habit_id === 'gym').completed = false
tables.runs[0].run_type = 'long'
text[4] = HEVY
const second = await syncStrava(db, U)
eq('again: only the one that was left', [second.imported, second.gym, second.gymLeft, tables.workouts.length, tables.runs.length], [0, 1, 0, 2, 1])
eq('your no and your run type stay', [tables.habit_logs.find(l => l.habit_id === 'gym' && l.log_date === dayOf(1)).completed, tables.runs[0].run_type], [false, 'long'])
eq('a third time nothing changes', await syncStrava(db, U), { found: 1, imported: 0, gym: 0, gymLeft: 0, habits: 0 })
feed.push(act(5, 'WeightTraining', .5)); await syncStrava(db, U)
feed.push(act(6, 'WeightTraining', .49)); text[6] = HEVY; await syncStrava(db, U)
eq('Hevy copy fills the watch copy in', [tables.workouts.length, tables.workouts.filter(w => w.external_id === '6').length, tables.workout_sets.length], [3, 1, 9])
feed.push(act(7, 'WeightTraining', .2)); text[7] = HEVY; breakSets = true
eq('sets refused: error shown', await syncStrava(db, U).then(() => 'fine', e => e.message), 'sets refused')
eq('and no half session', tables.workouts.length, 3)
breakSets = false; tables.strava_accounts[0].expires_at = iso(now - DAY); refresh = 400
eq('refused sign-in is told apart', await syncStrava(db, U).then(() => 'fine', e => e.constructor.name), 'StravaRefused')

if (failed) { console.log(`${failed} failed`); process.exit(1) }
console.log('all passed')
