// Heart rate per minute, as the phone sends it: whole numbers, 0 where the watch measured nothing.
export type Zones = { max_hr: number; resting_hr: number }

/** A reading stands for up to ten minutes, because the watch may only measure that often. Longer gaps stay empty. */
export function hold(hr: number[], minutes = 10): number[] {
  let last = 0, age = 0
  return hr.map(v => { if (v > 0) { last = v; age = 0; return v } age++; return age < minutes ? last : 0 })
}

/** The calmest 30 minutes of a night. One odd reading cannot set it. Null when the night was barely measured. */
export function lowHr(hr: number[]): number | null {
  const h = hold(hr)
  if (h.filter(Boolean).length < 60) return null
  let best = Infinity
  for (let i = 0; i + 30 <= h.length; i++) {
    const w = h.slice(i, i + 30).filter(Boolean).sort((a, b) => a - b)
    if (w.length >= 20) best = Math.min(best, w[w.length >> 1])
  }
  return best === Infinity ? null : best
}

export const avgHr = (hr: number[]) => { const h = hr.filter(Boolean); return h.length ? Math.round(h.reduce((a, b) => a + b, 0) / h.length) : null }

/** Same formula as the run load (Banister), over a whole day. Below 30% of the heart-rate range is ordinary life and adds nothing. */
export function dayLoad(hr: number[], z: Zones | null): { load: number | null; covered: number } {
  const h = hold(hr), covered = h.filter(Boolean).length
  if (!z || z.max_hr <= z.resting_hr || !covered) return { load: null, covered }
  let load = 0
  for (const v of h) {
    const r = Math.min(1, (v - z.resting_hr) / (z.max_hr - z.resting_hr))
    if (v && r >= .3) load += r * .64 * Math.exp(1.92 * r)
  }
  return { load: Math.round(load * 10) / 10, covered }
}

/** 0 to 21, each step harder than the last. Our own scale: about 12 for a steady hour's run, 19 for two hard hours. */
export const effort = (load: number) => Math.round(21 * (1 - Math.exp(-load / 110)) * 10) / 10
