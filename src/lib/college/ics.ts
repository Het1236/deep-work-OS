// Reads a Google Calendar feed into classes, exams and days off. Pure, tested in scripts/test-calendar.mts.
import type { CollegeKind } from '../types.ts'
import { addDays } from '../phone/compute.ts'
import { kindOf, KINDS, isSitting } from './compute.ts'

const ZONE = 'Asia/Kolkata', DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU']
export type Happening = { key: string; title: string; place: string | null; date: string; start: string | null; end: string | null }
export type FeedSlot = { day_of_week: number; start_time: string; end_time: string; course_code: string | null; title: string; location: string | null; from_date: string; until_date: string; skip_dates: string[] | null; counts: boolean }
export type FeedWork = { gcal_id: string; title: string; college_kind: CollegeKind; course: string | null; scheduled_date: string; scheduled_time: string | null; time_estimate_minutes: number | null; description: string | null }
export type Feed = { name: string; starts_on: string; ends_on: string; slots: FeedSlot[]; work: FeedWork[]; off: { date: string; note: string }[]; ignored: string[] }

/** The private address Google gives for one calendar. Nothing else may be fetched. */
export function calendarUrl(text: string): string | null {
  const t = text.trim().replace(/^webcal:/i, 'https:')
  return /^https:\/\/calendar\.google\.com\/calendar\/ical\/[\w.%@+#-]+\/(private-[a-z0-9]+|public)\/(basic|full)\.ics$/i.test(t) ? t : null
}

type Prop = { value: string; tz: string | null; day: boolean }
type Raw = { props: Record<string, Prop[]> }
const iso = (v: string) => `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}${v.length > 8 ? `T${v.slice(9, 11)}:${v.slice(11, 13)}` : ''}`
const unescape = (s: string) => s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1')
const ms = (stamp: string) => Date.parse(`${stamp.length > 10 ? stamp : `${stamp}T00:00`}:00Z`)
const stampIn = (at: number, tz: string) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(at).map(x => [x.type, x.value]))
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`
}
/** A wall clock time in one zone, as the wall clock of another. */
function move(stamp: string, from: string, to: string): string {
  if (from === to || stamp.length === 10) return stamp
  let at = ms(stamp)
  if (from !== 'UTC') { at -= ms(stampIn(at, from)) - at; at -= ms(stampIn(at, from)) - ms(stamp) }
  return stampIn(at, to)
}
const zoneOf = (p: Prop) => p.value.endsWith('Z') ? 'UTC' : p.tz ?? ZONE

function parse(text: string): { name: string; events: Raw[] } {
  const events: Raw[] = [], open: string[] = []
  let name = '', now: Raw | null = null
  for (const line of text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    const m = /^([A-Za-z-]+)((?:;[^:;=]+=(?:"[^"]*"|[^:;]*))*):(.*)$/.exec(line)
    if (!m) continue
    const key = m[1].toUpperCase(), value = m[3]
    if (key === 'BEGIN') { open.push(value); if (value === 'VEVENT') now = { props: {} }; continue }
    if (key === 'END') { open.pop(); if (value === 'VEVENT' && now) { events.push(now); now = null } continue }
    if (key === 'X-WR-CALNAME') name = unescape(value).trim()
    // Alarms sit inside events and have descriptions of their own.
    if (!now || open.at(-1) !== 'VEVENT') continue
    const tz = /;TZID="?([^":;]+)/i.exec(m[2])?.[1] ?? null
    ;(now.props[key] ??= []).push({ value, tz, day: /VALUE=DATE(?![-\w])/i.test(m[2]) || /^\d{8}$/.test(value) })
  }
  return { name, events }
}

/** Start times of a repeating event, in its own zone. Null when the rule is a kind this cannot read. */
function repeat(first: string, rule: string, zone: string): string[] | null {
  const r = Object.fromEntries(rule.split(';').map(x => x.split('=')).map(([k, v]) => [k.toUpperCase(), v ?? '']))
  const every = Number(r.INTERVAL || 1), count = r.COUNT ? Number(r.COUNT) : Infinity
  if (!['DAILY', 'WEEKLY'].includes(r.FREQ) || !(every >= 1) || Object.keys(r).some(k => !['FREQ', 'INTERVAL', 'COUNT', 'UNTIL', 'BYDAY', 'WKST'].includes(k))) return null
  const day = first.slice(0, 10), clock = first.slice(10), dow = (d: string) => (new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7
  const days = r.BYDAY ? r.BYDAY.split(',').map(d => DAYS.indexOf(d)) : r.FREQ === 'WEEKLY' ? [dow(day)] : [0, 1, 2, 3, 4, 5, 6]
  if (days.includes(-1)) return null
  const until = !r.UNTIL ? null : r.UNTIL.endsWith('Z') && clock ? move(iso(r.UNTIL), 'UTC', zone) : iso(r.UNTIL)
  const week = DAYS.indexOf(r.WKST || 'MO'), back = (dow(day) - week + 7) % 7, out: string[] = []
  // A little over a year, so a class that never ends is noticed and not followed for ever.
  for (let i = 0; i < 400 && out.length < count; i++) {
    const d = addDays(day, i)
    if (until && (until.length > 10 ? d + clock > until : d > until)) break
    if (r.FREQ === 'DAILY' ? i % every : Math.floor((i + back) / 7) % every) continue
    if (days.includes(dow(d))) out.push(d + clock)
  }
  return out
}

/** Every event as it really happens, with changed and cancelled dates applied, in Indian time. */
export function happenings(text: string): { name: string; list: Happening[]; ignored: string[] } {
  if (!/BEGIN:VCALENDAR/i.test(text.slice(0, 500)) || !/END:VCALENDAR\s*$/i.test(text)) throw new Error('Google did not send a whole calendar')
  const { name, events } = parse(text), list: Happening[] = [], ignored: string[] = []
  const one = (e: Raw, k: string) => e.props[k]?.[0], uid = (e: Raw) => one(e, 'UID')?.value ?? ''
  const at = (p: Prop) => move(iso(p.value.replace(/Z$/, '')), zoneOf(p), ZONE)
  // One date of a repeating event that was moved or changed replaces that date.
  const changed = new Set(events.filter(e => e.props['RECURRENCE-ID']).map(e => `${uid(e)}|${at(one(e, 'RECURRENCE-ID')!)}`))
  for (const e of events) {
    const s = one(e, 'DTSTART'), title = unescape(one(e, 'SUMMARY')?.value ?? '').trim(), rid = one(e, 'RECURRENCE-ID')
    if (!s || !title || one(e, 'STATUS')?.value.toUpperCase() === 'CANCELLED') continue
    const zone = zoneOf(s), first = iso(s.value.replace(/Z$/, '')), rule = one(e, 'RRULE')?.value
    const note = unescape(one(e, 'DESCRIPTION')?.value ?? ''), room = /(?:^|\n)\s*(?:room|venue)\s*:\s*(.+)/i.exec(note.replace(/<br\s*\/?>/gi, '\n'))?.[1].trim()
    const place = unescape(one(e, 'LOCATION')?.value ?? '').trim() || (room && !/not announced|tba|tbd/i.test(room) ? room : '') || null
    const e2 = one(e, 'DTEND'), took = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/.exec(one(e, 'DURATION')?.value ?? '')
    const long = e2 ? ms(move(iso(e2.value.replace(/Z$/, '')), zoneOf(e2), zone)) - ms(first) : took ? (Number(took[1] ?? 0) * 1440 + Number(took[2] ?? 0) * 60 + Number(took[3] ?? 0)) * 60_000 : 0
    const times = rule ? repeat(first, rule, zone) : [first]
    if (!times) { ignored.push(title); continue }
    for (const r of e.props.RDATE ?? []) for (const v of r.value.split(',')) times.push(move(iso(v.replace(/Z$/, '')), zoneOf({ ...r, value: v }), zone))
    const skip = new Set((e.props.EXDATE ?? []).flatMap(p => p.value.split(',').map(v => at({ ...p, value: v }))))
    for (const t of new Set(times)) {
      const here = move(t, zone, ZONE), key = `${uid(e)}|${rid ? at(rid) : here}`
      if (skip.has(here) || (!rid && changed.has(key))) continue
      if (s.day) { for (let i = 0, n = Math.min(120, Math.max(1, Math.round(long / 86_400_000))); i < n; i++) list.push({ key: i ? `${key}+${i}` : key, title, place, date: addDays(here, i), start: null, end: null }); continue }
      const end = stampIn(ms(here) + long, 'UTC')
      list.push({ key, title, place, date: here.slice(0, 10), start: here.slice(11), end: end.slice(0, 10) > here.slice(0, 10) ? '23:59' : end.slice(11) })
    }
  }
  return { name, list: list.sort((a, b) => (a.date + (a.start ?? '')).localeCompare(b.date + (b.start ?? ''))), ignored }
}

/** "TA: MA400 Probability (Section 2)" is a course code, a name and whether it is teaching. */
export function names(title: string): { code: string | null; name: string; ta: boolean } {
  const ta = /^TA\b\s*[:-]?\s*/i.test(title), t = title.replace(/^TA\b\s*[:-]?\s*/i, '')
  const m = /^([A-Z]{2,4})\s?-?(\d{3}[A-Z]?)\b\s*[:,-]?\s*(.*)$/.exec(t)
  const name = (m ? m[3] : t).replace(/\s*[([]?\b(section|sec)\b\.?\s*-?\s*\w+[)\]]?\s*$/i, '').trim()
  return { code: m ? m[1] + m[2] : null, name: (ta ? 'TA: ' : '') + (name || (m ? m[1] + m[2] : t)), ta }
}
const OFF = /\b(holiday|no (class|classes|college)|vacation|(mid[- ]?sem\w*|semester|diwali|winter|summer) break|break|university closed)\b/i

export function readFeed(text: string): Feed {
  const { name, list, ignored } = happenings(text)
  const work: FeedWork[] = [], off = new Map<string, string>(), groups = new Map<string, { h: Happening; dates: string[] }>()
  for (const h of list) {
    const kind = kindOf(h.title) ?? (/\b(submission|deadline|due)\b/i.test(h.title) ? 'assignment' : /\bproject (demo|presentation|review)\b/i.test(h.title) ? 'project' : null)
    if (kind) {
      const n = names(h.title.replace(/^\s*(end[- ]?sem\w*|mid[- ]?sem\w*)?\s*(exams?|quiz|assignment|submission|deadline)\s*[:-]\s*/i, '')), when = /\b(mid|end)[- ]?\s?sem/i.exec(h.title)?.[1].toLowerCase()
      const base = n.name.replace(/\s*\(?\b(mid|end)[- ]?\s?sem\w*( exams?)?\b\)?/i, '').trim(), label = KINDS.find(k => k.key === kind)!.label.toLowerCase()
      const say = kind === 'exam' ? `${when ? `${when}-sem ` : ''}exam` : label
      const minutes = h.start && h.end ? (ms(`${h.date}T${h.end}`) - ms(`${h.date}T${h.start}`)) / 60_000 : 0
      work.push({ gcal_id: h.key, college_kind: kind, course: n.code, title: (n.code && !new RegExp(`\\b${label}\\b`, 'i').test(base) ? `${base || n.code} ${say}` : h.title).slice(0, 120), scheduled_date: h.date, scheduled_time: h.start, time_estimate_minutes: isSitting(kind) && minutes > 0 ? minutes : null, description: h.place })
    } else if (OFF.test(h.title) && !h.start) off.set(h.date, h.title.slice(0, 60))
    else if (!h.start || h.end! <= h.start) { if (!ignored.includes(h.title)) ignored.push(h.title) }
    else {
      const k = [(new Date(`${h.date}T12:00:00Z`).getUTCDay() + 6) % 7, h.start, h.end, h.title, h.place].join('|'), g = groups.get(k)
      if (g) { if (!g.dates.includes(h.date)) g.dates.push(h.date) } else groups.set(k, { h, dates: [h.date] })
    }
  }
  const slots = [...groups.values()].map(({ h, dates }): FeedSlot => {
    const n = names(h.title), from = dates[0], until = dates.at(-1)!, skip: string[] = []
    for (let d = from; d < until; d = addDays(d, 7)) if (!dates.includes(d)) skip.push(d)
    // Without a course code it is an event in your day, not a class with attendance.
    return { day_of_week: (new Date(`${from}T12:00:00Z`).getUTCDay() + 6) % 7, start_time: h.start!, end_time: h.end!, course_code: n.code, title: n.name, location: h.place, from_date: from, until_date: until, skip_dates: skip.length ? skip : null, counts: !!n.code && !n.ta }
  })
  const starts_on = slots.map(s => s.from_date).sort()[0] ?? '', ends_on = slots.map(s => s.until_date).sort().at(-1) ?? ''
  return { name: name.slice(0, 40), starts_on, ends_on, slots, work, off: [...off].map(([date, note]) => ({ date, note })), ignored }
}
