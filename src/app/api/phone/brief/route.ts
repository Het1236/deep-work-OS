import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { phoneFromRequest } from '@/lib/phone/devices'
import { allRows } from '@/lib/phone/rows'
import { addDays, allowance, clock, dialEvents } from '@/lib/phone/compute'
import { bills, moneyWatch, morningText } from '@/lib/phone/watch'
import { accountBalance } from '@/lib/finance'
import { buildDayPlan } from '@/lib/fitness/dayplan'
import { look, nights, type NightRow } from '@/lib/health/sleep'
import type { ClassScheduleItem, DayOverride, FinanceAccount, FinanceCategory, ProgramDay, RecurringRule, RoutineSettings, Transaction } from '@/lib/types'

// What our Android app shows as alerts. Reads only. The phone remembers what it has already said.
export const maxDuration = 30
const ZONE = 'Asia/Kolkata'

export async function POST(request: Request) {
  const admin = createAdminClient()
  const phone = await phoneFromRequest(admin, request)
  if (!phone) return NextResponse.json({ ok: false }, { status: 401 })
  const p: { morning?: boolean } = await request.json().catch(() => ({}))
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
    if (!p.morning) return NextResponse.json({ ok: true, watch })

    // Each part may be missing. The message then leaves it out.
    const part = <T>(q: PromiseLike<T>, none: T) => Promise.resolve(q).catch(e => { console.error('brief: a part did not load', e); return none })
    const dow = (new Date(`${today}T12:00:00`).getDay() + 6) % 7
    const [rows, classes, routine, overrides, days, tasks, last] = await Promise.all([
      part(admin.from('health_nights').select('start_at,end_at,stages,low_hr,avg_hr,spo2_avg,spo2_min').eq('user_id', me).gte('end_at', new Date(+now - 32 * 86_400_000).toISOString()).then(r => ok<NightRow[]>(r)), []),
      part(admin.from('class_schedule').select('*').eq('user_id', me).eq('is_active', true).eq('day_of_week', dow).then(r => ok<ClassScheduleItem[]>(r)), []),
      part(admin.from('routine_settings').select('*').eq('user_id', me).maybeSingle().then(r => ok<RoutineSettings | null>(r)), null),
      part(admin.from('day_overrides').select('*').eq('user_id', me).eq('date', today).then(r => ok<DayOverride[]>(r)), []),
      part(admin.from('programs').select('program_days(*, program_exercises(*, exercises(*)))').eq('user_id', me).eq('is_active', true).maybeSingle().then(r => ok<{ program_days: ProgramDay[] } | null>(r)), null),
      part(admin.from('tasks').select('title').eq('user_id', me).neq('status', 'done').eq('gtd_bucket', 'calendar').lte('scheduled_date', today).order('scheduled_date').limit(20).then(r => ok<{ title: string }[]>(r)), []),
      part(admin.from('journal_entries').select('next_day_start').eq('user_id', me).eq('entry_type', 'daily').eq('entry_date', addDays(today, -1)).maybeSingle().then(r => ok<{ next_day_start: string | null } | null>(r)), null),
    ])
    // The sleep maths reads the clock of the machine it runs on, so readings are moved to Indian time first.
    const move = (330 + now.getTimezoneOffset()) * 60_000, at = (iso: string) => new Date(Date.parse(iso) + move).toISOString()
    const l = look(nights(rows.map(r => ({ ...r, start_at: at(r.start_at), end_at: at(r.end_at) }))), [], today)
    let first = null, leave: string | null = null
    if (routine) {
      const plan = buildDayPlan({ date: today, dayOfWeek: dow, classes, programDay: days?.program_days.find(d => d.day_of_week === dow) ?? null, mealSlots: [], routine, overrides })
      const [h, m] = now.toLocaleTimeString('en-GB', { timeZone: ZONE, hour: '2-digit', minute: '2-digit' }).split(':').map(Number)
      const block = plan.blocks.filter(b => ['class', 'run', 'lift'].includes(b.kind) && b.start > `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`).sort((a, b) => a.start.localeCompare(b.start))[0]
      if (block) {
        first = dialEvents({ ...plan, blocks: [block] })[0] ?? null
        const trip = plan.blocks.find(b => b.kind === 'travel' && b.end === block.start)
        if (trip) { const [a, b] = trip.start.split(':').map(Number); leave = clock(a + b / 60) }
      }
    }
    const a = allowance(cats, wallets, txns, today)
    return NextResponse.json({ ok: true, watch, morning: morningText({
      night: l.last, heart: l.resting, first, leave, toSpend: a.overBy ? 0 : a.todayLeft, start: last?.next_day_start?.trim() ?? '', due: tasks.map(t => t.title), bills: bills(txns, rules, wallets, today, 1), today,
    }) })
  } catch (e) { console.error('brief failed', e); return NextResponse.json({ ok: false }, { status: 500 }) }
}
