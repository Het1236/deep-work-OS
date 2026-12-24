export type AskMetric = 'spent' | 'received' | 'protein' | 'calories' | 'focus' | 'workouts' | 'runs'
export type AskQuery = { metric: AskMetric; from: string; to: string; category: string | null; text: string | null }
export type AskRow = { date: string; title: string; value: number }
export type AskAnswer = { headline: string; detail: string; unit: string; rows: AskRow[]; count: number }

const METRICS: AskMetric[] = ['spent', 'received', 'protein', 'calories', 'focus', 'workouts', 'runs']
const YMD = /^\d{4}-\d{2}-\d{2}$/

// Trust nothing the AI returns until it fits the shape.
export function checkQuery(o: unknown, categories: string[], today: string): AskQuery | null {
  const q = (o ?? {}) as Record<string, unknown>
  if (!METRICS.includes(q.metric as AskMetric)) return null
  let from = YMD.test(String(q.from)) ? String(q.from) : `${today.slice(0, 8)}01`
  let to = YMD.test(String(q.to)) ? String(q.to) : today
  if (from > to) [from, to] = [to, from]
  if (to > today) to = today
  return {
    metric: q.metric as AskMetric, from, to,
    category: categories.find(c => c.toLowerCase() === String(q.category ?? '').toLowerCase()) ?? null,
    text: q.text ? String(q.text).slice(0, 60) : null,
  }
}

const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN')
const nice = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })

export function answer(q: AskQuery, rows: AskRow[]): AskAnswer {
  const sum = Math.round(rows.reduce((s, r) => s + r.value, 0) * 100) / 100
  const span = `${nice(q.from)} to ${nice(q.to)}`
  const days = new Set(rows.map(r => r.date)).size || 1
  const what = [q.category && `in ${q.category}`, q.text && `matching “${q.text}”`].filter(Boolean).join(', ')
  const [headline, unit] = ({
    spent: [inr(sum), '₹'], received: [inr(sum), '₹'],
    protein: [`${Math.round(sum / days)} g a day`, 'g'], calories: [`${Math.round(sum / days)} kcal a day`, 'kcal'],
    focus: [sum >= 60 ? `${Math.floor(sum / 60)} h ${Math.round(sum % 60)} min` : `${sum} min`, 'min'],
    workouts: [`${rows.length} workout${rows.length === 1 ? '' : 's'}`, ''], runs: [`${sum} km`, 'km'],
  } as Record<AskMetric, [string, string]>)[q.metric]
  const verb = { spent: 'Spent', received: 'Received', protein: 'Protein, on days you logged food', calories: 'Food, on days you logged it', focus: 'Focused', workouts: 'Trained', runs: 'Ran' }[q.metric]
  return {
    headline: rows.length ? headline : 'Nothing found', unit, count: rows.length,
    detail: `${verb}${what ? ` ${what}` : ''}, ${span}`,
    rows: [...rows].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 60),
  }
}
