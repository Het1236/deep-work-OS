import { after, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { phoneFromRequest } from '@/lib/phone/devices'
import { allRows } from '@/lib/phone/rows'
import { addDays, allowance, clock, dialEvents } from '@/lib/phone/compute'
import { bills, moneyWatch, morningText } from '@/lib/phone/watch'
import { collegeAlerts, counts, dueList, isSitting, runsOn, sittings, at as timeText, termOn, type Mark, type Term } from '@/lib/college/compute'
import { syncCalendar } from '@/lib/college/sync'
import { accountBalance } from '@/lib/finance'
import { buildDayPlan } from '@/lib/fitness/dayplan'
import { look, nights, type NightRow } from '@/lib/health/sleep'
import type { ClassScheduleItem, DayOverride, FinanceAccount, FinanceCategory, ProgramDay, RecurringRule, RoutineSettings, Task, Transaction } from '@/lib/types'

// What our Android app shows as alerts. Reads only. The phone remembers what it has already said.
export const maxDuration = 30
const ZONE = 'Asia/Kolkata'

export async function POST(request: Request) {
  const admin = createAdminClient()
  const phone = await phoneFromRequest(admin, request)
  if (!phone) return NextResponse.json({ ok: false }, { status: 401 })
  const p: { morning?: boolean } = await request.json().catch(() => ({}))
  // The phone asks every few hours, which keeps the calendar fresh even when nobody opens the app.
  after(() => syncCalendar(admin, phone.userId, 60).catch(e => console.error('calendar failed', e?.message)))
  const me = phone.userId, now = new Date(), today = now.toLocaleDateString('en-CA', { timeZone: ZONE })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ok = <T>(r: { data: any; error: any }): T => { if (r.error) throw r.error; return r.data as T }
  try {
    const [txns, cats, accounts, rules] = await Promise.all([
      allRows<Transaction>((a, b) => admin.from('transactions').select('*').eq('user_id', me).order('txn_date', { ascending: false }).order('id').range(a, b)),
      admin.from('finance_categories').select('*').eq('user_id', me).then(r => ok<FinanceCategory[]>(r)),
      admin.from('finance_accounts').select('*').eq('user_id', me).eq('is_active', true).then(r => ok<FinanceAccount[]>(r)),
      admin.from('recurring_rules').select('*').eq('user_id', me).eq('is_active', true).then(r => ok<RecurringRule[]>(r)),
    ])
    const wallets = accounts.map(a => ({ ...a, balance: accountBalance(a, txns) }))
    const watch = moneyWatch({ txns, cats, wallets, rules, today }).filter(w => w.push).map(w => ({ id: w.id, title: w.title, text: w.text, view: w.tx ? 'payments' : 'money' }))

    // Each part may be missing. The message then leaves it out.
    const part = <T>(q: PromiseLike<T>, none: T) => Promise.resolve(q).catch(e => { console.error('brief: a part did not load', e); return none })
    const [terms, work, slots] = await Promise.all([
      part(admin.from('college_terms').select('name,starts_on,ends_on,counted_from,min_pct').eq('user_id', me).then(r => ok<Term[]>(r)), []),
      part(admin.from('tasks').select('*').eq('user_id', me).neq('status', 'done').not('college_kind', 'is', null).then(r => ok<Task[]>(r)), []),
      part(admin.from('class_schedule').select('*').eq('user_id', me).eq('is_active', true).then(r => ok<ClassScheduleItem[]>(r)), []),
    ])
    const hhmm = now.toLocaleTimeString('en-GB', { timeZone: ZONE, hour: '2-digit', minute: '2-digit' })
    const term = termOn(terms, today)
    // Without the marks or the holidays the count would be wrong, so then nothing is said about attendance.
    const past = term?.min_pct == null ? null : await part(Promise.all([
      allRows<Mark>((a, b) => admin.from('class_attendance').select('date,course,start_time,term,status').eq('user_id', me).eq('term', term.name).order('date').order('course').order('start_time').range(a, b)),
      admin.from('day_overrides').select('date').eq('user_id', me).eq('kind', 'holiday').gte('date', term.starts_on).lte('date', term.ends_on).then(r => ok<{ date: string }[]>(r)),
    ]), null)
    const courses = term && past ? counts(term, slots, past[0], past[1].map(o => o.date), today, hhmm).courses : []
    // Placed first, because the app shows three at a time.
    const alerts = [...collegeAlerts({ tasks: work, term, courses, today, createdOn: t => new Date(t.created_at).toLocaleDateString('en-CA', { timeZone: ZONE }) }), ...watch]
    if (!p.morning) return NextResponse.json({ ok: true, watch: alerts })

    const dow = (new Date(`${today}T12:00:00`).getDay() + 6) % 7
    const [rows, routine, overrides, days, tasks, last] = await Promise.all([
      part(admin.from('health_nights').select('start_at,end_at,stages,low_hr,avg_hr,spo2_avg,spo2_min').eq('user_id', me).gte('end_at', new Date(+now - 32 * 86_400_000).toISOString()).then(r => ok<NightRow[]>(r)), []),
      part(admin.from('routine_settings').select('*').eq('user_id', me).maybeSingle().then(r => ok<RoutineSettings | null>(r)), null),
      part(admin.from('day_overrides').select('*').eq('user_id', me).eq('date', today).then(r => ok<DayOverride[]>(r)), []),
      part(admin.from('programs').select('program_days(*, program_exercises(*, exercises(*)))').eq('user_id', me).eq('is_active', true).maybeSingle().then(r => ok<{ program_days: ProgramDay[] } | null>(r)), null),
      part(admin.from('tasks').select('*').eq('user_id', me).neq('status', 'done').eq('gtd_bucket', 'calendar').lte('scheduled_date', today).order('scheduled_date').limit(50).then(r => ok<Task[]>(r)), []),
      part(admin.from('journal_entries').select('next_day_start').eq('user_id', me).eq('entry_type', 'daily').eq('entry_date', addDays(today, -1)).maybeSingle().then(r => ok<{ next_day_start: string | null } | null>(r)), null),
    ])
    // The sleep maths reads the clock of the machine it runs on, so readings are moved to Indian time first.
    const move = (330 + now.getTimezoneOffset()) * 60_000, at = (iso: string) => new Date(Date.parse(iso) + move).toISOString()
    const l = look(nights(rows.map(r => ({ ...r, start_at: at(r.start_at), end_at: at(r.end_at) }))), [], today)
    let first = null, leave: string | null = null
    if (routine) {
      const plan = buildDayPlan({ date: today, dayOfWeek: dow, classes: slots.filter(c => runsOn(c, terms, today)), exams: sittings(work, today), programDay: days?.program_days.find(d => d.day_of_week === dow) ?? null, mealSlots: [], routine, overrides })
      const block = plan.blocks.filter(b => ['class', 'run', 'lift'].includes(b.kind) && b.start > hhmm).sort((a, b) => a.start.localeCompare(b.start))[0]
      if (block) {
        first = dialEvents({ ...plan, blocks: [block] })[0] ?? null
        const trip = plan.blocks.find(b => b.kind === 'travel' && b.end === block.start)
        if (trip) { const [a, b] = trip.start.split(':').map(Number); leave = clock(a + b / 60) }
      }
    }
    const a = allowance(cats, wallets, txns, today)
    return NextResponse.json({ ok: true, watch: alerts, morning: morningText({
      night: l.last, heart: l.resting, first, leave, toSpend: a.overBy ? 0 : a.todayLeft, start: last?.next_day_start?.trim() ?? '', exams: dueList(work, today).filter(t => isSitting(t.college_kind) && t.scheduled_date === today).map(t => `Today: ${t.title}${t.scheduled_time ? ` at ${timeText(t.scheduled_time)}` : ''}.`), due: tasks.filter(t => !isSitting(t.college_kind)).map(t => t.title), bills: bills(txns, rules, wallets, today, 1), today,
    }) })
  } catch (e) { console.error('brief failed', e); return NextResponse.json({ ok: false }, { status: 500 }) }
}
