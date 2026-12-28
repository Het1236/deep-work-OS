// Numbers for the website's home page, worked out from real entries. Pure, tested in scripts/test-home.mts.
import { isOver } from '../college/compute.ts'
import type { Goal, PlannerBlock, Task } from '../types.ts'
import { addDays, dialEvents, weekday, type DayMinutes, type DialEvent } from '../phone/compute.ts'
import type { DayPlan } from '../types.ts'

export type StripEvent = DialEvent & { lane: number; mine: boolean }

// The day plan and your own planner blocks on one line. Things that overlap go to a second or third lane.
export function stripEvents(plan: DayPlan | null, blocks: PlannerBlock[]): { events: StripEvent[]; lanes: number } {
  const own = blocks.filter(b => b.end_slot > b.start_slot).map(b => ({
    start: b.start_slot / 2, end: b.end_slot / 2, title: b.title, sub: 'From your planner',
    tone: b.block_type === 'deep_work' || b.block_type === 'wig' ? 'iris' as const : b.block_type === 'meeting' ? 'sky' as const : 'honey' as const, go: null, mine: true,
  }))
  const all = [...dialEvents(plan).map(e => ({ ...e, mine: false })), ...own]
    // Sleep crosses midnight, so on a flat line it is two pieces.
    .flatMap(e => e.end > 24 ? [{ ...e, end: 24 }, { ...e, start: 0, end: e.end - 24 }] : [e])
    .sort((a, b) => a.start - b.start || b.end - a.end)
  const free: number[] = []
  const events = all.map(e => {
    let lane = free.findIndex(t => t <= e.start + 1e-6)
    if (lane < 0) lane = free.length
    free[lane] = e.end
    return { ...e, lane }
  })
  return { events, lanes: Math.max(1, free.length) }
}

// The last seven days of focus against the seven before.
export function focusWeek(focus: DayMinutes[], today: string) {
  const sum = (d: string) => focus.filter(f => f.date === d).reduce((s, f) => s + f.minutes, 0)
  const bars = Array.from({ length: 7 }, (_, i) => { const date = addDays(today, i - 6); return { date, letter: weekday(date)[0], label: date === today ? 'Today' : weekday(date), minutes: sum(date) } })
  return { today: sum(today), week: bars.reduce((s, b) => s + b.minutes, 0), before: Array.from({ length: 7 }, (_, i) => sum(addDays(today, i - 13))).reduce((a, b) => a + b, 0), bars }
}

// Due today or already late, oldest first.
export const dueTasks = (tasks: Task[], today: string) => tasks
  .filter(t => t.status !== 'done' && t.scheduled_date && t.scheduled_date <= today && !isOver(t, today))
  .sort((a, b) => a.scheduled_date!.localeCompare(b.scheduled_date!) || b.priority - a.priority)

// Pinned goals first. With none pinned, the ones still in progress.
export function homeGoals(goals: Goal[]): Goal[] {
  const open = goals.filter(g => g.status !== 'integrated' && g.progress_pct < 100), pinned = open.filter(g => g.is_wig)
  return (pinned.length ? pinned : open).slice(0, 3)
}

export const timer = (s: number) => {
  const h = Math.floor(s / 3600), two = (n: number) => String(n).padStart(2, '0')
  return `${h ? `${h}:` : ''}${two(Math.floor(s % 3600 / 60))}:${two(s % 60)}`
}
