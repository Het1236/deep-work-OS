// Reads one week, and the one before it to compare with. Works in the browser and in the Sunday message.
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Transaction } from '@/lib/types'
import { indiaDate } from '@/lib/dates'
import { addDays } from '@/lib/phone/compute'
import { allRows } from '@/lib/phone/rows'
import { weekOf } from '@/lib/plan/compute'
import type { Ahead, Best, WeekData } from './compute'

type Set = { exercise_title: string; weight_kg: number | null; reps: number | null; is_warmup: boolean | null }

export async function loadWeek(db: SupabaseClient, me: string, start: string, today: string): Promise<WeekData> {
  const end = addDays(start, 6), prior = addDays(start, -7), at = (d: string) => new Date(`${d}T00:00:00+05:30`).toISOString()
  const from = at(prior), to = at(addDays(end, 1)), day = (iso: string) => indiaDate(new Date(iso))
  const rows = async <T>(q: PromiseLike<{ data: unknown; error: unknown }>) => { const r = await q; if (r.error) throw r.error; return (r.data ?? []) as T[] }
  const part = <T>(p: Promise<T>) => p.catch(e => { console.error('story: a part did not load', e); return null })

  async function money() {
    const [txns, cats] = await Promise.all([
      allRows<Transaction>((a, b) => db.from('transactions').select('*').eq('user_id', me).gte('txn_date', prior).lte('txn_date', end).order('txn_date').order('id').range(a, b)),
      rows<{ id: string; name: string }>(db.from('finance_categories').select('id,name').eq('user_id', me)),
    ])
    return { txns, cats }
  }

  async function training() {
    const [lifts, runs] = await Promise.all([
      rows<{ title: string; started_at: string; duration_seconds: number | null; workout_sets: Set[] }>(db.from('workouts').select('title,started_at,duration_seconds,workout_sets(exercise_title,weight_kg,reps,is_warmup)').eq('user_id', me).eq('is_synthetic', false).gte('started_at', from).lt('started_at', to)),
      rows<{ started_at: string; distance_m: number; moving_time_s: number | null }>(db.from('runs').select('started_at,distance_m,moving_time_s').eq('user_id', me).eq('is_synthetic', false).gte('started_at', from).lt('started_at', to)),
    ])
    const real = (l: { workout_sets: Set[] }) => l.workout_sets.filter(s => !s.is_warmup)
    // With an assisted lift the weight is help, so more of it is not better.
    const top = new Map<string, Set>()
    for (const l of lifts) if (day(l.started_at) >= start) for (const s of real(l)) if (Number(s.weight_kg) > 0 && s.reps && !/assist/i.test(s.exercise_title) && Number(s.weight_kg) > Number(top.get(s.exercise_title)?.weight_kg ?? 0)) top.set(s.exercise_title, s)
    const bests = await Promise.all([...top.values()].map(async (s): Promise<Best> => {
      const [old] = await rows<{ weight_kg: number }>(db.from('workout_sets').select('weight_kg,workouts!inner(started_at,is_synthetic)').eq('user_id', me).eq('exercise_title', s.exercise_title)
        .gt('weight_kg', 0).gt('reps', 0).not('is_warmup', 'is', true).eq('workouts.is_synthetic', false).lt('workouts.started_at', at(start)).order('weight_kg', { ascending: false }).limit(1))
      return { title: s.exercise_title, kg: Number(s.weight_kg), reps: s.reps!, before: Number(old?.weight_kg ?? 0) }
    }))
    return {
      bests,
      trained: [
        ...lifts.map(l => ({ date: day(l.started_at), title: l.title, minutes: Math.round((l.duration_seconds ?? 0) / 60), km: 0, kg: real(l).reduce((n, s) => n + (Number(s.weight_kg) || 0) * (s.reps || 0), 0) })),
        ...runs.map(r => ({ date: day(r.started_at), title: 'Run', minutes: Math.round((r.moving_time_s ?? 0) / 60), kg: 0, km: Number(r.distance_m) / 1000 })),
      ],
    }
  }

  async function habits() {
    const [list, logs] = await Promise.all([
      rows<{ id: string; name: string }>(db.from('habits').select('id,name').eq('user_id', me)),
      rows<{ habit_id: string; log_date: string }>(db.from('habit_logs').select('habit_id,log_date').eq('user_id', me).eq('completed', true).gte('log_date', start).lte('log_date', end)),
    ])
    const names = new Map(list.map(h => [h.id, h.name]))
    return logs.flatMap(l => names.has(l.habit_id) ? [{ name: names.get(l.habit_id)!, date: l.log_date }] : [])
  }

  async function notes() {
    const [days, weeks] = await Promise.all([
      rows<{ entry_date: string; energy_score: number | null; reflection: string | null }>(db.from('journal_entries').select('entry_date,energy_score,reflection').eq('user_id', me).eq('entry_type', 'daily').gte('entry_date', start).lte('entry_date', end).order('entry_date')),
      rows<{ entry_date: string; next_period_priorities: string | null }>(db.from('journal_entries').select('entry_date,next_period_priorities').eq('user_id', me).eq('entry_type', 'weekly').in('entry_date', [prior, start])),
    ])
    const pick = (d: string) => weeks.find(x => x.entry_date === d)?.next_period_priorities ?? ''
    return { days: days.map(d => ({ date: d.entry_date, energy: d.energy_score, line: d.reflection ?? '' })), picked: pick(prior), picking: pick(start) }
  }

  // What is waiting now only belongs in this week's story and the last one.
  async function ahead(): Promise<Ahead | null> {
    if (start < addDays(weekOf(today)[0], -7)) return null
    const last = addDays(today, 7)
    const [review, tasks, projects] = await Promise.all([
      db.from('inbound_signals').select('id', { count: 'exact', head: true }).eq('user_id', me).eq('status', 'needs_review'),
      rows<{ title: string; scheduled_date: string }>(db.from('tasks').select('title,scheduled_date').eq('user_id', me).neq('status', 'done').neq('gtd_bucket', 'trash').lte('scheduled_date', last)),
      rows<{ title: string; target_date: string }>(db.from('projects').select('title,target_date').eq('user_id', me).in('status', ['active', 'upcoming']).gt('target_date', today).lte('target_date', last)),
    ])
    if (review.error) throw review.error
    return {
      sort: review.count ?? 0, late: tasks.filter(t => t.scheduled_date < today).length,
      next: [...tasks.filter(t => t.scheduled_date > today).map(t => ({ date: t.scheduled_date, title: t.title })), ...projects.map(p => ({ date: p.target_date, title: `${p.title} is due` }))].sort((a, b) => a.date.localeCompare(b.date)),
    }
  }

  const [m, t, focus, h, tasks, pages, n, a] = await Promise.all([
    part(money()), part(training()),
    part(rows<{ started_at: string; duration_minutes: number | null }>(db.from('deep_work_sessions').select('started_at,duration_minutes').eq('user_id', me).gte('started_at', from).lt('started_at', to)).then(l => l.map(s => ({ date: day(s.started_at), minutes: s.duration_minutes ?? 0 })))),
    part(habits()),
    part(rows<{ title: string }>(db.from('tasks').select('title').eq('user_id', me).eq('status', 'done').gte('completed_at', at(start)).lt('completed_at', to).order('completed_at', { ascending: false })).then(l => l.map(x => x.title))),
    part(rows<{ read_on: string; pages: number | null; from_page: number | null; to_page: number | null }>(db.from('reading_sessions').select('read_on,pages,from_page,to_page').eq('user_id', me).gte('read_on', start).lte('read_on', end)).then(l => l.map(r => ({ date: r.read_on, pages: r.pages ?? Math.max(0, (r.to_page ?? 0) - (r.from_page ?? 0)) })))),
    part(notes()), part(ahead()),
  ])
  return { start, today, money: m, training: t, focus, habits: h, tasks, pages, notes: n, ahead: a }
}
