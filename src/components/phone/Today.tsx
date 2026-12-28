'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTheme } from '@/components/ThemeProvider'
import { addDays, allowance, clock, dialEvents, eventAt, rupees, type DialEvent } from '@/lib/phone/compute'
import { FEEL } from '@/lib/daily/compute'
import { Icon } from './icons'
import { dueList, whenDue } from '@/lib/college/compute'
import { Attend, waiting } from './College'
import { Screen, usePh } from './ui'

const R = 140
const pt = (h: number, r: number) => { const a = h / 24 * 2 * Math.PI - Math.PI / 2; return `${(170 + r * Math.cos(a)).toFixed(1)} ${(170 + r * Math.sin(a)).toFixed(1)}` }
const TICKS = Array.from({ length: 48 }, (_, i) => `M${pt(i / 2, 118)}L${pt(i / 2, i % 12 ? 113 : 107)}`).join('')
const nowHour = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60 }

function Arc({ e, now }: { e: DialEvent; now: number }) {
  const gap = Math.min(.2, (e.end - e.start) / 4), a = e.start + gap, b = Math.max(e.end - gap, a + .05)
  const past = e.end <= now
  return <path className="ph-draw" d={`M${pt(a, R)}A${R} ${R} 0 ${b - a > 12 ? 1 : 0} 1 ${pt(b, R)}`} fill="none" stroke={`var(--${e.tone})`} strokeWidth={past || e.end - e.start > 5 ? 10 : 22} strokeLinecap="round" strokeDasharray="900" opacity={past ? .45 : 1} />
}

export default function Today() {
  const { data, go } = usePh()
  const { toggleTheme, theme } = useTheme()
  const [now, setNow] = useState(nowHour)
  const [turned, setTurned] = useState<number | null>(null)
  const turning = useRef(false)
  useEffect(() => { const t = setInterval(() => setNow(nowHour()), 30_000); return () => clearInterval(t) }, [])

  const events = useMemo(() => dialEvents(data.plan), [data.plan])
  const hour = turned ?? now
  const at = eventAt(events, hour), ev = at.now ?? at.next
  const tone = `var(--${ev?.tone ?? 'mint'})`
  const money = useMemo(() => data.money && allowance(data.money.cats, data.money.wallets, data.money.txns, data.today), [data.money, data.today])
  const protein = data.body ? Math.round(data.body.meals.reduce((s, m) => s + Number(m.protein_g), 0)) : 0
  const goal = data.body?.proteinGoal ?? 0

  const hhmm = `${String(Math.floor(now)).padStart(2, '0')}:${String(Math.floor(now % 1 * 60)).padStart(2, '0')}`
  const ask = data.college ? waiting(data.college, data.today, hhmm) : []
  const due = data.college ? dueList(data.college.work, data.today).filter(t => t.scheduled_date! <= addDays(data.today, 7)) : []

  function turn(e: React.PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    const a = Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2)
    setTurned(Math.round((((a / (2 * Math.PI)) * 24 + 30) % 24) * 12) / 12 % 24)
  }
  const part = now < 5 ? 'evening' : now < 12 ? 'morning' : now < 17 ? 'afternoon' : 'evening'

  return (
    <Screen tabbed ox="15%">
      <div className="ph-row" style={{ justifyContent: 'space-between' }}>
        <h1 className="ph-serif" style={{ fontSize: 31 }}>Good {part}{data.name ? `, ${data.name}` : ''}</h1>
        <button type="button" className="ph-round" aria-label={theme === 'dark' ? 'Use the light theme' : 'Use the dark theme'} onClick={toggleTheme}><Icon n={theme === 'dark' ? 'sun' : 'moon'} s={20} /></button>
      </div>

      <div className="ph-dial">
        <div className="ph-sheen"><i style={{ transform: `rotate(${Math.round(hour * 15)}deg)` }} /><b /></div>
        <svg aria-hidden="true" viewBox="0 0 340 340"
          onPointerDown={e => { turning.current = true; e.currentTarget.setPointerCapture(e.pointerId); turn(e) }}
          onPointerMove={e => { if (turning.current) turn(e) }}
          onPointerUp={() => { turning.current = false }} onPointerCancel={() => { turning.current = false }}>
          <circle cx="170" cy="170" r={R} fill="none" stroke="var(--s1)" strokeWidth="24" />
          <path d={TICKS} stroke="var(--mu)" strokeWidth="1.5" opacity=".7" />
          {[...events].sort((a, b) => (b.end - b.start) - (a.end - a.start)).map(e => <Arc key={`${e.start}-${e.title}`} e={e} now={now} />)}
          <g transform={`rotate(${hour * 15} 170 170)`}>
            <circle className="ph-pulse" cx="170" cy="30" r="13" fill="var(--tx)" opacity="0" />
            <circle cx="170" cy="30" r="15" fill="var(--tx)" /><circle cx="170" cy="30" r="6" fill={tone} />
          </g>
        </svg>
        <input className="ph-range" type="range" min="0" max="23.75" step="0.25" value={hour} onChange={e => setTurned(Number(e.target.value))} aria-label="Look around the day" aria-valuetext={`${clock(hour)}, ${at.now?.title ?? 'free'}`} />
        <button type="button" className="ph-dial-text" onClick={() => setTurned(null)} aria-label={turned === null ? `It is ${clock(hour)}` : 'Go back to now'}>
          <b className="ph-num">{clock(hour).replace(/ [ap]m/, '')}</b>
          <span>{at.now ? at.now.title : at.next ? `Free until ${clock(at.next.start)}` : data.plan ? 'Free' : 'No plan loaded'}</span>
          {turned !== null && <small>Tap for now</small>}
        </button>
      </div>

      {ev && (
        <div className="ph-card ph-row" style={{ padding: '14px 14px 14px 18px', borderRadius: 26 }}>
          <span style={{ width: 12, height: 44, borderRadius: 6, background: tone, transition: 'background-color .4s', flex: 'none' }} />
          <span className="ph-grow1"><b style={{ display: 'block', fontSize: 17, lineHeight: 1.25 }}>{ev.title}</b><span className="ph-mu" style={{ fontSize: 14 }}>{at.now ? ev.sub : `${clock(ev.start)}. ${ev.sub}`}</span></span>
          {ev.go && <button type="button" className="ph-btn ink small" onClick={() => go(ev.go!)}>Open</button>}
        </div>
      )}
      {now >= 4 && now < 12 && data.evening?.yesterday?.next_day_start && <p className="ph-note"><span className="ph-mu" style={{ display: 'block', fontSize: 14 }}>You said you would start with</span><b>{data.evening.yesterday.next_day_start}</b></p>}
      {(now >= 18 && data.evening && !data.evening.journal?.shutdown_done || now < 4 && data.evening && !data.evening.yesterday?.shutdown_done) && <div className="ph-felt" role="group" aria-labelledby="ph-today-felt">
        <b id="ph-today-felt">How was {now < 4 ? 'yesterday' : 'today'}?</b>
        <div className="ph-chips ph-five">{FEEL.slice(1).map((t, i) => <button key={t} type="button" onClick={() => go('close', String(i + 1))}>{t}</button>)}</div>
      </div>}
      {ask[0] && <div className="ph-felt ph-sky" style={{ background: 'var(--sky)' }}>
        <b>Did you go to {ask[0].title}{ask[0].date < data.today ? ' yesterday' : ''}?</b>
        <Attend key={ask[0].date + ask[0].course + ask[0].start} l={ask[0]} />
      </div>}
      {due[0] && <button type="button" className="ph-card ph-row" style={{ padding: '14px 14px 14px 18px', borderRadius: 26, textAlign: 'left' }} onClick={() => go('college')}>
        <span style={{ width: 12, height: 44, borderRadius: 6, background: 'var(--sky)', flex: 'none' }} />
        <span className="ph-grow1"><b style={{ display: 'block', fontSize: 17, lineHeight: 1.25 }}>{due[0].title}</b><span className="ph-mu" style={{ fontSize: 14 }}>{whenDue(due[0], data.today)}{due.length > 1 ? `. ${due.length - 1} more this week` : ''}</span></span>
      </button>}
      {!data.plan && <p className="ph-note">Today’s plan did not load. The rest still works.</p>}

      <div className="ph-tiles">
        <button type="button" className="ph-tile" onClick={() => go('money')} style={{ background: 'var(--mint)', color: 'var(--on)' }}>
          <b style={{ fontSize: 15 }}>{money && money.todayLeft < 0 ? 'Over for today' : 'Left to spend today'}</b>
          <b className="ph-num" style={{ fontSize: money && Math.abs(money.todayLeft) > 9999 ? 34 : 44 }}>{money ? rupees(Math.abs(money.todayLeft)) : 'Not loaded'}</b>
        </button>
        <button type="button" className="ph-tile" onClick={() => go('body')} style={{ background: 'var(--gc)' }}>
          {goal > 0 && <i style={{ width: `${Math.min(100, protein / goal * 100)}%` }} />}
          <b style={{ fontSize: 15 }}>Protein</b>
          <span className="ph-num" style={{ fontSize: 34 }}>{data.body ? protein : '?'}<span style={{ fontSize: 16, letterSpacing: 0 }}>{goal ? ` of ${goal} g` : ' g'}</span></span>
        </button>
      </div>
    </Screen>
  )
}
