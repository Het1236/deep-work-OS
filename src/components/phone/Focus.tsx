'use client'
import { useEffect, useState } from 'react'
import { useTimerStore } from '@/stores/timerStore'
import { eventAt, dialEvents, minutesText } from '@/lib/phone/compute'
import { isNative, send } from '@/lib/phone/native'
import { Back, Screen, usePh } from './ui'

const LEN_KEY = 'lifeos.phone.focus.length'
const RING = 1031

export default function Focus() {
  const { data, api, run, native } = usePh()
  // The website timer uses this same store, so a session started in either place on this device is one session.
  const { sessionId, elapsed, isRunning, startTimer, pauseTimer, resumeTimer, resetTimer, tick } = useTimerStore()
  const [len, setLen] = useState(() => Number(localStorage.getItem(LEN_KEY)) || 50)
  const [wrap, setWrap] = useState(false)
  const [busy, setBusy] = useState(false)
  const [label, setLabel] = useState(() => { const d = new Date(); const e = eventAt(dialEvents(data.plan), d.getHours() + d.getMinutes() / 60).now; return e?.tone === 'iris' && e.title !== 'Sleep' ? e.title : '' })

  useEffect(() => { if (!isRunning) return; tick(); const t = setInterval(tick, 1000); return () => clearInterval(t) }, [isRunning, tick])
  const active = !!sessionId && sessionId !== 'break_session'
  const seconds = active ? elapsed : 0, left = Math.max(0, len * 60 - seconds), over = active && left === 0
  const minutes = Math.min(len, Math.floor(seconds / 60))
  const today = (data.evening?.focus ?? []).filter(f => f.date === data.today).reduce((s, f) => s + f.minutes, 0)
  useEffect(() => { if (over && isRunning) { pauseTimer(); navigator.vibrate?.([200, 100, 200]); send('focus', { on: false }) } }, [over, isRunning, pauseTimer])

  const pick = (m: number) => { setLen(m); localStorage.setItem(LEN_KEY, String(m)) }
  async function start() {
    setBusy(true)
    await run(async () => { const id = await api.focusStart(); resetTimer(); startTimer(id); send('focus', { on: true, minutes: len }) })
    setBusy(false)
  }
  const hold = () => { if (isRunning) { pauseTimer(); send('focus', { on: false }) } else { resumeTimer(); send('focus', { on: true, minutes: Math.ceil(left / 60) }) } }
  async function end(intensity: number | null) {
    setBusy(true)
    const id = sessionId!
    if (await run(() => intensity === null ? api.focusDrop(id) : api.focusEnd(id, minutes, intensity, label.trim()), intensity === null ? 'Session thrown away' : `${minutesText(minutes)} of focus saved`)) { resetTimer(); setWrap(false); send('focus', { on: false }) }
    setBusy(false)
  }

  return (
    <Screen ground="var(--gi)" style={{ gap: 20 }}>
      <Back title="Focus" to="rooms" />
      <div className="ph-orb">
        <div className="ph-blob ph-breathe" /><div className="ph-blob b ph-breathe" /><div className="ph-core" />
        <svg aria-hidden="true" viewBox="0 0 350 350"><circle cx="175" cy="175" r="164" fill="none" stroke="var(--s2)" strokeWidth="10" /><circle cx="175" cy="175" r="164" fill="none" stroke="var(--iris)" strokeWidth="10" strokeLinecap="round" strokeDasharray={RING} strokeDashoffset={RING * (1 - left / (len * 60))} style={{ transition: 'stroke-dashoffset 1s linear' }} /></svg>
        <div role="timer" style={{ position: 'relative', color: 'var(--on)', textAlign: 'center' }}><b className="ph-num" style={{ fontSize: '19cqw', display: 'block' }}>{String(Math.floor(left / 60)).padStart(2, '0')}:{String(left % 60).padStart(2, '0')}</b><b style={{ fontSize: 15, marginTop: 8, display: 'block' }}>{over ? 'finished' : !active ? 'ready' : isRunning ? 'left' : 'paused'}</b></div>
      </div>
      {over || wrap ? <div className="ph-card">
        <b style={{ fontSize: 18 }}>{minutes ? `${minutesText(minutes)} done. How deep was it?` : 'Less than a minute. Throw it away?'}</b>
        <input className="ph-field" style={{ margin: '14px 0 10px' }} value={label} onChange={e => setLabel(e.target.value)} placeholder="What did you work on?" aria-label="What did you work on?" maxLength={120} />
        {minutes > 0 && <div className="ph-chips">{([['Light', 4], ['Good', 7], ['Deep', 9]] as const).map(([t, v]) => <button key={t} type="button" disabled={busy} style={{ background: 'var(--iris)', color: 'var(--on)' }} onClick={() => end(v)}>{t}</button>)}</div>}
        <div className="ph-chips" style={{ marginTop: 10 }}>{!over && <button type="button" style={{ background: 'var(--s2)' }} disabled={busy} onClick={() => { setWrap(false); hold() }}>Keep going</button>}<button type="button" style={{ background: 'var(--s2)' }} disabled={busy} onClick={() => { if (!minutes || window.confirm('Throw this session away?')) end(null) }}>Throw away</button></div>
      </div> : active ? <>
        <button type="button" className="ph-btn big ph-iris" onClick={hold}>{isRunning ? 'Pause' : 'Continue'}</button>
        <button type="button" className="ph-btn quiet" onClick={() => { if (isRunning) hold(); setWrap(true) }}>Finish now</button>
      </> : <>
        <div className="ph-chips">{[25, 50, 90].map(m => <button key={m} type="button" aria-pressed={m === len} onClick={() => pick(m)} style={m === len ? { background: 'var(--tx)', color: 'var(--bg)' } : { background: 'var(--s2)' }}>{m} min</button>)}</div>
        <button type="button" className="ph-btn big ph-iris" disabled={busy} onClick={start}>Start</button>
      </>}
      <p className="ph-mu" style={{ textAlign: 'center', fontSize: 15 }}>{native?.dnd ? 'Quiet, except calls from starred contacts.' : isNative() ? 'Allow quiet mode in Phone to silence calls and alerts.' : today ? `${minutesText(today)} today` : 'Your first session today'}</p>
    </Screen>
  )
}
