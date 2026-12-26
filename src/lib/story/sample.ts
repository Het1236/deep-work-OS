// Made-up data for the /dev previews only. Nothing here is real. ?story=full|little|empty|broken|part
import { addDays } from '@/lib/phone/compute'
import type { StoryApi } from './api'
import { storyWeek, weekStory, type WeekData } from './compute'

/* eslint-disable @typescript-eslint/no-explicit-any */
export function sampleStory(kind = new URLSearchParams(window.location.search).get('story') ?? 'full'): StoryApi & { calls: string[] } {
  const calls: string[] = [], picks = new Map<string, string>()
  const net = async () => { await new Promise(r => setTimeout(r, 200)); if ((window as any).__phoneOffline) throw new TypeError('Failed to fetch') }
  return {
    calls,
    async load(start, today) {
      calls.push(`load ${start}`); await net()
      if (kind === 'broken') throw new Error('Sample failure')
      const d = (n: number) => addDays(start, n), tx = (n: number, amount: number, category_id: string | null, note: string): any => ({ type: 'expense', txn_date: d(n), amount, category_id, note })
      const none: WeekData = { start, today, money: { txns: [], cats: [] }, training: { trained: [], bests: [] }, focus: [], habits: [], tasks: [], pages: [], notes: { days: [], picked: picks.get(d(-7)) ?? '', picking: picks.get(start) ?? '' }, ahead: null }
      if (kind === 'empty' || start < addDays(storyWeek(today), -14)) return weekStory(none)
      const money = { cats: [{ id: 'f', name: 'Food & Dining' }, { id: 't', name: 'Travel' }, { id: 'e', name: 'Education' }], txns: [tx(-6, 890, 'f', 'Groceries'), tx(-4, 630, 'f', 'Lunch'), tx(0, 640, 'f', 'Dinner with friends'), tx(1, 95, 'f', 'Tea'), tx(1, 210, 't', 'Auto'), tx(2, 320, 'f', 'Canteen'), tx(2, 60, null, 'a/c XX0932'), tx(0, 140, 'e', 'Printing')] }
      if (kind === 'little') return weekStory({ ...none, money: { ...money, txns: money.txns.slice(2, 3) } })
      const full: WeekData = {
        ...none, money, ahead: { sort: 3, late: 1, next: [{ date: addDays(today, 1), title: 'Book train tickets' }, { date: addDays(today, 3), title: 'Signals project is due' }] },
        training: { trained: [{ date: d(-5), title: 'Pull', minutes: 50, kg: 4000, km: 0 }, { date: d(0), title: 'Push', minutes: 55, kg: 5120, km: 0 }, { date: d(2), title: 'Run', minutes: 31, kg: 0, km: 5.2 }], bests: [{ title: 'Incline Dumbbell Press', kg: 24, reps: 8, before: 22 }, { title: 'Lat Pulldown', kg: 55, reps: 10, before: 54 }] },
        focus: [{ date: d(-6), minutes: 90 }, { date: d(0), minutes: 75 }, { date: d(1), minutes: 150 }, { date: d(2), minutes: 25 }],
        habits: ['Gym', 'Gym', 'Distraction-free Morning (No phone first 1h)', 'Gym', 'Journaling'].map((name, i) => ({ name, date: d(i % 3) })),
        tasks: ['Send the lab report', 'Pay the hostel fee', 'Return the library book'], pages: [{ date: d(0), pages: 12 }, { date: d(2), pages: 30 }],
        notes: { days: [{ date: d(0), energy: 3, line: '' }, { date: d(1), energy: 5, line: 'The filter design finally worked, and I slept on time.' }], picked: picks.get(d(-7)) ?? 'Finish the signals report', picking: picks.get(start) ?? '' },
      }
      return weekStory(kind === 'part' ? { ...full, money: null, focus: null } : full)
    },
    async pick(start, text) { await net(); calls.push(`pick ${start} ${text}`); picks.set(start, text) },
  }
}
