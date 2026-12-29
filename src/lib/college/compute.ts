// Semesters, attendance and deadlines. Pure, tested in scripts/test-college.mts.
import type { ClassScheduleItem, CollegeKind, Task } from '../types.ts'
import { addDays, clock, niceDate, weekday } from '../phone/compute.ts'

// Classes run between these dates. Attendance is counted from counted_from, which is later when you start mid-semester.
export type Term = { name: string; starts_on: string; ends_on: string; counted_from: string; min_pct: number | null }
export type MarkStatus = 'present' | 'absent' | 'cancelled'
export type Mark = { date: string; course: string; start_time: string; term: string; status: MarkStatus }
export type Lecture = { date: string; course: string; title: string; start: string; end: string; place: string | null; term: string }
type Slot = Pick<ClassScheduleItem, 'day_of_week' | 'start_time' | 'end_time' | 'course_code' | 'title' | 'location' | 'term' | 'is_active' | 'from_date' | 'until_date' | 'skip_dates' | 'counts'>
type Due = Pick<Task, 'id' | 'title' | 'status' | 'scheduled_date' | 'scheduled_time' | 'college_kind' | 'course' | 'description' | 'time_estimate_minutes' | 'created_at'>

export const KINDS: { key: CollegeKind; label: string; minutes: number }[] = [
  { key: 'exam', label: 'Exam', minutes: 120 }, { key: 'quiz', label: 'Quiz', minutes: 30 },
  { key: 'assignment', label: 'Assignment', minutes: 0 }, { key: 'project', label: 'Project', minutes: 0 },
]
export const isSitting = (k: CollegeKind | null | undefined) => k === 'exam' || k === 'quiz'
/** What a captured task is, when its words say so plainly. */
export const kindOf = (title: string): CollegeKind | null =>
  /\b(exams?|mid-?\s?sems?|end-?\s?sems?|viva)\b/i.test(title) ? 'exam' : /\bquiz\b/i.test(title) ? 'quiz' : /\bassignments?\b/i.test(title) ? 'assignment' : null

const hm = (t: string) => t.slice(0, 5)
const dow = (d: string) => (new Date(`${d}T12:00:00`).getDay() + 6) % 7
const daysTo = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000)
export const courseOf = (c: Pick<Slot, 'course_code' | 'title'>) => c.course_code?.trim() || c.title.trim()
export const at = (t: string) => { const [h, m] = t.split(':').map(Number); return clock(h + m / 60) }

export const termOn = (terms: Term[], day: string) => terms.find(t => t.starts_on <= day && day <= t.ends_on) ?? null
/** A class whose semester has no dates yet always counts, as it did before semesters had dates. */
export const runsOn = (c: Pick<Slot, 'term' | 'from_date' | 'until_date' | 'skip_dates'>, terms: Term[], day: string) => {
  if ((c.from_date && day < c.from_date) || (c.until_date && day > c.until_date) || c.skip_dates?.includes(day)) return false
  const t = terms.find(t => t.name === c.term)
  return !t || (t.starts_on <= day && day <= t.ends_on)
}

export function lecturesOn(day: string, slots: Slot[], terms: Term[], off: string[]): Lecture[] {
  if (off.includes(day)) return []
  const d = dow(day), seen = new Set<string>()
  return slots.filter(c => c.is_active && c.day_of_week === d && runsOn(c, terms, day))
    .map(c => ({ date: day, course: courseOf(c), title: c.title, start: hm(c.start_time), end: hm(c.end_time), place: c.location, term: c.term ?? '' }))
    .filter(l => { const k = `${l.course}|${l.start}`; return !seen.has(k) && !!seen.add(k) })
    .sort((a, b) => a.start.localeCompare(b.start))
}

export const markOf = (l: Pick<Lecture, 'date' | 'course' | 'start'>, marks: Mark[]) => marks.find(m => m.date === l.date && m.course === l.course && hm(m.start_time) === l.start)?.status ?? null

export type CourseCount = {
  course: string; title: string; went: number; missed: number; unmarked: number; left: number
  pct: number | null            // of the classes you marked
  canMiss: number | null        // more classes you can miss; below zero when the limit is out of reach. Null without a limit.
}
const span = (from: string, to: string) => Array.from({ length: Math.max(0, daysTo(from, to) + 1) }, (_, i) => addDays(from, i))

/** `now` is HH:MM. A class counts as past once it has ended. */
export function counts(term: Term, slots: Slot[], marks: Mark[], off: string[], today: string, now: string): { courses: CourseCount[]; open: Lecture[] } {
  const by = new Map<string, CourseCount>(), open: Lecture[] = []
  const row = (course: string, title: string) => { const r = by.get(course) ?? { course, title, went: 0, missed: 0, unmarked: 0, left: 0, pct: null, canMiss: null }; by.set(course, r); return r }
  const mine = slots.filter(c => c.term === term.name && c.counts !== false)
  for (const c of mine) if (c.is_active) row(courseOf(c), c.title)
  // Marks are counted by themselves, so changing the timetable later never loses them.
  const kept = marks.filter(m => m.term === term.name && m.date >= term.counted_from && m.date <= term.ends_on)
  for (const m of kept) { const r = row(m.course, m.course); if (m.status === 'present') r.went++; else if (m.status === 'absent') r.missed++ }
  for (const day of span(term.counted_from > term.starts_on ? term.counted_from : term.starts_on, term.ends_on)) for (const l of lecturesOn(day, mine, [term], off)) {
    if (markOf(l, kept)) continue
    if (day < today || (day === today && l.end <= now)) { row(l.course, l.title).unmarked++; open.push(l) } else row(l.course, l.title).left++
  }
  for (const r of by.values()) {
    const held = r.went + r.missed, all = held + r.unmarked + r.left
    r.pct = held ? Math.round(r.went / held * 100) : null
    // Classes not marked yet are taken as attended here. The screen says so.
    if (term.min_pct != null && all) r.canMiss = Math.min(r.left, Math.floor(all * (100 - term.min_pct) / 100 + 1e-9) - r.missed)
  }
  return { courses: [...by.values()].sort((a, b) => (a.canMiss ?? 99) - (b.canMiss ?? 99) || a.course.localeCompare(b.course)), open: open.reverse() }
}

export const missText = (r: CourseCount) => r.canMiss == null ? null
  : r.canMiss < 0 ? 'Below your limit, even if you attend every class left'
    : !r.left ? 'No classes left'
      : r.canMiss === 0 ? 'Do not miss any more' : r.canMiss >= r.left ? 'Safe, even if you miss the rest' : `You can miss ${r.canMiss} more`

/** An exam or quiz whose day has passed is over. Work you hand in can still be late. */
export const isOver = (t: { scheduled_date: string | null; college_kind?: CollegeKind | null }, today: string) => isSitting(t.college_kind) && !!t.scheduled_date && t.scheduled_date < today
export const dueList = <T extends Due>(tasks: T[], today: string): T[] => tasks
  .filter(t => t.college_kind && t.status !== 'done' && t.scheduled_date && !isOver(t, today))
  .sort((a, b) => a.scheduled_date!.localeCompare(b.scheduled_date!) || (a.scheduled_time ?? '99').localeCompare(b.scheduled_time ?? '99'))

export function whenDue(t: Pick<Due, 'scheduled_date' | 'scheduled_time'>, today: string): string {
  const n = daysTo(today, t.scheduled_date!), time = t.scheduled_time ? `, ${at(t.scheduled_time)}` : ''
  return n < 0 ? `${-n} ${n === -1 ? 'day' : 'days'} late` : n === 0 ? `Today${time}` : n === 1 ? `Tomorrow${time}` : n < 7 ? `${weekday(t.scheduled_date!)}${time}` : `${niceDate(t.scheduled_date!)}, in ${n} days`
}

/** Exams with a time take a place in the day like a class does, so "leave by" works for them too. */
export const sittings = (tasks: Due[], day: string): ClassScheduleItem[] => tasks
  .filter(t => isSitting(t.college_kind) && t.status !== 'done' && t.scheduled_date === day && t.scheduled_time)
  .map(t => {
    const [h, m] = t.scheduled_time!.split(':').map(Number), start = h * 60 + m
    const end = Math.min(1439, start + (t.time_estimate_minutes || KINDS.find(k => k.key === t.college_kind)!.minutes))
    const text = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`
    return { id: t.id, user_id: '', day_of_week: dow(day), start_time: text(start), end_time: text(end), course_code: null, title: t.title, location: t.description, term: null, is_active: true }
  })
/** What to study on a day: exams a week ahead, work to hand in three days ahead. */
export const studyFor = (tasks: Due[], day: string) => dueList(tasks, day)
  .filter(t => { const n = daysTo(day, t.scheduled_date!); return n >= (isSitting(t.college_kind) ? 1 : 0) && n <= (isSitting(t.college_kind) ? 7 : 3) }).map(t => t.title)

export type CollegeAlert = { id: string; title: string; text: string; view: 'college' }
/** Said before it is late: exams at 7, 3 and 1 days, the rest at 3 and 1. The morning summary covers the day itself. */
export function collegeAlerts(o: { tasks: Due[]; term: Term | null; courses: CourseCount[]; today: string; createdOn: (t: Due) => string }): CollegeAlert[] {
  const out: CollegeAlert[] = []
  for (const t of dueList(o.tasks, o.today)) {
    const n = daysTo(o.today, t.scheduled_date!), stage = (t.college_kind === 'exam' ? [1, 3, 7] : [1, 3]).find(s => n <= s)
    // Added today: you know already, unless it is tomorrow.
    if (n < 1 || !stage || (stage > 1 && o.createdOn(t) === o.today)) continue
    out.push({ id: `due:${t.id}:${t.scheduled_date}:${stage}`, view: 'college', title: `${t.title} ${n === 1 ? 'is tomorrow' : `in ${n} days`}`,
      text: [`${weekday(t.scheduled_date!)}, ${niceDate(t.scheduled_date!)}${t.scheduled_time ? ` at ${at(t.scheduled_time)}` : ''}`, t.description].filter(Boolean).join('. ') })
  }
  if (o.term) for (const c of o.courses) if (c.canMiss != null && c.canMiss <= 1 && c.missed && c.left)
    out.push({ id: `miss:${o.term.name}:${c.course}:${Math.max(-1, c.canMiss)}`, view: 'college', title: `${c.title}: attendance`, text: `${missText(c)}. You missed ${c.missed} so far, and your limit is ${o.term.min_pct}%.` })
  return out
}

/** Why a semester cannot be saved, or null. */
export function termProblem(t: Term, others: Term[]): string | null {
  if (!t.name.trim()) return 'Give the semester a name'
  if (!t.starts_on || !t.ends_on) return 'Choose both dates'
  if (t.ends_on <= t.starts_on) return 'It has to end after it starts'
  if (daysTo(t.starts_on, t.ends_on) > 300) return 'That is longer than a semester. Check the year'
  if (t.min_pct != null && !(t.min_pct >= 1 && t.min_pct <= 100)) return 'The limit is a number from 1 to 100'
  const clash = others.find(o => o.name !== t.name && o.starts_on <= t.ends_on && t.starts_on <= o.ends_on)
  return clash ? `These dates overlap ${clash.name}` : null
}
export const slotProblem = (c: { title: string; course: string; days: number[]; start: string; end: string }): string | null =>
  !c.title.trim() && !c.course.trim() ? 'Enter the course' : !c.days.length ? 'Choose a day' : !c.start || !c.end ? 'Choose both times' : c.end <= c.start ? 'It has to end after it starts' : null
