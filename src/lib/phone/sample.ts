// Made-up data for /dev/phone only. Nothing here is real.
import { bankTwin } from './quick'
import type { PhoneApi, PhoneData } from './api'
import { addDays, ADJUSTMENT, walletChange } from './compute'
import { localYmd } from '@/lib/nutrition'
import { isRawNote } from '@/lib/payees'
import { nights, type NightRow } from '@/lib/health/sleep'
import { sampleStory } from '@/lib/story/sample'

/* eslint-disable @typescript-eslint/no-explicit-any */
const wait = (ms = 250) => new Promise(r => setTimeout(r, ms))
const offline = () => (window as any).__phoneOffline === true
const net = async () => { await wait(); if (offline()) throw new TypeError('Failed to fetch') }

export function sampleApi(): PhoneApi {
  const T = localYmd(), day = (n: number) => addDays(T, n)
  const cats: any[] = [['food', 'Food & Dining', 6000], ['travel', 'Travel', 2500], ['edu', 'Education', 1500], ['ent', 'Entertainment', null], ['misc', 'Misc', null]]
    .map(([id, name, b], i) => ({ id, name, kind: 'expense', monthly_budget: b, sort_order: i, is_archived: false, default_scope: 'self' }))
  const wallets: any[] = [['k', 'Kalupur', 'bank', 3180], ['s', 'SBI', 'bank', 1240], ['c', 'Cash', 'cash', 460]].map(([id, name, type, balance]) => ({ id, name, type, balance, is_active: true }))
  let n = 0
  const tx = (d: number, amount: number, category_id: string, note: string, o: any = {}): any => ({ id: `t${n++}`, type: 'expense', amount, category_id, note, txn_date: day(d), account_id: 'k', to_account_id: null, scope: 'self', merchant: note.toLowerCase(), source: 'sms', created_at: new Date().toISOString(), ...o })
  let txns = [
    tx(0, 55, 'misc', 'a/c XX4417', { id: 'p1', merchant: 'xx4417' }), tx(0, 231, 'travel', 'Cab to campus'), tx(-1, 100, 'misc', 'Metro card', { id: 'p2' }), tx(-1, 310, 'food', 'Paneer and curd'),
    tx(-2, 150, 'misc', 'a/c XX0932', { id: 'p3', merchant: 'xx0932' }), tx(-3, 320, 'food', 'Campus canteen'), tx(-4, 640, 'food', 'Dinner with friends'), tx(-5, 95, 'food', 'Tea and snacks'), tx(-6, 210, 'travel', 'Auto'),
    tx(-9, 890, 'food', 'Groceries'), tx(-11, 630, 'food', 'Lunch'), ...[-26, -57, -87].map(d => tx(d, 179, 'ent', 'Music subscription')),
    tx(-3, 500, '', 'Lent', { id: 'd1', type: 'lend', person: 'Rohan', category_id: null }),
  ]
  // An account paid several times before anyone named it, and a shop the bank did name.
  txns.push(...[-13, -19, -33, -47].map((d, i) => tx(d, 120 + i * 15, 'misc', 'a/c XX7788', { merchant: 'xx7788' })), tx(-15, 60, 'misc', 'Birthday cake', { merchant: 'xx7788' }), tx(-22, 340, 'misc', 'City Books', { merchant: 'city books' }))
  // ?watch=1 shows the money watch with something to say.
  if (new URLSearchParams(window.location.search).get('watch')) txns.push(tx(0, 85, 'food', 'Juice corner', { id: 'w1' }), tx(0, 85, 'food', 'Juice corner', { id: 'w2' }), tx(0, 2400, 'food', 'Hotel dinner', { id: 'w3' }), ...[-40, -45, -50].map(d => tx(d, 150, 'food', 'Thali')))
  let rules: any[] = []
  const learn = (match: string, category_id: string, label?: string) => { rules = [...rules.filter(r => r.match !== match), { match, category_id, label }] }
  let review: any[] = ['p1', 'p2', 'p3'].map((id, i) => ({ id: `s${i}`, transaction_id: id, body: '', received_at: new Date().toISOString(), status: 'needs_review' }))
  review.push({ id: 's9', transaction_id: null, body: 'A/c credited by Rs.2000 -SBI', error: 'Bank text from an ordinary phone number. Could be a scam.', received_at: new Date().toISOString() })
  let meals: any[] = [['Oats and milk', 22], ['Rajma, rice and salad', 31], ['Whey and banana', 43]].map(([name, p], i) => ({ id: `m${i}`, name, protein_g: p, kcal: 450, meal_type: 'lunch', source: 'manual', eaten_at: '' }))
  const plan: any[] = [{ id: 'mp', title: 'Paneer, two rotis, curd', slot_label: 'Dinner', slot_time: '19:30', protein_g: 34, kcal: 620, carbs_g: 60, fat_g: 24, meal_type: 'dinner', day_of_week: 0 }]
  const ex = (id: string, name: string, metric_type: string, sets = 3, o: any = {}): any => ({ id: `pe-${id}`, exercise_id: id, target_sets: sets, target_reps_min: 8, target_reps_max: 12, target_hold_seconds: null, rest_seconds: 90, notes: null, exercises: { id, name, metric_type, primary_muscle: 'Back', form_cues: ['Chest up'], is_isometric: false }, ...o })
  const pull: any = { id: 'day', title: 'Pull day', day_type: 'lift', scheduled_time: '17:30', target_distance_km: null, run_type: null, notes: null, program_exercises: [ex('lat', 'Lat pulldown', 'weight_reps'), ex('pu', 'Weighted pull-up', 'weighted_bodyweight'), ex('row', 'Seated row', 'weight_reps'), ex('hold', 'Calf raise hold', 'weight_duration', 2, { target_hold_seconds: 40, target_reps_min: null, target_reps_max: null }), ex('push', 'Push-up', 'reps')] }
  const kind = new URLSearchParams(window.location.search).get('day')
  const programDay = kind === 'run' ? { ...pull, title: 'Long run', day_type: 'run', target_distance_km: 12, run_type: 'long', scheduled_time: '05:15', program_exercises: [] } : kind === 'rest' ? { ...pull, title: 'Rest', day_type: 'rest', program_exercises: [] } : pull
  const B = (start: string, end: string, k: string, title: string, o: any = {}): any => ({ start, end, kind: k, title, ...o })
  const blocks = [B('05:00', '06:30', 'routine', 'Morning routine'), B('09:00', '11:00', 'class', 'Lecture', { detail: 'Room 204' }), B('11:30', '12:30', 'study', 'Signals and systems'), B('13:00', '13:30', 'meal', 'Rajma, rice and salad', { macros: { kcal: 600, protein_g: 31 } }), B('14:00', '15:30', 'class', 'Lab session'), B('17:10', '17:30', 'travel', 'To the gym'), B('17:30', '18:40', 'lift', 'Pull day', { detail: '5 exercises' }), B('19:30', '20:00', 'meal', 'Paneer, two rotis, curd', { macros: { kcal: 620, protein_g: 34 } }), B('21:15', '22:00', 'winddown', 'Wind down'), B('22:00', '05:00', 'sleep', 'Sleep')]
  let trained = [{ date: day(-1), title: 'Easy run, 5.2 km', minutes: 31, kg: 0, km: 5.2 }, { date: day(-2), title: 'Push', minutes: 55, kg: 5120, km: 0 }, { date: day(-4), title: 'Lower', minutes: 61, kg: 7400, km: 0 }]
  let focus = [{ date: T, minutes: 50 }, { date: day(-1), minutes: 25 }, { date: day(-3), minutes: 150 }, { date: day(-5), minutes: 75 }]
  const habits: any[] = ['Gym', '90-min Deep Work Block', 'Book reading', 'Journaling'].map((name, i) => ({ id: `h${i}`, name }))
  let logs: any[] = [], journal: any = null, yesterday: any = { reflection: '', shutdown_done: false, next_day_start: 'Lab report, first draft' }, pastLogs: any[] = []
  let owed = 500
  let rows: any[] = [['Campus canteen', 110, 'new', 'food'], ['XX4417', 55, 'new', null], ['Metro recharge', 200, 'new', 'travel'], ['Music subscription', 179, 'maybe', 'ent'], ['Credit of ₹2,000', 2000, 'unclear', null]]
    .map(([note, amount, group, categoryId], i) => ({ id: `b${i}`, signalIds: [`b${i}`], at: '', group, why: group === 'unclear' ? 'Sent from an ordinary phone number. Could be a scam' : null, type: 'expense', amount, date: '2026-10-08', accountId: 'k', toAccountId: null, categoryId, merchant: null, note, ref: null, match: group === 'maybe' ? { id: 'x', note: 'Spotify', date: '2026-10-09', amount } : null }))
  let last: any = null

  const start = new Map(wallets.map(w => [w.id, w.balance - txns.reduce((s, t) => s + walletChange(t, w.id), 0)]))
  const purse = () => wallets.map(w => ({ ...w, balance: Math.round((start.get(w.id) + txns.reduce((s, t) => s + walletChange(t, w.id), 0)) * 100) / 100 }))

  const asked = new URLSearchParams(window.location.search).get('sleep')
  const slept: NightRow[] = asked === 'none' ? [] : Array.from({ length: asked === 'two' ? 2 : 24 }, (_, i) => i).filter(i => i !== 3).map(i => {
    const start = new Date(`${day(-i - 1)}T23:${String(10 + i * 7 % 45).padStart(2, '0')}:00`), long = (430 - i * 37 % 90) * 60
    const stages: [number, number, number][] = []
    for (let at = 0, k = 0; at < long; k++) { const type = [4, 5, 4, 6, 4, 1][k % 6], s = Math.min(long - at, [35, 40, 22, 18, 14, 4 + k % 5][k % 6] * 60); stages.push([at, s, type]); at += s }
    return { start_at: start.toISOString(), end_at: new Date(+start + long * 1000).toISOString(), stages, low_hr: i ? 53 + i * 5 % 4 : asked === 'high' ? 63 : 54, avg_hr: 60, spo2_avg: 96, spo2_min: 92 }
  })
  // ?college=old has classes without dates, ?college=new has nothing, ?college=soon starts later.
  const mode = new URLSearchParams(window.location.search).get('college'), dw = (new Date(`${T}T12:00:00`).getDay() + 6) % 7
  const slot = (day: number, start: string, end: string, course_code: string, title: string, o: any = {}): any => ({ id: `c${n++}`, day_of_week: day, start_time: `${start}:00`, end_time: `${end}:00`, course_code, title, location: 'Room 204', term: 'SEM5', is_active: true, ...o })
  let slots: any[] = mode === 'new' ? [] : [slot(dw, '00:00', '00:01', 'EC201', 'Signals and systems'), slot(dw, '23:57', '23:58', 'CS210', 'Databases'), slot((dw + 6) % 7, '09:00', '10:00', 'EC201', 'Signals and systems'), slot((dw + 5) % 7, '11:00', '12:00', 'CS210', 'Databases')]
  let terms: any[] = mode === 'new' || mode === 'old' ? [] : [{ name: 'SEM5', starts_on: day(mode === 'soon' ? 5 : -21), ends_on: day(60), counted_from: day(mode === 'soon' ? 5 : -21), min_pct: 75 }]
  let marks: any[] = terms.length && mode !== 'soon' ? [-7, -14, -21].map((d, i) => ({ date: day(d), course: 'EC201', start_time: '00:00:00', term: 'SEM5', status: i ? 'present' : 'absent' })) : []
  let off: any[] = [], cal: any = mode === 'google' ? { name: 'SEM5', synced_at: new Date(Date.now() - 25 * 60_000).toISOString(), problem: null } : null
  const fromGoogle = (on: boolean) => { slots = slots.map(s => ({ ...s, source: on ? 'google' : null })); work = work.map(w => ({ ...w, gcal_id: on ? w.id : null })) }
  const job = (id: string, title: string, college_kind: string, d: number, o: any = {}): any => ({ id, title, college_kind, course: 'EC201', scheduled_date: day(d), scheduled_time: null, description: null, time_estimate_minutes: null, status: 'todo', gtd_bucket: 'calendar', priority: 1, created_at: '2026-01-01T00:00:00Z', ...o })
  let work: any[] = mode === 'new' ? [] : [job('e1', 'Signals and systems exam', 'exam', 6, { scheduled_time: '10:00:00', description: 'Hall 2', time_estimate_minutes: 120 }), job('a1', 'Lab report 3', 'assignment', 1), job('x', 'Old quiz', 'quiz', -2)]
  if (cal) { fromGoogle(true); slots.push(slot(dw, '12:00', '13:00', 'MA400', 'TA: Probability', { counts: false, source: 'google' }), slot((dw + 2) % 7, '15:00', '16:00', 'CS210', 'Extra class', { from_date: day(2), until_date: day(2), source: 'google' })) }
  const load = async (): Promise<PhoneData> => {
    await net()
    const debt: any = { tx: txns.find(t => t.id === 'd1'), direction: 'lent', person: 'Rohan', original: 500, repaid: 500 - owed, outstanding: owed, daysOut: 3, overdue: false }
    return {
      name: 'Het', today: T, stale: false,
      money: { txns: [...txns], cats, wallets: purse(), debts: owed ? [debt] : [], review: [...review], rules: [...rules], bills: [{ id: 'r1', type: 'expense', amount: 1500, note: 'Hostel wifi', account_id: 's', category_id: 'misc', frequency: 'monthly', next_run: day(2), is_active: true } as any], lastSms: new Date(Date.now() - 12 * 60_000).toISOString() },
      plan: { date: T, dayOfWeek: 0, blocks, warnings: [], totals: { kcal: 0, protein_g: 0 } },
      body: { day: programDay, meals: [...meals], plan, proteinGoal: 135, trained: [...trained] },
      evening: { habits, logs: [...logs], journal, tasksDone: [{ id: 'k', title: 'Print lab file' } as any], focus: [...focus], yesterday },
      book: { current: { title: 'Atomic Habits', author: 'James Clear', page: 142, pages: 310 } },
      health: { nights: nights(slept), days: slept.length ? [{ date: T, steps: 6240, load: 74, covered: 520 }] : [] },
      college: { terms: [...terms], slots: [...slots], marks: [...marks], off: [...off], cal, work: work.filter(w => w.status !== 'done') },
      phone: { ready: true, gapFrom: '2026-09-30T14:00:00Z', devices: [{ id: 'dev', name: 'My phone', last_seen_at: new Date(Date.now() - 12 * 60_000).toISOString(), last_sms_at: new Date(Date.now() - 12 * 60_000).toISOString(), sms_permission: true, app_version: '1.0', created_at: T }] },
    }
  }
  return {
    story: sampleStory(),
    load,
    sort: async (t, c, name) => { await net(); if (t.merchant) learn(t.merchant, c, name); txns = txns.map(x => x.id === t.id ? { ...x, category_id: c, note: name || x.note } : x); review = review.filter(r => r.transaction_id !== t.id) },
    dismiss: async id => { await net(); review = review.filter(r => r.id !== id) },
    fileAll: async (list, c, name, remember) => { await net(); const ids = new Set(list.map(t => t.id)); txns = txns.map(t => ids.has(t.id) ? { ...t, category_id: c, note: name && isRawNote(t.note) ? name : t.note } : t); if (remember && list[0]?.merchant) learn(list[0].merchant, c, name) },
    saveEntry: async (d, old, remember) => { await net(); if (remember && old?.merchant) learn(old.merchant, d.categoryId); const row = { type: d.type, amount: d.amount, category_id: d.categoryId || null, account_id: d.walletId, to_account_id: d.toId || null, txn_date: d.date, note: d.note || null, scope: d.family ? 'family' : 'self' }; txns = old ? txns.map(t => t.id === old.id ? { ...t, ...row } : t) : [...txns, { ...tx(0, 0, '', ''), merchant: null, source: 'manual', ...row }]; if (old) review = review.filter(r => r.transaction_id !== old.id) },
    quickAdd: async ({ id, at, draft: d }, mine, apart) => {
      await net()
      const before = apart ? undefined : bankTwin(txns, { at, draft: d }, mine)
      const t = before ? { ...before, category_id: d.categoryId, note: d.note || before.note } : tx(0, d.amount, d.categoryId, d.note, { id, type: d.type, account_id: d.walletId, merchant: null, source: 'manual', created_at: at })
      txns = [...txns.filter(x => x.id !== t.id), t]
      return { tx: t, before: before ?? null }
    },
    quickUndo: async ({ tx: t, before }) => { await net(); txns = txns.filter(x => x.id !== t.id); if (before) txns = [...txns, before] },
    removeEntry: async t => { await net(); txns = txns.filter(x => x.id !== t.id); review = review.filter(r => r.transaction_id !== t.id) },
    setBalance: async (id, actual) => { await net(); const diff = actual - purse().find(w => w.id === id)!.balance; txns = [...txns, tx(0, Math.abs(diff), '', ADJUSTMENT, { type: diff > 0 ? 'income' : 'expense', account_id: id, category_id: null, merchant: null, source: 'manual' })] },
    ate: async item => { await net(); meals = [...meals, { ...item, id: `ate${Date.now()}`, name: item.title, source: 'plan' }] },
    unate: async id => { await net(); meals = meals.filter(m => m.id !== id) },
    lastSets: async id => { await wait(80); return id === 'lat' ? [45, 45, 47.5].map((w, i) => ({ weight_kg: w, reps: 10, set_index: i, hold_seconds: null, duration_seconds: null, distance_km: null })) as any : [] },
    saveWorkout: async d => { await net(); trained = [{ date: T, title: d.title, minutes: 48, kg: 4200, km: 0 }, ...trained] },
    focusStart: async () => { await net(); return 'sample-session' },
    focusEnd: async (_, minutes) => { await net(); focus = [...focus, { date: T, minutes }] },
    focusDrop: async () => { await net() },
    unfile: async (before, rule) => { await net(); txns = txns.map(t => before.find(b => b.id === t.id) ?? t); rules = rules.filter(r => r.match !== before[0]?.merchant); if (rule) rules = [...rules, rule] },
    pastDay: async () => { await net(); return { meals: [], evening: { habits, logs: [...pastLogs], journal: yesterday, tasksDone: [], focus: [...focus], yesterday: null } } },
    closeDay: async (date, note, hs) => {
      await net()
      const l = hs.map(h => ({ habit_id: h.id, completed: h.done })), j = { reflection: note.line, energy_score: note.energy, next_day_start: note.tomorrow, shutdown_done: true }
      if (date === T) { logs = l; journal = j } else { pastLogs = l; yesterday = j }
    },
    repay: async (_, a) => { await net(); owed = Math.max(0, owed - a) },
    parse: async text => {
      await net()
      const out: any[] = []
      if (/500|lent|gave/i.test(text)) out.push({ module: 'debt', kind: 'lent', person: 'Rohan', amount: 500, walletName: 'Cash', dueDate: null })
      if (/roti|dal|lunch/i.test(text)) out.push({ module: 'meal', description: 'Two rotis and dal', mealType: 'lunch' })
      if (/print|task|tomorrow/i.test(text)) out.push({ module: 'task', title: 'Print the lab file', projectName: null, scheduledDate: day(1) })
      return out.length ? out : [{ module: 'unknown', reason: 'Not sure what this is' }]
    },
    apply: async a => { await net(); return a.map(x => ({ ok: true, module: x.module, detail: 'Saved' })) },
    readMeal: async () => { await wait(700); return { name: 'Thali', items: [['Two rotis', '80 g', 6], ['Dal', '1 bowl', 9], ['Paneer sabzi', '1 bowl', 14]].map(([name, portion, p]: any) => ({ name, portion, kcal: 200, protein_g: p, carbs_g: 30, fat_g: 6 })) } },
    saveMeal: async (name, meal_type, items) => { await net(); meals = [...meals, { id: `ph${Date.now()}`, name, meal_type, protein_g: items.reduce((s, i) => s + i.protein_g, 0), kcal: 600, source: 'photo' }] },
    readBill: async () => { await wait(700); return { shop: 'Campus canteen', total: 231, date: T, items: [{ name: 'Masala dosa', qty: 2, price: 160 }, { name: 'Lassi', qty: 1, price: 71 }] } },
    saveBill: async () => { await net() },
    saveTerm: async t => { await net(); terms = [...terms.filter(x => x.name !== t.name), t].sort((a, b) => a.starts_on.localeCompare(b.starts_on)) },
    addSlots: async d => { await net(); slots = [...slots, ...d.days.map(x => slot(x, d.start, d.end, d.course, d.title || d.course, { term: d.term, location: d.place || null }))] },
    removeSlot: async id => { await net(); slots = slots.filter(s => s.id !== id) },
    mark: async (list, status) => { await net(); marks = marks.filter(m => !list.some(l => l.date === m.date && l.course === m.course && m.start_time.startsWith(l.start))); if (status) marks = [...marks, ...list.map(l => ({ date: l.date, course: l.course, start_time: `${l.start}:00`, term: l.term, status }))] },
    setOff: async (dates, on, note) => { await net(); off = [...off.filter(o => !dates.includes(o.date)), ...(on ? dates.map(date => ({ date, note: note || null })) : [])].sort((a, b) => a.date.localeCompare(b.date)) },
    linkCalendar: async url => { await net(); if (!url.includes('basic.ics')) throw new Error('That is not the secret address'); cal = { name: 'SEM5', synced_at: new Date().toISOString(), problem: null }; fromGoogle(true); return { name: 'SEM5', changed: true, classes: slots.length, work: work.length, off: 0, ignored: [] } },
    syncCalendar: async due => { if (due) return null; await net(); cal = { ...cal, synced_at: new Date().toISOString() }; return { name: 'SEM5', changed: false, classes: slots.length, work: work.length, off: 0, ignored: [] } },
    unlinkCalendar: async () => { await net(); cal = null; fromGoogle(false) },
    saveWork: async d => { await net(); const w = job(d.id ?? `w${n++}`, d.title, d.kind, 0, { course: d.course || null, scheduled_date: d.date, scheduled_time: d.time || null, description: d.place || null, time_estimate_minutes: d.minutes || null }); work = [...work.filter(x => x.id !== w.id), w] },
    workDone: async (id, done) => { await net(); work = work.map(w => w.id === id ? { ...w, status: done ? 'done' : 'todo' } : w) },
    removeWork: async id => { await net(); work = work.filter(w => w.id !== id) },
    ask: async q => { await wait(600); return { headline: '₹1,850', detail: `Spent in Food & Dining, 1 December to 23 December`, unit: '₹', count: 3, rows: [{ date: T, title: 'Paneer and curd', value: 310 }, { date: day(-3), title: 'Campus canteen', value: 320 }, { date: day(-4), title: `Matches “${q.slice(0, 12)}”`, value: 640 }] } },
    catchUp: async () => { await net(); return { rows: last ? [] : rows, last } },
    catchUpPreview: async p => p.length ? [{ id: 'a', wallet: 'k', date: '2026-12-06', from: { type: 'income', amount: 2100 }, to: { type: 'income', amount: 2465 } }] : [],
    catchUpAdd: async p => { await net(); last = { id: 'imp', at: new Date().toISOString(), count: p.length }; return p.length },
    catchUpUndo: async () => { await net(); last = null; rows = [...rows] },
    pairCode: async () => 'ABCDEFGH2345',
    disconnect: async () => { await net() },
  }
}
