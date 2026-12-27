// Pure sums for the Habits, Journals and Focus Timer pages.
import { addDays, minutesText, rupees } from '../phone/compute.ts'
import type { DeepWorkSession, Habit, HabitLog, JournalEntry } from '../types'

export const TIMES = [['morning', 'Morning'], ['afternoon', 'Afternoon'], ['evening', 'Evening'], ['anytime', 'Any time']] as const
export type TimeOfDay = typeof TIMES[number][0]

export const lastDays = (today: string, n: number) => Array.from({ length: n }, (_, i) => addDays(today, i - n + 1))

/** Days in a row up to today. Today still being open does not break the run. */
export function streak(done: Set<string>, today: string): number {
  let n = 0, d = done.has(today) ? today : addDays(today, -1)
  while (done.has(d)) { n++; d = addDays(d, -1) }
  return n
}

export type HabitRow = { habit: Habit; done: Set<string>; run: number; month: number }
export function habitRows(habits: Habit[], logs: HabitLog[], today: string): { time: TimeOfDay; label: string; rows: HabitRow[] }[] {
  const days = new Set(lastDays(today, 30))
  const rows = habits.map(habit => {
    const done = new Set(logs.filter(l => l.habit_id === habit.id && l.completed).map(l => l.log_date))
    return { habit, done, run: streak(done, today), month: [...done].filter(d => days.has(d)).length }
  })
  const known = new Set<string>(TIMES.map(t => t[0]))
  // A habit with no time, or one this page does not know, is still shown.
  return TIMES.map(([time, label]) => ({ time, label, rows: rows.filter(r => (known.has(r.habit.time_of_day) ? r.habit.time_of_day : 'anytime') === time) })).filter(g => g.rows.length)
}

/** Older sessions saved their note as JSON. Show the words only. */
export function plainNote(notes: string | null | undefined): string {
  const s = notes?.trim() ?? ''
  if (!s.startsWith('{')) return s
  try {
    const o = JSON.parse(s), words = typeof o.notes === 'string' ? o.notes.trim() : ''
    const slips = Array.isArray(o.distractions) ? o.distractions.filter((x: unknown) => typeof x === 'string' && x.trim()) : []
    return [words, slips.length ? `Pulled away by: ${slips.join(', ')}` : ''].filter(Boolean).join('. ')
  } catch { return s }
}
export const focusNote = (words: string, slips: string[]) => [words.trim(), slips.length ? `Pulled away by: ${slips.join(', ')}` : ''].filter(Boolean).join('. ')

export function byDay(sessions: Pick<DeepWorkSession, 'session_date' | 'duration_minutes'>[], today: string, n = 14) {
  return lastDays(today, n).map(date => ({ date, minutes: sessions.filter(s => s.session_date === date).reduce((a, s) => a + (s.duration_minutes ?? 0), 0) }))
}

export const FEEL = ['', 'Drained', 'Low', 'Okay', 'Good', 'Great']
export type Draft = { energy: number | null; reflection: string; wins: string; g1: string; g2: string; g3: string; tomorrow: string; closed: boolean }
export const draftOf = (e?: JournalEntry | null): Draft => ({ energy: e?.energy_score ?? null, reflection: e?.reflection ?? '', wins: e?.wins ?? '', g1: e?.gratitude_1 ?? '', g2: e?.gratitude_2 ?? '', g3: e?.gratitude_3 ?? '', tomorrow: e?.next_day_start ?? '', closed: e?.shutdown_done ?? false })
/** What the database keeps. An emptied box is saved as empty, so words can be removed. */
export const rowOf = (d: Draft) => {
  const t = (s: string) => s.trim() || null
  return { energy_score: d.energy, reflection: t(d.reflection), wins: t(d.wins), gratitude_1: t(d.g1), gratitude_2: t(d.g2), gratitude_3: t(d.g3), next_day_start: t(d.tomorrow), shutdown_done: d.closed }
}
export const same = (a: Draft, b: Draft) => JSON.stringify(rowOf(a)) === JSON.stringify(rowOf(b))
export const snippet = (e: JournalEntry) => [e.reflection, e.wins, e.gratitude_1, e.gratitude_2, e.gratitude_3, e.next_day_start].find(x => x?.trim())?.trim() ?? (e.energy_score ? `Felt ${FEEL[e.energy_score].toLowerCase()}` : 'No words')

export type Facts = { spent: number; payments: number; trained: string[]; focus: number; habits: string[]; tasks: string[] }
export function factLines(f: Facts): string[] {
  const list = (xs: string[]) => xs.length > 3 ? `${xs.slice(0, 3).join(', ')} and ${xs.length - 3} more` : xs.join(', ')
  return [
    f.payments ? `Spent ${rupees(f.spent)} in ${f.payments} ${f.payments === 1 ? 'payment' : 'payments'}` : '',
    f.trained.length ? `Trained: ${list(f.trained)}` : '',
    f.focus ? `Focused for ${minutesText(f.focus)}` : '',
    f.tasks.length ? `Finished: ${list(f.tasks)}` : '',
    f.habits.length ? `Habits: ${list(f.habits)}` : '',
  ].filter(Boolean)
}

/** "Due today", "Due in 9 days", "3 days late". */
export function dueText(date: string | null | undefined, today: string): { text: string; late: boolean } | null {
  if (!date) return null
  const n = Math.round((+new Date(`${date}T12:00:00`) - +new Date(`${today}T12:00:00`)) / 864e5), days = (x: number) => `${x} ${x === 1 ? 'day' : 'days'}`
  return n === 0 ? { text: 'Due today', late: false } : n > 0 ? { text: n > 60 ? `Due in ${Math.round(n / 30)} months` : `Due in ${days(n)}`, late: false } : { text: `${days(-n)} late`, late: true }
}
export const progress = (tasks: { status: string }[] = []) => ({ done: tasks.filter(t => t.status === 'done').length, total: tasks.length })
