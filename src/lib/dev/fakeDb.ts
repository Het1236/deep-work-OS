// DEVELOPMENT ONLY. A small made-up database that answers the browser's Supabase calls, so signed-in pages can be looked at and tested without an account.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { localYmd } from '@/lib/nutrition'
import { addDays } from '@/lib/phone/compute'

export const ME = '00000000-0000-4000-8000-000000000001'
type Row = Record<string, any>

function seed(kind: string): Record<string, Row[]> {
  const t = localYmd(), day = (n: number) => addDays(t, -n), at = (n: number, h: number) => new Date(`${day(n)}T${String(h).padStart(2, '0')}:00:00`).toISOString()
  const me = { user_id: ME }, profile = { id: ME, display_name: 'Sam', username: 'sam@example.test', identity_statement: 'A calm engineer. Finishes what matters and sleeps on time.', personality_type: '', xp_total: 1240, level: 3, timezone: 'Asia/Kolkata' }
  if (kind === 'empty') return { profiles: [profile] }
  const habit = (id: string, name: string, time_of_day: string, sort_order: number, is_active = true) => ({ ...me, id, name, time_of_day, sort_order, is_active, category: null, identity_tag: null, created_at: at(90, 8) })
  const logs = (id: string, days: number[]) => days.map(n => ({ ...me, id: `${id}-${n}`, habit_id: id, log_date: day(n), completed: true, note: null }))
  const focus = (n: number, h: number, m: number, notes: string | null, pct = 90, i = 8) => ({ ...me, id: `f${n}-${h}`, started_at: at(n, h), ended_at: at(n, h + 1), session_date: day(n), duration_minutes: m, intensity_score: i, quality_score: null, deep_work_pct: pct, task_id: null, notes, created_at: at(n, h) })
  const entry = (n: number, e: Row) => ({ ...me, id: `j${n}`, entry_type: 'daily', entry_date: day(n), gratitude_1: null, gratitude_2: null, gratitude_3: null, energy_score: null, wins: null, next_day_start: null, reflection: null, shutdown_done: false, created_at: at(n, 21), ...e })
  const task = (id: string, title: string, e: Row = {}) => ({ ...me, id, title, status: 'todo', priority: 1, project_id: null, scheduled_date: null, gtd_bucket: 'next', completed_at: null, drip_category: null, energy_level: null, created_at: at(5, 9), ...e })
  const project = (id: string, title: string, status: string, e: Row = {}) => ({ ...me, id, title, status, description: null, target_date: null, ice_impact: 7, ice_confidence: 6, ice_ease: 5, ice_score: 6, area_id: null, purpose: null, vision: null, principles: null, goal_id: id === 'p1' ? 'g1' : null, created_at: at(40, 9), ...e })
  const goal = (id: string, title: string, progress_pct: number, status: string, e: Row = {}) => ({ ...me, id, title, progress_pct, status, problem: null, solution: null, ai_solution: null, is_domino_goal: false, is_wig: false, target_date: null, life_area: null, created_at: at(60, 9), ...e })
  return {
    profiles: [profile],
    habits: [habit('h1', 'Drink water before tea', 'morning', 0), habit('h2', 'Stretch for ten minutes', 'morning', 1), habit('h3', 'Read ten pages', 'evening', 2), habit('h4', 'Phone away by eleven', 'evening', 3), habit('h5', 'Move for thirty minutes', 'anytime', 4), habit('h6', 'Cold shower', 'morning', 5, false)],
    habit_logs: [...logs('h1', [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 12]), ...logs('h2', [1, 3, 6]), ...logs('h3', [1, 2, 9, 20]), ...logs('h5', [0, 2, 4, 6, 8, 10])],
    deep_work_sessions: [focus(0, 9, 50, 'Signals report, second section'), focus(1, 10, 95, JSON.stringify({ notes: 'Filter design', distractions: ['phone', 'door bell'] })), focus(1, 17, 30, null, 40, 4), focus(3, 11, 60, 'Lab write-up'), focus(8, 11, 120, 'Exam revision')],
    journal_entries: [entry(1, { energy_score: 4, reflection: 'Long lab, but the filter finally behaved. Walked home the slow way.', wins: 'Filter works', gratitude_1: 'Good tea', next_day_start: 'Write section two' }), entry(3, { energy_score: 2, reflection: 'Slept badly.' }), entry(40, { energy_score: 5, wins: 'Finished the term project', shutdown_done: true })],
    tasks: [task('t1', 'Finish the signals report', { scheduled_date: t, project_id: 'p1' }), task('t2', 'Book train tickets', { scheduled_date: day(1) }), task('t3', 'Email the lab about the kit'), task('t4', 'Draw the circuit', { status: 'done', completed_at: at(1, 16), project_id: 'p1' }), task('t5', 'Clean the desk', { status: 'done', completed_at: at(0, 8), scheduled_date: t })],
    projects: [project('p1', 'Signals project', 'active', { target_date: day(9), description: 'Report, circuit and a short talk' }), project('p2', 'Portfolio website', 'active'), project('p3', 'Learn soldering', 'upcoming'), project('p4', 'Move rooms', 'done'), project('p5', 'Write a short story', 'someday')],
    goals: [goal('g1', 'Finish the year with an 8.5', 60, 'developing', { is_domino_goal: true, is_wig: true, life_area: 'Study', problem: 'Revision always starts too late', target_date: day(-120) }), goal('g2', 'Run ten kilometres', 35, 'aspirational', { life_area: 'Health', solution: 'Two easy runs a week' })],
    notes: [{ ...me, id: 'n1', title: 'Quick Notes', content: 'Ask about the lab kit\nBook idea: tides', note_type: 'scratchpad', updated_at: at(1, 9), created_at: at(9, 9) }, { ...me, id: 'n2', title: 'How I revise', content: 'Past papers first, notes second.', note_type: 'blueprint', updated_at: at(3, 9), created_at: at(9, 9) }, { ...me, id: 'n3', title: 'Packing list', content: 'Charger\nNotebook', note_type: 'blueprint', updated_at: at(4, 9), created_at: at(9, 9) }, { ...me, id: 'n4', title: 'Higher-Self Profile', content: JSON.stringify({ coreValues: 'Honesty\nPatience', antiVisionTraps: 'Phone in bed' }), note_type: 'blueprint', updated_at: at(5, 9), created_at: at(9, 9) }],
    achievements: [{ ...me, id: 'a1', badge_key: 'first_session', title: 'First Focus', earned_at: at(50, 9) }],
    transactions: [{ ...me, id: 'x1', type: 'expense', amount: 240, note: 'Canteen', txn_date: day(1) }, { ...me, id: 'x2', type: 'expense', amount: 60, note: 'Bus', txn_date: day(1) }, { ...me, id: 'x3', type: 'expense', amount: 999, note: 'Balance adjustment', txn_date: day(1) }],
    workouts: [{ ...me, id: 'w1', title: 'Pull day', started_at: at(1, 18), is_synthetic: false, duration_seconds: 3600 }],
    notification_settings: [{ ...me, morning_agenda: true, inbox_nudge: false, weekly_review: true, waiting_followup: false, evening_checkin: true }],
    xp_events: [],
  }
}

const LIFE = { lifeScore: 62, unsortedPct: 41, breakdown: { focus: 48, habits: 55, money: 82, goals: 60 }, correlations: [{ text: 'You focus longer on days you train.', tone: 'positive' }, { text: 'Spending rises on Saturdays.', tone: 'warning' }, { text: 'Mornings hold most of your focus.', tone: 'insight' }], timeline: [{ date: '2026-12-26', ts: '', kind: 'session', text: '50 min of focus' }, { date: '2026-12-26', ts: '', kind: 'expense', text: 'Canteen, ₹240' }, { date: '2026-12-25', ts: '', kind: 'habit', text: 'Read ten pages' }], stats: { weekHours: 4, monthExpense: 5400, activeGoals: 2 } }

const text = (v: unknown) => v == null ? null : String(v)
function matches(row: Row, key: string, rule: string): boolean {
  if (rule.startsWith('not.')) return !matches(row, key, rule.slice(4))
  const i = rule.indexOf('.'), op = rule.slice(0, i), want = rule.slice(i + 1), v = text(row[key])
  if (op === 'is') return want === 'null' ? v === null : v === want
  if (op === 'in') return want.slice(1, -1).split(',').map(s => s.replace(/"/g, '')).includes(v ?? '')
  if (v === null) return false
  return op === 'eq' ? v === want : op === 'neq' ? v !== want : op === 'gte' ? v >= want : op === 'gt' ? v > want : op === 'lte' ? v <= want : op === 'lt' ? v < want : true
}
const any = (row: Row, or: string) => [...or.slice(1, -1).matchAll(/([a-z_]+)\.((?:not\.)?[a-z]+\.(?:\([^)]*\)|[^,]+))/g)].some(m => matches(row, m[1], m[2]))

export function installFakeDb(kind: string) {
  const w = window as any
  if (w.__fake) return
  const db: Record<string, Row[]> = seed(kind), real = window.fetch.bind(window), calls: string[] = []
  w.__fake = { db, calls, offline: false, broken: kind === 'broken' }
  const reply = (body: unknown, status = 200) => new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'content-range': `0-${Array.isArray(body) ? body.length : 0}/${Array.isArray(body) ? body.length : 0}` } })
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init), url = new URL(req.url)
    if (url.pathname === '/api/life') return w.__fake.broken ? reply({}, 500) : reply(LIFE)
    if (url.pathname.startsWith('/api/')) return reply({ error: 'Not in the preview' }, 503)
    if (url.origin === location.origin) return real(input as any, init)
    if (w.__fake.offline) throw new TypeError('Failed to fetch')
    if (!url.pathname.startsWith('/rest/v1/')) return reply({ message: 'signed out' }, 401)
    if (w.__fake.broken) return reply({ message: 'Sample failure' }, 500)
    const table = url.pathname.slice(9), rows = db[table] ??= [], one = req.headers.get('accept')?.includes('pgrst.object')
    const rules = [...url.searchParams].filter(([k]) => !['select', 'order', 'limit', 'offset', 'on_conflict', 'columns', 'or'].includes(k)), or = url.searchParams.get('or')
    const hit = (r: Row) => rules.every(([k, v]) => k.includes('.') || matches(r, k, v)) && (!or || any(r, or))
    let out: Row[]
    if (req.method === 'GET' || req.method === 'HEAD') {
      out = rows.filter(hit)
      for (const o of (url.searchParams.get('order') ?? '').split(',').filter(Boolean).reverse()) { const [k, dir] = o.split('.'), s = dir === 'desc' ? -1 : 1; out = [...out].sort((a, b) => { const x = a[k], y = b[k]; return x == null ? (y == null ? 0 : 1) : y == null ? -1 : x < y ? -s : x > y ? s : 0 }) }
      const n = Number(url.searchParams.get('limit')); if (n) out = out.slice(0, n)
    } else {
      const body = req.method === 'DELETE' ? null : await req.json()
      calls.push(`${req.method} ${table} ${JSON.stringify(body)} ${rules.map(r => r.join('=')).join('&')}`)
      if (req.method === 'POST') {
        const keys = url.searchParams.get('on_conflict')?.split(',')
        out = (Array.isArray(body) ? body : [body]).map((b: Row) => {
          const old = keys && rows.find(r => keys.every(k => r[k] === b[k]))
          if (old) return Object.assign(old, b)
          const row = { id: crypto.randomUUID(), created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...(table === 'habits' ? { is_active: true, sort_order: 0 } : {}), ...(table === 'goals' ? { progress_pct: 0 } : {}), ...b }
          rows.push(row); return row
        })
      } else { out = rows.filter(hit); if (req.method === 'PATCH') out.forEach(r => Object.assign(r, body)); else db[table] = rows.filter(r => !out.includes(r)) }
    }
    if (url.searchParams.get('select')?.includes('tasks(')) out = out.map(p => ({ ...p, tasks: (db.tasks ?? []).filter(t => t.project_id === p.id) }))
    if (one) return out.length === 1 ? reply(out[0]) : reply({ code: 'PGRST116', message: 'no rows', details: `${out.length} rows` }, 406)
    return reply(out)
  }
}
