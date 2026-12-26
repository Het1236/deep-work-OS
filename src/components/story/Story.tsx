'use client'
// The weekly story, one fact at a time. The website shows it as a stage on the page, the phone fills the screen with it.
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { isOffline } from '@/lib/phone/api'
import { addDays, weekday } from '@/lib/phone/compute'
import { localYmd } from '@/lib/nutrition'
import { isDate, weekOf } from '@/lib/plan/compute'
import type { StoryApi } from '@/lib/story/api'
import { storyWeek, weekLabel, type Scene, type Story as Told } from '@/lib/story/compute'
import '../phone/tokens.css'
import '../home/home.css'
import './story.css'

export default function Story({ api, onClose }: { api: StoryApi; onClose?: () => void }) {
  const phone = !!onClose
  const [today] = useState(() => localYmd()), latest = weekOf(today)[0]
  const [start, setStart] = useState(() => { const w = phone ? null : new URLSearchParams(window.location.search).get('week'); return isDate(w) && w <= today ? weekOf(w)[0] : storyWeek(today) })
  const [told, setTold] = useState<Told | null>(null), [failed, setFailed] = useState(false), [i, setI] = useState(0)
  const turn = useRef(0)

  const load = useCallback(async () => {
    const mine = ++turn.current
    setFailed(false); setTold(null)
    try { const s = await api.load(start, today); if (mine === turn.current) setTold(s) } catch (e) { console.error(e); if (mine === turn.current) setFailed(true) }
  }, [api, start, today])
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load() }, [load])

  const count = told?.scenes.length ? told.scenes.length + (told.ahead ? 1 : 0) : 0, last = i === count - 1
  const scene = told?.scenes[i], ending = !!told && count > 0 && !scene
  const step = useCallback((n: number) => setI(x => Math.max(0, Math.min(count - 1, x + n))), [count])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest?.('input,textarea,select,[role=dialog]')) return
      if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [step])
  function week(to: string) {
    setStart(to); setI(0)
    if (!phone) window.history.replaceState(window.history.state, '', `${window.location.pathname}?${(() => { const q = new URLSearchParams(window.location.search); q.set('week', to); return q })()}`)
  }

  const tone = scene?.tone ?? (ending ? 'mint' : 'honey')
  const weeks = <div className="st-weeks">
    <button type="button" className="st-round" aria-label="Week before" onClick={() => week(addDays(start, -7))}><ChevronLeft size={22} /></button>
    <b>{weekLabel(start)}</b>
    <button type="button" className="st-round" aria-label="Week after" disabled={start >= latest} onClick={() => week(addDays(start, 7))}><ChevronRight size={22} /></button>
  </div>
  const stage = <>
    {phone && <div className="st-top"><button type="button" className="st-round" aria-label="Close" onClick={onClose}><X size={22} /></button>{weeks}</div>}
    {count > 0 && <div className="st-steps" role="img" aria-label={`Part ${i + 1} of ${count}`}>{Array.from({ length: count }, (_, k) => <i key={k} className={k <= i ? 'on' : ''} />)}</div>}
    <div className="st-body" key={`${start}${i}${!!told}`} aria-live="polite">
      {failed ? <div className="st-say"><h2>Your week did not load</h2><p>Nothing is lost. Check your internet, then try again.</p><button type="button" className="st-btn full" onClick={() => void load()}>Try again</button></div>
        : !told ? <div className="st-say" role="status"><p>Putting your week together</p></div>
          : !count ? <div className="st-say"><h2>Nothing recorded {told.live ? 'yet' : 'that week'}</h2><p>The story builds itself from what you spend, train, read, focus on and finish.</p>{told.missing.length > 0 && <Missing names={told.missing} />}<button type="button" className="st-btn full" onClick={() => week(addDays(start, -7))}>See the week before</button></div>
            : scene ? <Part s={scene} missing={i === 0 ? told.missing : []} />
              : <Ending told={told} api={api} phone={phone} onSaved={picking => setTold({ ...told, picking })} />}
    </div>
    {count > 0 && <div className="st-foot">
      <button type="button" className="st-btn" disabled={i === 0} onClick={() => step(-1)}>Back</button>
      {last ? <button type="button" className="st-btn full" onClick={() => phone ? onClose!() : setI(0)}>{phone ? 'Finish' : 'Play again'}</button> : <button type="button" className="st-btn full" onClick={() => step(1)}>Next</button>}
    </div>}
  </>
  const style = { '--t': `var(--${tone})`, '--ground': 'var(--t)' } as CSSProperties
  return phone ? <main className="ph-v st phone" style={style}>{stage}</main>
    : <div className="hm"><header className="hm-between"><h1>Your week</h1>{weeks}</header><section className="st" aria-label="The story" style={style}>{stage}</section></div>
}

const Missing = ({ names }: { names: string[] }) => <p>Did not load, so not in the story: {names.join(', ')}.</p>

function Part({ s, missing }: { s: Scene; missing: string[] }) {
  const open = s.key === 'open'
  return <>
    <div className="st-say">
      <h2>{s.title}</h2><p>{s.sub}</p>
      {s.quote && <blockquote>{s.quote}</blockquote>}
      {!open && s.bars && s.lines && s.lines.length > 0 && <ul>{s.lines.map(l => <li key={l}>{l}</li>)}</ul>}
      {missing.length > 0 && <Missing names={missing} />}
    </div>
    {s.bars ? <div className={`st-bars${s.bars.length === 2 ? ' two' : ''}`} role="img" aria-label={`${s.chart}: ${s.bars.map(b => `${b.label} ${b.value || 'none'}`).join(', ')}`}>
      {s.bars.map((b, k) => <span key={b.label}><em>{b.value}</em><u><i className={b.strong ? 'strong' : ''} style={{ height: `${b.size * 100}%`, animationDelay: `${k * 45}ms` }} /></u><em>{b.label}</em></span>)}
    </div> : s.rows ? <ul className="st-rows">{s.rows.map((r, k) => <li key={r.label}><span><span>{r.label}</span><b>{r.value}</b></span><i style={{ width: `${r.size * 100}%`, animationDelay: `${k * 60}ms` }} /></li>)}</ul>
      : s.lines && s.lines.length > 0 && <ul className={`st-big${open ? ' open' : ''}`}>{s.lines.map((l, k) => <li key={k} style={{ animationDelay: `${k * 70}ms` }}>{l}</li>)}</ul>}
  </>
}

function Ending({ told, api, phone, onSaved }: { told: Told; api: StoryApi; phone: boolean; onSaved: (text: string) => void }) {
  const [text, setText] = useState(told.picking), [busy, setBusy] = useState(false), [said, setSaid] = useState('')
  const a = told.ahead!, day = (d: string) => new Date(`${d}T12:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })
  async function save(e: React.FormEvent) {
    e.preventDefault(); if (busy) return
    setBusy(true); setSaid('')
    const t = text.trim()
    try { await api.pick(told.start, t); onSaved(t); setSaid(t ? 'Saved. Your home page will remind you.' : 'Cleared.') } catch (x) { console.error(x); setSaid(isOffline(x) ? 'No internet. Nothing was saved.' : 'That did not save. Try again.') }
    setBusy(false)
  }
  return <>
    <div className="st-say">
      <h2>What matters most {told.live ? 'next' : 'this'} week?</h2>
      <form onSubmit={save}>
        <input value={text} maxLength={140} onChange={e => setText(e.target.value)} aria-label="What matters most" placeholder="Pick one thing" enterKeyHint="done" />
        <button className="st-btn full" disabled={busy || text.trim() === told.picking}>{busy ? 'Saving…' : 'Save'}</button>
      </form>
      <p role="status">{said}</p>
    </div>
    <div className="st-ahead">
      {a.next.length > 0 && <div><h3>In the next seven days</h3><ul>{a.next.slice(0, 4).map((n, k) => <li key={k}><span>{n.title}</span><b>{weekday(n.date)}, {day(n.date)}</b></li>)}</ul>{a.next.length > 4 && <p>and {a.next.length - 4} more</p>}</div>}
      <div><h3>{a.sort + a.late > 0 ? 'Quick to clear' : 'Nothing left over'}</h3>
        {a.sort > 0 && <a href={phone ? '/m?v=payments' : '/budget'}>{a.sort} {a.sort === 1 ? 'payment needs' : 'payments need'} a category</a>}
        {a.late > 0 && <a href="/plan">{a.late} {a.late === 1 ? 'task is' : 'tasks are'} late</a>}
        <a href="/plan/review">Do the weekly review</a>
      </div>
    </div>
  </>
}
