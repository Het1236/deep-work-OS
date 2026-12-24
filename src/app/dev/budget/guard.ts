// Must be imported before anything that opens the database client, which keeps the fetch it finds first.
/* eslint-disable @typescript-eslint/no-explicit-any */
const json = (v: unknown) => new Response(JSON.stringify(v), { status: 200, headers: { 'content-type': 'application/json' } })
const life = (little: boolean) => little
  ? { lifeScore: null, unsortedPct: 0, breakdown: { focus: null, habits: null, money: 90, goals: null }, correlations: [], timeline: [], stats: { weekHours: 0, monthExpense: 0, activeGoals: 0 } }
  : { lifeScore: 77, unsortedPct: 84, breakdown: { focus: null, habits: null, money: 100, goals: 38 }, correlations: [{ text: 'Sample pattern', tone: 'insight' }], timeline: [], stats: { weekHours: 0, monthExpense: 900, activeGoals: 2 } }

if (typeof window !== 'undefined' && process.env.NODE_ENV === 'development' && window.location.pathname === '/dev/budget') {
  const real = window.fetch.bind(window), calls: any[] = (window as any).__calls = []
  window.fetch = async (input, init) => {
    const url = String(input instanceof Request ? input.url : input)
    if (url.includes('/api/life')) return json(life(window.location.search.includes('data=little')))
    if (url.includes('supabase')) { calls.push({ url, method: init?.method ?? 'GET', body: init?.body ?? null }); return json([]) }
    return real(input, init)
  }
}
