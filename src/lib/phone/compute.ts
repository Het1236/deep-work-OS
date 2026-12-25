// Every number the phone shows is worked out here, from real entries. Pure, tested in scripts/test-phone-screens.mts.
import type { DayPlan, FinanceAccount, FinanceCategory, Habit, HabitLog, InboundSignal, Meal, Task, TimelineBlock, Transaction } from '../types.ts'
import { provesHabit } from '../fitness/gym.ts'

export type Tone = 'mint' | 'coral' | 'iris' | 'sky' | 'honey'
export type View = 'today' | 'money' | 'body' | 'rooms' | 'focus' | 'story' | 'library' | 'health' | 'catchup' | 'udhaar' | 'close' | 'ask' | 'payments' | 'entry' | 'wallet' | 'payees' | 'payee'
export type DayMinutes = { date: string; minutes: number }
export type Trained = { date: string; title: string; minutes: number; kg: number; km: number }

export const ADJUSTMENT = 'Balance adjustment'
const r2 = (n: number) => Math.round(n * 100) / 100
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const noon = (s: string) => new Date(`${s}T12:00:00`)
export const addDays = (s: string, n: number) => { const d = noon(s); d.setDate(d.getDate() + n); return ymd(d) }
export const niceDate = (s: string) => noon(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })
export const weekday = (s: string) => noon(s).toLocaleDateString('en-IN', { weekday: 'long' })
export const rupees = (n: number) => `${n < 0 ? '−' : ''}₹${Math.abs(Math.round(n)).toLocaleString('en-IN')}`
const spending = (t: Transaction) => t.type === 'expense' && t.note !== ADJUSTMENT

export type Allowance = { perDay: number; todayLeft: number; overBy: number; basis: 'budget' | 'wallets'; names: string[]; until: string }

// "You can spend ₹X a day". Uses the budgets that exist. With none set, shares out what is in the wallets.
export function allowance(cats: FinanceCategory[], accounts: (FinanceAccount & { balance: number })[], txns: Transaction[], today: string): Allowance {
  const d = noon(today), last = new Date(d.getFullYear(), d.getMonth() + 1, 0)
  const daysLeft = last.getDate() - d.getDate() + 1, month = today.slice(0, 7), until = ymd(last)
  const budgeted = cats.filter(c => c.kind === 'expense' && !c.is_archived && Number(c.monthly_budget) > 0)
  const ids = new Set(budgeted.map(c => c.id))
  const mine = txns.filter(t => spending(t) && t.scope !== 'family' && t.txn_date.startsWith(month) && t.txn_date <= today && (!budgeted.length || ids.has(t.category_id ?? '')))
  const todaySpent = mine.filter(t => t.txn_date === today).reduce((s, t) => s + Number(t.amount), 0)
  const spent = mine.reduce((s, t) => s + Number(t.amount), 0)
  const pot = budgeted.length
    ? budgeted.reduce((s, c) => s + Number(c.monthly_budget), 0) - spent
    : accounts.reduce((s, a) => s + a.balance, 0)
  // The day's share is fixed in the morning, so buying lunch lowers "left today", not the share itself.
  const perDay = Math.max(0, (pot + todaySpent) / daysLeft)
  return {
    perDay: Math.floor(perDay), todayLeft: Math.floor(perDay - todaySpent), overBy: pot < 0 ? Math.ceil(-pot) : 0,
    basis: budgeted.length ? 'budget' : 'wallets', names: budgeted.map(c => c.name), until,
  }
}

export function weekBars(txns: Transaction[], today: string) {
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, i - 6)
    const total = r2(txns.filter(t => spending(t) && t.txn_date === date).reduce((s, t) => s + Number(t.amount), 0))
    return { date, letter: weekday(date)[0], label: date === today ? 'Today' : weekday(date), total }
  })
}

export const toneOf = (name: string): Tone =>
  /food|dining|grocer|health|sport|fitness/i.test(name) ? 'coral' : /travel|fuel|mobile/i.test(name) ? 'sky'
    : /educat|study|entertain|subscr/i.test(name) ? 'iris' : /allow|salary|freelance|gift|bank/i.test(name) ? 'mint' : 'honey'

export const payee = (t: Transaction) => (t.note || t.merchant || 'Payment').replace(/^a\/c\s*/i, '')

// Rupees with paise only when there are some.
export const exact = (n: number) => `${n < 0 ? '−' : ''}₹${Math.abs(r2(n)).toLocaleString('en-IN', { minimumFractionDigits: r2(n) % 1 ? 2 : 0, maximumFractionDigits: 2 })}`

// What the add and edit form holds. walletId is where it left (or arrived, for income).
export type EntryDraft = { type: 'expense' | 'income' | 'transfer'; amount: number; categoryId: string; walletId: string; toId: string; date: string; note: string; family: boolean }

export const flow = (t: Transaction): '+' | '−' | '' => t.type === 'income' ? '+' : t.type === 'expense' ? '−' : t.type === 'transfer' ? '' : t.account_id ? '−' : '+'

// How much one entry moves one wallet. Same rule as accountBalance on the website.
export function walletChange(t: Transaction | EntryDraft, wallet: string): number {
  const [from, to] = 'walletId' in t ? [t.walletId, t.toId] : [t.account_id, t.to_account_id], n = Number(t.amount)
  if (t.type === 'income') return from === wallet ? n : 0
  return (from === wallet ? -n : 0) + (t.type !== 'expense' && to === wallet ? n : 0)
}

export function entries(txns: Transaction[], cats: FinanceCategory[], q: string, wallet: string): Transaction[] {
  const word = q.trim().toLowerCase().replace(/[₹,]/g, ''), names = new Map(cats.map(c => [c.id, c.name.toLowerCase()]))
  return txns
    .filter(t => (!wallet || t.account_id === wallet || t.to_account_id === wallet)
      && (!word || [t.note, t.merchant, t.person, names.get(t.category_id ?? '')].some(x => x?.toLowerCase().includes(word)) || String(Number(t.amount)) === word))
    .sort((a, b) => b.txn_date.localeCompare(a.txn_date) || b.created_at.localeCompare(a.created_at))
}

// The same money already recorded within two days, so it is not added twice.
export const sameAlready = (txns: Transaction[], d: EntryDraft) => txns.find(t => t.type === d.type && t.note !== ADJUSTMENT && t.account_id === d.walletId
  && Math.abs(Number(t.amount) - d.amount) < .005 && Math.abs(Date.parse(t.txn_date) - Date.parse(d.date)) <= 2 * 86_400_000)

export type PayCard = { tx: Transaction; choices: FinanceCategory[]; times: number }

// Payments waiting for a category, each with its three likeliest ones. The first is the swipe-right guess.
export function payCards(review: InboundSignal[], txns: Transaction[], cats: FinanceCategory[]): PayCard[] {
  const byId = new Map(txns.map(t => [t.id, t]))
  const seen = new Set<string>()
  return review.flatMap(s => {
    const tx = s.transaction_id ? byId.get(s.transaction_id) : undefined
    if (!tx || seen.has(tx.id) || (tx.type !== 'expense' && tx.type !== 'income')) return []
    seen.add(tx.id)
    const score = new Map<string, number>()
    for (const t of txns) {
      if (t.id === tx.id || t.type !== tx.type || !t.category_id || t.note === ADJUSTMENT) continue
      const near = Math.abs(Number(t.amount) - Number(tx.amount)) <= Math.max(10, Number(tx.amount) * .2)
      const same = !!tx.merchant && t.merchant === tx.merchant
      score.set(t.category_id, (score.get(t.category_id) ?? 0) + (same ? 50 : 0) + (near ? 3 : 0) + 1)
    }
    const choices = cats.filter(c => c.kind === tx.type && !c.is_archived && !/^(misc|other)$/i.test(c.name))
      .sort((a, b) => (score.get(b.id) ?? 0) - (score.get(a.id) ?? 0) || a.sort_order - b.sort_order).slice(0, 3)
    return [{ tx, choices, times: tx.merchant ? txns.filter(t => t.merchant === tx.merchant).length : 1 }]
  })
}

export type DialEvent = { start: number; end: number; title: string; sub: string; tone: Tone; go: View | null }
const KIND: Record<TimelineBlock['kind'], [Tone, View | null]> = {
  sleep: ['iris', null], wake: ['honey', null], routine: ['honey', null], travel: ['sky', null], class: ['sky', null],
  run: ['coral', 'body'], lift: ['coral', 'body'], mobility: ['coral', 'body'], meal: ['coral', 'body'], study: ['iris', 'focus'], winddown: ['honey', 'close'],
}
const hour = (t: string) => { const [h, m] = t.split(':').map(Number); return h + (m || 0) / 60 }

export const clock = (h: number) => {
  const m = ((Math.round(h * 60) % 1440) + 1440) % 1440
  return `${((Math.floor(m / 60) + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')} ${m < 720 ? 'am' : 'pm'}`
}

// The day plan as arcs. Travel just before an event becomes its "Leave by".
export function dialEvents(plan: DayPlan | null): DialEvent[] {
  if (!plan) return []
  return plan.blocks.map(b => {
    const [tone, go] = KIND[b.kind]
    const start = hour(b.start), end = hour(b.end)
    const trip = b.kind !== 'travel' && plan.blocks.find(t => t.kind === 'travel' && t.end === b.start)
    const sub = [trip ? `Leave by ${clock(hour(trip.start))}` : null, b.kind === 'meal' && b.macros ? `${Math.round(b.macros.protein_g)} g protein` : (b.meta || b.detail || null)].filter(Boolean).join(', ')
    return { start, end: end <= start ? end + 24 : end, title: b.title, sub: sub || `Until ${clock(end)}`, tone, go }
  }).filter(e => e.end - e.start > 0)
}

const covers = (e: DialEvent, h: number) => (h >= e.start && h < e.end) || (e.end > 24 && h + 24 < e.end)

export function eventAt(events: DialEvent[], h: number): { now: DialEvent | null; next: DialEvent | null } {
  // Where two overlap, the shorter one is the thing you are doing.
  const now = events.filter(e => covers(e, h)).sort((a, b) => (a.end - a.start) - (b.end - b.start))[0] ?? null
  const next = [...events].filter(e => e.start > h).sort((a, b) => a.start - b.start)[0] ?? null
  return { now, next }
}

// Same payee, close amount, about a month apart, at least three times.
export function repeats(txns: Transaction[], today: string): { name: string; amount: number; due: string }[] {
  const groups = new Map<string, Transaction[]>()
  for (const t of txns) if (spending(t) && t.merchant && !t.recurring_id) groups.set(t.merchant, [...(groups.get(t.merchant) ?? []), t])
  const out: { name: string; amount: number; due: string }[] = []
  for (const list of groups.values()) {
    const g = list.sort((a, b) => a.txn_date.localeCompare(b.txn_date)).slice(-3)
    if (g.length < 3) continue
    const gaps = [1, 2].map(i => (+noon(g[i].txn_date) - +noon(g[i - 1].txn_date)) / 86_400_000)
    const amt = Number(g[2].amount)
    if (!gaps.every(d => d >= 26 && d <= 35) || !g.every(t => Math.abs(Number(t.amount) - amt) <= amt * .15)) continue
    const d = noon(g[2].txn_date), next = new Date(d.getFullYear(), d.getMonth() + 1, 1, 12)
    next.setDate(Math.min(d.getDate(), new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate()))
    const due = ymd(next)
    if (due >= today && due <= addDays(today, 10)) out.push({ name: payee(g[2]), amount: amt, due })
  }
  return out.sort((a, b) => a.due.localeCompare(b.due))
}

export type Scene = { tone: Tone; title: string; sub: string; chart: string; cols: { label: string; value: string; size: number; strong: boolean }[] }

// The last seven days, told only with numbers that exist. A part with nothing recorded is left out.
export function weekStory(txns: Transaction[], cats: FinanceCategory[], trained: Trained[], focus: DayMinutes[], today: string): Scene[] {
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6))
  const before = Array.from({ length: 7 }, (_, i) => addDays(today, i - 13))
  const scenes: Scene[] = []
  const food = new Set(cats.filter(c => /food|dining|grocer/i.test(c.name)).map(c => c.id))
  const spent = (set: string[], onlyFood: boolean) => r2(txns.filter(t => spending(t) && set.includes(t.txn_date) && (!onlyFood || food.has(t.category_id ?? ''))).reduce((s, t) => s + Number(t.amount), 0))
  const useFood = spent(days, true) > 0 && spent(before, true) > 0
  const [a, b] = [spent(before, useFood), spent(days, useFood)]
  if (a + b > 0) {
    const on = useFood ? ' on food' : ''
    const gap = Math.round(Math.abs(a - b)), big = Math.max(a, b)
    scenes.push({
      tone: 'mint', title: gap < 1 ? `You spent the same${on}` : `You spent ${rupees(gap)} ${b < a ? 'less' : 'more'}${on}`,
      sub: `${rupees(b)} in the last seven days, ${rupees(a)} in the seven before.`,
      chart: `${rupees(a)} the week before, ${rupees(b)} this week`,
      cols: [{ label: 'Week before', value: rupees(a), size: a / big, strong: false }, { label: 'This week', value: rupees(b), size: b / big, strong: true }],
    })
  }
  const bars = (get: (d: string) => number) => { const v = days.map(get), top = Math.max(...v, 1); return days.map((d, i) => ({ label: weekday(d)[0], value: v[i] ? String(Math.round(v[i])) : '', size: v[i] / top, strong: v[i] > 0 })) }
  const did = trained.filter(t => days.includes(t.date))
  if (did.length) {
    const n = new Set(did.map(t => t.date)).size, km = r2(did.reduce((s, t) => s + t.km, 0)), kg = Math.round(did.reduce((s, t) => s + t.kg, 0))
    const extra = [kg ? `${kg.toLocaleString('en-IN')} kg lifted` : '', km ? `${km} km run` : ''].filter(Boolean).join(' and ')
    scenes.push({ tone: 'coral', title: `You trained on ${n} ${n === 1 ? 'day' : 'days'}`, sub: extra ? `${extra}.` : 'Minutes per day below.', chart: 'Training minutes per day', cols: bars(d => did.filter(t => t.date === d).reduce((s, t) => s + t.minutes, 0)) })
  }
  const f = focus.filter(x => days.includes(x.date) && x.minutes > 0)
  if (f.length) {
    const per = (d: string) => f.filter(x => x.date === d).reduce((s, x) => s + x.minutes, 0)
    const best = days.reduce((m, d) => per(d) > per(m) ? d : m), total = f.reduce((s, x) => s + x.minutes, 0)
    const cols = bars(per).map((c, i) => ({ ...c, strong: days[i] === best }))
    scenes.push({ tone: 'iris', title: `${best === today ? 'Today' : weekday(best)} was your clearest day`, sub: `${minutesText(per(best))} of focus, out of ${minutesText(total)} this week.`, chart: 'Focus minutes per day', cols })
  }
  return scenes
}

export const minutesText = (m: number) => m < 60 ? `${Math.round(m)} min` : `${Math.floor(m / 60)} h${Math.round(m % 60) ? ` ${Math.round(m % 60)} min` : ''}`

export type Noticed = { lines: { tone: Tone; text: string }[]; habits: { habit: Habit; done: boolean; because: string | null }[] }

// What today's entries already prove, so the evening close is confirming, not typing.
export function noticed(o: { txns: Transaction[]; meals: Meal[]; proteinGoal: number; trained: Trained[]; focus: DayMinutes[]; tasksDone: Task[]; habits: Habit[]; logs: HabitLog[]; journal: boolean; today: string }): Noticed {
  const lines: Noticed['lines'] = []
  const pay = o.txns.filter(t => spending(t) && t.txn_date === o.today)
  if (pay.length) lines.push({ tone: 'mint', text: `${pay.length} ${pay.length === 1 ? 'payment' : 'payments'}, ${rupees(pay.reduce((s, t) => s + Number(t.amount), 0))}` })
  const protein = Math.round(o.meals.reduce((s, m) => s + Number(m.protein_g), 0))
  if (o.meals.length) lines.push({ tone: 'coral', text: `${protein} g protein from ${o.meals.length} ${o.meals.length === 1 ? 'meal' : 'meals'}${o.proteinGoal ? `, goal ${o.proteinGoal} g` : ''}` })
  const trained = o.trained.filter(t => t.date === o.today)
  for (const t of trained) lines.push({ tone: 'coral', text: t.title })
  const focus = o.focus.filter(f => f.date === o.today).reduce((s, f) => s + f.minutes, 0)
  if (focus) lines.push({ tone: 'iris', text: `${minutesText(focus)} of focus` })
  if (o.tasksDone.length) lines.push({ tone: 'sky', text: `${o.tasksDone.length} ${o.tasksDone.length === 1 ? 'task' : 'tasks'} finished` })
  const why = (name: string): string | null => {
    if (/journal|shutdown/i.test(name)) return o.journal ? 'You wrote today' : null
    if (provesHabit(name, trained)) return 'You trained today'
    if (/gym|workout|exercise|train/i.test(name)) return null
    const need = Number(name.match(/(\d+)\s*-?\s*min/i)?.[1] ?? 25)
    if (/deep work|focus|study/i.test(name) && !/read|book/i.test(name)) return focus >= need ? `${minutesText(focus)} of focus today` : null
    return null
  }
  // The same habit can exist more than once in the list. Show it once.
  const seen = new Set<string>()
  const habits = o.habits.filter(h => !seen.has(h.name) && seen.add(h.name)).map(h => ({ habit: h, done: o.logs.some(l => l.habit_id === h.id && l.completed), because: o.logs.some(l => l.habit_id === h.id && !l.completed) ? null : why(h.name) }))
  return { lines, habits }
}
