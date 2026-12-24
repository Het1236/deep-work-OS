'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { clock, eventAt } from '@/lib/phone/compute'
import { stripEvents } from '@/lib/home/compute'
import type { DayPlan, PlannerBlock } from '@/lib/types'

const nowHour = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60 }

// The whole day on one line. Drag along it, or use the arrow keys, to look at another time.
export default function DayStrip({ plan, blocks }: { plan: DayPlan | null; blocks: PlannerBlock[] }) {
  const [now, setNow] = useState(nowHour)
  const [picked, setPicked] = useState<number | null>(null)
  const track = useRef<HTMLDivElement>(null), scroller = useRef<HTMLDivElement>(null), dragging = useRef(false)
  useEffect(() => { const t = setInterval(() => setNow(nowHour()), 30_000); return () => clearInterval(t) }, [])
  // On a narrow screen the strip scrolls sideways, so it starts at the present.
  useEffect(() => { const s = scroller.current; if (s) s.scrollLeft = s.scrollWidth * nowHour() / 24 - s.clientWidth * .4 }, [])

  const { events, lanes } = useMemo(() => stripEvents(plan, blocks), [plan, blocks])
  const hour = picked ?? now, at = eventAt(events, hour), ev = at.now ?? at.next
  const move = (x: number) => { const r = track.current!.getBoundingClientRect(); setPicked(Math.min(23.75, Math.max(0, Math.round((x - r.left) / r.width * 96) / 4))) }
  const headline = at.now ? at.now.title : at.next ? `Free until ${clock(at.next.start)}` : events.length ? 'Nothing else planned' : 'Nothing planned today'

  return (
    <section aria-label="Your day" className="hm-day">
      <div className="hm-daytop">
        <b className="hm-num hm-clock">{clock(hour)}</b>
        <div className="hm-grow"><h2>{headline}</h2>{ev && <p className="hm-mu">{at.now ? ev.sub : `Next: ${ev.title}. ${ev.sub}`}</p>}</div>
        {picked !== null && <button type="button" className="hm-btn quiet" onClick={() => setPicked(null)}>Back to now</button>}
      </div>
      <div className="hm-scroll" ref={scroller}>
        <div className="hm-track" ref={track} style={{ height: 34 + lanes * 58 }}
          onPointerDown={e => { if (e.pointerType !== 'mouse' || e.button) return; dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); move(e.clientX) }}
          onPointerMove={e => { if (dragging.current) move(e.clientX) }}
          onPointerUp={() => { dragging.current = false }} onPointerCancel={() => { dragging.current = false }}
          onClick={e => move(e.clientX)}>
          {Array.from({ length: 8 }, (_, i) => <span key={i} className="hm-hour" style={{ left: `${i * 12.5}%` }}>{clock(i * 3).replace(':00', '')}</span>)}
          {events.map((e, i) => (
            <div key={i} title={`${e.title}, ${clock(e.start)} to ${clock(e.end)}`} className={`hm-ev${e.end <= now ? ' past' : ''}${ev === e ? ' on' : ''}`}
              style={{ left: `${e.start / .24}%`, width: `calc(${(e.end - e.start) / .24}% - 3px)`, top: 30 + e.lane * 58, '--t': `var(--${e.tone})` } as React.CSSProperties}>
              {e.end - e.start >= 1.4 && <span>{e.title}</span>}
            </div>
          ))}
          <i className="hm-now" style={{ left: `${hour / .24}%` }} />
          <input type="range" min="0" max="23.75" step="0.25" value={hour} onChange={e => setPicked(Number(e.target.value))} aria-label="Look around the day" aria-valuetext={`${clock(hour)}, ${headline}`} />
        </div>
      </div>
      {!plan && <p className="hm-mu">Your day plan did not load. The rest still works.</p>}
    </section>
  )
}
