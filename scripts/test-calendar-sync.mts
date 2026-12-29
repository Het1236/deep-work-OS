/* eslint-disable @typescript-eslint/no-explicit-any */
// node scripts/test-calendar-sync.mts. Copies a made-up calendar into a stand-in database.
import { copyCalendar, linkCalendar, syncCalendar } from '../src/lib/college/sync.ts'
let failed = 0, n = 0, writes = 0
const eq = (name: string, a: unknown, b: unknown) => { if (JSON.stringify(a) !== JSON.stringify(b)) { failed++; console.log(`FAIL ${name}\n  got  ${JSON.stringify(a)}\n  want ${JSON.stringify(b)}`) } }
const db: Record<string, any[]> = { college_terms: [], class_schedule: [], tasks: [], day_overrides: [], calendar_links: [] }
const admin: any = { from(t: string) {
  const f: ((x: any) => boolean)[] = []; let job: any = null, one = false
  const p: any = {
    select: () => p, eq: (k: string, v: any) => (f.push(x => x[k] === v), p), in: (k: string, v: any[]) => (f.push(x => v.includes(x[k])), p), not: (k: string) => (f.push(x => x[k] != null), p),
    or: (q: string) => { const lt = /tried_at\.lt\.(.+)$/.exec(q)![1]; f.push(x => !x.tried_at || x.tried_at < lt); return p }, maybeSingle: () => (one = true, p),
    insert: (v: any) => (job = ['insert', v], p), update: (v: any) => (job = ['update', v], p), delete: () => (job = ['delete'], p), upsert: (v: any) => (job = ['upsert', v], p),
    then: (res: any, rej: any) => Promise.resolve().then(() => {
      let rows = db[t].filter(x => f.every(g => g(x)))
      if (job) { if (t !== 'calendar_links') writes++
        if (job[0] === 'insert') db[t].push(...[job[1]].flat().map((v: any) => ({ id: `n${++n}`, ...v })))
        if (job[0] === 'update') rows.forEach(x => Object.assign(x, job[1]))
        if (job[0] === 'delete') db[t] = db[t].filter(x => !rows.includes(x))
        if (job[0] === 'upsert') { const o = db[t].find(x => x.user_id === job[1].user_id && (t === 'calendar_links' || x.name === job[1].name)); if (o) Object.assign(o, job[1]); else db[t].push({ ...job[1] }) } }
      rows = structuredClone(rows); return { data: one ? rows[0] ?? null : rows, error: null } }).then(res, rej),
  }
  return p } }
const ev = (uid: string, title: string, a: string, b: string, more = '') => `BEGIN:VEVENT\nDTSTART;TZID=Asia/Kolkata:${a}\nDTEND;TZID=Asia/Kolkata:${b}\n${more}UID:${uid}\nSUMMARY:${title}\nEND:VEVENT\n`
const day = (uid: string, title: string, a: string, b: string) => `BEGIN:VEVENT\nDTSTART;VALUE=DATE:${a}\nDTEND;VALUE=DATE:${b}\nUID:${uid}\nSUMMARY:${title}\nEND:VEVENT\n`
const cal = (...e: string[]) => `BEGIN:VCALENDAR\nX-WR-CALNAME:SEM9\n${e.join('')}END:VCALENDAR\n`
const sig = ev('a', 'EC201 Signals', '20270104T100000', '20270104T110000', 'RRULE:FREQ=WEEKLY;COUNT=10\n'), ta = ev('t', 'TA: MA400 Maths', '20270105T093000', '20270105T110000', 'RRULE:FREQ=WEEKLY;COUNT=10\n')
const exam = ev('x', 'EXAM: EC201 Signals (End-Sem)', '20270424T140000', '20270424T160000'), now = new Date('2026-12-29T06:00:00Z'), copy = (t: string, at = now) => copyCalendar(admin, 'u', t, at)
const slots = () => db.class_schedule.filter(s => s.user_id === 'u' && s.term === 'SEM9').map(s => [s.title, s.day_of_week, s.source ?? null, s.counts !== false]), refused = async (t: string, at = now) => { try { await copy(t, at); return '' } catch (e) { return (e as Error).message } }

// Typed in before: the same class, one of my own, an exam, and someone else's things.
const own = (o: any) => ({ id: `n${++n}`, user_id: 'u', term: 'SEM9', is_active: true, start_time: '10:00:00', end_time: '11:00:00', course_code: 'EC201', title: 'Signals', location: null, day_of_week: 0, source: null, ...o })
db.class_schedule.push(own({}), own({ day_of_week: 5, title: 'Music', course_code: null }), own({ user_id: 'other' }), own({ term: 'SEM8', is_active: false }))
db.tasks.push({ id: 'e1', user_id: 'u', title: 'Signals exam', status: 'todo', college_kind: 'exam', course: 'EC201', scheduled_date: '2027-04-24', scheduled_time: '14:00:00', time_estimate_minutes: 90, description: 'Chapters 1 to 5', gcal_id: null }, { id: 'e2', user_id: 'other', title: 'Signals exam', status: 'todo', college_kind: 'exam', course: 'EC201', scheduled_date: '2027-04-24', gcal_id: null })
let r = await copy(cal(sig, ta, exam, day('h', 'Holi break', '20270322', '20270324')))
eq('result', [r.name, r.changed, r.classes, r.work, r.off], ['SEM9', true, 2, 1, 2])
eq('same class replaced, own class kept', slots(), [['Music', 5, null, true], ['Signals', 0, 'google', true], ['TA: Maths', 1, 'google', false]])
eq('others untouched', [db.class_schedule.filter(s => s.user_id === 'other' || s.term === 'SEM8').length, db.tasks.find(t => t.id === 'e2')!.gcal_id], [2, null])
eq('the exam is joined, not doubled', db.tasks.filter(t => t.user_id === 'u').map(t => [t.id, t.title, t.time_estimate_minutes, t.description, !!t.gcal_id]), [['e1', 'Signals end-sem exam', 120, 'Chapters 1 to 5', true]])
eq('semester', db.college_terms.map(t => [t.name, t.starts_on, t.ends_on, t.counted_from, t.min_pct]), [['SEM9', '2027-01-04', '2027-03-09', '2027-01-04', null]])
eq('days off', db.day_overrides.map(d => [d.date, d.source]), [['2027-03-22', 'google'], ['2027-03-23', 'google']])
writes = 0; r = await copy(cal(sig, ta, exam, day('h', 'Holi break', '20270322', '20270324'))); eq('again changes nothing', [r.changed, writes], [false, 0])

db.college_terms[0].min_pct = 80
r = await copy(cal(sig.replace('UID', 'EXDATE;TZID=Asia/Kolkata:20270111T100000\nUID'), exam.replaceAll('20270424', '20270426')))
eq('changes come through', [slots(), db.class_schedule.find(s => s.source && s.title === 'Signals')!.skip_dates, db.tasks.filter(t => t.user_id === 'u').map(t => [t.id, t.scheduled_date]), db.day_overrides.length, db.college_terms[0].min_pct], [[['Music', 5, null, true], ['Signals', 0, 'google', true]], ['2027-01-11'], [['e1', '2027-04-26']], 0, 80])
const before = JSON.stringify(db)
eq('an empty calendar takes nothing away', [await refused(cal()), await refused('<html>'), JSON.stringify(db) === before], ['This calendar has no classes, so your timetable stays as it was', 'Google did not send a whole calendar. It will be tried again', true])
eq('a class without an end is explained', [await refused(cal(sig.replace(';COUNT=10', ''))), JSON.stringify(db) === before], ['A class in this calendar never ends. Give it an end date in Google Calendar', true])
await copy(cal(sig)); eq('an exam taken out of Google goes', db.tasks.filter(t => t.user_id === 'u').length, 0)
await copy(cal(sig, exam)); db.tasks.find(t => t.user_id === 'u')!.status = 'done'; await copy(cal(sig)); eq('a finished one stays', db.tasks.filter(t => t.user_id === 'u').length, 1)
db.college_terms.push({ user_id: 'u', name: 'SEM10', starts_on: '2027-03-01', ends_on: '2027-06-01', counted_from: '2027-03-01', min_pct: null }); eq('semesters do not overlap', await refused(cal(sig)), 'These dates overlap SEM10'); db.college_terms.pop()
db.college_terms = []; await copy(cal(sig), new Date('2027-01-20T06:00:00Z')); eq('joined part-way, counted from today', db.college_terms[0].counted_from, '2027-01-20'); await copy(cal(sig), new Date('2027-01-25T06:00:00Z')); eq('and that day stays', db.college_terms[0].counted_from, '2027-01-20')

let sent = cal(sig), status = 200, asked = 0
globalThis.fetch = (async () => { asked++; return new Response(sent, { status }) }) as any
eq('no link, nothing asked', [await syncCalendar(admin, 'u', 30), asked], [null, 0])
status = 404; let said = ''; try { await linkCalendar(admin, 'u', 'x') } catch (e) { said = (e as Error).message } eq('a wrong address is not kept', [/no longer accepts/.test(said), db.calendar_links.length], [true, 0])
status = 200; await linkCalendar(admin, 'u', 'x'); eq('linked', [db.calendar_links[0].name, db.calendar_links[0].problem], ['SEM9', null])
asked = 0; eq('not again so soon', [await syncCalendar(admin, 'u', 30), asked], [null, 0])
db.calendar_links[0].tried_at = '2020-01-01T00:00:00.000Z'; const both = await Promise.all([syncCalendar(admin, 'u', 30), syncCalendar(admin, 'u', 30)]); eq('two at once copy once', [both.filter(Boolean).length, asked], [1, 1])
db.calendar_links[0].tried_at = null; sent = cal(); try { await syncCalendar(admin, 'u', 30) } catch { /* said below */ } eq('a problem is shown', db.calendar_links[0].problem, 'This calendar has no classes, so your timetable stays as it was')
console.log(failed ? `${failed} FAILED` : 'all passed'); process.exit(failed ? 1 : 0)
