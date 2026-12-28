// Everything the Sleep screen says, worked out from saved readings. Pure, tested in scripts/test-health.mts.
import { effort } from './heart.ts'

export type Stage = [from: number, seconds: number, type: number]
export type NightRow = { start_at: string; end_at: string; stages: Stage[]; low_hr: number | null; avg_hr: number | null; spo2_avg: number | null; spo2_min: number | null }
export type DayRow = { date: string; steps: number | null; load: number | null; covered: number; updated_at?: string }
export type Night = {
  date: string; start: number; end: number; inBed: number; asleep: number; nap: number
  staged: boolean; deep: number; rem: number; light: number; awake: number; wakeUps: number
  low: number | null; spo2: number | null; spo2Min: number | null; stages: { at: number; end: number; lane: Lane }[]
}
export type Lane = 'awake' | 'rem' | 'light' | 'deep'

// Health Connect's stage numbers. 2 is "asleep" with no detail.
const LANE: Record<number, Lane> = { 1: 'awake', 3: 'awake', 7: 'awake', 2: 'light', 4: 'light', 5: 'deep', 6: 'rem' }
const MIN = 60_000, pad = (n: number) => String(n).padStart(2, '0')
const ymd = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
export const shift = (date: string, n: number) => { const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() + n); return ymd(+d) }
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }

/** One entry per morning. Sleep broken by less than 90 minutes is one night; shorter separate sleep is a nap. */
export function nights(rows: NightRow[]): Night[] {
  const groups: NightRow[][] = []
  for (const r of [...rows].sort((a, b) => a.start_at.localeCompare(b.start_at))) {
    const g = groups.at(-1), end = g ? Math.max(...g.map(x => Date.parse(x.end_at))) : 0
    if (g && Date.parse(r.start_at) - end < 90 * MIN) g.push(r); else groups.push([r])
  }
  const all = groups.map((g): Night => {
    const start = Date.parse(g[0].start_at), end = Math.max(...g.map(x => Date.parse(x.end_at)))
    const stages = g.flatMap(r => (r.stages ?? []).filter(s => LANE[s[2]]).map(s => ({ at: Date.parse(r.start_at) + s[0] * 1000, end: Date.parse(r.start_at) + (s[0] + s[1]) * 1000, lane: LANE[s[2]] }))).sort((a, b) => a.at - b.at)
    const sum = (l: Lane) => Math.round(stages.filter(s => s.lane === l).reduce((n, s) => n + s.end - s.at, 0) / MIN)
    const plain = g.filter(r => !(r.stages ?? []).some(s => LANE[s[2]])).reduce((n, r) => n + Date.parse(r.end_at) - Date.parse(r.start_at), 0) / MIN
    const deep = sum('deep'), rem = sum('rem'), light = sum('light')
    const low = g.map(r => r.low_hr).filter((x): x is number => x != null), ox = g.map(r => r.spo2_avg).filter((x): x is number => x != null), oxMin = g.map(r => r.spo2_min).filter((x): x is number => x != null)
    return {
      date: ymd(end), start, end, inBed: Math.round((end - start) / MIN), asleep: Math.round(deep + rem + light + plain), nap: 0,
      staged: deep + rem > 0, deep, rem, light, awake: sum('awake'), wakeUps: stages.filter(s => s.lane === 'awake' && s.end - s.at >= 5 * MIN).length,
      low: low.length ? Math.min(...low) : null, spo2: ox.length ? Math.round(ox.reduce((a, b) => a + b, 0) / ox.length * 10) / 10 : null, spo2Min: oxMin.length ? Math.min(...oxMin) : null, stages,
    }
  })
  const days = [...new Set(all.map(n => n.date))]
  return days.flatMap(d => {
    const mine = all.filter(n => n.date === d).sort((a, b) => b.asleep - a.asleep), main = mine[0]
    return main.asleep < 180 ? [] : [{ ...main, nap: mine.slice(1).reduce((s, n) => s + n.asleep, 0) }]
  }).sort((a, b) => a.date.localeCompare(b.date))
}

// Minutes from midday, so 23:30 and 00:30 sit next to each other.
const fromNoon = (t: number) => { const d = new Date(t); return (d.getHours() * 60 + d.getMinutes() + 720) % 1440 }
export const clockText = (minFromNoon: number) => { const m = ((Math.round(minFromNoon) + 720) % 1440 + 1440) % 1440, h = Math.floor(m / 60); return `${h % 12 || 12}:${pad(m % 60)} ${h < 12 ? 'am' : 'pm'}` }
export const hm = (min: number) => `${Math.floor(Math.round(min) / 60)}h ${pad(Math.round(min) % 60)}m`

export type Look = {
  last: Night | null
  debt: number | null                    // minutes short over the last week, naps counted
  need: number; needWhy: string[]        // tonight
  bed: string | null                     // when to be in bed for that
  regular: { bed: string; wake: string; spread: number } | null
  resting: { now: number; usual: number; diff: number; high: boolean } | null
  heartNights: number                    // nights with a usable heart rate, for "x of 7"
  today: { effort: number | null; covered: number; steps: number | null }
  say: { title: string; text: string }
}

export function look(list: Night[], days: DayRow[], today: string, usual = 480): Look {
  const last = list.find(n => n.date === today) ?? null
  const week = list.filter(n => n.date > shift(today, -7) && n.date <= today)
  // A night with no reading is skipped, never counted as no sleep.
  const debt = week.length < 3 ? null : Math.round(week.reduce((d, n) => Math.max(0, d + usual - n.asleep - n.nap), 0))

  const d = days.find(x => x.date === today)
  const done = d?.load != null && d.covered >= 180 ? effort(Number(d.load)) : null
  const pay = debt ? Math.min(45, debt / 4) : 0, tired = done == null ? 0 : done >= 14 ? 20 : done >= 10 ? 10 : 0
  const need = Math.round((usual + pay + tired) / 5) * 5
  const needWhy = [`${hm(usual)} is your usual need`, pay >= 5 && `${Math.round(pay)} min to pay back lost sleep`, tired > 0 && `${tired} min for today's effort`].filter((x): x is string => !!x)

  let regular: Look['regular'] = null, bed: string | null = null
  if (week.length >= 5) {
    const b = week.map(n => fromNoon(n.start)), w = week.map(n => fromNoon(n.end)), mb = median(b), mw = median(w)
    const off = (a: number[], m: number) => a.reduce((s, x) => s + Math.abs(x - m), 0) / a.length
    regular = { bed: clockText(mb), wake: clockText(mw), spread: Math.round((off(b, mb) + off(w, mw)) / 2) }
    const share = median(week.map(n => Math.min(1, n.asleep / Math.max(1, n.inBed))))
    // Never more than an hour before the usual time. Nobody falls asleep three hours early.
    bed = clockText(Math.max(mb - 60, mw - need / Math.max(.75, share)))
  }

  const before = list.filter(n => n.date < today && n.date >= shift(today, -28) && n.low != null).map(n => n.low!)
  let resting: Look['resting'] = null
  if (last?.low != null && before.length >= 7) {
    const m = median(before), wobble = Math.max(1.5, 1.4826 * median(before.map(x => Math.abs(x - m)))), normal = Math.round(m), diff = last.low - normal
    resting = { now: last.low, usual: normal, diff, high: diff >= Math.max(3, 1.5 * wobble) }
  }

  const total = last ? last.asleep + last.nap : 0
  const say = !last ? { title: 'No sleep recorded for last night', text: 'Wear the watch to bed. In the morning open Samsung Health, then this screen.' }
    : resting?.high ? { title: 'Your heart was working harder last night', text: `It was ${resting.diff} beats above your normal at its calmest. That often follows hard training, a late meal, a drink or an illness starting. An easier day makes sense.` }
    : total < usual - 90 ? { title: 'A short night', text: `You slept ${hm(total)}, ${hm(usual - total)} under your usual need.${bed ? ` Being in bed by ${bed} tonight would help.` : ' An earlier night would help.'}` }
    : debt != null && debt >= 180 ? { title: 'This week is short on sleep', text: `You are ${hm(debt)} short over the last week.${bed ? ` Aim to be in bed by ${bed}.` : ''}` }
    : regular && regular.spread > 60 ? { title: 'Enough sleep, at changing times', text: `Your bed and wake times move by about ${regular.spread} minutes. A steadier wake time is the easiest one to fix.` }
    : { title: 'A good night', text: resting ? `${hm(total)} of sleep, and your heart rate was at its usual level.` : `${hm(total)} of sleep.` }
  return { last, debt, need, needWhy, bed, regular, resting, heartNights: before.length, today: { effort: done, covered: d?.covered ?? 0, steps: d?.steps ?? null }, say }
}
