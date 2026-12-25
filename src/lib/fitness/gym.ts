// Gym sessions that reach Strava from Hevy, and which habits training proves. No imports, so tests can run it alone.

export type GymSet = { exercise_title: string; set_index: number; set_type: string; weight_kg: number | null; reps: number | null; duration_seconds: number | null; distance_km: number | null; is_warmup: boolean }

export const isGym = (a: { sport_type?: string; type?: string }) => /weight|workout|crossfit|interval|yoga|pilates/i.test(a.sport_type || a.type || '')

const seconds = (s: string): number | null => {
  const clock = s.match(/\b(?:(\d+):)?(\d{1,2}):(\d{2})\b/)
  if (clock) return Number(clock[1] ?? 0) * 3600 + Number(clock[2]) * 60 + Number(clock[3])
  const part = (re: RegExp) => Number(s.match(re)?.[1] ?? 0)
  return part(/(\d+)\s*h(?:r|ours?)?\b/i) * 3600 + part(/(\d+)\s*min\b/i) * 60 + part(/(\d+)\s*s(?:ec)?\b/i) || null
}

// Hevy writes a session into the Strava description: an exercise name, an optional note, then one line per set.
export function parseHevyText(text: string | null | undefined): GymSet[] {
  const out: GymSet[] = []
  for (const block of (text ?? '').replace(/\r/g, '').split(/\n\s*\n/)) {
    const lines = block.split('\n').map(l => l.trim()).filter(Boolean)
    const first = lines.findIndex(l => /^set \d+:/i.test(l))
    if (first < 1) continue
    for (const line of lines.slice(first)) {
      const m = line.match(/^set (\d+):\s*(.+)$/i)
      if (!m) continue
      const tag = m[2].match(/\[([^\]]+)\]/)?.[1] ?? '', body = m[2].replace(/\[[^\]]*\]/g, '')
      const w = body.match(/([\d.]+)\s*(kg|lbs?)\b/i), reps = body.match(/x\s*(\d+)/i) ?? body.match(/(\d+)\s*reps?\b/i)
      const km = body.match(/([\d.]+)\s*(km|mi)\b/i)
      const type = /drop/i.test(tag) ? 'dropset' : /warm/i.test(tag) ? 'warmup' : /fail/i.test(tag) ? 'failure' : 'normal'
      const set: GymSet = {
        exercise_title: lines[0], set_index: Number(m[1]) - 1, set_type: type, is_warmup: type === 'warmup',
        weight_kg: w ? Math.round(Number(w[1]) * (/^lb/i.test(w[2]) ? .45359237 : 1) * 100) / 100 : null,
        reps: reps ? Number(reps[1]) : null, duration_seconds: seconds(body),
        distance_km: km ? Math.round(Number(km[1]) * (/mi/i.test(km[2]) ? 1.609344 : 1) * 1000) / 1000 : null,
      }
      if (set.reps != null || set.duration_seconds != null || set.distance_km != null) out.push(set)
    }
  }
  return out
}

export type Session = { id: string; title: string; start: string; seconds: number; sets: GymSet[] }

export const sameVisit = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) < 2 * 3600_000

// A watch and Hevy can both record one visit. Keep the copy with the sets, and never add a visit that is already logged.
export function newSessions(found: Session[], logged: { started_at: string; external_id: string | null; sets: number }[]): Session[] {
  return found.filter(f => !logged.some(l => l.external_id === f.id)
    && !logged.some(l => sameVisit(l.started_at, f.start) && (l.sets > 0 || !f.sets.length))
    && !(f.sets.length === 0 && found.some(o => o !== f && sameVisit(o.start, f.start) && (o.sets.length > 0 || o.start < f.start))))
}

// Does this day's training prove the habit? A run does not prove a gym habit, and "30-min" needs 30 minutes.
export function provesHabit(name: string, day: { minutes: number; km: number }[]): boolean {
  const gym = /\bgym\b|weights|lift/i.test(name), run = /\brun(s|ning)?\b/i.test(name)
  if (!gym && !run && !/workout|exercise|\btrain/i.test(name)) return false
  const counts = gym === run ? day : day.filter(s => gym ? !s.km : s.km > 0)
  const need = Number(name.match(/(\d+)\s*-?\s*min/i)?.[1] ?? 0)
  return counts.length > 0 && counts.reduce((n, s) => n + s.minutes, 0) >= need
}
