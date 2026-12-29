'use client'
// Everything the phone screens read and do, on the same tables as the website.
// sample.ts offers the same functions on made-up data, for checking screens without signing in.
import { bankTwin, SAME_MS, type QuickPay, type QuickSaved } from './quick'
import { createClient } from '@/lib/supabase/client'
import {
  awardXP, checkAndAwardBadges, createMealWithPhoto, createSession, createTransaction, deleteMeal, deleteTask, deleteTransaction, discardSession, endSession,
  dismissSignal, recordRepayment, toggleHabitLog, updateTaskStatus, updateTransaction, upsertJournalEntry,
} from '@/lib/data'
import { deleteClass, getActiveProgram, getClassSchedule, getCollegeWork, getDayPlan, getTerms, getLastSetsForExercise, getMealPlanWithOptions, logPlannedMeal, saveSession } from '@/lib/fitness/data'
import type { Lecture, Mark, MarkStatus, Term } from '@/lib/college/compute'
import type { SyncResult } from '@/lib/college/sync'
import { accountBalance, computeDebtStatuses } from '@/lib/finance'
import { localYmd } from '@/lib/nutrition'
import { applyCategory, filePayments, rememberPayee, unfilePayments } from '@/lib/autolog/category'
import type { PayeeRule } from '@/lib/payees'
import { allRows } from './rows'
import { addDays, ADJUSTMENT, type DayMinutes, type EntryDraft, type Trained } from './compute'
import type { AskAnswer } from './ask'
import { nights, type DayRow, type Night, type NightRow } from '@/lib/health/sleep'
import { storyApi, type StoryApi } from '@/lib/story/api'
import type { BackfillRow, ImportPlan } from './backfill'
import type { CaptureAction } from '@/lib/ai/intent'
import type { ApplyResult } from '@/lib/capture/apply'
import type {
  ClassScheduleItem, CollegeKind, DayPlan, DebtStatus, FinanceAccount, FinanceCategory, Habit, HabitLog, InboundSignal, JournalEntry, Meal, MealDraftItem, MealPlanItem,
  MealType, ProgramDay, RecurringRule, SessionDraft, Task, Transaction, WorkoutSet,
} from '@/lib/types'

export type Wallet = FinanceAccount & { balance: number }
export type PhoneDevice = { id: string; name: string; last_seen_at: string; last_sms_at: string | null; sms_permission: boolean; app_version: string | null; created_at: string }
export type MoneyData = { txns: Transaction[]; cats: FinanceCategory[]; wallets: Wallet[]; debts: DebtStatus[]; review: InboundSignal[]; rules: PayeeRule[]; bills: RecurringRule[]; lastSms: string | null }
export type BodyData = { day: ProgramDay | null; meals: Meal[]; plan: MealPlanItem[]; proteinGoal: number; trained: Trained[] }
export type EveningData = { habits: Habit[]; logs: HabitLog[]; journal: JournalEntry | null; tasksDone: Task[]; focus: DayMinutes[]; yesterday: JournalEntry | null }
export type PastDay = { evening: EveningData; meals: Meal[] }
export type DayNote = { line: string; energy: number | null; tomorrow: string }
export type HabitTick = { id: string; done: boolean; was: boolean; suggested: boolean }
export type BookData = { title: string; author: string; page: number; pages: number | null } | null
export type HealthData = { nights: Night[]; days: DayRow[] }
export type CollegeData = { terms: Term[]; slots: ClassScheduleItem[]; marks: Mark[]; off: { date: string; note: string | null; source?: string | null }[]; work: Task[]; cal: CalendarLink | null }
export type CalendarLink = { name: string | null; synced_at: string | null; problem: string | null }
export type WorkDraft = { id: string | null; title: string; kind: CollegeKind; course: string; date: string; time: string; minutes: number; place: string }
export type SlotDraft = { term: string; course: string; title: string; days: number[]; start: string; end: string; place: string }
export type DeviceData = { ready: boolean; devices: PhoneDevice[]; gapFrom: string | null }

// Each part loads on its own. One that fails is null, so the others still show.
export type PhoneData = {
  name: string; today: string; stale: boolean
  money: MoneyData | null; plan: DayPlan | null; body: BodyData | null; evening: EveningData | null
  book: { current: BookData } | null; phone: DeviceData | null; health: HealthData | null; college: CollegeData | null
}
export type Bill = { shop: string | null; total: number; date: string | null; items: { name: string; qty: number; price: number | null }[] }
export type CatchUp = { rows: BackfillRow[]; last: { id: string; at: string; count: number } | null }

export interface PhoneApi {
  story: StoryApi
  load(today: string): Promise<PhoneData>
  sort(tx: Transaction, categoryId: string, name?: string): Promise<void>
  dismiss(signalId: string): Promise<void>
  fileAll(txs: Transaction[], categoryId: string, name: string, remember: boolean): Promise<void>
  unfile(before: Transaction[], rule: PayeeRule | null): Promise<void>
  saveEntry(draft: EntryDraft, old: Transaction | null, remember?: boolean): Promise<void>
  removeEntry(tx: Transaction): Promise<void>
  // `mine` are payments typed or matched before. `apart` adds it even when the bank has one like it.
  quickAdd(p: QuickPay, mine: string[], apart?: boolean): Promise<QuickSaved>
  quickUndo(r: QuickSaved): Promise<void>
  setBalance(walletId: string, actual: number): Promise<void>
  ate(item: MealPlanItem, date: string): Promise<void>
  unate(mealId: string): Promise<void>
  lastSets(exerciseId: string): Promise<WorkoutSet[]>
  saveWorkout(draft: SessionDraft): Promise<void>
  focusStart(): Promise<string>
  focusEnd(id: string, minutes: number, intensity: number, label: string): Promise<void>
  focusDrop(id: string): Promise<void>
  pastDay(date: string): Promise<PastDay>
  closeDay(date: string, note: DayNote, habits: HabitTick[], first: boolean): Promise<void>
  repay(debt: DebtStatus, amount: number, walletId: string): Promise<void>
  parse(text: string): Promise<CaptureAction[]>
  apply(actions: CaptureAction[]): Promise<ApplyResult[]>
  readMeal(imageBase64: string): Promise<{ name: string; items: MealDraftItem[] }>
  saveMeal(name: string, type: MealType, items: MealDraftItem[], photo: Blob): Promise<void>
  readBill(imageBase64: string): Promise<Bill>
  saveBill(bill: Bill, categoryId: string, walletId: string, match: Transaction | null): Promise<void>
  saveTerm(term: Term): Promise<void>
  addSlots(draft: SlotDraft): Promise<void>
  removeSlot(id: string): Promise<void>
  // Null takes the mark away.
  mark(lectures: Lecture[], status: MarkStatus | null): Promise<void>
  setOff(dates: string[], off: boolean, note: string): Promise<void>
  linkCalendar(url: string): Promise<SyncResult>
  // Only when due: at most every half hour. Null when it was not.
  syncCalendar(due: boolean): Promise<SyncResult | null>
  unlinkCalendar(): Promise<void>
  saveWork(draft: WorkDraft): Promise<void>
  workDone(id: string, done: boolean): Promise<void>
  removeWork(id: string): Promise<void>
  ask(question: string): Promise<AskAnswer>
  catchUp(): Promise<CatchUp>
  catchUpPreview(picks: { id: string; categoryId: string | null }[]): Promise<ImportPlan['adjustments']>
  catchUpAdd(picks: { id: string; categoryId: string | null }[]): Promise<number>
  catchUpUndo(importId: string): Promise<void>
  pairCode(name: string): Promise<string>
  disconnect(deviceId: string): Promise<void>
}

// No answer from the network, as opposed to an answer that says no.
export const isOffline = (e: unknown) => (typeof navigator !== 'undefined' && !navigator.onLine) || e instanceof TypeError || /failed to fetch|load failed|networkerror/i.test(String((e as { message?: unknown } | null)?.message ?? ''))

async function call<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(path, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' })
  const data = await res.json().catch(() => ({}))
  if (res.status === 401) { window.location.href = `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`; throw new Error('Signing you in again') }
  if (!res.ok) throw new Error(data?.error || data?.message || 'That did not work. Try again.')
  return data as T
}

export function liveApi(userId: string): PhoneApi {
  const db = createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ok = <T>(r: { data: any; error: any }): T => { if (r.error) throw r.error; return r.data as T }

  async function money(): Promise<MoneyData> {
    const [txns, cats, accounts, review, last, rules, bills] = await Promise.all([
      allRows<Transaction>((a, b) => db.from('transactions').select('*').eq('user_id', userId).order('txn_date', { ascending: false }).order('id').range(a, b)),
      db.from('finance_categories').select('*').eq('user_id', userId).order('sort_order').then(r => ok<FinanceCategory[]>(r)),
      db.from('finance_accounts').select('*').eq('user_id', userId).eq('is_active', true).order('sort_order').then(r => ok<FinanceAccount[]>(r)),
      db.from('inbound_signals').select('*').eq('user_id', userId).eq('status', 'needs_review').order('received_at', { ascending: false }).limit(50).then(r => ok<InboundSignal[]>(r)),
      db.from('inbound_signals').select('received_at').eq('user_id', userId).eq('kind', 'sms').order('received_at', { ascending: false }).limit(1).then(r => ok<{ received_at: string }[]>(r)),
      db.from('merchant_rules').select('match,category_id,label').eq('user_id', userId).then(r => ok<PayeeRule[]>(r)),
      db.from('recurring_rules').select('*').eq('user_id', userId).eq('is_active', true).order('next_run').then(r => ok<RecurringRule[]>(r)),
    ])
    return { txns, cats, review, rules, bills, wallets: accounts.map(a => ({ ...a, balance: accountBalance(a, txns) })), debts: computeDebtStatuses(txns), lastSms: last[0]?.received_at ?? null }
  }

  async function body(today: string): Promise<BodyData> {
    const dow = (new Date(`${today}T12:00:00`).getDay() + 6) % 7
    const since = new Date(`${addDays(today, -14)}T00:00:00`).toISOString()
    const [program, meals, plan, target, workouts, runs] = await Promise.all([
      getActiveProgram(userId),
      db.from('meals').select('*').eq('user_id', userId).eq('meal_date', today).order('eaten_at').then(r => ok<Meal[]>(r)),
      getMealPlanWithOptions(userId),
      db.from('nutrition_targets').select('protein_g').eq('user_id', userId).maybeSingle().then(r => ok<{ protein_g: number } | null>(r)),
      db.from('workouts').select('title,started_at,duration_seconds,workout_sets(weight_kg,reps,is_warmup)').eq('user_id', userId).gte('started_at', since)
        .then(r => ok<{ title: string; started_at: string; duration_seconds: number | null; workout_sets: { weight_kg: number | null; reps: number | null; is_warmup: boolean }[] }[]>(r)),
      db.from('runs').select('*').eq('user_id', userId).gte('started_at', since).then(r => ok<{ name: string | null; started_at: string; distance_m: number; moving_time_s: number }[]>(r)),
    ])
    return {
      day: program?.program_days?.find(d => d.day_of_week === dow) ?? null, meals,
      plan: plan.filter(p => p.day_of_week === dow).sort((a, b) => a.slot_time.localeCompare(b.slot_time)),
      proteinGoal: Math.round(Number(target?.protein_g ?? 0)),
      trained: [
        ...workouts.map(w => ({
          date: localYmd(new Date(w.started_at)), title: w.title, minutes: Math.round((w.duration_seconds ?? 0) / 60), km: 0,
          kg: w.workout_sets.filter(s => !s.is_warmup).reduce((n, s) => n + (Number(s.weight_kg) || 0) * (s.reps || 0), 0),
        })),
        ...runs.map(r => ({ date: localYmd(new Date(r.started_at)), title: `${r.name || 'Run'}, ${(Number(r.distance_m) / 1000).toFixed(1)} km`, minutes: Math.round((r.moving_time_s || 0) / 60), kg: 0, km: Number(r.distance_m) / 1000 })),
      ],
    }
  }

  async function evening(today: string): Promise<EveningData> {
    const start = new Date(`${today}T00:00:00`).toISOString(), end = new Date(`${addDays(today, 1)}T00:00:00`).toISOString()
    const since = new Date(`${addDays(today, -14)}T00:00:00`).toISOString()
    const [habits, logs, journal, tasksDone, sessions] = await Promise.all([
      db.from('habits').select('*').eq('user_id', userId).eq('is_active', true).order('sort_order').then(r => ok<Habit[]>(r)),
      db.from('habit_logs').select('*').eq('user_id', userId).eq('log_date', today).then(r => ok<HabitLog[]>(r)),
      db.from('journal_entries').select('*').eq('user_id', userId).eq('entry_type', 'daily').in('entry_date', [today, addDays(today, -1)]).then(r => ok<JournalEntry[]>(r)),
      db.from('tasks').select('*').eq('user_id', userId).eq('status', 'done').gte('completed_at', start).lt('completed_at', end).then(r => ok<Task[]>(r)),
      db.from('deep_work_sessions').select('started_at,duration_minutes').eq('user_id', userId).gte('started_at', since).then(r => ok<{ started_at: string; duration_minutes: number | null }[]>(r)),
    ])
    return { habits, logs, journal: journal.find(j => j.entry_date === today) ?? null, yesterday: journal.find(j => j.entry_date !== today) ?? null, tasksDone, focus: sessions.filter(s => s.duration_minutes).map(s => ({ date: localYmd(new Date(s.started_at)), minutes: s.duration_minutes! })) }
  }

  async function book(): Promise<{ current: BookData }> {
    const b = ok<{ title: string; current_page: number; page_count: number | null; book_authors: { authors: { name: string } | null }[] }[]>(
      await db.from('books').select('title,current_page,page_count,book_authors(authors(name))').eq('user_id', userId).eq('status', 'reading').order('updated_at', { ascending: false }).limit(1))[0]
    return { current: b ? { title: b.title, page: b.current_page ?? 0, pages: b.page_count, author: b.book_authors.map(a => a.authors?.name).filter(Boolean).join(', ') } : null }
  }

  async function health(today: string): Promise<HealthData> {
    const from = addDays(today, -35)
    const [n, d] = await Promise.all([
      db.from('health_nights').select('start_at,end_at,stages,low_hr,avg_hr,spo2_avg,spo2_min').eq('user_id', userId).gte('end_at', new Date(`${from}T00:00:00`).toISOString()).order('start_at').then(r => ok<NightRow[]>(r)),
      db.from('health_days').select('date,steps,load,covered').eq('user_id', userId).gte('date', from).order('date').then(r => ok<DayRow[]>(r)),
    ])
    return { nights: nights(n), days: d }
  }

  async function college(): Promise<CollegeData> {
    const [terms, slots, work, marks, off, cal] = await Promise.all([
      getTerms(userId), getClassSchedule(userId), getCollegeWork(userId),
      allRows<Mark>((a, b) => db.from('class_attendance').select('date,course,start_time,term,status').eq('user_id', userId).order('date').order('course').order('start_time').range(a, b)),
      db.from('day_overrides').select('date,note,source').eq('user_id', userId).eq('kind', 'holiday').order('date').then(r => ok<CollegeData['off']>(r)),
      db.from('calendar_links').select('name,synced_at,problem').eq('user_id', userId).maybeSingle().then(r => ok<CalendarLink | null>(r)),
    ])
    return { terms, slots, work, marks, off, cal }
  }

  async function phone(): Promise<DeviceData> {
    const d = await call<{ ready: boolean; devices: PhoneDevice[] }>('/api/phone/devices')
    let gapFrom: string | null = null
    if (d.devices.length) {
      const first = d.devices.map(x => x.created_at).sort()[0]
      const r = await db.from('inbound_signals').select('received_at').eq('user_id', userId).eq('kind', 'sms').neq('status', 'backfill').lt('received_at', first).order('received_at', { ascending: false }).limit(1)
      gapFrom = r.data?.[0]?.received_at ?? null
    }
    return { ...d, gapFrom }
  }

  return {
    story: storyApi(userId),
    async load(today) {
      const part = <T>(p: Promise<T>) => p.catch(e => { console.error('phone: a part did not load', e); return null })
      const [m, plan, b, e, bk, ph, hl, col, prof] = await Promise.all([
        part(money()), part(getDayPlan(userId, today)), part(body(today)), part(evening(today)), part(book()), part(phone()), part(health(today)), part(college()),
        part(Promise.resolve(db.from('profiles').select('display_name,username').eq('id', userId).single()).then(r => ok<{ display_name: string | null; username: string }>(r))),
      ])
      const name = String(prof?.display_name || '').trim().split(/\s+/)[0] ?? ''
      return { name, today, stale: false, money: m, plan, body: b, evening: e, book: bk, phone: ph, health: hl, college: col }
    },
    sort: (tx, categoryId, name) => applyCategory(db, userId, tx, categoryId, name || null),
    dismiss: dismissSignal,
    fileAll: (txs, categoryId, name, remember) => filePayments(db, userId, txs, categoryId, name, remember),
    unfile: (before, rule) => unfilePayments(db, userId, before, rule),
    saveEntry: async (d, old, remember) => {
      const move = d.type === 'transfer'
      const row = {
        type: d.type, amount: d.amount, category_id: move ? null : d.categoryId, account_id: d.walletId, to_account_id: move ? d.toId : null,
        scope: d.type === 'expense' && d.family ? 'family' as const : 'self' as const, txn_date: d.date, note: d.note || null,
      }
      if (old) {
        await updateTransaction(old.id, row)
        // Given a category by hand, so it no longer waits to be sorted.
        if (row.category_id !== old.category_id || move) ok(await db.from('inbound_signals').update({ status: 'logged' }).eq('transaction_id', old.id).eq('status', 'needs_review'))
        if (remember && old.merchant && row.category_id) await rememberPayee(db, userId, old.merchant, row.category_id)
        return
      }
      const { count } = await db.from('transactions').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('txn_date', localYmd())
      await createTransaction({ user_id: userId, ...row, goal_id: null, recurring_id: null, source: 'manual' })
      if (count === 0) await awardXP(userId, 'finance_log', { txn_date: d.date }).catch(console.error)
    },
    quickAdd: async ({ id, at, draft: d }, mine, apart) => {
      const row = { type: d.type, category_id: d.categoryId || null, scope: d.type === 'expense' && d.family ? 'family' as const : 'self' as const }
      if (!apart) {
        const near = ok(await db.from('transactions').select('*').eq('user_id', userId).eq('source', 'sms').eq('type', d.type).eq('account_id', d.walletId).eq('amount', d.amount)
          .gte('created_at', new Date(Date.parse(at) - SAME_MS).toISOString())) as Transaction[]
        const before = bankTwin(near, { at, draft: d }, mine)
        if (before) {
          const change = { category_id: row.category_id, scope: row.scope, note: d.note || before.note }
          await updateTransaction(before.id, change)
          ok(await db.from('inbound_signals').update({ status: 'logged' }).eq('transaction_id', before.id).eq('status', 'needs_review'))
          return { tx: { ...before, ...change }, before }
        }
      }
      const { count } = await db.from('transactions').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('txn_date', localYmd())
      const { data, error } = await db.from('transactions').insert({ id, created_at: at, user_id: userId, ...row, amount: d.amount, account_id: d.walletId, to_account_id: null, txn_date: d.date, note: d.note || null, goal_id: null, recurring_id: null, source: 'manual' }).select().single()
      // The first try reached the server but its answer got lost: it is already saved.
      if (error?.code === '23505') return { tx: ok(await db.from('transactions').select('*').eq('id', id).single()) as Transaction, before: null }
      if (error) throw error
      if (count === 0) await awardXP(userId, 'finance_log', { txn_date: d.date }).catch(console.error)
      return { tx: data as Transaction, before: null }
    },
    quickUndo: async ({ tx, before }) => {
      if (before) await updateTransaction(before.id, { category_id: before.category_id, scope: before.scope, note: before.note })
      else await deleteTransaction(tx.id)
    },
    removeEntry: async tx => {
      // Its bank message is closed first. Otherwise it would come back as a message that needs a look.
      ok(await db.from('inbound_signals').update({ status: 'ignored' }).eq('transaction_id', tx.id).eq('status', 'needs_review'))
      await deleteTransaction(tx.id)
    },
    setBalance: async (walletId, actual) => {
      // Worked out from a fresh copy, because a bank message may have arrived since the screen loaded.
      const now = (await money()).wallets.find(w => w.id === walletId)
      if (!now) throw new Error('This wallet is no longer there')
      const diff = Math.round((actual - now.balance) * 100) / 100
      if (diff) await createTransaction({
        user_id: userId, type: diff > 0 ? 'income' : 'expense', amount: Math.abs(diff), category_id: null, account_id: walletId, to_account_id: null,
        goal_id: null, scope: 'self', txn_date: localYmd(), note: ADJUSTMENT, recurring_id: null, source: 'manual',
      })
    },
    ate: (item, date) => logPlannedMeal(userId, item, date),
    unate: deleteMeal,
    lastSets: async id => (await getLastSetsForExercise(userId, id))?.sets.filter(s => !s.is_warmup) ?? [],
    saveWorkout: async draft => { await saveSession(userId, draft) },
    focusStart: async () => {
      const now = new Date()
      return (await createSession({ user_id: userId, started_at: now.toISOString(), session_date: localYmd(now) })).id
    },
    focusEnd: async (id, minutes, intensity, label) => {
      await endSession(id, { ended_at: new Date().toISOString(), duration_minutes: minutes, intensity_score: intensity, notes: JSON.stringify({ notes: label, distractions: [] }) })
      // Points and badges are a bonus. The session is already saved if they fail.
      try { await awardXP(userId, 'session_complete', { duration: minutes, intensity }, Math.max(5, Math.round(minutes / 60 * 10))); await checkAndAwardBadges(userId) } catch (e) { console.error(e) }
    },
    focusDrop: discardSession,
    pastDay: async date => {
      const [e, meals] = await Promise.all([evening(date), db.from('meals').select('*').eq('user_id', userId).eq('meal_date', date).then(r => ok<Meal[]>(r))])
      return { evening: e, meals }
    },
    closeDay: async (date, note, habits, first) => {
      // A suggested habit you untick is saved as a no, so the daily sync does not tick it again.
      for (const h of habits.filter(h => h.done !== h.was || (h.suggested && !h.done))) {
        await toggleHabitLog(userId, h.id, date, h.done)
        if (h.done) await awardXP(userId, 'habit_complete', { habitId: h.id }).catch(console.error)
      }
      await upsertJournalEntry({
        user_id: userId, entry_type: 'daily', entry_date: date, reflection: note.line, next_day_start: note.tomorrow, shutdown_done: true,
        ...(note.energy ? { energy_score: note.energy } : {}),
        ...(habits.length ? { habit_pct: Math.round(habits.filter(h => h.done).length / habits.length * 100) } : {}),
      })
      if (first) await awardXP(userId, 'shutdown_ritual', { entryDate: date }).catch(console.error)
    },
    repay: async (debt, amount, walletId) => { await recordRepayment(userId, debt, amount, walletId) },
    parse: async text => (await call<{ actions: CaptureAction[] }>('/api/phone/capture', 'POST', { text })).actions,
    apply: async actions => (await call<{ results: ApplyResult[] }>('/api/phone/capture', 'POST', { actions })).results,
    readMeal: async imageBase64 => {
      const r = await call<{ meal_name: string; items: MealDraftItem[] }>('/api/nutrition/analyze', 'POST', { imageBase64, mimeType: 'image/jpeg' })
      return { name: r.meal_name, items: r.items }
    },
    saveMeal: async (name, type, items, photo) => { await createMealWithPhoto(userId, { meal_date: localYmd(), meal_type: type, name, source: 'photo' }, items, photo) },
    readBill: imageBase64 => call<Bill>('/api/phone/bill', 'POST', { imageBase64 }),
    saveBill: async (bill, categoryId, walletId, match) => {
      const details = { platform: bill.shop ?? undefined, items: bill.items }
      if (match) return updateTransaction(match.id, { details, ...(bill.shop ? { note: bill.shop } : {}) })
      await createTransaction({
        user_id: userId, type: 'expense', amount: bill.total, category_id: categoryId, account_id: walletId, to_account_id: null, goal_id: null,
        scope: 'self', txn_date: bill.date ?? localYmd(), note: bill.shop, recurring_id: null, source: 'manual', details,
      })
    },
    saveTerm: async t => { ok(await db.from('college_terms').upsert({ user_id: userId, ...t, updated_at: new Date().toISOString() })) },
    addSlots: async d => {
      // One insert, so either every day is added or none is.
      ok(await db.from('class_schedule').insert(d.days.map(day => ({
        user_id: userId, day_of_week: day, start_time: d.start, end_time: d.end, course_code: d.course.trim() || null, title: d.title.trim() || d.course.trim(), location: d.place.trim() || null, term: d.term, is_active: true,
      }))))
    },
    removeSlot: deleteClass,
    mark: async (list, status) => {
      if (status) { ok(await db.from('class_attendance').upsert(list.map(l => ({ user_id: userId, date: l.date, course: l.course, start_time: l.start, term: l.term, status, updated_at: new Date().toISOString() })))); return }
      for (const l of list) ok(await db.from('class_attendance').delete().eq('user_id', userId).eq('date', l.date).eq('course', l.course).eq('start_time', l.start))
    },
    setOff: async (dates, off, note) => {
      const mine = () => db.from('day_overrides')
      if (!off) { ok(await mine().delete().eq('user_id', userId).eq('kind', 'holiday').in('date', dates)); return }
      const there = ok<{ date: string }[]>(await mine().select('date').eq('user_id', userId).eq('kind', 'holiday').in('date', dates)).map(d => d.date)
      const fresh = dates.filter(d => !there.includes(d))
      if (fresh.length) ok(await mine().insert(fresh.map(date => ({ user_id: userId, date, kind: 'holiday', note: note.trim() || null }))))
    },
    linkCalendar: async url => (await call<{ result: SyncResult }>('/api/phone/calendar', 'POST', { url })).result,
    syncCalendar: async due => (await call<{ result: SyncResult | null }>('/api/phone/calendar', 'POST', { due })).result,
    unlinkCalendar: async () => { await call('/api/phone/calendar', 'DELETE') },
    saveWork: async d => {
      const row = { title: d.title.trim(), college_kind: d.kind, course: d.course || null, scheduled_date: d.date, scheduled_time: d.time || null, time_estimate_minutes: d.minutes || null, description: d.place.trim() || null, gtd_bucket: 'calendar' }
      if (d.id) ok(await db.from('tasks').update({ ...row, updated_at: new Date().toISOString() }).eq('id', d.id).eq('user_id', userId))
      else ok(await db.from('tasks').insert({ user_id: userId, status: 'todo', priority: 1, ...row }))
    },
    workDone: (id, done) => updateTaskStatus(id, done ? 'done' : 'todo'),
    removeWork: deleteTask,
    ask: question => call<AskAnswer>('/api/phone/ask', 'POST', { question }),
    catchUp: () => call<CatchUp>('/api/phone/backfill'),
    catchUpPreview: async picks => (await call<{ adjustments: ImportPlan['adjustments'] }>('/api/phone/backfill', 'POST', { picks, dryRun: true })).adjustments,
    catchUpAdd: async picks => (await call<{ count: number }>('/api/phone/backfill', 'POST', { picks })).count,
    catchUpUndo: async id => { await call(`/api/phone/backfill?id=${encodeURIComponent(id)}`, 'DELETE') },
    pairCode: async name => (await call<{ code: string }>('/api/phone/devices', 'POST', { name })).code,
    disconnect: async id => { await call(`/api/phone/devices?id=${encodeURIComponent(id)}`, 'DELETE') },
  }
}
