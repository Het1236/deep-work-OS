'use client'
import { useMemo, useState } from 'react'
import { minutesText, noticed, rupees, weekBars, weekStory } from '@/lib/phone/compute'
import type { AskAnswer } from '@/lib/phone/ask'
import { Icon, type IconName } from './icons'
import { Back, Missing, Screen, usePh } from './ui'

const PHOTO = '/library/hall-surya-1600.webp'

export function Rooms() {
  const { data, go } = usePh()
  const today = data.evening?.focus.filter(f => f.date === data.today).reduce((s, f) => s + f.minutes, 0) ?? 0
  const book = data.book?.current
  const bars = data.money ? weekBars(data.money.txns, data.today).map(b => b.total) : []
  const top = Math.max(...bars, 1)
  const link = (icon: IconName, label: string, href: string) => <a className="third" href={href}><Icon n={icon} s={25} />{label}</a>
  const room = (icon: IconName, label: string, view: 'close' | 'udhaar' | 'ask' | 'health') => <button type="button" className="third" onClick={() => go(view)}><Icon n={icon} s={25} />{label}</button>
  return (
    <Screen tabbed ox="85%">
      <h1 className="ph-serif" style={{ fontSize: 42 }}>Rooms</h1>
      <div className="ph-rooms">
        <button type="button" className="wide" onClick={() => go('library')}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="ph-photo" alt="" src={PHOTO} style={{ objectPosition: '60% 45%' }} /><span style={{ position: 'absolute', inset: 0, background: 'linear-gradient(transparent 30%,rgba(10,6,4,.88))' }} />
          <span style={{ position: 'absolute', left: 20, right: 20, bottom: 16 }}><b style={{ fontSize: 21 }}>Library</b><span className="ph-clip" style={{ display: 'block', fontSize: 15 }}>{book ? `${book.title}, page ${book.page}` : 'Pick your next book'}</span></span>
        </button>
        <button type="button" className="half ph-iris" onClick={() => go('focus')}>
          <svg aria-hidden="true" width="150" height="150" viewBox="0 0 150 150" style={{ position: 'absolute', right: -56, bottom: -56 }}><g className="ph-breathe" style={{ transformOrigin: '75px 75px' }} fill="none" stroke="currentColor" strokeWidth="7"><circle cx="75" cy="75" r="68" strokeDasharray="300 130" /><circle cx="75" cy="75" r="48" strokeDasharray="180 120" /><circle cx="75" cy="75" r="28" /></g></svg>
          <span style={{ position: 'absolute', left: 18, top: 18 }}><b>Focus</b><span style={{ fontSize: 15, fontWeight: 600 }}>{today ? `${minutesText(today)} today` : 'Start a session'}</span></span>
        </button>
        <button type="button" className="half ph-honey" onClick={() => go('story')}>
          <span style={{ position: 'absolute', left: 18, top: 18 }}><b>Your week</b><span style={{ fontSize: 15, fontWeight: 600 }}>Play the story</span></span>
          <span aria-hidden="true" style={{ position: 'absolute', left: 18, right: 18, bottom: 18, height: 62, display: 'flex', alignItems: 'flex-end', gap: 5 }}>{bars.map((b, i) => <span key={i} style={{ flex: 1, height: Math.max(6, b / top * 62), borderRadius: 7, background: 'currentColor' }} />)}</span>
        </button>
        {link('cal', 'Day plan', '/fitness')}{link('flag', 'Goals', '/goals')}{room('pen', 'Journal', 'close')}
        {room('ppl', 'Udhaar', 'udhaar')}{room('ask', 'Ask', 'ask')}{room('phone', 'Phone', 'health')}
      </div>
    </Screen>
  )
}

export function Library() {
  const { data } = usePh()
  const b = data.book?.current
  return (
    <Screen ground="#1a0f08" style={{ color: '#fff6e6' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="ph-photo" alt="Sunlit haveli library with carved windows and bookcases" src={PHOTO} style={{ objectPosition: '49% 50%' }} />
      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(rgba(12,7,4,.62),transparent 26%,transparent 42%,rgba(12,7,4,.96) 78%)' }} />
      <div style={{ position: 'relative' }}><Back title="Library" to="rooms" glass /></div>
      <div style={{ position: 'relative', marginTop: 'auto' }}>
        <h2 className="ph-serif" style={{ fontSize: 38 }}>{!data.book ? 'The shelves did not load' : b ? b.title : 'No book open'}</h2>
        <p style={{ marginTop: 8 }}>{b ? `${b.author ? `${b.author}. ` : ''}Page ${b.page}${b.pages ? ` of ${b.pages}` : ''}` : data.book ? 'Walk in and choose one from your shelves.' : 'Check your internet and open this again.'}</p>
        {b?.pages ? <div style={{ height: 8, borderRadius: 4, background: 'rgba(255,246,230,.28)', marginTop: 16 }}><div style={{ width: `${Math.min(100, b.page / b.pages * 100)}%`, height: 8, borderRadius: 4, background: '#ffd274' }} /></div> : null}
        <a className="ph-btn big" href="/library" style={{ marginTop: 18, background: '#ffd274', color: '#1a0f08' }}>Enter the library</a>
      </div>
    </Screen>
  )
}

export function Story() {
  const { data, go } = usePh()
  const [i, setI] = useState(0)
  const scenes = useMemo(() => weekStory(data.money?.txns ?? [], data.money?.cats ?? [], data.body?.trained ?? [], data.evening?.focus ?? [], data.today), [data])
  const s = scenes[Math.min(i, scenes.length - 1)]
  if (!s) return <Screen><Back title="Your week" to="rooms" /><div className="ph-block ph-honey"><h2 className="ph-serif" style={{ fontSize: 34 }}>No story yet</h2><p style={{ marginTop: 10, fontWeight: 600 }}>It builds itself from what you spend, train and focus on.</p></div></Screen>
  const last = i >= scenes.length - 1
  return (
    <Screen className={`ph-story ph-${s.tone}`} ground="var(--t)">
      <div role="img" aria-label={`Part ${i + 1} of ${scenes.length}`} style={{ display: 'flex', gap: 6 }}>{scenes.map((x, k) => <span key={x.title} style={{ flex: 1, height: 6, borderRadius: 3, background: 'var(--on)', opacity: k <= i ? 1 : .3, transition: 'opacity .4s' }} />)}</div>
      <h1 className="ph-serif" style={{ fontSize: 'clamp(34px,11.5vw,45px)', marginTop: 10 }}>{s.title}</h1>
      <p style={{ fontSize: 17, fontWeight: 600 }}>{s.sub}</p>
      <div className="ph-cols" role="img" aria-label={s.chart} style={{ gap: s.cols.length > 2 ? 8 : 16 }}>{s.cols.map((c, k) => <span key={k}><em style={{ fontSize: s.cols.length > 2 ? 13 : 17 }}>{c.value}</em><u><i style={{ height: `${c.size * 100}%`, opacity: c.strong ? 1 : .4, borderRadius: s.cols.length > 2 ? 14 : 30 }} /></u><em>{c.label}</em></span>)}</div>
      <div style={{ display: 'flex', gap: 10 }}>
        <button type="button" className="ph-btn" style={{ flex: 1, minHeight: 58, background: 'transparent', color: 'var(--on)', boxShadow: 'inset 0 0 0 2px var(--on)' }} onClick={() => go('rooms')}>Close</button>
        <button type="button" className="ph-btn" style={{ flex: 1.6, minHeight: 58, background: 'var(--on)', color: 'var(--t)' }} onClick={() => last ? go('rooms') : setI(i + 1)}>{last ? 'Finish' : 'Next'}</button>
      </div>
    </Screen>
  )
}

export function CloseDay() {
  const { data, api, run } = usePh()
  const e = data.evening
  const n = useMemo(() => e && noticed({ txns: data.money?.txns ?? [], meals: data.body?.meals ?? [], proteinGoal: data.body?.proteinGoal ?? 0, trained: data.body?.trained ?? [], focus: e.focus, tasksDone: e.tasksDone, habits: e.habits, logs: e.logs, journal: !!e.journal?.reflection, today: data.today }), [data, e])
  const [ticks, setTicks] = useState<Record<string, boolean>>({})
  const [line, setLine] = useState(e?.journal?.reflection ?? '')
  const [busy, setBusy] = useState(false)
  if (!e || !n) return <Screen><Back title="Close the day" to="rooms" /><Missing what="Your day" /></Screen>
  const isOn = (h: (typeof n.habits)[number]) => ticks[h.habit.id] ?? (h.done || !!h.because)
  const closed = !!e.journal?.shutdown_done
  return (
    <Screen>
      <Back title="Close the day" to="rooms" />
      <div className="ph-block ph-honey">
        <h2 className="ph-serif" style={{ fontSize: 32 }}>{n.lines.length ? 'What today held' : 'A quiet day so far'}</h2>
        {n.lines.length ? <ul style={{ margin: '12px 0 0', padding: 0, listStyle: 'none', display: 'grid', gap: 6, fontWeight: 600 }}>{n.lines.map(l => <li key={l.text}>{l.text}</li>)}</ul> : <p style={{ marginTop: 10, fontWeight: 600 }}>Payments, meals, training and focus appear here by themselves.</p>}
      </div>
      {n.habits.length > 0 && <div className="ph-card" style={{ padding: '6px 20px' }}><div className="ph-list">{n.habits.map(h => (
        <label key={h.habit.id} className="ph-row"><input type="checkbox" checked={isOn(h)} onChange={x => setTicks({ ...ticks, [h.habit.id]: x.target.checked })} /><span><b>{h.habit.name}</b>{h.because && <span className="ph-mu" style={{ display: 'block', fontSize: 14 }}>{h.because}</span>}</span></label>))}</div></div>}
      <textarea className="ph-field" rows={3} value={line} onChange={x => setLine(x.target.value)} placeholder="One line about today" aria-label="One line about today" />
      <button type="button" className="ph-btn big ph-honey" disabled={busy} onClick={async () => {
        setBusy(true)
        if (await run(() => api.closeDay(data.today, line.trim(), n.habits.map(h => ({ id: h.habit.id, was: h.done, done: isOn(h) })), !closed), 'Day closed. Sleep well')) setTicks({})
        setBusy(false)
      }}>{busy ? 'Saving…' : closed ? 'Save changes' : 'Close the day'}</button>
      <a className="ph-btn quiet" href="/journal">Open the full journal</a>
    </Screen>
  )
}

const TRY = ['How much did I spend on food this month?', 'How many km did I run this month?', 'How much did I focus last week?']

export function Ask() {
  const { api } = usePh()
  const [q, setQ] = useState('')
  const [a, setA] = useState<AskAnswer | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function ask(text: string) {
    if (!text.trim() || busy) return
    setQ(text); setBusy(true); setError(''); setA(null)
    try { setA(await api.ask(text)) } catch (e) { setError(e instanceof TypeError ? 'No internet right now. Try again in a moment.' : (e as Error).message) }
    setBusy(false)
  }
  const show = (v: number) => a?.unit === '₹' ? rupees(v) : a?.unit ? `${Math.round(v * 10) / 10} ${a.unit}` : ''
  return (
    <Screen>
      <Back title="Ask" to="rooms" />
      <form onSubmit={e => { e.preventDefault(); ask(q) }} style={{ display: 'grid', gap: 10 }}>
        <input className="ph-field" value={q} onChange={e => setQ(e.target.value)} placeholder="Ask about your own records" aria-label="Your question" enterKeyHint="search" maxLength={300} />
        <button className="ph-btn ph-sky" disabled={busy || !q.trim()}>{busy ? 'Looking it up…' : 'Ask'}</button>
      </form>
      <div aria-live="polite" style={{ display: 'grid', gap: 18 }}>
        {error && <p className="ph-note">{error}</p>}
        {a && <div className="ph-block ph-sky ph-pop"><b className="ph-num" style={{ display: 'block', fontSize: 44, overflowWrap: 'anywhere' }}>{a.headline}</b><p style={{ marginTop: 10, fontWeight: 600 }}>{a.detail}</p></div>}
        {a && a.rows.length > 0 && <div className="ph-card" style={{ padding: '6px 20px' }}><div className="ph-list">{a.rows.map((r, i) => <div key={i} className="ph-between" style={{ alignItems: 'center' }}><span className="ph-grow1"><span className="ph-clip" style={{ display: 'block' }}>{r.title}</span><span className="ph-mu" style={{ fontSize: 14 }}>{new Date(`${r.date}T12:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span></span><b>{show(r.value)}</b></div>)}</div>{a.count > a.rows.length && <p className="ph-mu" style={{ padding: '10px 0', fontSize: 14 }}>and {a.count - a.rows.length} more, all counted above</p>}</div>}
      </div>
      {!a && !busy && TRY.map(t => <button key={t} type="button" className="ph-btn quiet" style={{ justifyContent: 'flex-start', textAlign: 'left', fontWeight: 600 }} onClick={() => ask(t)}>{t}</button>)}
    </Screen>
  )
}
