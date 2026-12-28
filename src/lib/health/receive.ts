// Checks what the phone sent before any of it is saved. Anything that makes no sense is left out.
import { avgHr, dayLoad, lowHr, type Zones } from './heart.ts'
import type { Stage } from './sleep.ts'

const num = (v: unknown, lo: number, hi: number) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : null }
const beats = (v: unknown, max: number) => (Array.isArray(v) ? v.slice(0, max) : []).map(x => Math.round(num(x, 25, 240) ?? 0))

export function readNights(v: unknown, now = Date.now()) {
  return (Array.isArray(v) ? v.slice(0, 40) : []).flatMap(n => {
    const start = num(n?.start, now - 400 * 86_400_000, now), end = num(n?.end, 0, now + 60_000)
    if (!start || !end || end <= start || end - start > 20 * 3600_000) return []
    const long = (end - start) / 1000
    const stages = (Array.isArray(n.stages) ? n.stages.slice(0, 600) : []).flatMap((s: unknown): Stage[] => {
      const a = Array.isArray(s) ? s.map(Number) : []
      return a.length === 3 && a.every(Number.isInteger) && a[0] >= 0 && a[1] > 0 && a[0] + a[1] <= long + 60 && a[2] >= 0 && a[2] <= 7 ? [[a[0], a[1], a[2]]] : []
    })
    const hr = beats(n.hr, 1200), ox = (Array.isArray(n.spo2) ? n.spo2.slice(0, 1200) : []).map((x: unknown) => num(x, 50, 100)).filter((x: number | null): x is number => x != null)
    return [{
      start_at: new Date(start).toISOString(), end_at: new Date(end).toISOString(), stages, hr, low_hr: lowHr(hr), avg_hr: avgHr(hr),
      spo2_avg: ox.length ? Math.round(ox.reduce((a: number, b: number) => a + b, 0) / ox.length * 10) / 10 : null, spo2_min: ox.length ? Math.min(...ox) : null,
    }]
  })
}

export function readDays(v: unknown, zones: Zones | null) {
  return (Array.isArray(v) ? v.slice(0, 40) : []).flatMap(d => {
    if (!/^20\d\d-\d\d-\d\d$/.test(String(d?.date))) return []
    const hr = beats(d.hr, 1440), steps = num(d.steps, 0, 200_000)
    // A day with nothing in it must not replace one that was saved.
    if (!hr.some(Boolean) && !steps) return []
    return [{ date: String(d.date), steps: steps == null ? null : Math.round(steps), hr, ...dayLoad(hr, zones) }]
  })
}
