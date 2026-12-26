// The weekly story, told only with numbers that were recorded. A part with nothing in it is left out.
// Pure, tested in scripts/test-story.mts.
import type { Transaction } from '../types.ts'
import { addDays, ADJUSTMENT, minutesText, payee, rupees, weekday, type DayMinutes, type Tone, type Trained } from '../phone/compute.ts'
import { weekOf } from '../plan/compute.ts'
import { isRawNote } from '../payees.ts'

export type Best = { title: string; kg: number; reps: number; before: number }
export type Ahead = { sort: number; late: number; next: { date: string; title: string }[] }
// A part that did not load is null.
export type WeekData = {
  start: string; today: string
  money: { txns: Transaction[]; cats: { id: string; name: string }[] } | null
  training: { trained: Trained[]; bests: Best[] } | null
  focus: DayMinutes[] | null
  habits: { name: string; date: string }[] | null
  tasks: string[] | null
  pages: { date: string; pages: number }[] | null
  notes: { days: { date: string; energy: number | null; line: string }[]; picked: string; picking: string } | null
  ahead: Ahead | null
}
export type Bar = { label: string; value: string; size: number; strong: boolean }
export type Scene = { key: string; tone: Tone; title: string; sub: string; bars?: Bar[]; chart?: string; rows?: { label: string; value: string; size: number }[]; lines?: string[]; quote?: string }
export type Story = { start: string; label: string; live: boolean; scenes: Scene[]; missing: string[]; ahead: Ahead | null; picking: string }

// Until Tuesday the finished week is the interesting one. From Wednesday it is the one going on.
export const storyWeek = (today: string) => weekOf(addDays(today, -3))[0]
export function weekLabel(start: string): string {
  const say = (d: string, month: boolean) => new Date(`${d}T12:00:00`).toLocaleDateString('en-IN', month ? { day: 'numeric', month: 'long' } : { day: 'numeric' })
  const end = addDays(start, 6)
  return `${say(start, start.slice(0, 7) !== end.slice(0, 7))} to ${say(end, true)}`
}

const FELT = ['rough', 'low', 'okay', 'good', 'great']
const some = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`
const add = (list: number[]) => Math.round(list.reduce((a, b) => a + b, 0) * 100) / 100

export function weekStory(w: WeekData): Story {
  const all = weekOf(w.start), days = all.filter(d => d <= w.today), prior = days.map(d => addDays(d, -7))
  const live = w.today <= all[6], then = live && days.length < 7 ? 'the same days last week' : 'the week before'
  const scenes: Scene[] = [], glance: string[] = []
  const inWeek = <T extends { date: string }>(list: T[]) => list.filter(x => days.includes(x.date))
  const bars = (get: (d: string) => number, say: (n: number) => string = n => String(Math.round(n))): Bar[] => {
    const v = all.map(get), top = Math.max(...v)
    return all.map((d, i) => ({ label: weekday(d).slice(0, 3), value: v[i] ? say(v[i]) : '', size: top ? v[i] / top : 0, strong: v[i] > 0 && v[i] === top }))
  }

  if (w.money) {
    const spending = w.money.txns.filter(t => t.type === 'expense' && t.note !== ADJUSTMENT)
    const now = spending.filter(t => days.includes(t.txn_date)), a = add(spending.filter(t => prior.includes(t.txn_date)).map(t => Number(t.amount))), b = add(now.map(t => Number(t.amount)))
    if (b) {
      glance.push(`${rupees(b)} spent`)
      const gap = Math.round(Math.abs(a - b))
      scenes.push({
        key: 'money', tone: 'mint', title: !a ? `You spent ${rupees(b)}` : gap < 1 ? `You spent the same as ${then}` : `You spent ${rupees(gap)} ${b < a ? 'less' : 'more'} than ${then}`,
        sub: !a ? `Nothing was recorded in ${then}.` : `${rupees(b)} in ${some(now.length, 'payment')}. It was ${rupees(a)} before.`,
        chart: 'Rupees spent each day', bars: bars(d => add(now.filter(t => t.txn_date === d).map(t => Number(t.amount))), n => Math.round(n).toLocaleString('en-IN')),
      })
      const names = new Map(w.money.cats.map(c => [c.id, c.name])), sums = new Map<string, number>()
      for (const t of now) { const n = names.get(t.category_id ?? '') ?? ''; sums.set(n, (sums.get(n) ?? 0) + Number(t.amount)) }
      const parts = [...sums].sort((x, y) => y[1] - x[1]), [first, amount] = parts[0]
      if (parts.length > 1) {
        const big = now.reduce((m, t) => Number(t.amount) > Number(m.amount) ? t : m), who = payee(big)
        const named = !isRawNote(big.note || big.merchant || '') && who !== 'Payment'
        scenes.push({
          key: 'where', tone: 'sky', title: !first ? `${rupees(amount)} is not sorted yet` : /^(misc|other)/i.test(first) ? `${rupees(amount)} is only marked ${first}` : amount >= b / 2 ? `Most of it went on ${first}` : `${first} took the most`,
          sub: `The biggest payment was ${rupees(Number(big.amount))}${named ? `, ${who},` : ''} on ${weekday(big.txn_date)}.`,
          rows: parts.slice(0, 5).map(([n, v]) => ({ label: n || 'Not sorted yet', value: rupees(v), size: v / amount })),
        })
      }
    }
  }

  if (w.training) {
    const did = inWeek(w.training.trained), n = new Set(did.map(t => t.date)).size, was = new Set(w.training.trained.filter(t => prior.includes(t.date)).map(t => t.date)).size
    if (n) {
      glance.push(some(n, 'training day'))
      const kg = Math.round(add(did.map(t => t.kg))), km = Math.round(add(did.map(t => t.km)) * 10) / 10
      const extra = [kg ? `${kg.toLocaleString('en-IN')} kg lifted` : '', km ? `${km} km run` : ''].filter(Boolean).join(' and ')
      scenes.push({
        key: 'training', tone: 'coral', title: `You trained on ${some(n, 'day')}`,
        sub: `${extra ? `${extra}. ` : ''}${was === n ? `The same number of days as ${then}.` : `It was ${was ? some(was, 'day') : 'none'} ${then}.`}`,
        chart: 'Training minutes each day', bars: bars(d => add(did.filter(t => t.date === d).map(t => t.minutes))),
      })
    }
    const best = [...w.training.bests].filter(x => x.before > 0 && x.kg > x.before).sort((x, y) => y.kg / y.before - x.kg / x.before)
    if (best.length) {
      const [t, ...more] = best
      scenes.push({
        key: 'best', tone: 'coral', title: `Your heaviest ${t.title} yet`, sub: `${t.kg} kg for ${some(t.reps, 'rep')}. Your best before was ${t.before} kg.`,
        chart: 'Heaviest set, before and now', bars: [{ label: 'Before', value: `${t.before} kg`, size: t.before / t.kg, strong: false }, { label: 'Now', value: `${t.kg} kg`, size: 1, strong: true }],
        lines: more.slice(0, 3).map(m => `${m.title}: ${m.before} kg to ${m.kg} kg`),
      })
    }
  }

  const focus = inWeek(w.focus ?? []).filter(f => f.minutes > 0)
  if (focus.length) {
    const per = (d: string) => add(focus.filter(f => f.date === d).map(f => f.minutes)), total = add(focus.map(f => f.minutes))
    const top = days.reduce((m, d) => per(d) > per(m) ? d : m), was = add(w.focus!.filter(f => prior.includes(f.date)).map(f => f.minutes))
    glance.push(`${minutesText(total)} of focus`)
    scenes.push({ key: 'focus', tone: 'iris', title: `${weekday(top)} was your clearest day`, sub: `${minutesText(per(top))} of focus, out of ${minutesText(total)} in all. ${was ? `It was ${minutesText(was)} ${then}.` : ''}`.trim(), chart: 'Focus minutes each day', bars: bars(per) })
  }

  // The same habit can be in the list more than once. One day counts once.
  const ticks = [...new Map(inWeek(w.habits ?? []).map(h => [`${h.name}|${h.date}`, h])).values()]
  if (ticks.length) {
    const count = new Map<string, number>()
    for (const t of ticks) count.set(t.name, (count.get(t.name) ?? 0) + 1)
    const list = [...count].sort((a, b) => b[1] - a[1]), [name, n] = list[0]
    glance.push(some(ticks.length, 'habit ticked', 'habits ticked'))
    scenes.push({
      key: 'habits', tone: 'honey', title: n > 1 ? `${name}, on ${some(n, 'day')}` : some(list.length, 'habit kept', 'habits kept'), sub: n > 1 ? `Your steadiest habit. You ticked ${some(ticks.length, 'habit')} in all.` : 'Each on one day.',
      rows: list.slice(0, 5).map(([label, k]) => ({ label, value: some(k, 'day'), size: k / 7 })),
    })
  }

  if (w.tasks?.length) {
    const n = w.tasks.length
    glance.push(some(n, 'task finished', 'tasks finished'))
    scenes.push({ key: 'tasks', tone: 'sky', title: `You finished ${some(n, 'task')}`, sub: n > 6 ? `The latest six of ${n}.` : 'These are off your mind.', lines: w.tasks.slice(0, 6) })
  }

  const read = inWeek(w.pages ?? []).filter(p => p.pages > 0)
  if (read.length) {
    const total = add(read.map(p => p.pages)), on = new Set(read.map(p => p.date)).size
    glance.push(`${some(total, 'page')} read`)
    scenes.push({ key: 'reading', tone: 'honey', title: `You read ${some(total, 'page')}`, sub: `On ${some(on, 'day')}.`, chart: 'Pages read each day', bars: bars(d => add(read.filter(p => p.date === d).map(p => p.pages))) })
  }

  const notes = inWeek(w.notes?.days ?? []), rated = notes.filter(n => n.energy), wrote = notes.filter(n => n.line.trim())
  if (rated.length || wrote.length) {
    const best = rated.length ? rated.reduce((m, n) => n.energy! > m.energy! ? n : m) : null, low = Math.min(...rated.map(n => n.energy!))
    const from = wrote.find(n => n.date === best?.date) ?? wrote[wrote.length - 1]
    scenes.push({
      key: 'felt', tone: 'iris',
      title: !best ? 'In your own words' : rated.length > 1 && best.energy! > low ? `${weekday(best.date)} felt best` : rated.length > 1 ? `${rated.length} days that felt ${FELT[best.energy! - 1]}` : `${weekday(best.date)} felt ${FELT[best.energy! - 1]}`,
      sub: from ? `You wrote this on ${weekday(from.date)}.` : `You rated ${some(rated.length, 'day')}.`, quote: from?.line.trim(),
      ...(rated.length > 1 ? { chart: 'How each day felt, from 1 to 5', bars: bars(d => rated.find(n => n.date === d)?.energy ?? 0) } : {}),
    })
  }

  const picked = w.notes?.picked.trim()
  if (scenes.length) scenes.unshift({ key: 'open', tone: 'honey', title: live ? 'Your week so far' : 'This was your week', sub: picked ? `What you wanted most: ${picked}` : 'Made from what you recorded, nothing else.', lines: glance })
  const missing = ([['Money', w.money], ['Training', w.training], ['Focus', w.focus], ['Habits', w.habits], ['Tasks', w.tasks], ['Reading', w.pages], ['Your journal', w.notes]] as const).filter(x => !x[1]).map(x => x[0])
  return { start: w.start, label: weekLabel(w.start), live, scenes, missing, ahead: w.ahead, picking: w.notes?.picking.trim() ?? '' }
}

// The Sunday message. `safe` makes names fit for Telegram's HTML.
export function storyText(s: Story, url: string, safe: (t: string) => string): string | null {
  const lines = s.scenes.filter(x => x.key !== 'open').map(x => `• ${safe(x.title)}`)
  return lines.length ? [`📖 <b>Your week, ${s.label}</b>`, ...lines, '', `Play the story and pick what matters next: ${url}`].join('\n') : null
}
