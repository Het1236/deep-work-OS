'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { localYmd } from '@/lib/nutrition'
import { addDays, niceDate, weekday } from '@/lib/phone/compute'
import { draftOf, factLines, FEEL, lastDays, same, snippet, type Draft, type Facts } from '@/lib/daily/compute'
import { useReward, useWork } from '@/lib/daily/hooks'
import type { DailyApi } from '@/lib/daily/api'
import { Page, Said, Waiting } from './Shell'

const KEY = 'lifeos.journal.draft'
const kept = (): { me: string; date: string; draft: Draft } | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { return null } }

export default function Journal({ api, me }: { api: DailyApi; me: string }) {
  const today = localYmd()
  const { data, failed, busy, said, setSaid, load, run } = useWork(useCallback(() => api.journal(), [api]))
  const reward = useReward()
  // Words typed but not saved come back after a closed tab.
  const [mine, setMine] = useState<{ date: string; draft: Draft } | null>(() => { const k = kept(); return k?.me === me ? { date: k.date, draft: k.draft } : null })
  const [date, setDate] = useState(() => mine?.date ?? today), [all, setAll] = useState(false)
  const entry = useMemo(() => data?.find(e => e.entry_date === date) ?? null, [data, date])
  const draft = mine?.date === date ? mine.draft : draftOf(entry), dirty = !!data && !same(draft, draftOf(entry))
  useEffect(() => { try { if (dirty) localStorage.setItem(KEY, JSON.stringify({ me, date, draft })); else if (data) localStorage.removeItem(KEY) } catch { /* private window */ } }, [dirty, draft, date, me, data])
  if (!data) return <Waiting failed={failed} what="journal" onRetry={() => void load()} />

  const change = (p: Partial<Draft>) => setMine({ date, draft: { ...draft, ...p } })
  async function save(): Promise<boolean> {
    const first = !entry, closing = draft.closed && !entry?.shutdown_done
    if (!await run(() => api.write(date, draft), `${date === today ? 'Today' : niceDate(date)} is saved`)) return false
    setMine(null)
    if (first) await reward('journal_entry', 'Journal', { entryDate: date })
    if (closing) await reward('shutdown_ritual', 'Day closed', { entryDate: date })
    return true
  }
  // Moving to another day saves this one first, so nothing typed is lost or lands on the wrong day.
  async function go(to: string) { if (to === date || to > today || !/^\d{4}-\d\d-\d\d$/.test(to)) return; if (dirty && !await save()) return; setMine(null); setDate(to) }

  const strip = date > addDays(today, -14) ? lastDays(today, 14) : lastDays(addDays(date, 7) > today ? today : addDays(date, 7), 14)
  const past = data.filter(e => e.entry_date !== date), name = date === today ? 'Today' : `${weekday(date)}, ${niceDate(date)}`
  const text = (label: string, k: 'wins' | 'tomorrow' | 'g1' | 'g2' | 'g3', hint: string) => <label>{label}<input value={draft[k]} maxLength={400} placeholder={hint} onChange={e => change({ [k]: e.target.value })} /></label>

  return (
    <Page>
      <header className="hm-head"><h1>Journal</h1><label className="dy-goto">Go to a day<input type="date" value={date} max={today} disabled={busy} onChange={e => void go(e.target.value)} /></label></header>
      <nav aria-label="Days" className="dy-strip">{strip.map(d => { const e = data.find(x => x.entry_date === d); return <button type="button" key={d} aria-pressed={d === date} disabled={busy} aria-label={`${weekday(d)} ${niceDate(d)}, ${e ? e.energy_score ? `felt ${FEEL[e.energy_score].toLowerCase()}` : 'written' : 'nothing written'}`} onClick={() => void go(d)}><span>{weekday(d).slice(0, 2)}</span><b>{Number(d.slice(8))}</b><i className={e ? 'on' : ''} style={{ height: `${e ? 6 + (e.energy_score ?? 1) * 4 : 4}px` }} /></button> })}</nav>
      <div className="dy-two">
        <form className="dy-write" onSubmit={e => { e.preventDefault(); void save() }}>
          <h2>{name}</h2>
          <fieldset><legend>How did the day feel?</legend><div className="hm-chips">{FEEL.slice(1).map((f, i) => <button type="button" key={f} className="hm-btn small quiet" aria-pressed={draft.energy === i + 1} onClick={() => change({ energy: draft.energy === i + 1 ? null : i + 1 })}>{f}</button>)}</div></fieldset>
          <label>What happened?<textarea rows={6} value={draft.reflection} placeholder="A few lines is plenty" onChange={e => change({ reflection: e.target.value })} /></label>
          {text('Best part of the day', 'wins', 'Something that went well')}
          <fieldset className="dy-three"><legend>Grateful for</legend>{(['g1', 'g2', 'g3'] as const).map((k, i) => <input key={k} aria-label={`Grateful for, ${i + 1}`} value={draft[k]} maxLength={400} onChange={e => change({ [k]: e.target.value })} />)}</fieldset>
          {text('First thing the next day', 'tomorrow', 'One thing to start with')}
          <label className="hm-check"><input type="checkbox" checked={draft.closed} onChange={e => change({ closed: e.target.checked })} /><span>I finished work for the day</span></label>
          <div className="hm-chips dy-save"><button type="submit" className="hm-btn" disabled={busy || !dirty}>{busy ? 'Saving' : dirty ? 'Save' : entry ? 'Saved' : 'Nothing to save yet'}</button>{dirty && <button type="button" className="hm-btn quiet" disabled={busy} onClick={() => setMine(null)}>Undo changes</button>}</div>
        </form>
        <aside className="dy-side">
          <DayFacts key={date} api={api} date={date} />
          {past.length > 0 && <section className="hm-stack"><h2>Earlier days</h2>{(all ? past : past.slice(0, 6)).map(e => <button type="button" key={e.id} className="dy-past" disabled={busy} onClick={() => void go(e.entry_date)}><b>{niceDate(e.entry_date)}{e.entry_date.slice(0, 4) !== today.slice(0, 4) && ` ${e.entry_date.slice(0, 4)}`}</b><span>{snippet(e)}</span></button>)}{past.length > 6 && <button type="button" className="dy-text left" onClick={() => setAll(a => !a)}>{all ? 'Show fewer' : `Show all ${past.length}`}</button>}</section>}
        </aside>
      </div>
      <Said said={said} onUndone={() => setSaid(null)} />
    </Page>
  )
}

function DayFacts({ api, date }: { api: DailyApi; date: string }) {
  const [facts, setFacts] = useState<Facts | null | 'failed'>(null)
  useEffect(() => { let on = true; api.facts(date).then(f => { if (on) setFacts(f) }, e => { console.error(e); if (on) setFacts('failed') }); return () => { on = false } }, [api, date])
  const lines = facts && facts !== 'failed' ? factLines(facts) : []
  return <section className="dy-facts"><h2>What was recorded</h2>{!facts ? <p>Looking</p> : facts === 'failed' ? <p>This did not load.</p> : lines.length ? <ul>{lines.map(l => <li key={l}>{l}</li>)}</ul> : <p>Nothing else was recorded that day.</p>}</section>
}
