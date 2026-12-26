// DEVELOPMENT ONLY: made-up planning data that lives in memory. Every change is kept in `calls`.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { localYmd } from '@/lib/nutrition'
import { addDays } from '@/lib/phone/compute'
import { sampleApi } from '@/lib/phone/sample'
import type { PlanApi } from './api'

export function samplePlan(kind = 'full'): PlanApi & { calls: any[] } {
  const T = localYmd(), calls: any[] = []
  let n = 0
  const task = (title: string, o: any = {}) => ({ id: `t${++n}`, title, status: 'todo', gtd_bucket: 'inbox', priority: 0, project_id: null, scheduled_date: null, context_id: null, energy_level: null, time_estimate_minutes: null, waiting_for_who: null, waiting_since: null, created_at: `2026-01-01T00:00:${String(n).padStart(2, '0')}Z`, ...o })
  const block = (title: string, day: number, a: number, b: number, o: any = {}) => ({ id: `b${++n}`, title, block_date: addDays(T, day), start_slot: a, end_slot: b, block_type: 'deep_work', task_id: null, project_id: null, ...o })
  const empty = kind === 'empty'
  let tasks: any[] = empty ? [] : [task('Send the lab report', { gtd_bucket: 'calendar', scheduled_date: addDays(T, -2) }), task('Book the train', { gtd_bucket: 'calendar', scheduled_date: T, time_estimate_minutes: 30 }),
    task('Write the project outline', { gtd_bucket: 'next_action', project_id: 'p1', time_estimate_minutes: 90, energy_level: 'high', context_id: 'c1' }), task('Return the library book', { gtd_bucket: 'next_action', context_id: 'c2' }),
    task('Idea about the hostel app'), task('Look at the new timetable'), task('Signed form from the office', { gtd_bucket: 'waiting_for', waiting_for_who: 'Sample Person', waiting_since: new Date(Date.now() - 5 * 864e5).toISOString() }),
    task('Learn to swim', { gtd_bucket: 'someday' }), task('Wi-Fi settings', { gtd_bucket: 'reference' }), task('Pay the fee', { gtd_bucket: 'calendar', scheduled_date: T, status: 'done' })]
  let blocks: any[] = empty ? [] : [block('Study signals', 0, 22, 25), block('Call home', 0, 24, 26, { block_type: 'personal' }), block('Plan the week', 1, 20, 21, { block_type: 'wig' })]
  const projects: any[] = empty ? [] : [{ id: 'p1', title: 'Course project', status: 'active', target_date: addDays(T, 3) }]
  const contexts: any[] = [{ id: 'c1', name: '@computer', emoji: null }, { id: 'c2', name: '@campus', emoji: null }]
  const change = async (name: string, ...args: any[]) => { calls.push([name, ...args]); if ((window as any).__fail) throw new Error('Sample failure') }
  return {
    calls,
    load: async (from, to) => { if (kind === 'broken') throw new Error('Sample failure'); return { from, to, tasks: tasks.map(t => ({ ...t })), blocks: blocks.filter(b => b.block_date >= from && b.block_date <= to), old: [], projects, contexts } },
    routine: async day => ({ ...(await sampleApi().load(T)).plan!, date: day }),
    addTask: async (title, date) => { await change('addTask', title, date); const t = task(title, date ? { scheduled_date: date, gtd_bucket: 'calendar' } : {}); tasks.push(t); return t },
    saveTask: async (id, p) => { await change('saveTask', id, p); tasks = tasks.map(t => t.id === id ? { ...t, ...p } : t) },
    done: async (id, d) => { await change('done', id, d); tasks = tasks.map(t => t.id === id ? { ...t, status: d ? 'done' : 'todo' } : t) },
    removeTask: async id => { await change('removeTask', id); tasks = tasks.filter(t => t.id !== id) },
    addProject: async title => { await change('addProject', title); projects.push({ id: `p${++n}`, title, status: 'active' }); return `p${n}` },
    addBlock: async b => { await change('addBlock', b); blocks.push({ ...b, id: `b${++n}` }) },
    saveBlock: async (id, b) => { await change('saveBlock', id, b); blocks = blocks.map(x => x.id === id ? { ...x, ...b } : x) },
    removeBlock: async id => { await change('removeBlock', id); blocks = blocks.filter(b => b.id !== id) },
  }
}
