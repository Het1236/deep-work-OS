// Run: node scripts/test-daily.mts
import assert from 'node:assert/strict'
import { byDay, draftOf, dueText, factLines, focusNote, habitRows, lastDays, plainNote, rowOf, same, snippet, streak } from '../src/lib/daily/compute.ts'
import type { Habit, HabitLog, JournalEntry } from '../src/lib/types.ts'

const T = '2026-03-02'
assert.deepEqual(lastDays(T, 3), ['2026-02-28', '2026-03-01', '2026-03-02'])
assert.equal(streak(new Set(['2026-03-01', '2026-02-28']), T), 2, 'today still open keeps the run')
assert.equal(streak(new Set([T, '2026-03-01', '2026-02-27']), T), 2)
assert.equal(streak(new Set(['2026-02-28']), T), 0)

const h = (id: string, time_of_day: string) => ({ id, name: id, time_of_day }) as Habit
const log = (habit_id: string, log_date: string, completed = true) => ({ habit_id, log_date, completed }) as HabitLog
const g = habitRows([h('a', 'anytime'), h('b', 'morning'), h('c', 'whenever')], [log('a', T), log('a', '2026-03-01', false), log('b', '2026-01-01')], T)
assert.deepEqual(g.map(x => [x.time, x.rows.map(r => r.habit.id)]), [['morning', ['b']], ['anytime', ['a', 'c']]], 'every habit is shown')
assert.equal(g[1].rows[0].run, 1); assert.equal(g[1].rows[0].month, 1); assert.equal(g[0].rows[0].month, 0)

assert.equal(plainNote('{"notes":"Filter","distractions":["phone"]}'), 'Filter. Pulled away by: phone')
assert.equal(plainNote('{"notes":"","distractions":[]}'), ''); assert.equal(plainNote('{broken'), '{broken'); assert.equal(plainNote(null), ''); assert.equal(plainNote(' Lab '), 'Lab')
assert.equal(focusNote('Lab', ['a', 'b']), 'Lab. Pulled away by: a, b'); assert.equal(focusNote('', []), '')
assert.deepEqual(byDay([{ session_date: T, duration_minutes: 20 }, { session_date: T, duration_minutes: null }, { session_date: T, duration_minutes: 5 }], T, 2).map(d => d.minutes), [0, 25])

const e = { energy_score: 3, reflection: 'x', wins: 'y', gratitude_1: null, shutdown_done: true } as JournalEntry
const d = draftOf(e)
assert.ok(same(d, draftOf(e))); assert.ok(same({ ...d, reflection: 'x ' }, d)); assert.ok(!same({ ...d, wins: '' }, d))
assert.equal(rowOf({ ...d, wins: '  ' }).wins, null, 'an emptied box is cleared'); assert.equal(rowOf(d).shutdown_done, true)
assert.equal(snippet({ energy_score: 2 } as JournalEntry), 'Felt low'); assert.equal(snippet({} as JournalEntry), 'No words')
assert.deepEqual(factLines({ spent: 0, payments: 0, trained: [], focus: 0, habits: [], tasks: [] }), [])
assert.deepEqual(factLines({ spent: 300, payments: 1, trained: ['Pull'], focus: 65, habits: ['a', 'b', 'c', 'd', 'e'], tasks: [] }).map(x => x.replace(/\s+/g, ' ')), ['Spent ₹300 in 1 payment', 'Trained: Pull', 'Focused for 1 h 5 min', 'Habits: a, b, c and 2 more'])
assert.deepEqual([dueText(null, T), dueText(T, T)?.text, dueText('2026-03-03', T)?.text, dueText('2026-02-28', T)?.text], [null, 'Due today', 'Due in 1 day', '2 days late'])
console.log('daily ok')
