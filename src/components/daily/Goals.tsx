'use client'
import Link from 'next/link'
import { useCallback, useState } from 'react'
import Dialog from '@/components/plan/Dialog'
import { dueText, progress } from '@/lib/daily/compute'
import { useWork } from '@/lib/daily/hooks'
import type { GoalPatch, PlansApi, Self } from '@/lib/daily/plans'
import { localYmd } from '@/lib/nutrition'
import type { Goal, Project } from '@/lib/types'
import { Page, Said, Waiting } from './Shell'

const STEPS = [['aspirational', 'Not started'], ['developing', 'Working on it'], ['integrated', 'Reached']] as const

export default function Goals({ api }: { api: PlansApi }) {
  const { data, failed, busy, said, setSaid, load, run } = useWork(useCallback(() => api.goals(), [api]))
  const [edit, setEdit] = useState<Goal | 'new' | null>(null), [self, setSelf] = useState<Self | null>(null)
  if (!data) return <Waiting failed={failed} what="goals" onRetry={() => void load()} />
  const today = localYmd(), going = data.goals.filter(g => g.status !== 'integrated').sort((a, b) => Number(b.is_domino_goal) - Number(a.is_domino_goal)), reached = data.goals.filter(g => g.status === 'integrated')
  const slide = (g: Goal, n: number) => run(() => api.saveGoal(g.id, { progress_pct: n, ...(g.status === 'aspirational' && n > 0 ? { status: 'developing' } : {}) }), `${g.title} is at ${n}%`)

  return (
    <Page>
      <header className="hm-head"><h1>Goals</h1><button type="button" className="hm-btn small" onClick={() => setEdit('new')}>New goal</button></header>
      {!data.goals.length && <p className="dy-empty">No goals yet. Name one thing that would make this year worth it.</p>}
      <div className="dy-goals">{going.map(g => <GoalCard key={`${g.id}-${g.progress_pct}`} goal={g} projects={data.projects.filter(p => p.goal_id === g.id)} today={today} busy={busy} onSlide={n => void slide(g, n)} onEdit={() => setEdit(g)} />)}</div>
      {reached.length > 0 && <section className="hm-stack"><h2>Reached</h2>{reached.map(g => <div key={g.id} className="dy-row"><b>{g.title}</b><button type="button" className="dy-text" aria-label={`Edit ${g.title}`} onClick={() => setEdit(g)}>Edit</button></div>)}</section>}
      <section className="dy-self" aria-label="Who you want to be">
        <div className="dy-row"><h2>Who you want to be</h2>{!self && <button type="button" className="dy-text" onClick={() => setSelf(data.self)}>Edit</button>}</div>
        {self ? <form className="dy-write" onSubmit={async e => { e.preventDefault(); if (self.identity.trim() && await run(() => api.saveSelf(self), 'Saved')) setSelf(null) }}>
          <label>In a sentence or two<textarea rows={3} required value={self.identity} onChange={e => setSelf({ ...self, identity: e.target.value })} /></label>
          <label>What you stand by<textarea rows={3} value={self.values} onChange={e => setSelf({ ...self, values: e.target.value })} /></label>
          <label>What pulls you off course<textarea rows={3} value={self.traps} onChange={e => setSelf({ ...self, traps: e.target.value })} /></label>
          <div className="hm-chips"><button type="submit" className="hm-btn small" disabled={busy || !self.identity.trim()}>Save</button><button type="button" className="hm-btn quiet small" onClick={() => setSelf(null)}>Cancel</button></div>
        </form> : <><p className="dy-identity">{data.self.identity || 'Not written yet.'}</p>
          <div className="dy-pair">{data.self.values && <div><h3>What you stand by</h3><p>{data.self.values}</p></div>}{data.self.traps && <div><h3>What pulls you off course</h3><p>{data.self.traps}</p></div>}</div></>}
      </section>
      {edit && <GoalForm key={edit === 'new' ? 'new' : edit.id} was={edit === 'new' ? null : edit} busy={busy} said={said?.text ?? ''} onClose={() => setEdit(null)}
        onSave={async (p, main) => { if (await run(() => api.saveGoal(edit === 'new' ? null : edit.id, p, main), edit === 'new' ? 'Goal added' : 'Goal saved')) setEdit(null) }}
        onDelete={async id => { if (await run(() => api.deleteGoal(id), 'Goal deleted')) setEdit(null) }} />}
      <Said said={said} onUndone={() => setSaid(null)} />
    </Page>
  )
}

function GoalCard({ goal: g, projects, today, busy, onSlide, onEdit }: { goal: Goal; projects: Project[]; today: string; busy: boolean; onSlide: (n: number) => void; onEdit: () => void }) {
  const was = Math.round(Number(g.progress_pct) || 0), [n, setN] = useState(was), due = dueText(g.target_date, today)
  const save = () => { if (n !== was && !busy) onSlide(n) }
  return <article className={`dy-goal${g.is_domino_goal ? ' main' : ''}`} style={{ '--p': `${n}%` } as React.CSSProperties}>
    <div className="dy-row"><p className="hm-mu">{[g.is_domino_goal ? 'Main goal' : '', g.life_area ?? '', due?.text ?? ''].filter(Boolean).join(', ') || STEPS.find(s => s[0] === g.status)?.[1]}</p><button type="button" className="dy-text" aria-label={`Edit ${g.title}`} onClick={onEdit}>Edit</button></div>
    <h2>{g.title}</h2>
    {(g.solution || g.problem) && <p>{g.solution || g.problem}</p>}
    {projects.map(p => { const x = progress(p.tasks); return <Link key={p.id} href="/projects" className="dy-linked"><span>{p.title}</span><b>{x.total ? `${x.done} of ${x.total} tasks` : 'No tasks yet'}</b></Link> })}
    <div className="dy-slide"><b className="hm-num">{n}%</b><input type="range" min="0" max="100" step="5" value={n} aria-label={`Progress on ${g.title}`} onChange={e => setN(Number(e.target.value))} onPointerUp={save} onKeyUp={save} onBlur={save} /></div>
  </article>
}

function GoalForm({ was, busy, said, onSave, onDelete, onClose }: { was: Goal | null; busy: boolean; said: string; onSave: (p: GoalPatch, main: boolean) => void; onDelete: (id: string) => void; onClose: () => void }) {
  const [f, setF] = useState({ title: was?.title ?? '', why: was?.problem ?? '', how: was?.solution ?? '', area: was?.life_area ?? '', date: was?.target_date ?? '', status: was?.status ?? 'developing', main: was?.is_domino_goal ?? false }), [sure, setSure] = useState(false)
  const t = (s: string) => s.trim() || null
  return <Dialog label={was ? 'Edit goal' : 'New goal'} onClose={onClose}><form className="dy" onSubmit={e => { e.preventDefault(); if (f.title.trim()) onSave({ title: f.title.trim(), problem: t(f.why), solution: t(f.how), life_area: t(f.area), target_date: f.date || null, status: f.status, ...(f.status === 'integrated' && was?.status !== 'integrated' ? { progress_pct: 100 } : {}) }, f.main) }}>
    <h2>{was ? 'Edit goal' : 'New goal'}</h2>
    <label>What do you want to reach?<input autoFocus required maxLength={200} value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
    <label>What is in the way?<textarea rows={2} value={f.why} onChange={e => setF({ ...f, why: e.target.value })} /></label>
    <label>How will you get there?<textarea rows={2} value={f.how} onChange={e => setF({ ...f, how: e.target.value })} /></label>
    <div className="dy-pair"><label>Part of life<input value={f.area} maxLength={60} placeholder="Study" onChange={e => setF({ ...f, area: e.target.value })} /></label><label>By when<input type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></label></div>
    <fieldset><legend>Where it stands</legend><div className="hm-chips">{STEPS.map(([v, l]) => <button type="button" key={v} className="hm-btn small quiet" aria-pressed={f.status === v} onClick={() => setF({ ...f, status: v })}>{l}</button>)}</div></fieldset>
    <label className="hm-check"><input type="checkbox" checked={f.main} onChange={e => setF({ ...f, main: e.target.checked })} /><span>This is my main goal</span></label>
    {said && <p role="alert"><b>{said}</b></p>}
    <div className="hm-chips"><button type="submit" className="hm-btn" disabled={busy || !f.title.trim()}>{was ? 'Save goal' : 'Add goal'}</button><button type="button" className="hm-btn quiet" onClick={onClose}>Cancel</button>{was && <button type="button" className="hm-btn quiet" disabled={busy} onClick={() => sure ? onDelete(was.id) : setSure(true)}>{sure ? 'Click again to delete it' : 'Delete goal'}</button>}</div>
  </form></Dialog>
}
