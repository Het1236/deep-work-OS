// Dates, half-hour slots and lists for the planning page. Pure, tested in scripts/test-plan.mts.
import type { GtdBucket, PlannerBlock, Project, Task, TimeBlock } from '../types.ts'
import { addDays } from '../phone/compute.ts'
import { isOver } from '../college/compute.ts'

export type View = 'day' | 'month' | 'lists'
export type List = Exclude<GtdBucket, 'trash'>
export const LISTS: { key: List; label: string; empty: string }[] = [
  { key: 'inbox', label: 'Inbox', empty: 'Your inbox is empty.' },
  { key: 'next_action', label: 'Next', empty: 'Nothing here. Sort your inbox, or add a task above.' },
  { key: 'calendar', label: 'With a date', empty: 'No tasks have a date.' },
  { key: 'waiting_for', label: 'Waiting', empty: 'You are not waiting for anyone.' },
  { key: 'someday', label: 'Someday', empty: 'Ideas you may do later go here.' },
  { key: 'reference', label: 'Reference', empty: 'Things to keep, with nothing to do, go here.' },
]
export const KINDS = [
  { key: 'deep_work', label: 'Deep work', tone: 'iris' }, { key: 'wig', label: 'Main goal', tone: 'mint' },
  { key: 'meeting', label: 'Meeting', tone: 'sky' }, { key: 'personal', label: 'Personal', tone: 'honey' }, { key: 'break', label: 'Break', tone: 'coral' },
] as const
export const toneOfKind = (k: string) => KINDS.find(x => x.key === k)?.tone ?? 'iris'

export const isDate = (s: string | null | undefined): s is string => {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const d = new Date(`${s}T00:00:00Z`)
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}
const dayNumber = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay()
// Weeks start on Sunday.
export const weekOf = (d: string) => { const first = addDays(d, -dayNumber(d)); return Array.from({ length: 7 }, (_, i) => addDays(first, i)) }
// Whole weeks, so the first and last rows also hold days of the months around it.
export function monthOf(d: string): string[] {
  const month = d.slice(0, 7), out: string[] = []
  for (let day = weekOf(`${month}-01`)[0]; day.slice(0, 7) <= month || out.length % 7; day = addDays(day, 1)) out.push(day)
  return out
}
// The same day in another month, or its last day when that month is shorter.
export function shiftMonth(d: string, n: number): string {
  const [y, m, day] = d.split('-').map(Number), last = new Date(Date.UTC(y, m + n, 0)).getUTCDate()
  return new Date(Date.UTC(y, m - 1 + n, Math.min(day, last))).toISOString().slice(0, 10)
}

const open = (t: Task) => t.status !== 'done'
// A dated task belongs with the dated ones, unless someone else has it.
export const listOf = (t: Task): GtdBucket => t.scheduled_date && (t.gtd_bucket === 'inbox' || t.gtd_bucket === 'next_action') ? 'calendar' : t.gtd_bucket
export const inList = (tasks: Task[], list: List) => tasks.filter(t => open(t) && listOf(t) === list).sort((a, b) =>
  list === 'calendar' ? (a.scheduled_date ?? '9').localeCompare(b.scheduled_date ?? '9') || b.priority - a.priority
    : list === 'waiting_for' ? (a.waiting_since ?? '').localeCompare(b.waiting_since ?? '')
      : list === 'inbox' ? a.created_at.localeCompare(b.created_at) : b.priority - a.priority || a.created_at.localeCompare(b.created_at))

const planned = (t: Task) => t.gtd_bucket !== 'reference' && t.gtd_bucket !== 'trash' && t.gtd_bucket !== 'someday'
// What to choose from while planning one day. Late tasks only count against today.
export function forDay(tasks: Task[], day: string, today: string) {
  const live = tasks.filter(planned), byDate = inOrder(live.filter(t => open(t) && t.scheduled_date))
  return {
    late: day === today ? byDate.filter(t => t.scheduled_date! < today && !isOver(t, today)) : [],
    due: byDate.filter(t => t.scheduled_date === day),
    done: live.filter(t => !open(t) && t.scheduled_date === day),
    undated: [...inList(live, 'next_action'), ...inList(live, 'inbox')],
  }
}
const inOrder = (ts: Task[]) => [...ts].sort((a, b) => a.scheduled_date!.localeCompare(b.scheduled_date!) || b.priority - a.priority)

// Half-hour slots: 0 is midnight, 48 the next one.
export const slotsFor = (t: Pick<Task, 'time_estimate_minutes'>) => Math.min(16, Math.max(1, Math.ceil((t.time_estimate_minutes || 60) / 30)))
export const fit = (start: number, length: number) => { const n = Math.min(48, Math.max(1, length)), s = Math.min(48 - n, Math.max(0, start)); return { start_slot: s, end_slot: s + n } }
export const length = (slots: number) => { const h = Math.floor(slots / 2); return [h ? `${h} h` : '', slots % 2 ? '30 min' : ''].filter(Boolean).join(' ') || '0 h' }
export const plannedSlots = (blocks: PlannerBlock[]) => {
  // Counted once where two blocks overlap.
  const used = new Set<number>()
  for (const b of blocks) for (let s = b.start_slot; s < b.end_slot; s++) used.add(s)
  return used.size
}

// Side by side only where things really overlap.
export function columns<T extends { start: number; end: number }>(items: T[]): (T & { col: number; cols: number })[] {
  const out: (T & { col: number; cols: number })[] = []
  let group: (T & { col: number; cols: number })[] = [], ends: number[] = [], until = -1
  const close = () => { for (const g of group) g.cols = ends.length; out.push(...group); group = []; ends = [] }
  for (const e of [...items].sort((a, b) => a.start - b.start || b.end - a.end)) {
    if (e.start >= until) { close(); until = -1 }
    let col = ends.findIndex(x => x <= e.start)
    if (col < 0) col = ends.length
    ends[col] = e.end; until = Math.max(until, e.end)
    group.push({ ...e, col, cols: 1 })
  }
  close()
  return out
}

export type OldBlock = { id: string; date: string; title: string; start: number; end: number }
// The old calendar saved the hour you typed as if it were London time, so it is read back the same way.
export const oldBlock = (b: Pick<TimeBlock, 'id' | 'title' | 'start_time' | 'end_time'>): OldBlock => {
  const at = (s: string) => new Date(s).toISOString(), hour = (s: string) => Number(s.slice(11, 13)) + Number(s.slice(14, 16)) / 60
  const s = at(b.start_time), e = at(b.end_time), start = hour(s)
  return { id: b.id, date: s.slice(0, 10), title: b.title, start, end: e.slice(0, 10) > s.slice(0, 10) ? 24 : Math.max(start + .5, hour(e)) }
}

export type MonthItem = { id: string; title: string; kind: 'deadline' | 'task' | 'block'; done?: boolean; tone: string }
export function monthItems(day: string, d: { tasks: Task[]; blocks: PlannerBlock[]; old: OldBlock[]; projects: Project[] }): MonthItem[] {
  return [
    ...d.projects.filter(p => p.target_date === day && p.status !== 'archived').map(p => ({ id: p.id, title: `${p.title} is due`, kind: 'deadline' as const, done: p.status === 'done', tone: 'coral' })),
    ...d.tasks.filter(t => t.scheduled_date === day && planned(t)).map(t => ({ id: t.id, title: t.title, kind: 'task' as const, done: !open(t), tone: 'mint' })),
    ...d.blocks.filter(b => b.block_date === day).map(b => ({ id: b.id, title: b.title, kind: 'block' as const, tone: toneOfKind(b.block_type) })),
    ...d.old.filter(b => b.date === day).map(b => ({ id: b.id, title: b.title, kind: 'block' as const, tone: 'iris' })),
  ]
}
