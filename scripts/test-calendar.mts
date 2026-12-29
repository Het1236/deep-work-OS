/* eslint-disable @typescript-eslint/no-explicit-any */
// node scripts/test-calendar.mts. Made-up courses only.
import { calendarUrl, happenings, names, readFeed } from '../src/lib/college/ics.ts'
import { counts, lecturesOn, runsOn } from '../src/lib/college/compute.ts'
let failed = 0
const eq = (n: string, a: unknown, b: unknown) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { failed++; console.log(`FAIL ${n}\n  got  ${JSON.stringify(a)}\n  want ${JSON.stringify(b)}`) } }
const ev = (uid: string, title: string, start: string, end: string, more = '') => `BEGIN:VEVENT\r\nDTSTART${start}\r\nDTEND${end}\r\n${more}UID:${uid}\r\nSUMMARY:${title}\r\nSTATUS:CONFIRMED\r\nBEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:Room: alarm\r\nEND:VALARM\r\nEND:VEVENT\r\n`
const cal = (...e: string[]) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nX-WR-CALNAME:SEM9\r\nX-WR-TIMEZONE:Asia/Kolkata\r\n${e.join('')}END:VCALENDAR\r\n`
const K = ';TZID=Asia/Kolkata:'
// 2027-01-04 is a Monday.
const weekly = ev('a', 'EC201 Signals (Section 1)', `${K}20270104T100000`, `${K}20270104T110000`, 'RRULE:FREQ=WEEKLY;UNTIL=20270201T182959Z;BYDAY=MO\r\nDESCRIPTION:Room: not announced yet\\nFaculty: A\\, B\r\n')
let f = readFeed(cal(weekly))
eq('name and dates', [f.name, f.starts_on, f.ends_on], ['SEM9', '2027-01-04', '2027-02-01'])
eq('one weekly class', f.slots, [{ day_of_week: 0, start_time: '10:00', end_time: '11:00', course_code: 'EC201', title: 'Signals', location: null, from_date: '2027-01-04', until_date: '2027-02-01', skip_dates: null, counts: true }])

f = readFeed(cal(weekly.replace('BYDAY=MO\r\n', 'BYDAY=MO\r\nEXDATE;TZID=Asia/Kolkata:20270118T100000\r\n'), ev('a', 'EC201 Signals (Section 1)', `${K}20270127T140000`, `${K}20270127T150000`, 'RECURRENCE-ID;TZID=Asia/Kolkata:20270125T100000\r\n')))
eq('cancelled and moved', f.slots.map(s => [s.day_of_week, s.start_time, s.from_date, s.until_date, s.skip_dates]), [[0, '10:00', '2027-01-04', '2027-02-01', ['2027-01-18', '2027-01-25']], [2, '14:00', '2027-01-27', '2027-01-27', null]])
const slots: any = f.slots.map(s => ({ ...s, term: 'SEM9', is_active: true })), term = { name: 'SEM9', starts_on: f.starts_on, ends_on: f.ends_on, counted_from: f.starts_on, min_pct: 75 }
eq('the day follows', ['2027-01-11', '2027-01-18', '2027-01-25', '2027-01-27', '2027-02-01', '2027-02-08'].map(d => lecturesOn(d, slots, [term], []).length), [1, 0, 0, 1, 1, 0])
eq('also before the semester has dates', ['2027-01-18', '2027-02-08'].map(d => runsOn(slots[0], [], d)), [false, false])
eq('counted once each', counts(term, slots, [], [], '2027-01-01', '08:00').courses.map(c => [c.course, c.left]), [['EC201', 4]])

f = readFeed(cal(ev('t', 'TA: MA400 Probability (Section 2)', `${K}20270105T093000`, `${K}20270105T110000`, 'RRULE:FREQ=WEEKLY;COUNT=6;BYDAY=TU,TH\r\nLOCATION:Room 12\\, Block B\r\n')))
eq('teaching is in the day but not counted', f.slots.map(s => [s.day_of_week, s.title, s.course_code, s.counts, s.until_date, s.location]), [[1, 'TA: Probability', 'MA400', false, '2027-01-19', 'Room 12, Block B'], [3, 'TA: Probability', 'MA400', false, '2027-01-21', 'Room 12, Block B']])
eq('teaching has no attendance', counts({ ...term, ends_on: '2027-03-01' }, f.slots.map(s => ({ ...s, term: 'SEM9', is_active: true })) as any, [], [], '2027-01-08', '08:00'), { courses: [], open: [] })
eq('every second week', happenings(cal(ev('b', 'EC1 Lab', `${K}20270104T100000`, `${K}20270104T110000`, 'RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=3\r\n'))).list.map(h => h.date), ['2027-01-04', '2027-01-18', '2027-02-01'])
eq('a rule it cannot read is said', happenings(cal(ev('m', 'Club', `${K}20270104T100000`, `${K}20270104T110000`, 'RRULE:FREQ=MONTHLY;BYDAY=1MO\r\n'))), { name: 'SEM9', list: [], ignored: ['Club'] })
eq('time zones', happenings(cal(ev('u', 'EC201 X', ':20270104T043000Z', ':20270104T053000Z'), ev('n', 'EC201 Y', ';TZID=America/New_York:20270104T003000', ';TZID=America/New_York:20270104T013000'), ev('l', 'EC201 Late', ':20270104T200000Z', ':20270104T210000Z'))).list.map(h => [h.date, h.start, h.end]), [['2027-01-04', '10:00', '11:00'], ['2027-01-04', '11:00', '12:00'], ['2027-01-05', '01:30', '02:30']])

f = readFeed(cal(weekly, ev('x', 'EXAM: EC201 Signals (End-Sem)', `${K}20270424T140000`, `${K}20270424T160000`, 'DESCRIPTION:Starts 14:00.\\nRoom: Hall 2\r\n'), ev('y', 'EC201 Mid-sem exam', ';VALUE=DATE:20270301', ';VALUE=DATE:20270302'), ev('z', 'EC201 Assignment 2', ';VALUE=DATE:20270210', ';VALUE=DATE:20270211'), ev('h', 'Holi break', ';VALUE=DATE:20270321', ';VALUE=DATE:20270324'), ev('p', 'Fest', ';VALUE=DATE:20270221', ';VALUE=DATE:20270222'), ev('o', 'EC201 Extra class', `${K}20270116T100000`, `${K}20270116T110000`)))
eq('exams and work', f.work.map(w => [w.title, w.college_kind, w.course, w.scheduled_date, w.scheduled_time, w.time_estimate_minutes, w.description]), [['EC201 Assignment 2', 'assignment', 'EC201', '2027-02-10', null, null, null], ['EC201 mid-sem exam', 'exam', 'EC201', '2027-03-01', null, null, null], ['Signals end-sem exam', 'exam', 'EC201', '2027-04-24', '14:00', 120, 'Hall 2']])
eq('exams do not stretch the semester', f.ends_on, '2027-02-01')
eq('days off', f.off.map(o => o.date), ['2027-03-21', '2027-03-22', '2027-03-23'])
eq('an extra class', f.slots.filter(s => s.from_date === s.until_date).map(s => [s.title, s.from_date, s.counts]), [['Extra class', '2027-01-16', true]])
eq('others are said, not guessed', f.ignored, ['Fest'])
eq('the same key every time', readFeed(cal(weekly, ev('x', 'EXAM: EC201 Signals', `${K}20270424T140000`, `${K}20270424T160000`))).work[0].gcal_id, 'x|2027-04-24T14:00')
eq('folded lines', names(happenings(cal(weekly.replace('SUMMARY:EC201 Signals (Section 1)', 'SUMMARY:EC201 Sig\r\n nals (Section 1)'))).list[0].title), { code: 'EC201', name: 'Signals', ta: false })
eq('cancelled event', happenings(cal(weekly.replace('CONFIRMED', 'CANCELLED'))).list, [])
eq('never ends is seen as too long', readFeed(cal(weekly.replace('UNTIL=20270201T182959Z;', ''))).ends_on > '2027-12-01', true)
for (const bad of ['<html>Sign in</html>', cal(weekly).slice(0, 300)]) { let e = ''; try { readFeed(bad) } catch (x) { e = (x as Error).message } eq('half a file is refused', e, 'Google did not send a whole calendar') }
const u = 'https://calendar.google.com/calendar/ical/abc%40group.calendar.google.com/private-0123abc/basic.ics'
eq('only a Google calendar address', [u, ` ${u} `, u.replace('https', 'webcal'), u.replace('https', 'http'), u.replace('calendar.google.com/', 'calendar.google.com.evil.in/'), 'https://calendar.google.com/calendar/embed?src=x', `${u}?x=1`, u.replace('/private', '/../private'), 'http://localhost/basic.ics'].map(x => !!calendarUrl(x)), [true, true, true, false, false, false, false, false, false])
console.log(failed ? `${failed} FAILED` : 'all passed'); process.exit(failed ? 1 : 0)
