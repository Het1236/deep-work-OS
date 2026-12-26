// node scripts/test-plan.mts
import assert from 'node:assert/strict'
import { columns, fit, forDay, inList, isDate, length, listOf, monthItems, monthOf, oldBlock, plannedSlots, shiftMonth, slotsFor, weekOf } from '../src/lib/plan/compute.ts'
/* eslint-disable @typescript-eslint/no-explicit-any */
const T = '2026-12-26'
assert.deepEqual([isDate(T), isDate('2026-02-30'), isDate('x'), isDate(null)], [true, false, false, false])
assert.deepEqual([weekOf(T)[0], weekOf(T)[6], weekOf('2026-12-27')[0]], ['2026-12-20', T, '2026-12-27'], 'weeks start on Sunday')
for (const d of ['2026-02-10', '2026-12-26', '2027-01-01', '2028-02-29']) {
  const m = monthOf(d), own = m.filter(x => x.startsWith(d.slice(0, 7)))
  assert.equal(m.length % 7, 0); assert.equal(own.length, new Date(+d.slice(0, 4), +d.slice(5, 7), 0).getDate(), `every day of ${d.slice(0, 7)}`)
  assert.equal(new Set(m).size, m.length); assert.ok(m.length <= 42); assert.ok(weekOf(d).every(x => m.includes(x)), 'the week of any day is in its month')
}
assert.equal(monthOf('2026-02-10').length, 28, 'February 2026 is exactly four rows')
assert.deepEqual([shiftMonth('2026-01-31', 1), shiftMonth('2026-12-26', 1), shiftMonth('2026-01-15', -1), shiftMonth('2028-01-31', 1)], ['2026-02-28', '2027-01-26', '2025-12-15', '2028-02-29'])

let n = 0
const t = (title: string, gtd_bucket: string, scheduled_date: string | null = null, o: any = {}): any => ({ id: title, title, gtd_bucket, scheduled_date, status: 'todo', priority: 0, created_at: String(++n), ...o })
const tasks = [t('late', 'calendar', '2026-12-01'), t('today', 'next_action', T), t('later', 'calendar', '2026-12-30'), t('next', 'next_action'), t('in', 'inbox'), t('some', 'someday', T), t('ref', 'reference'), t('finished', 'calendar', T, { status: 'done' }), t('asked', 'waiting_for', T)]
const ids = (x: any[]) => x.map(y => y.id)
let d = forDay(tasks, T, T)
assert.deepEqual([ids(d.late), ids(d.due), ids(d.done), ids(d.undated)], [['late'], ['today', 'asked'], ['finished'], ['next', 'in']])
d = forDay(tasks, '2026-12-30', T)
assert.deepEqual([ids(d.late), ids(d.due)], [[], ['later']], 'late tasks show only on today')
assert.deepEqual([listOf(tasks[1]), listOf(tasks[8])], ['calendar', 'waiting_for'])
assert.deepEqual(ids(inList(tasks, 'calendar')), ['late', 'today', 'later'])
assert.equal(['inbox', 'next_action', 'calendar', 'waiting_for', 'someday', 'reference'].reduce((s, l) => s + inList(tasks, l as any).length, 0), 8, 'each open task is in exactly one list')

assert.deepEqual([slotsFor({ time_estimate_minutes: null }), slotsFor({ time_estimate_minutes: 2 }), slotsFor({ time_estimate_minutes: 61 }), slotsFor({ time_estimate_minutes: 9999 })], [2, 1, 3, 16])
assert.deepEqual([fit(47, 4), fit(-3, 2), fit(10, 0)], [{ start_slot: 44, end_slot: 48 }, { start_slot: 0, end_slot: 2 }, { start_slot: 10, end_slot: 11 }])
assert.deepEqual([length(0), length(1), length(2), length(5)], ['0 h', '30 min', '1 h', '2 h 30 min'])
assert.equal(plannedSlots([{ start_slot: 2, end_slot: 6 }, { start_slot: 4, end_slot: 8 }] as any), 6)

const c = columns([{ start: 1, end: 4 }, { start: 2, end: 3 }, { start: 3, end: 5 }, { start: 5, end: 6 }])
assert.deepEqual(c.map(x => [x.start, x.col, x.cols]), [[1, 0, 2], [2, 1, 2], [3, 1, 2], [5, 0, 1]])
assert.deepEqual(oldBlock({ id: 'o', title: 'Old', start_time: '2026-04-16T22:00:00+00:00', end_time: '2026-04-16T23:00:00+00:00' }), { id: 'o', date: '2026-04-16', title: 'Old', start: 22, end: 23 }, 'the hour that was typed')
assert.deepEqual(oldBlock({ id: 'o', title: 'Old', start_time: '2026-04-16T09:00:00+00:00', end_time: '2026-04-16T09:00:00+00:00' }).end, 9.5)

const m = monthItems(T, { tasks, blocks: [{ id: 'b', block_date: T, title: 'B', block_type: 'break' }] as any, old: [], projects: [{ id: 'p', title: 'P', target_date: T, status: 'active' }, { id: 'q', title: 'Q', target_date: T, status: 'archived' }] as any })
assert.deepEqual(m.map(x => [x.id, x.kind, !!x.done]), [['p', 'deadline', false], ['today', 'task', false], ['finished', 'task', true], ['asked', 'task', false], ['b', 'block', false]])
console.log('plan: all passed')
