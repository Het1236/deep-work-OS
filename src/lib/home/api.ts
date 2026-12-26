'use client'
// The home page reads the same data as the phone app, plus tasks, goals and planner blocks.
import { createClient } from '@/lib/supabase/client'
import { createSession, discardSession, endSession, toggleHabitLog, updateTaskStatus } from '@/lib/data'
import { liveApi, type PhoneApi, type PhoneData } from '@/lib/phone/api'
import { localYmd } from '@/lib/nutrition'
import { addDays } from '@/lib/phone/compute'
import { weekOf } from '@/lib/plan/compute'
import type { Goal, PlannerBlock, Task } from '@/lib/types'

export type HomeData = PhoneData & { tasks: Task[] | null; goals: Goal[] | null; blocks: PlannerBlock[] | null; waiting: number; picked: string }
export type WrapUp = { minutes: number; intensity: number; deepPct: number; notes: string; taskIds: string[] }
export interface HomeApi {
  load(today: string): Promise<HomeData>
  sort: PhoneApi['sort']
  habit(id: string, date: string, done: boolean): Promise<void>
  task(id: string, done: boolean): Promise<void>
  start(): Promise<string>
  finish(id: string, w: WrapUp): Promise<void>
  discard(id: string): Promise<void>
}

export function homeApi(userId: string): HomeApi {
  const db = createClient(), phone = liveApi(userId)
  // A part that fails is null, so the page can say so instead of showing an empty list as if it were true.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const part = <T>(q: PromiseLike<{ data: any; error: any }>) => Promise.resolve(q).then(r => { if (r.error) throw r.error; return r.data as T }).catch(e => { console.error('home: a part did not load', e); return null })
  return {
    async load(today) {
      const [base, tasks, goals, blocks, waiting, week] = await Promise.all([
        phone.load(today),
        part<Task[]>(db.from('tasks').select('*').eq('user_id', userId).neq('status', 'done')),
        part<Goal[]>(db.from('goals').select('*').eq('user_id', userId).order('is_domino_goal', { ascending: false })),
        part<PlannerBlock[]>(db.from('planner_blocks').select('*').eq('user_id', userId).eq('block_date', today).order('start_slot')),
        db.from('inbound_signals').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('status', 'backfill').then(r => r.count ?? 0, () => 0),
        part<{ next_period_priorities: string | null } | null>(db.from('journal_entries').select('next_period_priorities').eq('user_id', userId).eq('entry_type', 'weekly').eq('entry_date', addDays(weekOf(today)[0], -7)).maybeSingle()),
      ])
      return { ...base, tasks, goals, blocks, waiting, picked: week?.next_period_priorities?.trim() ?? '' }
    },
    sort: phone.sort,
    habit: async (id, date, done) => { await toggleHabitLog(userId, id, date, done) },
    task: (id, done) => updateTaskStatus(id, done ? 'done' : 'todo'),
    start: async () => { const now = new Date(); return (await createSession({ user_id: userId, started_at: now.toISOString(), session_date: localYmd(now) })).id },
    finish: async (id, w) => {
      await endSession(id, { ended_at: new Date().toISOString(), duration_minutes: w.minutes, intensity_score: w.intensity, notes: w.notes || undefined, deep_work_pct: w.deepPct })
      for (const t of w.taskIds) await updateTaskStatus(t, 'done')
    },
    discard: discardSession,
  }
}
