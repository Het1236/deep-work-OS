'use client'
// Classes, attendance and what is due. The rules are in lib/college/compute.ts.
import { useMemo, useState, type FormEvent } from 'react'
import { at, counts, courseOf, dueList, isSitting, KINDS, lecturesOn, markOf, missText, slotProblem, termOn, termProblem, whenDue, type Lecture, type MarkStatus, type Term } from '@/lib/college/compute'
import type { CollegeData, WorkDraft } from '@/lib/phone/api'
import { addDays, niceDate, weekday } from '@/lib/phone/compute'
import type { Task } from '@/lib/types'
import { Icon } from './icons'
import { Back, Missing, Screen, usePh } from './ui'

export const COLLEGE_GROUND = 'color-mix(in srgb,var(--sky) 16%,var(--bg))'
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const SAY: Record<MarkStatus, string> = { present: 'Went', absent: 'Missed', cancelled: 'Cancelled' }
const nowText = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
const dayText = (d: string, today: string) => d === today ? 'Today' : d === addDays(today, -1) ? 'Yesterday' : `${weekday(d)}, ${niceDate(d)}`
const offDays = (c: CollegeData) => c.off.map(o => o.date)

/** Classes that ended in the last day and wait for an answer. Today shows the first. */
export function waiting(c: CollegeData, today: string, now: string): Lecture[] {
  return [addDays(today, -1), today].flatMap(d => {
    const t = termOn(c.terms, d)
    return t && d >= t.counted_from ? lecturesOn(d, c.slots.filter(s => s.term === t.name && s.counts !== false), [t], offDays(c)).filter(l => (d < today || l.end <= now) && !markOf(l, c.marks)) : []
  })
}

export function Attend({ l, status, label }: { l: Lecture; status?: MarkStatus | null; label?: string }) {
  const { api, run } = usePh(), [busy, setBusy] = useState(false)
  return <div className="ph-chips" role="group" aria-label={label ?? `${l.title}, ${at(l.start)}`}>{(Object.keys(SAY) as MarkStatus[]).map(s => <button key={s} type="button" disabled={busy} aria-pressed={status === s}
    style={status === undefined ? undefined : status === s ? { background: 'var(--sky)', color: 'var(--on)' } : { background: 'var(--s2)' }}
    // Tapping the chosen one again takes it back.
    onClick={async () => { setBusy(true); await run(() => api.mark([l], status === s ? null : s)); setBusy(false) }}>{SAY[s]}</button>)}</div>
}

export function College() {
  const { data, api, run, go, say } = usePh(), c = data.college, today = data.today
  const [now] = useState(nowText), [all, setAll] = useState(false), [busy, setBusy] = useState(false)
  const term = c && termOn(c.terms, today)
  const sum = useMemo(() => c && term ? counts(term, c.slots, c.marks, offDays(c), today, now) : null, [c, term, today, now])
  if (!c) return <Screen ground={COLLEGE_GROUND}><Back title="College" to="rooms" /><Missing what="College" /></Screen>
  const due = dueList(c.work, today), lectures = term ? lecturesOn(today, c.slots.filter(s => s.term === term.name), [term], offDays(c)) : []
  const undated = [...new Set(c.slots.map(s => s.term).filter((t): t is string => !!t && !c.terms.some(x => x.name === t)))]
  // Teaching hours are shown without asking whether you went.
  const counted = new Set(c.slots.filter(s => s.counts !== false).map(s => `${courseOf(s)}|${s.start_time.slice(0, 5)}`))
  const next = c.terms.find(t => t.starts_on > today), older = sum?.open.filter(l => l.date !== today) ?? []
  const isOff = offDays(c).includes(today)
  const act = async (job: () => Promise<unknown>, done: string) => { if (busy) return; setBusy(true); await run(job, done); setBusy(false) }
  return (
    <Screen ground={COLLEGE_GROUND}>
      <Back title="College" to="rooms" />

      {!term && <div className="ph-block ph-sky">
        <h2 className="ph-serif" style={{ fontSize: 30 }}>{next ? `${next.name} starts ${niceDate(next.starts_on)}` : undated.length ? `When does ${undated[0]} end?` : 'Set up your semester'}</h2>
        <p style={{ margin: '10px 0 16px', fontWeight: 600 }}>{next ? 'No classes until then.' : undated.length ? `${undated[0]} has no dates, so its classes stay in your day all year. Set the dates and they stop by themselves.` : 'Add its dates and classes. Then Life OS can count your attendance.'}</p>
        <div style={{ display: 'grid', gap: 10 }}>
          {next ? <button type="button" className="ph-btn ink" onClick={() => go('timetable', next.name)}>Check the timetable</button> : undated.length > 0 && <button type="button" className="ph-btn ink" onClick={() => go('timetable', undated[0])}>Set the dates of {undated[0]}</button>}
          {!next && !c.cal && <button type="button" className="ph-btn quiet" onClick={() => go('timetable', 'new')}>Connect Google Calendar</button>}
          {!next && <button type="button" className={`ph-btn ${undated.length ? 'quiet' : 'ink'}`} onClick={() => go('timetable', 'new')}>Start a new semester</button>}
        </div>
      </div>}

      <div className="ph-between" style={{ alignItems: 'center' }}><h2 style={{ fontSize: 20 }}>Coming up</h2><button type="button" className="ph-btn ph-sky small" onClick={() => go('due', 'new')}><Icon n="plus" s={18} w={2.4} />Add</button></div>
      {due.length ? <div className="ph-card" style={{ padding: '6px 20px' }}><div className="ph-list">{due.map(t => (
        <div key={t.id} className="ph-row">
          <input type="checkbox" checked={false} aria-label={`${t.title} is done`} onChange={async () => { if (await run(() => api.workDone(t.id, true))) say(`${t.title} is done`, { label: 'Undo', run: () => { void run(() => api.workDone(t.id, false)) } }) }} />
          <button type="button" className="ph-grow1" style={{ background: 'none', padding: 0, textAlign: 'left' }} onClick={() => go('due', t.id)}><b style={{ display: 'block' }}>{t.title}</b><span className="ph-mu" style={{ fontSize: 14 }}>{whenDue(t, today)}{t.description ? `. ${t.description}` : ''}</span></button>
        </div>))}</div></div>
        : <p className="ph-note">Nothing is due. Add an exam or assignment once, and it shows in your plan, your morning summary and an alert before the day.</p>}

      {term && sum && <>
        <h2 style={{ fontSize: 20 }}>Today</h2>
        {lectures.length ? <div className="ph-card" style={{ display: 'grid', gap: 18 }}>
          {lectures.map(l => <div key={l.course + l.start} style={{ display: 'grid', gap: 10 }}><span><b style={{ display: 'block' }}>{l.title}</b><span className="ph-mu" style={{ fontSize: 14 }}>{at(l.start)} to {at(l.end)}{l.place ? `, ${l.place}` : ''}</span></span>{counted.has(`${l.course}|${l.start}`) && <Attend l={l} status={markOf(l, c.marks)} />}</div>)}
          <button type="button" className="ph-btn quiet small" disabled={busy} onClick={() => act(() => api.setOff([today], true, ''), 'No college today')}>No college today</button>
        </div> : <div className="ph-note ph-between" style={{ alignItems: 'center' }}><span>{isOff ? 'No college today.' : 'No classes today.'}</span>{isOff && c.off.find(o => o.date === today)?.source !== 'google' && <button type="button" className="ph-btn quiet small" style={{ background: 'var(--s1)' }} disabled={busy} onClick={() => act(() => api.setOff([today], false, ''), 'Classes are back')}>There is college</button>}</div>}

        {older.length > 0 && <div className="ph-card" style={{ display: 'grid', gap: 18 }}>
          <b>{older.length} earlier {older.length === 1 ? 'class is' : 'classes are'} not marked</b>
          {older.slice(0, all ? 60 : 3).map(l => <div key={l.date + l.course + l.start} style={{ display: 'grid', gap: 10 }}><span><b style={{ display: 'block' }}>{l.title}</b><span className="ph-mu" style={{ fontSize: 14 }}>{dayText(l.date, today)}, {at(l.start)}</span></span><Attend l={l} status={null} label={`${l.title}, ${dayText(l.date, today)}`} /></div>)}
          {older.length > 3 && !all && <button type="button" className="ph-btn quiet small" onClick={() => setAll(true)}>Show the rest</button>}
          {older.length > 1 && <button type="button" className="ph-btn quiet small" disabled={busy} onClick={async () => { if (busy) return; setBusy(true); const list = older; if (await run(() => api.mark(list, 'present'))) say(`${list.length} classes marked as went`, { label: 'Undo', run: () => { void run(() => api.mark(list, null)) } }); setBusy(false) }}>I went to all {older.length}</button>}
        </div>}

        <h2 style={{ fontSize: 20 }}>Attendance</h2>
        {term.min_pct == null && <button type="button" className="ph-note" style={{ textAlign: 'left' }} onClick={() => go('timetable', term.name)}>Set your college’s attendance limit to see how many classes you can miss.</button>}
        {sum.courses.length ? <div className="ph-card" style={{ padding: '6px 20px' }}><div className="ph-list">{sum.courses.map(r => <div key={r.course} style={{ display: 'grid', gap: 8, alignContent: 'center' }}>
          <div className="ph-between" style={{ alignItems: 'baseline' }}><b className="ph-grow1">{r.title}</b><b className="ph-num" style={{ fontSize: 22 }}>{r.pct == null ? '' : `${r.pct}%`}</b></div>
          {missText(r) && <span style={r.canMiss! <= 0 && r.left ? { color: 'var(--coral)', fontWeight: 700 } : { fontWeight: 600 }}>{missText(r)}</span>}
          <span className="ph-mu" style={{ fontSize: 14 }}>Went to {r.went} of {r.went + r.missed}{r.unmarked ? `, ${r.unmarked} not marked` : ''}. {r.left} left</span>
        </div>)}</div></div> : <p className="ph-note">No classes in {term.name} yet. Add them in the timetable.</p>}
        <p className="ph-mu" style={{ fontSize: 14 }}>{term.counted_from > term.starts_on ? `Counted from ${niceDate(term.counted_from)}. ` : ''}Each class counts as one, however long it is.{sum.open.length && term.min_pct != null ? ' Classes you have not marked are taken as attended until you do.' : ''} Your college’s own record decides.</p>
        <button type="button" className="ph-btn quiet" onClick={() => go('timetable', term.name)}><Icon n="cal" s={20} />Timetable, holidays and dates</button>
      </>}
    </Screen>
  )
}

export function Due() {
  const { data, id } = usePh(), c = data.college
  if (!c) return <Screen ground={COLLEGE_GROUND}><Back title="College work" to="college" /><Missing what="College" /></Screen>
  const old = id && id !== 'new' ? c.work.find(t => t.id === id) : undefined
  if (id && id !== 'new' && !old) return <Screen ground={COLLEGE_GROUND}><Back title="College work" to="college" /><p className="ph-note">This one is finished or was removed.</p></Screen>
  if (old?.gcal_id && c.cal) return <Screen ground={COLLEGE_GROUND}><Back title="College work" to="college" />
    <div className="ph-card" style={{ display: 'grid', gap: 6 }}><b style={{ fontSize: 20 }}>{old.title}</b><span>{whenDue(old, data.today)}</span>{old.description && <span className="ph-mu">{old.description}</span>}</div>
    <p className="ph-note">This comes from your Google Calendar. Change it there and it changes here.</p></Screen>
  return <DueForm old={old} c={c} />
}

function DueForm({ old, c }: { old?: Task; c: CollegeData }) {
  const { data, api, run, leave, say } = usePh(), today = data.today
  const term = termOn(c.terms, today) ?? c.terms.find(t => t.starts_on > today)
  const list = c.slots.filter(s => !term || s.term === term.name), courses = [...new Map(list.map(s => [courseOf(s), s.title])).entries()]
  if (old?.course && !courses.some(([k]) => k === old.course)) courses.push([old.course, old.course])
  const [d, setD] = useState<WorkDraft>({ id: old?.id ?? null, title: old?.title ?? '', kind: old?.college_kind ?? 'exam', course: old?.course ?? '', date: old?.scheduled_date ?? '', time: old?.scheduled_time?.slice(0, 5) ?? '', minutes: old?.time_estimate_minutes ?? 120, place: old?.description ?? '' })
  const [busy, setBusy] = useState(false), [sure, setSure] = useState(false)
  const kind = KINDS.find(k => k.key === d.kind)!, sits = isSitting(d.kind), name = courses.find(([k]) => k === d.course)?.[1]
  const auto = name ? `${name} ${kind.label.toLowerCase()}` : '', title = d.title.trim() || auto
  const wrong = !title ? 'Choose a course or write a name' : !d.date ? 'Choose the day' : null
  const set = (p: Partial<WorkDraft>) => setD({ ...d, ...p })
  async function save(e: FormEvent) {
    e.preventDefault()
    if (wrong || busy) return
    setBusy(true)
    if (await run(() => api.saveWork({ ...d, title, minutes: sits ? d.minutes : 0 }), `${title} is saved`)) leave('college')
    setBusy(false)
  }
  return (
    <Screen ground={COLLEGE_GROUND}>
      <Back title={old ? 'Change' : 'Add college work'} to="college" />
      <form onSubmit={save} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 16 }}>
        <div className="ph-pick" role="group" aria-label="What is it?">{KINDS.map(k => <button key={k.key} type="button" aria-pressed={d.kind === k.key} style={d.kind === k.key ? { background: 'var(--sky)', color: 'var(--on)' } : undefined} onClick={() => set({ kind: k.key, minutes: k.minutes || d.minutes })}>{k.label}</button>)}</div>
        {courses.length > 0 && <label><span className="ph-label">Course</span><select className="ph-field" value={d.course} onChange={e => set({ course: e.target.value })}><option value="">Not for one course</option>{courses.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>}
        <label><span className="ph-label">Name</span><input className="ph-field" value={d.title} maxLength={120} placeholder={auto || 'For example, Lab report 3'} onChange={e => set({ title: e.target.value })} /></label>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.2fr) minmax(0,1fr)', gap: 10 }}>
          <label><span className="ph-label">Day</span><input type="date" className="ph-field" value={d.date} onChange={e => set({ date: e.target.value })} /></label>
          <label><span className="ph-label">Time, if known</span><input type="time" className="ph-field" value={d.time} onChange={e => set({ time: e.target.value })} /></label>
        </div>
        {d.date && d.date < today && <p className="ph-note">This day has already passed.</p>}
        {sits && <label><span className="ph-label">How long</span><select className="ph-field" value={d.minutes} onChange={e => set({ minutes: Number(e.target.value) })}>{[...new Set([30, 60, 90, 120, 180, d.minutes])].sort((a, b) => a - b).map(m => <option key={m} value={m}>{m < 60 ? `${m} minutes` : `${m / 60} ${m === 60 ? 'hour' : 'hours'}`}</option>)}</select></label>}
        <label><span className="ph-label">{sits ? 'Place' : 'Note'}</span><input className="ph-field" value={d.place} maxLength={200} placeholder={sits ? 'Room or building' : 'Where to hand it in'} onChange={e => set({ place: e.target.value })} /></label>
        <button className="ph-btn big ph-sky" disabled={!!wrong || busy}>{wrong ?? (busy ? 'Saving…' : 'Save')}</button>
      </form>
      {old && <button type="button" className="ph-btn quiet" disabled={busy} onClick={async () => { if (!sure) { setSure(true); return } setBusy(true); if (await run(() => api.removeWork(old.id))) { say('Removed'); leave('college') } setBusy(false) }}>{sure ? 'Tap again to remove it' : 'Remove'}</button>}
    </Screen>
  )
}

export function Timetable() {
  const { data, id, go } = usePh(), c = data.college, today = data.today
  if (!c) return <Screen ground={COLLEGE_GROUND}><Back title="Timetable" to="college" /><Missing what="College" /></Screen>
  const names = [...new Set([...c.terms.map(t => t.name), ...c.slots.map(s => s.term ?? '').filter(Boolean)])]
  const name = id === 'new' ? null : id ?? termOn(c.terms, today)?.name ?? names.at(-1) ?? null, term = c.terms.find(t => t.name === name)
  return (
    <Screen ground={COLLEGE_GROUND}>
      <Back title={name ?? 'New semester'} to="college" />
      {(names.length > 1 || (name && names.length > 0)) && <div className="ph-pick" role="group" aria-label="Semester">{names.map(n => <button key={n} type="button" aria-pressed={n === name} style={n === name ? { background: 'var(--sky)', color: 'var(--on)' } : undefined} onClick={() => { if (n !== name) go('timetable', n) }}>{n}</button>)}{name && <button type="button" className="more" onClick={() => go('timetable', 'new')}>New semester</button>}</div>}
      {(!c.cal || name === c.cal.name || !name) && <Google c={c} />}
      <TermForm key={`${name}${term?.ends_on}`} name={name} term={term} c={c} />
      {name && term && <><Slots name={name} c={c} /><OffDays c={c} term={term} /></>}
    </Screen>
  )
}

const ago = (iso: string) => { const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000)); return m < 2 ? 'just now' : m < 60 ? `${m} minutes ago` : m < 120 ? 'an hour ago' : m < 1440 ? `${Math.floor(m / 60)} hours ago` : `on ${niceDate(new Date(iso).toLocaleDateString('en-CA'))}` }
function Google({ c }: { c: CollegeData }) {
  const { api, run, go, say } = usePh(), cal = c.cal
  const [open, setOpen] = useState(false), [url, setUrl] = useState(''), [busy, setBusy] = useState(false), [sure, setSure] = useState(false)
  const act = async (job: () => Promise<unknown>, done?: string) => { if (busy) return false; setBusy(true); const ok = await run(job, done); setBusy(false); return ok }
  if (cal) return <div className="ph-card" style={{ display: 'grid', gap: 12 }}>
    <span><b style={{ display: 'block' }}>From Google Calendar, {cal.name}</b><span className="ph-mu" style={{ fontSize: 14 }}>{cal.synced_at ? `Updated ${ago(cal.synced_at)}. ` : ''}Change classes in Google and they change here.</span></span>
    {cal.problem && <p className="ph-note" role="status">{cal.problem}</p>}
    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
      <button type="button" className="ph-btn ph-sky small" disabled={busy} onClick={async () => { let r: Awaited<ReturnType<typeof api.syncCalendar>> = null; if (await act(async () => { r = await api.syncCalendar(false) })) say((r as { changed: boolean } | null)?.changed ? 'Updated from Google' : 'Nothing new in Google') }}>{busy ? 'Working…' : 'Update now'}</button>
      <button type="button" className="ph-btn quiet small" disabled={busy} onClick={() => { if (!sure) { setSure(true); return } setSure(false); void act(() => api.unlinkCalendar(), 'Disconnected. Your classes stay') }}>{sure ? 'Tap again to disconnect' : 'Disconnect'}</button>
    </div>
  </div>
  if (!open) return <button type="button" className="ph-card ph-between" style={{ alignItems: 'center', textAlign: 'left' }} onClick={() => setOpen(true)}><span className="ph-grow1"><b style={{ display: 'block' }}>Connect Google Calendar</b><span className="ph-mu" style={{ fontSize: 14 }}>Classes, changes and exams come by themselves</span></span><Icon n="cal" s={22} /></button>
  return <form className="ph-card" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 14 }} onSubmit={async e => {
    e.preventDefault(); let r: { name: string; classes: number; work: number } | null = null
    if (url.trim() && await act(async () => { r = await api.linkCalendar(url) })) { const x = r as unknown as { name: string; classes: number; work: number }; setUrl(''); setOpen(false); go('timetable', x.name); say(`${x.name} is connected: ${x.classes} weekly classes, ${x.work} exams and deadlines`) }
  }}>
    <b>Connect Google Calendar</b>
    <ol style={{ listStyle: 'decimal', margin: 0, paddingLeft: 20, display: 'grid', gap: 6, fontSize: 15 }}><li>Open calendar.google.com on a computer.</li><li>Next to your semester’s calendar, tap the three dots, then Settings and sharing.</li><li>Under Integrate calendar, copy “Secret address in iCal format”.</li><li>Paste it here.</li></ol>
    <label><span className="ph-label">Secret address</span><input className="ph-field" type="password" autoComplete="off" spellCheck={false} value={url} placeholder="https://calendar.google.com/calendar/ical/…" onChange={e => setUrl(e.target.value)} /></label>
    <span className="ph-mu" style={{ fontSize: 14 }}>Anyone with this address can read that calendar, so do not send it to anyone. Life OS can only read it, never change it.</span>
    <button className="ph-btn ph-sky" disabled={busy || !url.trim()}>{busy ? 'Reading your calendar…' : 'Connect'}</button>
  </form>
}

function TermForm({ name, term, c }: { name: string | null; term?: Term; c: CollegeData }) {
  const { data, api, run, go } = usePh(), today = data.today
  const [t, setT] = useState({ name: name ?? '', starts_on: term?.starts_on ?? '', ends_on: term?.ends_on ?? '', counted_from: term?.counted_from ?? '', limit: term ? String(term.min_pct ?? '') : '' })
  const [open, setOpen] = useState(!term), [busy, setBusy] = useState(false)
  const past = !!t.starts_on && t.starts_on < today
  // Starting part-way: count from today unless you choose to fill in the earlier classes.
  const from = !past ? t.starts_on : t.counted_from >= t.starts_on ? t.counted_from : t.ends_on && t.ends_on < today ? t.starts_on : today
  const made: Term = { name: t.name.trim(), starts_on: t.starts_on, ends_on: t.ends_on, counted_from: from, min_pct: t.limit.trim() ? Math.round(Number(t.limit)) : null }
  const wrong = (!name && c.terms.some(x => x.name.toLowerCase() === made.name.toLowerCase()) ? 'You already have that name' : null) ?? (Number.isNaN(made.min_pct) ? 'The limit is a number from 1 to 100' : null) ?? termProblem(made, c.terms)
  if (!open && term) return <div className="ph-card ph-between" style={{ alignItems: 'center' }}><span className="ph-grow1"><b style={{ display: 'block' }}>{niceDate(term.starts_on)} to {niceDate(term.ends_on)}</b><span className="ph-mu" style={{ fontSize: 14 }}>{term.min_pct == null ? 'No attendance limit' : `Attend at least ${term.min_pct}%`}</span></span><button type="button" className="ph-btn quiet small" onClick={() => setOpen(true)}>Change</button></div>
  return (
    <form className="ph-card" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 14 }} onSubmit={async e => {
      e.preventDefault(); if (wrong || busy) return
      setBusy(true); if (await run(() => api.saveTerm(made), `${made.name} is saved`)) { if (name) setOpen(false); else go('timetable', made.name) } setBusy(false)
    }}>
      {!name && <label><span className="ph-label">Name</span><input className="ph-field" value={t.name} maxLength={40} placeholder="For example, SEM6" onChange={e => setT({ ...t, name: e.target.value })} /></label>}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 10 }}>
        <label><span className="ph-label">First day</span><input type="date" className="ph-field" value={t.starts_on} onChange={e => setT({ ...t, starts_on: e.target.value })} /></label>
        <label><span className="ph-label">Last day</span><input type="date" className="ph-field" value={t.ends_on} onChange={e => setT({ ...t, ends_on: e.target.value })} /></label>
      </div>
      <label><span className="ph-label">Lowest attendance your college allows, in %</span><input className="ph-field" inputMode="numeric" value={t.limit} maxLength={3} placeholder="Leave empty if there is none" onChange={e => setT({ ...t, limit: e.target.value })} /></label>
      {past && t.ends_on >= today && <label><span className="ph-label">Count attendance from</span><input type="date" className="ph-field" value={from} min={t.starts_on} max={t.ends_on} onChange={e => setT({ ...t, counted_from: e.target.value })} /><span className="ph-mu" style={{ fontSize: 14 }}>Pick an earlier day only if you will mark those classes too.</span></label>}
      <button className="ph-btn ph-sky" disabled={!!wrong || busy}>{wrong ?? (busy ? 'Saving…' : 'Save')}</button>
    </form>
  )
}

function Slots({ name, c }: { name: string; c: CollegeData }) {
  const { data, api, run } = usePh(), mine = c.slots.filter(s => s.term === name)
  const empty = { course: '', title: '', days: [] as number[], start: '', end: '', place: '' }
  const [d, setD] = useState(empty), [open, setOpen] = useState(!mine.length), [sure, setSure] = useState(''), [busy, setBusy] = useState(false)
  const wrong = slotProblem(d), known = [...new Map(mine.filter(s => s.course_code).map(s => [s.course_code!, s.title])).entries()]
  return <>
    <div className="ph-between" style={{ alignItems: 'center' }}><h2 style={{ fontSize: 20 }}>Classes</h2>{!open && <button type="button" className="ph-btn ph-sky small" onClick={() => setOpen(true)}><Icon n="plus" s={18} w={2.4} />Add</button>}</div>
    {open && <form className="ph-card" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 14 }} onSubmit={async e => {
      e.preventDefault(); if (wrong || busy) return
      setBusy(true)
      // The course stays filled in, because the same one often has another class.
      if (await run(() => api.addSlots({ ...d, term: name }), `Added on ${d.days.map(x => DAYS[x]).join(', ')}`)) setD({ ...d, days: [], start: '', end: '' })
      setBusy(false)
    }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1.8fr)', gap: 10 }}>
        <label><span className="ph-label">Code</span><input className="ph-field" list="ph-codes" autoCapitalize="characters" value={d.course} maxLength={20} placeholder="CSE404" onChange={e => { const v = e.target.value.toUpperCase(); setD({ ...d, course: v, title: known.find(([k]) => k === v)?.[1] ?? d.title }) }} /></label>
        <label><span className="ph-label">Course name</span><input className="ph-field" value={d.title} maxLength={80} onChange={e => setD({ ...d, title: e.target.value })} /></label>
      </div>
      <datalist id="ph-codes">{known.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</datalist>
      <div className="ph-pick" role="group" aria-label="Days">{DAYS.map((n, i) => { const on = d.days.includes(i); return <button key={n} type="button" aria-label={n} aria-pressed={on} style={on ? { background: 'var(--sky)', color: 'var(--on)' } : undefined} onClick={() => setD({ ...d, days: on ? d.days.filter(x => x !== i) : [...d.days, i].sort() })}>{n.slice(0, 3)}</button> })}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 10 }}>
        <label><span className="ph-label">From</span><input type="time" className="ph-field" value={d.start} onChange={e => setD({ ...d, start: e.target.value })} /></label>
        <label><span className="ph-label">To</span><input type="time" className="ph-field" value={d.end} onChange={e => setD({ ...d, end: e.target.value })} /></label>
      </div>
      <label><span className="ph-label">Room, if you like</span><input className="ph-field" value={d.place} maxLength={80} onChange={e => setD({ ...d, place: e.target.value })} /></label>
      <button className="ph-btn ph-sky" disabled={!!wrong || busy}>{wrong ?? (busy ? 'Adding…' : 'Add class')}</button>
      {mine.length > 0 && <button type="button" className="ph-btn quiet small" onClick={() => { setOpen(false); setD(empty) }}>Finished adding</button>}
    </form>}
    {DAYS.map((n, i) => ({ n, list: mine.filter(s => s.day_of_week === i && !(s.until_date && s.until_date < data.today)).sort((a, b) => a.start_time.localeCompare(b.start_time)) })).filter(x => x.list.length).map(({ n, list }) => <div key={n} className="ph-card" style={{ padding: '14px 20px 6px' }}><b>{n}</b><div className="ph-list">{list.map(s => (
      <div key={s.id} className="ph-between" style={{ alignItems: 'center' }}><span className="ph-grow1"><span style={{ display: 'block', fontWeight: 600 }}>{s.title}</span><span className="ph-mu" style={{ fontSize: 14 }}>{at(s.start_time)} to {at(s.end_time)}{s.location ? `, ${s.location}` : ''}{s.from_date && s.from_date === s.until_date ? `. Only ${niceDate(s.from_date)}` : ''}</span></span>
        {s.source !== 'google' && <button type="button" className="ph-btn quiet small" disabled={busy} aria-label={sure === s.id ? `Tap again to remove ${s.title}, ${n}` : `Remove ${s.title}, ${n}`} onClick={async () => { if (sure !== s.id) { setSure(s.id); return } setBusy(true); await run(() => api.removeSlot(s.id), 'Class removed. What you marked stays'); setSure(''); setBusy(false) }}>{sure === s.id ? 'Sure?' : 'Remove'}</button>}</div>))}</div></div>)}
  </>
}

function OffDays({ c, term }: { c: CollegeData; term: Term }) {
  const { data, api, run } = usePh()
  const [from, setFrom] = useState(''), [to, setTo] = useState(''), [note, setNote] = useState(''), [busy, setBusy] = useState(false)
  const last = to || from, days: string[] = []
  if (from && last >= from) for (let d = from; d <= last && days.length <= 60; d = addDays(d, 1)) days.push(d)
  const wrong = !from ? 'Choose a day' : last < from ? 'It has to end after it starts' : days.length > 60 ? 'Choose up to 60 days' : null
  const list = c.off.filter(o => o.date >= data.today && o.date <= term.ends_on)
  return <>
    <h2 style={{ fontSize: 20 }}>Days without college</h2>
    <form className="ph-card" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 14 }} onSubmit={async e => {
      e.preventDefault(); if (wrong || busy) return
      setBusy(true); if (await run(() => api.setOff(days, true, note), days.length === 1 ? 'Day off added' : `${days.length} days off added`)) { setFrom(''); setTo(''); setNote('') } setBusy(false)
    }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 10 }}>
        <label><span className="ph-label">From</span><input type="date" className="ph-field" value={from} onChange={e => setFrom(e.target.value)} /></label>
        <label><span className="ph-label">To, if longer</span><input type="date" className="ph-field" value={to} min={from} onChange={e => setTo(e.target.value)} /></label>
      </div>
      <label><span className="ph-label">Why, if you like</span><input className="ph-field" value={note} maxLength={60} placeholder="Festival, exam break" onChange={e => setNote(e.target.value)} /></label>
      <button className="ph-btn ph-sky" disabled={!!wrong || busy}>{wrong ?? (busy ? 'Adding…' : days.length > 1 ? `Add ${days.length} days` : 'Add day')}</button>
    </form>
    {list.length > 0 && <div className="ph-card" style={{ padding: '6px 20px' }}><div className="ph-list">{list.map(o => <div key={o.date} className="ph-between" style={{ alignItems: 'center' }}><span className="ph-grow1">{weekday(o.date)}, {niceDate(o.date)}{o.note && <span className="ph-mu" style={{ display: 'block', fontSize: 14 }}>{o.note}</span>}</span>{o.source !== 'google' && <button type="button" className="ph-btn quiet small" aria-label={`Remove ${niceDate(o.date)}`} disabled={busy} onClick={async () => { setBusy(true); await run(() => api.setOff([o.date], false, ''), 'Classes are back that day'); setBusy(false) }}>Remove</button>}</div>)}</div></div>}
  </>
}
