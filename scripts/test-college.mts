// Run: node scripts/test-college.mts
import { collegeAlerts, counts, dueList, isOver, kindOf, lecturesOn, missText, runsOn, sittings, slotProblem, studyFor, termOn, termProblem, whenDue } from '../src/lib/college/compute.ts'
import { buildDayPlan } from '../src/lib/fitness/dayplan.ts'
import { forDay } from '../src/lib/plan/compute.ts'
import { morningText } from '../src/lib/phone/watch.ts'
let failed = 0
const eq = (name: string, a: unknown, e: unknown) => { const ok = JSON.stringify(a) === JSON.stringify(e); if (!ok) failed++; console.log(`${ok ? '  ok ' : 'FAIL '} ${name}${ok ? '' : `\n  expected ${JSON.stringify(e)}\n  actual   ${JSON.stringify(a)}`}`) }
/* eslint-disable @typescript-eslint/no-explicit-any */
// 4 January 2027 is a Monday. Four weeks, so four Mondays and four Wednesdays.
const term: any = { name: 'S6', starts_on: '2027-01-04', ends_on: '2027-01-31', counted_from: '2027-01-04', min_pct: 75 }
const slot = (day: number, start: string, end: string, o: any = {}): any => ({ id: `${day}${start}`, user_id: 'u', day_of_week: day, start_time: `${start}:00`, end_time: `${end}:00`, course_code: 'CS1', title: 'Systems', location: 'R1', term: 'S6', is_active: true, ...o })
const slots = [slot(0, '09:00', '10:00'), slot(2, '09:00', '10:00')]
const mark = (date: string, status: string, o: any = {}): any => ({ date, course: 'CS1', start_time: '09:00:00', term: 'S6', status, ...o })
const one = (marks: any[], today: string, now = '12:00', off: string[] = [], t = term, s = slots) => { const r = counts(t, s, marks, off, today, now); return { ...r.courses[0], open: r.open.length } }

eq('classes stop outside the semester', ['2027-01-03', '2027-01-04', '2027-01-31', '2027-02-01'].map(d => runsOn({ term: 'S6' }, [term], d)), [false, true, true, false])
eq('a semester without dates keeps running', runsOn({ term: 'S5' }, [term], '2026-12-28'), true)
eq('which semester', [termOn([term], '2027-01-10')?.name, termOn([term], '2026-12-28')], ['S6', null])
eq('lectures of a day', lecturesOn('2027-01-04', [...slots, slots[0]], [term], []).map(l => [l.course, l.start, l.end]), [['CS1', '09:00', '10:00']])
eq('none on a day off', lecturesOn('2027-01-04', slots, [term], ['2027-01-04']), [])

let c = one([], '2027-01-04', '08:00')
eq('before it starts: 8 classes, 2 may be missed', [c.left, c.unmarked, c.pct, c.canMiss], [8, 0, null, 2])
eq('a running class is not past yet', one([], '2027-01-04', '09:59').unmarked, 0)
eq('past when it ends', one([], '2027-01-04', '10:00').unmarked, 1)
c = one([mark('2027-01-04', 'absent'), mark('2027-01-06', 'present')], '2027-01-06')
eq('one missed', [c.went, c.missed, c.left, c.pct, c.canMiss, missText(c)], [1, 1, 6, 50, 1, 'You can miss 1 more'])
c = one([mark('2027-01-04', 'absent'), mark('2027-01-06', 'absent')], '2027-01-06'); eq('at the limit', missText(c), 'Do not miss any more')
c = one(['04', '06', '11'].map(d => mark(`2027-01-${d}`, 'absent')), '2027-01-11'); eq('past the limit', [c.canMiss, missText(c)], [-1, 'Below your limit, even if you attend every class left'])
c = one([mark('2027-01-04', 'cancelled')], '2027-01-04'); eq('a cancelled class counts for nothing', [c.went, c.missed, c.unmarked, c.left, c.canMiss, c.pct], [0, 0, 0, 7, 1, null])
eq('a holiday takes classes away', one([], '2027-01-04', '08:00', ['2027-01-06', '2027-01-11']).left, 6)
c = one([], '2027-01-20'); eq('not marked is asked, newest first', [c.unmarked, c.open, counts(term, slots, [], [], '2027-01-20', '12:00').open[0].date], [6, 6, '2027-01-20'])
c = one([], '2027-01-31'); eq('nothing left', [c.left, missText(c)], [0, 'No classes left'])
eq('no limit, no advice', [one([], '2027-01-04', '12:00', [], { ...term, min_pct: null }).canMiss, missText(one([], '2027-01-04', '12:00', [], { ...term, min_pct: null }))], [null, null])
eq('100% means none', one([], '2027-01-04', '08:00', [], { ...term, min_pct: 100 }).canMiss, 0)
eq('exact share is not rounded away', one([], '2027-01-04', '08:00', [], { ...term, min_pct: 50 }).canMiss, 4)
c = one([mark('2027-01-04', 'absent'), mark('2027-01-20', 'present')], '2027-01-20', '12:00', [], { ...term, counted_from: '2027-01-18' })
eq('counted from a later day', [c.went, c.missed, c.unmarked, c.left], [1, 0, 1, 2])
c = one([mark('2027-01-04', 'absent')], '2027-01-05', '12:00', [], term, [slot(1, '14:00', '15:00')]); eq('a moved class keeps its marks', [c.missed, c.left], [1, 4])
eq('two courses, most urgent first', counts(term, [...slots, slot(0, '11:00', '12:00', { course_code: 'MA2', title: 'Maths' })], [mark('2027-01-04', 'absent', { course: 'MA2', start_time: '11:00:00' })], [], '2027-01-04', '23:00').courses.map(x => x.course), ['MA2', 'CS1'])

const T = '2027-01-10', task = (id: string, kind: string, date: string, o: any = {}): any => ({ id, title: `${id} ${kind}`, status: 'todo', gtd_bucket: 'calendar', priority: 1, college_kind: kind, scheduled_date: date, scheduled_time: null, description: null, time_estimate_minutes: null, created_at: '2027-01-01T00:00:00Z', ...o })
const work = [task('OS', 'exam', '2027-01-17', { scheduled_time: '10:00:00', description: 'Hall 2' }), task('DB', 'assignment', '2027-01-11'), task('Old', 'exam', '2027-01-09'), task('Late', 'assignment', '2027-01-08'), task('Net', 'project', '2027-01-30')]
eq('coming up: a past exam is over, late work is not', dueList(work, T).map(t => t.id), ['Late', 'DB', 'OS', 'Net'])
eq('over', [isOver(work[2], T), isOver(work[3], T), isOver({ scheduled_date: '2020-01-01' }, T)], [true, false, false])
eq('the plan agrees', forDay(work, T, T).late.map(t => t.id), ['Late'])
eq('when', dueList(work, T).map(t => whenDue(t, T)), ['2 days late', 'Tomorrow', '17 January, in 7 days, 10:00 am'].slice(0, 2).concat(['17 January, in 7 days', '30 January, in 20 days']))
eq('today with a time', whenDue(work[0], '2027-01-17'), 'Today, 10:00 am')
const say = (today: string, o: any = {}) => collegeAlerts({ tasks: work, term: null, courses: [], today, createdOn: () => '2027-01-01', ...o }).map(a => a.id)
eq('alerts a week ahead', say(T), ['due:DB:2027-01-11:1', 'due:OS:2027-01-17:7'])
eq('one stage at a time', [say('2027-01-13'), say('2027-01-14'), say('2027-01-16'), say('2027-01-17')].map(x => x.filter(i => i.startsWith('due:OS'))), [['due:OS:2027-01-17:7'], ['due:OS:2027-01-17:3'], ['due:OS:2027-01-17:1'], []])
eq('not about what was added today, except tomorrow', say(T, { createdOn: () => T }), ['due:DB:2027-01-11:1'])
eq('the text', collegeAlerts({ tasks: [work[0]], term: null, courses: [], today: '2027-01-14', createdOn: () => '' })[0], { id: 'due:OS:2027-01-17:3', view: 'college', title: 'OS exam in 3 days', text: 'Sunday, 17 January at 10:00 am. Hall 2' })
const cc = (marks: any[], today: string) => collegeAlerts({ tasks: [], term, courses: counts(term, slots, marks, [], today, '12:00').courses, today, createdOn: () => '' })
eq('attendance is said when one is left', cc([mark('2027-01-04', 'absent')], '2027-01-04').map(a => [a.id, a.text]), [['miss:S6:CS1:1', 'You can miss 1 more. You missed 1 so far, and your limit is 75%.']])
eq('quiet with none missed', cc([mark('2027-01-04', 'present')], '2027-01-04'), [])

const routine: any = { wake_time: '06:00', routine_minutes: 60, commute_minutes: 30, sleep_time: '22:00', winddown_minutes: 30, gym_closed_from: null, gym_closed_to: null }
const plan = (o: any = {}) => buildDayPlan({ date: '2027-01-17', dayOfWeek: 6, classes: [slot(6, '09:30', '10:30'), slot(6, '15:00', '16:00', { course_code: 'MA2' })], programDay: null, mealSlots: [], routine, overrides: [], exams: sittings(work, '2027-01-17'), ...o })
eq('an exam takes its place in the day', plan().blocks.filter(b => b.kind === 'class').map(b => [b.start, b.end, b.title]), [['10:00', '12:00', 'OS exam'], ['15:00', '16:00', 'MA2 Systems']])
eq('also on a holiday, with time to leave', plan({ overrides: [{ kind: 'holiday' }] }).blocks.filter(b => b.kind === 'class' || b.kind === 'travel').map(b => b.start), ['09:30', '10:00', '12:00'])
eq('an exam without a time is not placed', sittings([task('X', 'exam', T)], T), [])
eq('study for what is near', studyFor(work, T), ['Late assignment', 'DB assignment', 'OS exam'].slice(1))
eq('study blocks say what for', [...new Set(plan({ exams: [], study: ['A', 'B'] }).blocks.filter(b => b.kind === 'study').map(b => b.title))], ['Study: A', 'Study: B'])
eq('without college nothing changes', [...new Set(plan({ exams: undefined }).blocks.filter(b => b.kind === 'study').map(b => b.title))], ['Study block'])
eq('morning', morningText({ night: null, heart: null, first: null, leave: null, toSpend: null, start: '', exams: ['Today: OS exam at 10:00 am.'], due: [], bills: [], today: T }).text, 'Today: OS exam at 10:00 am.')

eq('words', ['OS exam', 'Mid sem DB', 'endsem maths', 'Quiz 2', 'Submit assignment 3', 'Examine the car', 'Pay fees'].map(kindOf), ['exam', 'exam', 'exam', 'quiz', 'assignment', null, null])
eq('semester checks', [termProblem(term, []), termProblem({ ...term, ends_on: '2027-01-01' }, []), termProblem({ ...term, ends_on: '2028-05-01' }, []), termProblem({ ...term, name: 'S7' }, [term]), termProblem(term, [term]), termProblem({ ...term, min_pct: 0 }, [])],
  [null, 'It has to end after it starts', 'That is longer than a semester. Check the year', 'These dates overlap S6', null, 'The limit is a number from 1 to 100'])
eq('class checks', [slotProblem({ title: 'A', course: '', days: [0], start: '09:00', end: '10:00' }), slotProblem({ title: '', course: '', days: [0], start: '09:00', end: '10:00' }), slotProblem({ title: 'A', course: '', days: [], start: '09:00', end: '10:00' }), slotProblem({ title: 'A', course: '', days: [0], start: '10:00', end: '09:00' })], [null, 'Enter the course', 'Choose a day', 'It has to end after it starts'])
console.log(failed ? `${failed} FAILED` : 'all passed'); process.exit(failed ? 1 : 0)
