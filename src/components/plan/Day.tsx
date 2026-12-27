'use client'
// Your tasks beside the day. Drag one onto a time, or tap its clock and then a time.
import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarClock, ChevronLeft, ChevronRight } from 'lucide-react'
import { addDays, clock, niceDate, weekday } from '@/lib/phone/compute'
import { stripEvents } from '@/lib/home/compute'
import { columns, fit, forDay, length, monthItems, plannedSlots, slotsFor, toneOfKind, weekOf } from '@/lib/plan/compute'
import type { PlanApi } from '@/lib/plan/api'
import type { DayPlan, PlannerBlock, Task } from '@/lib/types'
import AddTask from './AddTask'
import type { PlanTools } from './Plan'

const SLOT = 30 // pixels for half an hour
type Drag = { id: string; y: number; start: number; end: number; resize: boolean; moved: boolean }
const nowSlot = () => { const d = new Date(); return d.getHours() * 2 + d.getMinutes() / 30 }

export default function Day({ api, data, date, today, busy, go, add, done, edit, block, place, move }: PlanTools & { api: PlanApi }) {
  const [routine, setRoutine] = useState<DayPlan | null>(null), [noRoutine, setNoRoutine] = useState(false)
  const [placing, setPlacing] = useState<Task | null>(null), [carry, setCarry] = useState<Task | null>(null), [ghost, setGhost] = useState<number | null>(null)
  const [early, setEarly] = useState(false), [all, setAll] = useState(false), [drag, setDrag] = useState<Drag | null>(null), [now, setNow] = useState(nowSlot)
  const board = useRef<HTMLDivElement>(null), top = useRef<HTMLDivElement>(null), dragged = useRef(false)
  useEffect(() => { let live = true; api.routine(date).then(r => { if (live) setRoutine(r) }, e => { console.error(e); if (live) setNoRoutine(true) }); return () => { live = false } }, [api, date])
  useEffect(() => { const t = setInterval(() => setNow(nowSlot()), 30_000); return () => clearInterval(t) }, [])
  useEffect(() => { if (!placing) return; const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setPlacing(null) }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f) }, [placing])

  const blocks = data.blocks.filter(b => b.block_date === date), old = data.old.filter(b => b.date === date)
  const lists = useMemo(() => forDay(data.tasks, date, today), [data.tasks, date, today])
  const first = Math.min(12, ...blocks.map(b => b.start_slot), ...old.map(b => b.start * 2)), from = early ? 0 : Math.floor(first / 2) * 2
  const mine = columns([
    ...blocks.map(b => drag?.id === b.id ? { b: b as PlannerBlock | null, id: b.id, title: b.title, start: drag.start, end: drag.end, tone: toneOfKind(b.block_type) } : { b: b as PlannerBlock | null, id: b.id, title: b.title, start: b.start_slot, end: b.end_slot, tone: toneOfKind(b.block_type) }),
    ...old.map(o => ({ b: null, id: o.id, title: o.title, start: o.start * 2, end: o.end * 2, tone: 'iris' as string })),
  ])
  const usual = columns(stripEvents(routine, []).events.map(e => ({ title: e.title, sub: e.sub, tone: e.tone as string, start: e.start * 2, end: e.end * 2 })).filter(e => e.end > from).map(e => ({ ...e, start: Math.max(from, e.start) })))
  const slotAt = (y: number) => Math.min(47, Math.max(from, from + Math.floor((y - board.current!.getBoundingClientRect().top) / SLOT)))
  const moved = (b: PlannerBlock, y: number) => {
    if (!drag || drag.id !== b.id) return null
    const by = Math.round((y - drag.y) / SLOT)
    if (!by && !drag.moved) return null
    if (drag.resize) return { start: b.start_slot, end: Math.min(48, Math.max(b.start_slot + 1, b.end_slot + by)) }
    const f = fit(Math.max(from, b.start_slot + by), b.end_slot - b.start_slot)
    return { start: f.start_slot, end: f.end_slot }
  }
  const box = (e: { start: number; end: number; col: number; cols: number; tone: string }) => ({ top: (e.start - from) * SLOT, height: Math.max(20, (e.end - e.start) * SLOT - 3), left: `${e.col / e.cols * 100}%`, width: `calc(${100 / e.cols}% - 4px)`, '--t': `var(--${e.tone})` }) as React.CSSProperties
  const draft = (slot: number) => block({ block_date: date, ...fit(slot, 2), title: '', task_id: null, project_id: null, block_type: 'deep_work' })
  const put = (t: Task, slot: number) => { setPlacing(null); setCarry(null); setGhost(null); place(t, slot) }
  const choose = (t: Task) => { setPlacing(t); top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }) }
  const project = (id: string | null) => data.projects.find(p => p.id === id)?.title
  const undated = all ? lists.undated : lists.undated.slice(0, 6), week = weekOf(date), planned = plannedSlots(blocks)

  const row = (t: Task, note?: string) => {
    const at = blocks.find(b => b.task_id === t.id), sub = [note, at && `Planned for ${clock(at.start_slot / 2)}`, project(t.project_id)].filter(Boolean).join(', ')
    return (
      <li key={t.id} className="pn-task" draggable={!busy && t.status !== 'done'} onDragStart={e => { e.dataTransfer.setData('text/plain', t.title); e.dataTransfer.effectAllowed = 'move'; setCarry(t) }} onDragEnd={() => { setCarry(null); setGhost(null) }}>
        <input type="checkbox" checked={t.status === 'done'} disabled={busy} onChange={() => done(t)} aria-label={`${t.title} is done`} />
        <button type="button" className="pn-title" onClick={() => edit(t)}>{t.title}{sub && <small>{sub}</small>}</button>
        {t.status !== 'done' && <button type="button" className="pn-icon" aria-pressed={placing?.id === t.id} disabled={busy} title="Give it a time" aria-label={`Give ${t.title} a time`} onClick={() => placing?.id === t.id ? setPlacing(null) : choose(t)}><CalendarClock size={20} /></button>}
      </li>
    )
  }

  return <>
    <nav className="pn-week" aria-label="Days">
      <button type="button" className="pn-icon" aria-label="Week before" onClick={() => go({ date: addDays(date, -7) })}><ChevronLeft size={22} /></button>
      {week.map(d => {
        const items = monthItems(d, data), n = items.filter(i => !i.done).length
        return <button type="button" key={d} className="pn-day" aria-pressed={d === date} aria-label={`${weekday(d)}, ${niceDate(d)}${d === today ? ', today' : ''}, ${n} planned`} onClick={() => go({ date: d })}>
          <span>{weekday(d).slice(0, 3)}</span><b className={`hm-num${d === today ? ' today' : ''}`}>{Number(d.slice(8))}</b><i>{items.slice(0, 4).map((x, i) => <u key={i} style={{ background: `var(--${x.tone})`, opacity: x.done ? .35 : 1 }} />)}</i>
        </button>
      })}
      <button type="button" className="pn-icon" aria-label="Week after" onClick={() => go({ date: addDays(date, 7) })}><ChevronRight size={22} /></button>
    </nav>

    <div className="hm-between pn-dayhead">
      <div><h2>{date === today ? 'Today' : weekday(date)}, {niceDate(date)}</h2><p className="hm-mu">{planned ? `${length(planned)} planned` : 'No time planned yet'}</p></div>
      <div className="hm-chips">{date !== today && <button type="button" className="hm-btn quiet small" onClick={() => go({ date: today })}>Go to today</button>}<button type="button" className="hm-btn small" onClick={() => draft(date === today ? Math.min(46, Math.ceil(now)) : 18)}>Add a block</button></div>
    </div>

    <div className="pn-main">
      <section aria-label="Tasks" className="pn-side">
        <AddTask busy={busy} label={date === today ? 'Add a task for today' : `Add a task for ${weekday(date)}`} onAdd={t => add(t, date)} />
        {lists.late.length > 0 && <div><h3>Late</h3><ul>{lists.late.map(t => row(t, `From ${niceDate(t.scheduled_date!)}`))}</ul></div>}
        <div><h3>{date === today ? 'For today' : `For ${weekday(date)}`}</h3>{lists.due.length + lists.done.length ? <ul>{lists.due.map(t => row(t, t.gtd_bucket === 'waiting_for' ? `Waiting for ${t.waiting_for_who ?? 'someone'}` : undefined))}{lists.done.map(t => row(t))}</ul> : <p className="hm-mu">Nothing is set for this day.</p>}</div>
        {lists.undated.length > 0 && <div><h3>No date yet</h3><ul>{undated.map(t => row(t, t.gtd_bucket === 'inbox' ? 'Inbox' : undefined))}</ul>{lists.undated.length > undated.length && <button type="button" className="hm-btn quiet small" onClick={() => setAll(true)}>Show all {lists.undated.length}</button>}</div>}
      </section>

      <section aria-label="Day by the hour" className="pn-time">
        <div ref={top} className={`pn-bar${placing ? ' on' : ''}`} role="status">
          {placing ? <><span>Tap a time for <b>{placing.title}</b></span><button type="button" className="hm-btn quiet small" onClick={() => setPlacing(null)}>Cancel</button></>
            : <><span className="pn-legend">Your blocks</span><span className="pn-legend">{noRoutine ? 'Your routine did not load' : 'Your routine'}</span></>}
        </div>
        {from > 0 && <button type="button" className="hm-btn quiet small pn-early" onClick={() => setEarly(true)}>Show before {clock(from / 2)}</button>}
        <div className={`pn-grid${placing || carry ? ' aim' : ''}`} style={{ height: (48 - from) * SLOT }}>
          {Array.from({ length: 24 - from / 2 }, (_, i) => <span key={i} className="pn-hour" style={{ top: i * SLOT * 2 }}>{clock(from / 2 + i).replace(':00', '')}</span>)}
          <div className="pn-mine" ref={board}
            onClick={e => { if (busy) return; const s = slotAt(e.clientY); if (placing) put(placing, s); else draft(s) }}
            onMouseMove={e => { if (placing) setGhost(slotAt(e.clientY)) }} onMouseLeave={() => { if (placing) setGhost(null) }}
            onDragOver={e => { if (carry) { e.preventDefault(); setGhost(slotAt(e.clientY)) } }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setGhost(null) }}
            onDrop={e => { if (carry) { e.preventDefault(); put(carry, slotAt(e.clientY)) } }}>
            {mine.map(e => {
              const b = e.b
              return <button type="button" key={e.id} className={`pn-block${e.end <= e.start + 1 ? ' slim' : ''}${drag?.id === e.id ? ' moving' : ''}`} style={box(e)} title={b ? undefined : 'From the old calendar'}
                onPointerDown={p => {
                  dragged.current = false
                  if (!b || busy || placing || p.pointerType !== 'mouse' || p.button) return
                  p.currentTarget.setPointerCapture(p.pointerId)
                  setDrag({ id: b.id, y: p.clientY, start: b.start_slot, end: b.end_slot, resize: (p.target as HTMLElement).tagName === 'I', moved: false })
                }}
                onPointerMove={p => {
                  const next = b && moved(b, p.clientY)
                  if (!next) return
                  dragged.current = true
                  setDrag({ ...drag!, ...next, moved: true })
                }}
                onPointerUp={p => {
                  // Worked out from where the mouse was let go, so a quick release does not use an older position.
                  const next = b && moved(b, p.clientY)
                  if (b && next && (next.start !== b.start_slot || next.end !== b.end_slot)) { dragged.current = true; move(b, next.start, next.end) }
                  setDrag(null)
                }} onPointerCancel={() => setDrag(null)}
                onClick={c => { c.stopPropagation(); if (placing) return put(placing, slotAt(c.clientY)); if (b && !dragged.current) block(b) }}>
                <b>{e.title}</b><small>{clock(e.start / 2)} to {e.end === 48 ? 'midnight' : clock(e.end / 2)}</small>{b && <i aria-hidden="true" />}
              </button>
            })}
            {ghost !== null && (placing || carry) && (() => { const f = fit(ghost, slotsFor((carry ?? placing)!)); return <div className="pn-ghost" style={{ top: (f.start_slot - from) * SLOT, height: (f.end_slot - f.start_slot) * SLOT - 3 }}>{clock(f.start_slot / 2)}</div> })()}
          </div>
          <div className="pn-usual">{usual.map((e, i) => <div key={i} className={`pn-routine${e.end - e.start < 2 ? ' slim' : ''}`} style={box(e)} title={`${e.title}, ${clock(e.start / 2)} to ${clock(e.end / 2)}. ${e.sub}`}><span>{e.title}</span></div>)}</div>
          {date === today && now >= from && <i className="pn-now" style={{ top: (now - from) * SLOT }} />}
        </div>
      </section>
    </div>
  </>
}
