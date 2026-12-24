// node scripts/test-home.mts
import assert from 'node:assert/strict'
import { dueTasks, focusWeek, homeGoals, stripEvents, timer } from '../src/lib/home/compute.ts'
/* eslint-disable @typescript-eslint/no-explicit-any */
const T = '2026-12-24'
const plan: any = { blocks: [{ start: '22:00', end: '05:00', kind: 'sleep', title: 'Sleep' }, { start: '09:00', end: '11:00', kind: 'class', title: 'Lecture' }, { start: '11:00', end: '12:00', kind: 'study', title: 'Study' }] }
const own = (a: number, b: number): any => ({ start_slot: a, end_slot: b, title: 'Mine', block_type: 'deep_work' })

let s = stripEvents(plan, [])
assert.deepEqual(s.events.map(e => [e.title, e.start, e.end, e.lane]), [['Sleep', 0, 5, 0], ['Lecture', 9, 11, 0], ['Study', 11, 12, 0], ['Sleep', 22, 24, 0]], 'sleep is split at midnight')
assert.equal(s.lanes, 1)
s = stripEvents(plan, [own(20, 23), own(20, 21), own(5, 5)])
assert.equal(s.lanes, 3); assert.equal(s.events.filter(e => e.mine).length, 2, 'an empty block is left out')
for (const a of s.events) for (const b of s.events) if (a !== b && a.lane === b.lane) assert.ok(a.end <= b.start || b.end <= a.start, 'nothing overlaps in a lane')
assert.deepEqual(stripEvents(null, []), { events: [], lanes: 1 })

const f = focusWeek([{ date: T, minutes: 25 }, { date: T, minutes: 25 }, { date: '2026-12-18', minutes: 60 }, { date: '2026-12-17', minutes: 30 }, { date: '2026-12-11', minutes: 10 }, { date: '2026-12-10', minutes: 999 }], T)
assert.deepEqual([f.today, f.week, f.before, f.bars.length, f.bars[6].label], [50, 110, 40, 7, 'Today'])

const t = (id: string, scheduled_date: string | null, status = 'todo', priority = 1): any => ({ id, scheduled_date, status, priority })
assert.deepEqual(dueTasks([t('a', T), t('b', '2026-12-25'), t('c', null), t('d', '2026-12-01'), t('e', T, 'done'), t('f', T, 'todo', 5)], T).map(x => x.id), ['d', 'f', 'a'])

const g = (id: string, is_wig: boolean, progress_pct = 10, status = 'developing'): any => ({ id, is_wig, progress_pct, status })
assert.deepEqual(homeGoals([g('a', false), g('b', true), g('c', true, 100)]).map(x => x.id), ['b'])
assert.deepEqual(homeGoals([g('a', false), g('b', false), g('c', false, 1, 'integrated'), g('d', false), g('e', false)]).map(x => x.id), ['a', 'b', 'd'])
assert.deepEqual([timer(0), timer(65), timer(3725)], ['00:00', '01:05', '1:02:05'])
console.log('home: all passed')
