// Must be imported before anything that opens the database client, which keeps the fetch it finds first.
/* eslint-disable @typescript-eslint/no-explicit-any */
const json = (v: unknown) => new Response(JSON.stringify(v), { status: 200, headers: { 'content-type': 'application/json' } })
const life = (little: boolean) => little
  ? { lifeScore: null, unsortedPct: 0, breakdown: { focus: null, habits: null, money: 90, goals: null }, correlations: [], timeline: [], stats: { weekHours: 0, monthExpense: 0, activeGoals: 0 } }
  : { lifeScore: 77, unsortedPct: 84, breakdown: { focus: null, habits: null, money: 100, goals: 38 }, correlations: [{ text: 'Sample pattern', tone: 'insight' }], timeline: [], stats: { weekHours: 0, monthExpense: 900, activeGoals: 2 } }

const set = (exercise_title: string, set_index: number, o: any) => ({ id: exercise_title + set_index, exercise_title, set_index, weight_kg: null, reps: null, duration_seconds: null, ...o })
const gym = [{ id: 'g1', title: 'Pull', started_at: '2026-01-06T04:30:00Z', duration_seconds: 1546, workout_sets: [set('Row', 0, { weight_kg: 40, reps: 8 }), set('Hollow Rock', 0, { duration_seconds: 24 })] }, { id: 'g2', title: 'Stretch', started_at: '2026-01-04T04:30:00Z', duration_seconds: null, workout_sets: [] }]
const runs = [{ id: 'r1', name: 'Easy run', started_at: '2026-01-02T01:30:00Z', distance_m: 4000, moving_time_s: 1500, source: 'strava', run_type: 'easy' }]

if (typeof window !== 'undefined' && process.env.NODE_ENV === 'development' && window.location.pathname === '/dev/budget') {
  const real = window.fetch.bind(window), calls: any[] = (window as any).__calls = []
  window.fetch = async (input, init) => {
    const url = String(input instanceof Request ? input.url : input)
    if (url.includes('/api/life')) return json(life(window.location.search.includes('data=little')))
    if (url.includes('/api/strava/status')) return json({ configured: true, connected: true, lastSyncedAt: '2026-01-06T07:00:00Z', lastError: null })
    if (/rest\/v1\/workouts/.test(url)) return json(gym)
    if (/rest\/v1\/runs/.test(url)) return json(runs)
    if (url.includes('supabase')) { calls.push({ url, method: init?.method ?? 'GET', body: init?.body ?? null }); return json([]) }
    return real(input, init)
  }
}
