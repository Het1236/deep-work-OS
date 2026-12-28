// What the Money screen and the phone's alerts say. Pure, tested in scripts/test-watch.mts.
import type { FinanceAccount, FinanceCategory, RecurringRule, Transaction } from '../types.ts'
import type { Night } from '../health/sleep.ts'
import { hm } from '../health/sleep.ts'
import { addDays, ADJUSTMENT, clock, exact, niceDate, payee, repeats, rupees, type DialEvent } from './compute.ts'

type Wallet = Pick<FinanceAccount, 'id' | 'name' | 'type'> & { balance: number }
export type Bill = { name: string; amount: number; due: string; short: string | null }
export type Watch = { id: string; kind: 'twice' | 'big' | 'over' | 'bill' | 'near' | 'minus'; title: string; text: string; tx?: string; wallet?: string; push: boolean }

const spent = (t: Transaction) => t.type === 'expense' && t.note !== ADJUSTMENT && t.scope !== 'family'
const whenText = (due: string, today: string) => due === today ? 'today' : due === addDays(today, 1) ? 'tomorrow' : `around ${niceDate(due)}`
const middle = (a: number[]) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }

/** Bills you set up, then ones that repeat by themselves, over the next `days` days. */
export function bills(txns: Transaction[], rules: RecurringRule[], wallets: Wallet[], today: string, days = 10): Bill[] {
  const set = rules.filter(r => r.is_active && r.type === 'expense' && r.frequency !== 'daily' && r.next_run >= today && r.next_run <= addDays(today, days)).map(r => {
    const w = wallets.find(w => w.id === r.account_id)
    return { name: r.note?.trim() || 'A bill you set up', amount: Number(r.amount), due: r.next_run, short: w && w.balance < Number(r.amount) ? `${w.name} holds ${rupees(w.balance)}` : null }
  })
  const seen = repeats(txns, today).filter(r => r.due <= addDays(today, days) && !set.some(s => s.name.toLowerCase() === r.name.toLowerCase() || (Math.abs(s.amount - r.amount) < 1 && s.due.slice(0, 7) === r.due.slice(0, 7))))
  return [...set, ...seen.map(r => ({ ...r, short: null }))].sort((a, b) => a.due.localeCompare(b.due))
}

export function moneyWatch(o: { txns: Transaction[]; cats: FinanceCategory[]; wallets: Wallet[]; rules: RecurringRule[]; today: string }): Watch[] {
  const { txns, cats, wallets, today } = o, out: Watch[] = [], since = addDays(today, -1), month = today.slice(0, 7)
  const mine = txns.filter(spent), fresh = mine.filter(t => t.txn_date >= since && t.txn_date <= today)

  // The same amount to the same payee from the same wallet within ten minutes.
  for (const t of fresh) {
    const at = Date.parse(t.created_at), first = mine.find(x => x.id !== t.id && Number(x.amount) === Number(t.amount) && Number(t.amount) >= 20 && x.account_id === t.account_id && x.txn_date === t.txn_date
      && (t.merchant ? x.merchant === t.merchant : !!t.note && !x.merchant && x.note === t.note)
      && at - Date.parse(x.created_at) >= 0 && at - Date.parse(x.created_at) <= 600_000 && (x.created_at < t.created_at || x.id < t.id))
    if (first) out.push({ id: `twice:${t.id}`, kind: 'twice', title: 'Paid twice?', text: `${exact(Number(t.amount))} to ${payee(t)} was recorded two times within ten minutes.`, tx: t.id, push: true })
  }

  // Far above your own normal for that category. Needs eight earlier payments to know what normal is,
  // and stays quiet when two or more of them were about as large: then it is not unusual.
  for (const t of fresh) {
    const n = Number(t.amount), before = mine.filter(x => x.category_id === t.category_id && x.txn_date < t.txn_date && x.txn_date >= addDays(t.txn_date, -90)).map(x => Number(x.amount))
    const known = t.recurring_id || (t.merchant && mine.some(x => x.id !== t.id && x.merchant === t.merchant && x.txn_date < t.txn_date && Number(x.amount) >= n * .7))
    if (!t.category_id || n < 500 || known || before.length < 8 || n < 3 * middle(before) || before.filter(x => x >= n * .8).length > 1) continue
    const cat = cats.find(c => c.id === t.category_id)
    if (cat) out.push({ id: `big:${t.id}`, kind: 'big', title: `${rupees(n)} is a lot for ${cat.name}`, text: `${payee(t)}. You usually pay about ${rupees(middle(before))} there.`, tx: t.id, push: true })
  }

  const day = Number(today.slice(8)), long = new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate(), left = long - day
  for (const c of cats) {
    const plan = Number(c.monthly_budget)
    if (c.kind !== 'expense' || c.is_archived || !(plan > 0)) continue
    const used = mine.filter(t => t.category_id === c.id && t.txn_date.startsWith(month) && t.txn_date <= today).reduce((s, t) => s + Number(t.amount), 0)
    const days = left === 1 ? '1 day' : `${left} days`
    if (used > plan) out.push({ id: `over:${c.id}:${month}`, kind: 'over', title: `${c.name} is over budget`, text: `${rupees(used)} of ${rupees(plan)}${left ? `, with ${days} to go` : ''}.`, push: true })
    else if (used >= plan * .8 && left >= 5 && used / plan > day / long) out.push({ id: `near:${c.id}:${month}`, kind: 'near', title: `${rupees(plan - used)} left for ${c.name}`, text: `${rupees(used)} of ${rupees(plan)} is used, with ${days} to go.`, push: true })
  }

  for (const b of bills(txns, o.rules, wallets, today, 2))
    out.push({ id: `bill:${b.name}:${b.due}`, kind: 'bill', title: `${b.name}, ${rupees(b.amount)}`, text: `Due ${whenText(b.due, today)}.${b.short ? ` ${b.short}, so it may fail.` : ''}`, push: true })
  // A wallet cannot hold less than nothing, so something was not recorded.
  for (const w of wallets) if (w.balance <= -1) out.push({ id: `minus:${w.id}:${month}`, kind: 'minus', title: `${w.name} shows less than zero`, text: 'Some money coming in was not recorded. Enter what it really holds.', wallet: w.id, push: false })

  const order = ['twice', 'big', 'over', 'bill', 'near', 'minus']
  // One payment gets one note.
  return out.filter((w, i) => !w.tx || out.findIndex(x => x.tx === w.tx) === i).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))
}

/** The morning message. Leaves out whatever is not known instead of guessing. */
export function morningText(o: { night: Night | null; heart: { diff: number; high: boolean } | null; first: DialEvent | null; leave: string | null; toSpend: number | null; start: string; exams?: string[]; due: string[]; bills: Bill[]; today: string }): { title: string; text: string } {
  const slept = o.night ? o.night.asleep + o.night.nap : 0
  const lines = [
    o.heart?.high && `Your heart rate at rest was ${o.heart.diff} above normal, so take it easier today.`,
    ...(o.exams ?? []),
    o.first && `First up: ${o.first.title} at ${clock(o.first.start)}${o.leave ? `, leave by ${o.leave}` : ''}.`,
    o.start && `You wanted to start with: ${o.start}`,
    o.due.length > 0 && `Due: ${o.due.slice(0, 2).join(', ')}${o.due.length > 2 ? ` and ${o.due.length - 2} more` : ''}`,
    o.toSpend != null && (o.toSpend > 0 ? `${rupees(o.toSpend)} to spend today.` : 'Nothing left in the budget today.'),
    ...o.bills.map(b => `${b.name}, ${rupees(b.amount)}, is due ${whenText(b.due, o.today)}.`),
  ].filter((x): x is string => !!x)
  return { title: slept ? `Good morning. You slept ${hm(slept)}` : 'Good morning', text: lines.join('\n') || 'Nothing is planned yet. Open Life OS to choose one thing for today.' }
}

/** The Sunday a cash count belongs to. */
export const countDay = (today: string) => addDays(today, -new Date(`${today}T12:00:00`).getDay())
export const countDue = (last: string | null, today: string) => !last || last < countDay(today)
