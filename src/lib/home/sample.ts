// Made-up data for /dev/home only. Nothing here is real.
import { sampleApi } from '@/lib/phone/sample'
import { localYmd } from '@/lib/nutrition'
import type { HomeApi } from './api'

/* eslint-disable @typescript-eslint/no-explicit-any */
export function sampleHome(): HomeApi {
  const phone = sampleApi(), T = localYmd(), kind = new URLSearchParams(window.location.search).get('data')
  const net = async () => { await new Promise(r => setTimeout(r, 200)); if ((window as any).__phoneOffline) throw new TypeError('Failed to fetch') }
  let tasks: any[] = [['Send the lab report', '2026-01-02'], ['Book train tickets', T], ['Read chapter 4', '2099-01-01']].map(([title, scheduled_date], i) => ({ id: `k${i}`, title, scheduled_date, status: 'todo', priority: 1 }))
  const goals: any[] = [['Finish the signals project', 62, true], ['Run a half marathon', 40, true], ['Learn pottery', 5, false]].map(([title, progress_pct, is_wig], i) => ({ id: `g${i}`, title, progress_pct, is_wig, status: 'developing' }))
  const done = new Map<string, boolean>(), extra: any[] = []
  return {
    load: async today => {
      const d = await phone.load(today)
      if (kind === 'none') return { ...d, name: '', money: null, plan: null, body: null, evening: null, book: null, phone: null, tasks: null, goals: null, blocks: null, waiting: 0, picked: '' }
      if (kind === 'empty') return { ...d, money: { txns: [], cats: [], wallets: [], debts: [], review: [], rules: [], bills: [], lastSms: null }, plan: { ...d.plan!, blocks: [] }, body: { ...d.body!, day: null, meals: [], proteinGoal: 0 }, evening: { habits: [], logs: [], journal: null, tasksDone: [], focus: [], yesterday: null }, book: { current: null }, tasks: [], goals: [], blocks: [], waiting: 0, picked: '' }
      const logs: any[] = [...done].map(([habit_id, completed]) => ({ habit_id, completed }))
      return { ...d, evening: { ...d.evening!, logs, focus: [...d.evening!.focus, ...extra] }, tasks, goals, blocks: [{ id: 'b', start_slot: 22, end_slot: 25, title: 'Write the report', block_type: 'deep_work' } as any], waiting: 3, picked: 'Finish the signals report' }
    },
    sort: phone.sort,
    habit: async (id, _, v) => { await net(); done.set(id, v) },
    task: async (id, v) => { await net(); tasks = tasks.map(t => t.id === id ? { ...t, status: v ? 'done' : 'todo' } : t) },
    start: async () => { await net(); return 'sample-session' },
    finish: async (_, w) => { await net(); extra.push({ date: T, minutes: w.minutes }); tasks = tasks.map(t => w.taskIds.includes(t.id) ? { ...t, status: 'done' } : t) },
    discard: async () => { await net() },
  }
}
