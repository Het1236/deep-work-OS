'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useUser } from '@/components/UserContext'
import { Wrap } from '@/components/home/FocusPanel'
import { timer } from '@/lib/home/compute'
import { localYmd } from '@/lib/nutrition'
import { minutesText, niceDate, weekday } from '@/lib/phone/compute'
import { byDay, focusNote, plainNote } from '@/lib/daily/compute'
import { useReward, useWork } from '@/lib/daily/hooks'
import type { DailyApi } from '@/lib/daily/api'
import { useFocusPlan } from '@/stores/focusStore'
import { useTimerStore } from '@/stores/timerStore'
import { Page, Said, Waiting } from './Shell'
import { chime, playSound, SOUNDS, type Sound } from './sound'

const LENGTHS = [[25, '25 min'], [50, '50 min'], [90, '90 min'], [0, 'No limit']] as const

export default function Focus({ api }: { api: DailyApi }) {
  const today = localYmd(), { triggerRefresh } = useUser(), reward = useReward()
  const { data, failed, busy, said, setSaid, load, run } = useWork(useCallback(() => api.focus(today), [api, today]))
  const { sessionId, isRunning, elapsed, startTimer, pauseTimer, resumeTimer, resetTimer } = useTimerStore()
  const plan = useFocusPlan(), set = plan.set
  const [wrap, setWrap] = useState(false), [sound, setSound] = useState<Sound>('none'), [slip, setSlip] = useState(''), [past, setPast] = useState(false), [all, setAll] = useState(false), [sure, setSure] = useState('')
  const rest = sessionId === 'break_session', going = !!sessionId, goal = (rest ? 10 : plan.length) * 60, over = goal > 0 && elapsed >= goal

  useEffect(() => { if (!isRunning) return; const tick = () => useTimerStore.getState().tick(); tick(); const t = setInterval(tick, 1000); return () => clearInterval(t) }, [isRunning])
  useEffect(() => { playSound(isRunning && !rest ? sound : 'none') }, [sound, isRunning, rest])
  useEffect(() => () => playSound('none'), [])
  // One chime as the chosen time is reached, not each time the page opens later.
  const before = useRef(elapsed)
  useEffect(() => { if (isRunning && goal && before.current < goal && elapsed >= goal && elapsed - before.current < 90) chime(); before.current = elapsed }, [elapsed, goal, isRunning])
  useEffect(() => { if (!going) return; const was = document.title; document.title = `${timer(elapsed)} ${rest ? 'Break' : 'Focus'}`; return () => { document.title = was } }, [elapsed, going, rest])
  // The planner opens this page with the task it is about.
  useEffect(() => { const q = new URLSearchParams(window.location.search), id = q.get('taskId') ?? '', label = q.get('label') ?? ''; if ((id || label) && !useTimerStore.getState().sessionId) set({ taskId: id, label }) }, [set])
  if (!data) return <Waiting failed={failed} what="focus" onRetry={() => void load()} />

  const task = data.tasks.find(t => t.id === plan.taskId), about = task?.title ?? plan.label.trim()
  const days = byDay(data.sessions, today), top = Math.max(...days.map(d => d.minutes), 1), week = days.slice(7).reduce((s, d) => s + d.minutes, 0), earlier = days.slice(0, 7).reduce((s, d) => s + d.minutes, 0)
  const left = goal - elapsed

  return (
    <Page>
      <header className="hm-head"><h1>Focus</h1>{!going && <button type="button" className="hm-btn quiet small" onClick={() => setPast(p => !p)}>{past ? 'Close' : 'Add one you forgot'}</button>}</header>
      {past && !going && <PastForm today={today} busy={busy} onSave={async (d, m, n) => { if (await run(() => api.addPast(d, m, n), `${minutesText(m)} of focus added`)) setPast(false) }} />}
      <section aria-label="Timer" className={`dy-timer${going ? ' on' : ''}${rest ? ' rest' : ''}`} style={{ '--p': `${going && goal ? Math.min(100, elapsed / goal * 100) : 0}%` } as React.CSSProperties}>
        <p className="dy-about">{rest ? 'Break' : going ? about || 'Focusing' : 'What will you work on?'}</p>
        {!going && <div className="dy-pick">
          <select aria-label="Choose a task" className="hm-select" value={task ? plan.taskId : ''} onChange={e => set({ taskId: e.target.value, label: '' })}><option value="">No task</option>{data.tasks.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}</select>
          {!task && <input aria-label="Or type it" placeholder="Or type it here" value={plan.label} maxLength={200} onChange={e => set({ label: e.target.value })} />}
        </div>}
        <b className="hm-num dy-clock" role="timer">{timer(going ? elapsed : plan.length * 60)}</b>
        <p className="dy-left">{!going ? plan.length ? 'You can go past this time' : 'Counts up until you finish' : !isRunning ? 'Paused' : !goal ? 'Counting up' : over ? rest ? 'Break is over' : 'Time reached. Carry on or finish' : `${minutesText(Math.max(1, Math.ceil(left / 60)))} left`}</p>
        {!going && <div className="hm-chips">{LENGTHS.map(([m, l]) => <button type="button" key={m} className="hm-btn small quiet" aria-pressed={plan.length === m} onClick={() => set({ length: m })}>{l}</button>)}</div>}
        <div className="hm-chips">
          {!going ? <><button type="button" className="hm-btn big" disabled={busy} onClick={() => void run(async () => { set({ slips: [] }); startTimer(await api.start(today), 'deepwork') }, 'Focus started')}>Start focusing</button><button type="button" className="hm-btn quiet" onClick={() => startTimer('break_session', 'break')}>Take a break</button></>
            : <><button type="button" className="hm-btn big" onClick={isRunning ? pauseTimer : resumeTimer}>{isRunning ? 'Pause' : 'Carry on'}</button><button type="button" className="hm-btn quiet" onClick={() => { pauseTimer(); if (rest) resetTimer(); else setWrap(true) }}>{rest ? 'End break' : 'Finish'}</button></>}
        </div>
        {!rest && <fieldset className="dy-sound"><legend>Sound while you focus</legend><div className="hm-chips">{SOUNDS.map(([v, l]) => <button type="button" key={v} className="hm-btn small quiet" aria-pressed={sound === v} onClick={() => setSound(v)}>{l}</button>)}</div></fieldset>}
        {going && !rest && <form className="dy-slip" onSubmit={e => { e.preventDefault(); if (slip.trim()) { set({ slips: [...plan.slips, slip.trim()] }); setSlip('') } }}><label>Something pulling you away? Note it and go back<input value={slip} maxLength={120} placeholder="Reply to Sam later" onChange={e => setSlip(e.target.value)} /></label><button type="submit" className="hm-btn quiet small" disabled={!slip.trim()}>Note it</button>{plan.slips.length > 0 && <p>{plan.slips.join(', ')}</p>}</form>}
      </section>

      <section className="hm-stack" aria-label="Last two weeks">
        <div className="hm-between"><h2>Last two weeks</h2><p className="hm-mu">{week + earlier === 0 ? 'No focus recorded' : `${minutesText(week)} in seven days, ${minutesText(earlier)} the week before`}</p></div>
        <div className="dy-chart" role="img" aria-label={days.map(d => `${niceDate(d.date)} ${d.minutes} minutes`).join(', ')}>{days.map(d => <div key={d.date} className={d.date === today ? 'on' : ''}><small>{d.minutes ? d.minutes < 60 ? d.minutes : `${Math.round(d.minutes / 6) / 10}h` : ''}</small><i style={{ height: `${Math.max(3, d.minutes / top * 100)}%` }} /><span>{weekday(d.date)[0]}</span></div>)}</div>
      </section>
      {data.sessions.length > 0 && <section className="hm-stack" aria-label="Sessions"><h2>Sessions</h2>
        <ul className="dy-list">{(all ? data.sessions : data.sessions.slice(0, 6)).map(s => <li key={s.id}><div><b>{plainNote(s.notes) || 'Focus'}</b><small>{s.session_date === today ? 'Today' : s.session_date ? `${weekday(s.session_date)}, ${niceDate(s.session_date)}` : ''}{(s.deep_work_pct ?? 100) < 100 ? `, ${s.deep_work_pct}% deep` : ''}</small></div><b className="hm-num">{minutesText(s.duration_minutes ?? 0)}</b><button type="button" className="dy-text" disabled={busy} aria-label={`Delete ${plainNote(s.notes) || 'session'}, ${minutesText(s.duration_minutes ?? 0)}`} onClick={() => { if (sure === s.id) { setSure(''); void run(() => api.discard(s.id), 'Session deleted').then(() => triggerRefresh()) } else setSure(s.id) }}>{sure === s.id ? 'Delete it?' : 'Delete'}</button></li>)}</ul>
        {data.sessions.length > 6 && <button type="button" className="dy-text left" onClick={() => setAll(a => !a)}>{all ? 'Show fewer' : `Show all ${data.sessions.length}`}</button>}
      </section>}

      {wrap && sessionId && !rest && <Wrap recorded={Math.max(1, Math.floor(elapsed / 60))} tasks={data.tasks} busy={busy} said={said?.text ?? ''} words={focusNote(about, plan.slips)}
        onBack={() => { setWrap(false); resumeTimer() }}
        onSave={async w => { if (await run(() => api.finish(sessionId, w), `${minutesText(w.minutes)} of focus saved`)) { resetTimer(); plan.clear(); setWrap(false); triggerRefresh(); void reward('session_complete', 'Focus', { duration: w.minutes, intensity: w.intensity }, Math.max(5, Math.round(w.minutes / 6))) } }}
        onDiscard={async () => { if (await run(() => api.discard(sessionId), 'Session deleted')) { resetTimer(); plan.clear(); setWrap(false) } }} />}
      <Said said={said} onUndone={() => setSaid(null)} />
    </Page>
  )
}

function PastForm({ today, busy, onSave }: { today: string; busy: boolean; onSave: (date: string, minutes: number, note: string) => void }) {
  const [date, setDate] = useState(today), [minutes, setMinutes] = useState('50'), [note, setNote] = useState('')
  const n = Math.round(Number(minutes)), fine = n >= 1 && n <= 600 && !!date && date <= today
  return <form className="dy-form" onSubmit={e => { e.preventDefault(); if (fine) onSave(date, n, note) }}>
    <div className="dy-pair"><label>Day<input type="date" value={date} max={today} required onChange={e => setDate(e.target.value)} /></label><label>Minutes<input type="number" inputMode="numeric" min="1" max="600" required value={minutes} onChange={e => setMinutes(e.target.value)} /></label></div>
    <label>What did you work on?<input value={note} maxLength={300} onChange={e => setNote(e.target.value)} /></label>
    <div className="hm-chips"><button type="submit" className="hm-btn small" disabled={busy || !fine}>Add session</button></div>
  </form>
}
