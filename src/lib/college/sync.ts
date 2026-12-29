// Copies a Google calendar into the timetable. Server only: it reads the private address.
import type { SupabaseClient } from '@supabase/supabase-js'
import type { ClassScheduleItem, Task } from '../types.ts'
import { termProblem, type Term } from './compute.ts'
import { readFeed, type FeedSlot } from './ics.ts'

export type SyncResult = { name: string; changed: boolean; classes: number; work: number; off: number; ignored: string[] }
/** Its message is written for the user. */
export class CalendarProblem extends Error {}
const ZONE = 'Asia/Kolkata', LIMIT = 4_000_000
const hm = (t: string) => t.slice(0, 5)
const slotKey = (s: FeedSlot | ClassScheduleItem) => JSON.stringify([s.day_of_week, hm(s.start_time), hm(s.end_time), s.course_code, s.title, s.location, s.from_date ?? null, s.until_date ?? null, s.skip_dates?.length ? s.skip_dates : null, s.counts !== false])
const sameClass = (a: FeedSlot, b: ClassScheduleItem) => a.day_of_week === b.day_of_week && hm(a.start_time) === hm(b.start_time) && hm(a.end_time) === hm(b.end_time) && (a.course_code ?? a.title) === (b.course_code ?? b.title)

async function download(url: string): Promise<string> {
  let res: Response
  try { res = await fetch(url, { redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(12_000) }) }
  catch { throw new CalendarProblem('Google did not answer. It will be tried again') }
  if (res.status === 404 || res.status === 403 || res.status === 401) throw new CalendarProblem('Google no longer accepts this address. Copy a new one from Google Calendar')
  if (!res.ok) throw new CalendarProblem('Google did not answer. It will be tried again')
  const text = await res.text()
  if (text.length > LIMIT) throw new CalendarProblem('This calendar is too large')
  return text
}

/** Reads the calendar and changes only what differs. Nothing is touched when the calendar is empty or broken. */
export async function copyCalendar(admin: SupabaseClient, me: string, text: string, now = new Date()): Promise<SyncResult> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ok = <T>(r: { data: any; error: any }): T => { if (r.error) throw r.error; return r.data as T }
  let feed
  try { feed = readFeed(text) } catch { throw new CalendarProblem('Google did not send a whole calendar. It will be tried again') }
  if (!feed.slots.length) throw new CalendarProblem('This calendar has no classes, so your timetable stays as it was')
  const today = now.toLocaleDateString('en-CA', { timeZone: ZONE }), name = feed.name || 'Semester'
  const [terms, slots, tasks, days] = await Promise.all([
    admin.from('college_terms').select('name,starts_on,ends_on,counted_from,min_pct').eq('user_id', me).then(r => ok<Term[]>(r)),
    admin.from('class_schedule').select('*').eq('user_id', me).eq('is_active', true).then(r => ok<ClassScheduleItem[]>(r)),
    admin.from('tasks').select('*').eq('user_id', me).not('college_kind', 'is', null).then(r => ok<Task[]>(r)),
    admin.from('day_overrides').select('id,date,note,source').eq('user_id', me).eq('kind', 'holiday').then(r => ok<{ id: string; date: string; note: string | null; source: string | null }[]>(r)),
  ])

  const old = terms.find(t => t.name === name)
  const term: Term = {
    name, starts_on: feed.starts_on, ends_on: feed.ends_on > feed.starts_on ? feed.ends_on : feed.starts_on, min_pct: old?.min_pct ?? null,
    // Starting part-way counts from today. A day you chose yourself is kept.
    counted_from: old && old.counted_from !== old.starts_on ? old.counted_from : !old && feed.starts_on < today && feed.ends_on >= today ? today : feed.starts_on,
  }
  const wrong = termProblem(term, terms)
  if (wrong) throw new CalendarProblem(/longer/.test(wrong) ? 'A class in this calendar never ends. Give it an end date in Google Calendar' : wrong)

  const mine = slots.filter(s => s.term === name), want = new Map(feed.slots.map(s => [slotKey(s), s])), have = new Set<string>(), drop: string[] = []
  for (const s of mine) {
    const k = slotKey(s)
    if (s.source === 'google' && want.has(k) && !have.has(k)) have.add(k)
    // A class you typed in stays, unless Google has the same one.
    else if (s.source === 'google' || feed.slots.some(f => sameClass(f, s))) drop.push(s.id)
  }
  const add = [...want].filter(([k]) => !have.has(k)).map(([, s]) => ({ ...s, user_id: me, term: name, is_active: true, source: 'google' }))
  let changed = false
  if (!old || (['starts_on', 'ends_on', 'counted_from'] as const).some(k => old[k] !== term[k])) { ok(await admin.from('college_terms').upsert({ user_id: me, ...term, updated_at: now.toISOString() })); changed = true }
  // Added before the old ones go, so a failure in between leaves a double and never a gap. The next copy clears it.
  if (add.length) { ok(await admin.from('class_schedule').insert(add)); changed = true }
  if (drop.length) { ok(await admin.from('class_schedule').delete().eq('user_id', me).in('id', drop)); changed = true }

  const linked = new Map(tasks.filter(t => t.gcal_id).map(t => [t.gcal_id!, t])), used = new Set<string>()
  for (const w of feed.work) {
    // A moved exam keeps its place in the list: same event, another date.
    const uid = w.gcal_id.split('|')[0], single = feed.work.filter(x => x.gcal_id.startsWith(`${uid}|`)).length === 1
    const t = linked.get(w.gcal_id) ?? (single ? tasks.find(x => !used.has(x.id) && x.gcal_id?.startsWith(`${uid}|`)) : undefined)
      ?? tasks.find(x => !x.gcal_id && !used.has(x.id) && x.college_kind === w.college_kind && x.scheduled_date === w.scheduled_date && (w.course ? x.course === w.course : x.title === w.title))
    if (!t) {
      if (w.scheduled_date < today) continue
      ok(await admin.from('tasks').insert({ user_id: me, status: 'todo', priority: 1, gtd_bucket: 'calendar', ...w })); changed = true; continue
    }
    used.add(t.id)
    const next = { ...w, time_estimate_minutes: w.time_estimate_minutes ?? t.time_estimate_minutes, description: w.description ?? t.description }
    const now_ = { ...t, scheduled_time: t.scheduled_time ? hm(t.scheduled_time) : null } as Record<string, unknown>
    if (Object.entries(next).some(([k, v]) => (now_[k] ?? null) !== v)) { ok(await admin.from('tasks').update({ ...next, updated_at: now.toISOString() }).eq('id', t.id).eq('user_id', me)); changed = true }
  }
  // Taken out of Google: gone here too, unless it is done or its day has passed.
  const gone = tasks.filter(t => t.gcal_id && !used.has(t.id) && t.status !== 'done' && t.scheduled_date! >= today).map(t => t.id)
  if (gone.length) { ok(await admin.from('tasks').delete().eq('user_id', me).in('id', gone)); changed = true }

  const free = feed.off.filter(o => !days.some(d => d.date === o.date)), back = days.filter(d => d.source === 'google' && d.date >= today && !feed.off.some(o => o.date === d.date)).map(d => d.id)
  if (free.length) { ok(await admin.from('day_overrides').insert(free.map(o => ({ user_id: me, kind: 'holiday', source: 'google', ...o })))); changed = true }
  if (back.length) { ok(await admin.from('day_overrides').delete().eq('user_id', me).in('id', back)); changed = true }
  return { name, changed, classes: feed.slots.length, work: feed.work.length, off: feed.off.length, ignored: feed.ignored.slice(0, 10) }
}

/** Null when there is no link, or when it was read less than `minutes` ago. */
export async function syncCalendar(admin: SupabaseClient, me: string, minutes: number): Promise<SyncResult | null> {
  const now = new Date(), before = new Date(+now - minutes * 60_000).toISOString()
  // One claim at a time, so the phone and an open page never copy at the same moment.
  const { data, error } = await admin.from('calendar_links').update({ tried_at: now.toISOString() }).eq('user_id', me).or(`tried_at.is.null,tried_at.lt.${before}`).select('url').maybeSingle()
  if (error) throw error
  if (!data) return null
  try {
    const r = await copyCalendar(admin, me, await download(data.url), now)
    await admin.from('calendar_links').update({ name: r.name, synced_at: now.toISOString(), problem: null }).eq('user_id', me)
    return r
  } catch (e) {
    await admin.from('calendar_links').update({ problem: e instanceof CalendarProblem ? e.message : 'The last update did not work. It will be tried again' }).eq('user_id', me)
    throw e
  }
}

/** The first copy happens before the address is kept, so a wrong one changes nothing. */
export async function linkCalendar(admin: SupabaseClient, me: string, url: string): Promise<SyncResult> {
  const r = await copyCalendar(admin, me, await download(url)), at = new Date().toISOString()
  const { error } = await admin.from('calendar_links').upsert({ user_id: me, url, name: r.name, synced_at: at, tried_at: at, problem: null })
  if (error) throw error
  return r
}
