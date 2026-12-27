'use client'
import { useCallback, useMemo, useState } from 'react'
import { localYmd } from '@/lib/nutrition'
import { niceDate, weekday } from '@/lib/phone/compute'
import { habitRows, lastDays, TIMES, type HabitRow, type TimeOfDay } from '@/lib/daily/compute'
import { useReward, useWork } from '@/lib/daily/hooks'
import type { DailyApi } from '@/lib/daily/api'
import { Page, Said, Waiting } from './Shell'

export default function Habits({ api }: { api: DailyApi }) {
  const today = localYmd()
  const { data, failed, busy, said, setSaid, load, run } = useWork(useCallback(() => api.habits(today), [api, today]))
  const reward = useReward()
  const [adding, setAdding] = useState(false), [editing, setEditing] = useState<string | null>(null), [showStopped, setShowStopped] = useState(false)
  const groups = useMemo(() => data ? habitRows(data.active, data.logs, today) : [], [data, today])
  if (!data) return <Waiting failed={failed} what="habits" onRetry={() => void load()} />

  const week = lastDays(today, 7), total = data.active.length, done = groups.reduce((n, g) => n + g.rows.filter(r => r.done.has(today)).length, 0)
  async function tick(r: HabitRow, date: string) {
    const on = !r.done.has(date), when = date === today ? '' : ` on ${weekday(date)}`
    if (await run(() => api.tick(r.habit.id, date, on), `${r.habit.name} is ${on ? 'done' : 'not done'}${when}`) && on && date === today) void reward('habit_complete', 'Habit done', { habitId: r.habit.id })
  }
  const stop = (id: string, name: string) => run(() => api.editHabit(id, { is_active: false }), `Stopped ${name}. Its history is kept`, () => void run(() => api.editHabit(id, { is_active: true }), `${name} is back`))

  return (
    <Page>
      <header className="hm-head"><h1>Habits</h1><button type="button" className="hm-btn small" onClick={() => setAdding(a => !a)}>{adding ? 'Close' : 'Add a habit'}</button></header>
      {adding && <HabitForm busy={busy} label="Add habit" onSave={async (name, time) => { if (await run(() => api.addHabit(name, time), `${name} added`)) setAdding(false) }} />}
      {!total ? !adding && <p className="dy-empty">No habits yet. Start with one small thing you can do on a bad day.</p> : <>
        <div className="dy-meter" style={{ '--p': `${done / total * 100}%` } as React.CSSProperties}><b className="hm-num">{done}<small> of {total}</small></b><span>{done === total ? 'Everything is done today' : 'done today'}</span></div>
        <div className="dy-habits">
          {groups.map(g => <section key={g.time} aria-label={g.label}>
            <div className="dy-habit head"><h2>{g.label}</h2><div className="dy-days" aria-hidden="true">{week.map(d => <span key={d} className={d === today ? 'today' : ''}>{weekday(d).slice(0, 2)}</span>)}</div><span /></div>
            {g.rows.map(r => editing === r.habit.id
              ? <HabitForm key={r.habit.id} busy={busy} was={r.habit} label="Save" onCancel={() => setEditing(null)} onSave={async (name, time) => { if (await run(() => api.editHabit(r.habit.id, { name, time_of_day: time }), 'Habit saved')) setEditing(null) }} onStop={async () => { if (await stop(r.habit.id, r.habit.name)) setEditing(null) }} />
              : <div key={r.habit.id} className="dy-habit">
                <div className="dy-name"><b>{r.habit.name}</b><small>{r.run > 1 ? `${r.run} days in a row` : r.month ? `${r.month} of the last 30 days` : 'Not done in the last 30 days'}</small></div>
                <div className="dy-days">{week.map(d => <button type="button" key={d} className={d === today ? 'today' : ''} aria-pressed={r.done.has(d)} disabled={busy} aria-label={`${r.habit.name}, ${d === today ? 'today' : `${weekday(d)} ${niceDate(d)}`}`} onClick={() => void tick(r, d)}><i>{r.done.has(d) && <Tick />}</i></button>)}</div>
                <button type="button" className="dy-text" aria-label={`Edit ${r.habit.name}`} onClick={() => setEditing(r.habit.id)}>Edit</button>
              </div>)}
          </section>)}
        </div>
      </>}
      {data.stopped.length > 0 && <section className="hm-stack">
        <button type="button" className="dy-text left" aria-expanded={showStopped} onClick={() => setShowStopped(s => !s)}>{showStopped ? 'Hide' : 'Show'} {data.stopped.length} stopped {data.stopped.length === 1 ? 'habit' : 'habits'}</button>
        {showStopped && data.stopped.map(h => <div key={h.id} className="dy-row"><span>{h.name}</span><button type="button" className="hm-btn quiet small" disabled={busy} onClick={() => void run(() => api.editHabit(h.id, { is_active: true }), `${h.name} is back`)}>Start again</button></div>)}
      </section>}
      <Said said={said} onUndone={() => setSaid(null)} />
    </Page>
  )
}

const Tick = () => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>

function HabitForm({ was, busy, label, onSave, onCancel, onStop }: { was?: { name: string; time_of_day: string }; busy: boolean; label: string; onSave: (name: string, time: TimeOfDay) => void; onCancel?: () => void; onStop?: () => void }) {
  const [name, setName] = useState(was?.name ?? ''), [time, setTime] = useState<TimeOfDay>((TIMES.find(t => t[0] === was?.time_of_day)?.[0]) ?? (was ? 'anytime' : 'morning'))
  return (
    <form className="dy-form" onSubmit={e => { e.preventDefault(); if (name.trim()) onSave(name.trim(), time) }}>
      <label>What will you do?<input autoFocus value={name} maxLength={120} placeholder="Read ten pages" onChange={e => setName(e.target.value)} /></label>
      <fieldset><legend>When</legend><div className="hm-chips">{TIMES.map(([v, l]) => <button type="button" key={v} className="hm-btn small quiet" aria-pressed={time === v} onClick={() => setTime(v)}>{l}</button>)}</div></fieldset>
      <div className="hm-chips"><button type="submit" className="hm-btn small" disabled={busy || !name.trim()}>{label}</button>{onCancel && <button type="button" className="hm-btn quiet small" onClick={onCancel}>Cancel</button>}{onStop && <button type="button" className="hm-btn quiet small" disabled={busy} onClick={onStop}>Stop this habit</button>}</div>
    </form>
  )
}
