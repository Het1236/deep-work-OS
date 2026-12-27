'use client'
// Reads and writes for the Habits, Journals and Focus Timer pages. A failed read throws, so a page never shows "nothing" when it could not look.
import { createClient } from '@/lib/supabase/client'
import { createHabit, discardSession, endSession, createSession, updateTaskStatus } from '@/lib/data'
import { localYmd } from '@/lib/nutrition'
import { addDays, ADJUSTMENT } from '@/lib/phone/compute'
import type { DeepWorkSession, Habit, HabitLog, JournalEntry, Task } from '@/lib/types'
import { rowOf, streak, type Draft, type Facts, type TimeOfDay } from './compute'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rows = async <T>(q: PromiseLike<{ data: any; error: any }>) => { const r = await q; if (r.error) throw r.error; return (r.data ?? []) as T[] }

export function dailyApi(me: string) {
  const db = createClient()
  return {
    habits: async (today: string) => {
      const [all, logs] = await Promise.all([
        rows<Habit>(db.from('habits').select('*').eq('user_id', me).order('sort_order').order('created_at')),
        rows<HabitLog>(db.from('habit_logs').select('*').eq('user_id', me).eq('completed', true).gte('log_date', addDays(today, -120))),
      ])
      return { active: all.filter(h => h.is_active !== false), stopped: all.filter(h => h.is_active === false), logs }
    },
    tick: (id: string, date: string, done: boolean) => rows(db.from('habit_logs').upsert({ user_id: me, habit_id: id, log_date: date, completed: done }, { onConflict: 'habit_id,log_date' }).select('id')),
    addHabit: (name: string, time: TimeOfDay) => createHabit({ user_id: me, name, time_of_day: time }),
    editHabit: (id: string, patch: Partial<Pick<Habit, 'name' | 'time_of_day' | 'is_active'>>) => rows(db.from('habits').update(patch).eq('id', id).eq('user_id', me).select('id')),

    journal: () => rows<JournalEntry>(db.from('journal_entries').select('*').eq('user_id', me).eq('entry_type', 'daily').order('entry_date', { ascending: false }).limit(400)),
    write: (date: string, d: Draft) => rows(db.from('journal_entries').upsert({ user_id: me, entry_type: 'daily', entry_date: date, ...rowOf(d) }, { onConflict: 'user_id,entry_type,entry_date' }).select('id')),
    facts: async (date: string): Promise<Facts> => {
      const from = new Date(`${date}T00:00:00`).toISOString(), to = new Date(`${addDays(date, 1)}T00:00:00`).toISOString()
      const [txns, gym, runs, focus, logs, habits, tasks] = await Promise.all([
        rows<{ amount: number; note: string | null }>(db.from('transactions').select('amount,note').eq('user_id', me).eq('type', 'expense').eq('txn_date', date)),
        rows<{ title: string }>(db.from('workouts').select('title').eq('user_id', me).eq('is_synthetic', false).gte('started_at', from).lt('started_at', to)),
        rows<{ distance_m: number }>(db.from('runs').select('distance_m').eq('user_id', me).eq('is_synthetic', false).gte('started_at', from).lt('started_at', to)),
        rows<{ duration_minutes: number | null }>(db.from('deep_work_sessions').select('duration_minutes').eq('user_id', me).eq('session_date', date)),
        rows<{ habit_id: string }>(db.from('habit_logs').select('habit_id').eq('user_id', me).eq('completed', true).eq('log_date', date)),
        rows<{ id: string; name: string }>(db.from('habits').select('id,name').eq('user_id', me)),
        rows<{ title: string }>(db.from('tasks').select('title').eq('user_id', me).eq('status', 'done').gte('completed_at', from).lt('completed_at', to)),
      ])
      const paid = txns.filter(t => t.note !== ADJUSTMENT)
      return {
        spent: paid.reduce((s, t) => s + Number(t.amount), 0), payments: paid.length,
        trained: [...gym.map(w => w.title || 'Gym'), ...runs.map(r => `${(Number(r.distance_m) / 1000).toFixed(1)} km run`)],
        focus: focus.reduce((s, f) => s + (f.duration_minutes ?? 0), 0),
        habits: habits.filter(h => logs.some(l => l.habit_id === h.id)).map(h => h.name), tasks: tasks.map(t => t.title),
      }
    },

    focus: async (today: string) => {
      const [sessions, tasks] = await Promise.all([
        rows<DeepWorkSession>(db.from('deep_work_sessions').select('*').eq('user_id', me).gte('session_date', addDays(today, -60)).not('duration_minutes', 'is', null).order('started_at', { ascending: false })),
        rows<Task>(db.from('tasks').select('*').eq('user_id', me).neq('status', 'done').or('gtd_bucket.is.null,gtd_bucket.not.in.(trash,reference,someday)').order('scheduled_date', { nullsFirst: false }).limit(60)),
      ])
      return { sessions, tasks }
    },
    start: async (today: string) => (await createSession({ user_id: me, started_at: new Date().toISOString(), session_date: today })).id as string,
    finish: async (id: string, w: { minutes: number; intensity: number; deepPct: number; notes: string; taskIds: string[] }) => {
      await endSession(id, { ended_at: new Date().toISOString(), duration_minutes: w.minutes, intensity_score: w.intensity, notes: w.notes || undefined, deep_work_pct: w.deepPct })
      for (const t of w.taskIds) await updateTaskStatus(t, 'done')
    },
    addPast: (date: string, minutes: number, notes: string) => {
      const start = new Date(`${date}T12:00:00`)
      return rows(db.from('deep_work_sessions').insert({ user_id: me, session_date: date, started_at: start.toISOString(), ended_at: new Date(+start + minutes * 60000).toISOString(), duration_minutes: minutes, intensity_score: 7, deep_work_pct: 100, notes: notes.trim() || null }).select('id'))
    },
    discard: discardSession,

    growth: async () => {
      const [profile, badges, sessions, logs, closed] = await Promise.all([
        rows<{ xp_total: number | null }>(db.from('profiles').select('xp_total').eq('id', me)),
        rows<{ badge_key: string; earned_at: string | null }>(db.from('achievements').select('badge_key,earned_at').eq('user_id', me)),
        rows<{ session_date: string | null; duration_minutes: number | null }>(db.from('deep_work_sessions').select('session_date,duration_minutes').eq('user_id', me).not('duration_minutes', 'is', null)),
        rows<HabitLog>(db.from('habit_logs').select('habit_id,log_date').eq('user_id', me).eq('completed', true)),
        rows<{ id: string }>(db.from('journal_entries').select('id').eq('user_id', me).eq('shutdown_done', true)),
      ])
      const days = new Map<string, Set<string>>()
      for (const l of logs) days.set(l.habit_id, (days.get(l.habit_id) ?? new Set()).add(l.log_date))
      const today = localYmd()
      return {
        xp: profile[0]?.xp_total ?? 0, badges, sessions: sessions.length, minutes: sessions.reduce((n, s) => n + (s.duration_minutes ?? 0), 0), closed: closed.length,
        focusRun: streak(new Set(sessions.map(s => s.session_date ?? '')), today), habitRun: Math.max(0, ...[...days.values()].map(d => streak(d, today))),
      }
    },
  }
}
export type DailyApi = ReturnType<typeof dailyApi>
