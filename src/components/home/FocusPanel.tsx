'use client'
import { useEffect, useRef, useState } from 'react'
import { useTimerStore } from '@/stores/timerStore'
import { minutesText } from '@/lib/phone/compute'
import { focusWeek, timer } from '@/lib/home/compute'
import type { WrapUp } from '@/lib/home/api'
import type { DayMinutes } from '@/lib/phone/compute'
import type { Task } from '@/lib/types'

const LEVELS = [['Deep', 10], ['Steady', 7], ['Light', 3]] as const

export default function FocusPanel({ focus, tasks, today, busy, said, onStart, onFinish, onDiscard }: {
  focus: DayMinutes[] | null; tasks: Task[]; today: string; busy: boolean; said: string
  onStart: () => void; onFinish: (id: string, w: WrapUp) => Promise<boolean>; onDiscard: (id: string) => Promise<boolean>
}) {
  const { sessionId, isRunning, elapsed, pauseTimer, resumeTimer, resetTimer } = useTimerStore()
  const [wrap, setWrap] = useState(false)
  const rest = sessionId === 'break_session', going = !!sessionId
  useEffect(() => {
    if (!isRunning) return
    const tick = () => useTimerStore.getState().tick()
    tick(); const t = setInterval(tick, 1000)
    return () => clearInterval(t)
  }, [isRunning])

  const w = focus && focusWeek(focus, today), top = w ? Math.max(...w.bars.map(b => b.minutes), 1) : 1
  const gap = w ? w.week - w.before : 0
  function end() { pauseTimer(); if (rest) resetTimer(); else setWrap(true) }

  return (
    <section aria-label="Focus" className="hm-panel focus">
      <h2>{rest ? 'Break' : going ? isRunning ? 'Focusing' : 'Paused' : 'Focus'}</h2>
      <b className="hm-num hm-huge" role="timer">{timer(going ? elapsed : 0)}</b>
      <div className="hm-chips">
        {!going ? <button type="button" className="hm-btn" disabled={busy} onClick={onStart}>Start focusing</button>
          : <><button type="button" className="hm-btn" onClick={isRunning ? pauseTimer : resumeTimer}>{isRunning ? 'Pause' : 'Carry on'}</button><button type="button" className="hm-btn quiet" onClick={end}>Finish</button></>}
      </div>
      {!w ? <p>Your focus history did not load.</p> : w.week + w.before === 0 ? <p>No focus in the last two weeks. One session starts the chart here.</p> : <>
        <div className="hm-bars short" role="img" aria-label={`Focus minutes: ${w.bars.map(b => `${b.label} ${b.minutes}`).join(', ')}`}>{w.bars.map(b => <div key={b.date} className={b.date === today ? 'on' : ''}><i style={{ height: `${Math.max(5, b.minutes / top * 100)}%` }} /><span>{b.letter}</span></div>)}</div>
        <p><b>{minutesText(w.week)}</b> in seven days{w.before === 0 ? '.' : gap === 0 ? ', the same as the week before.' : `, ${minutesText(Math.abs(gap))} ${gap > 0 ? 'more' : 'less'} than the week before.`}</p>
      </>}
      {wrap && sessionId && <Wrap recorded={Math.max(1, Math.floor(elapsed / 60))} tasks={tasks} busy={busy} said={said}
        onBack={() => { setWrap(false); resumeTimer() }}
        onSave={async x => { if (await onFinish(sessionId, x)) { resetTimer(); setWrap(false) } }}
        onDiscard={async () => { if (await onDiscard(sessionId)) { resetTimer(); setWrap(false) } }} />}
    </section>
  )
}

export function Wrap({ recorded, tasks, busy, said, words = '', done = [], onBack, onSave, onDiscard }: { words?: string; done?: string[]; recorded: number; tasks: Task[]; busy: boolean; said: string; onBack: () => void; onSave: (w: WrapUp) => void; onDiscard: () => void }) {
  const box = useRef<HTMLDialogElement>(null)
  const [minutes, setMinutes] = useState(String(recorded)), [intensity, setIntensity] = useState(10), [deepPct, setDeep] = useState(100)
  const [notes, setNotes] = useState(words), [ids, setIds] = useState<string[]>(done), [sure, setSure] = useState(false)
  useEffect(() => { box.current?.showModal() }, [])
  const n = Math.round(Number(minutes)), fine = n >= 1 && n <= 600
  return (
    <dialog ref={box} className="hm-dialog" aria-labelledby="hm-wrap" onCancel={e => { e.preventDefault(); if (!busy) onBack() }}>
      <form onSubmit={e => { e.preventDefault(); if (fine) onSave({ minutes: n, intensity, deepPct, notes: notes.trim(), taskIds: ids }) }}>
        <h2 id="hm-wrap">Finish this session</h2>
        <label>Minutes<input type="number" inputMode="numeric" min="1" max="600" required value={minutes} onChange={e => setMinutes(e.target.value)} /></label>
        <fieldset><legend>How focused were you?</legend><div className="hm-chips">{LEVELS.map(([name, v]) => <button type="button" key={name} className="hm-btn small quiet" aria-pressed={intensity === v} onClick={() => setIntensity(v)}>{name}</button>)}</div></fieldset>
        <label>Deep work, {deepPct}% of the time<input type="range" min="0" max="100" step="5" value={deepPct} onChange={e => setDeep(Number(e.target.value))} /></label>
        <label>What did you work on?<textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)} /></label>
        {tasks.length > 0 && <fieldset><legend>Tasks you finished</legend><div className="hm-tasks">{tasks.map(t => <label key={t.id} className="hm-check"><input type="checkbox" checked={ids.includes(t.id)} onChange={e => setIds(e.target.checked ? [...ids, t.id] : ids.filter(x => x !== t.id))} /><span>{t.title}</span></label>)}</div></fieldset>}
        {/* The page's own message sits behind this window, so it is repeated here. */}
        {said && <p role="alert"><b>{said}</b></p>}
        <button type="submit" className="hm-btn" disabled={busy || !fine}>{busy ? 'Saving' : fine ? 'Save session' : 'Enter 1 to 600 minutes'}</button>
        <div className="hm-chips"><button type="button" className="hm-btn quiet small" disabled={busy} onClick={onBack}>Keep going</button><button type="button" className="hm-btn quiet small" disabled={busy} onClick={() => sure ? onDiscard() : setSure(true)}>{sure ? 'Click again to delete it' : 'Delete session'}</button></div>
      </form>
    </dialog>
  )
}
