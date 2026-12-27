'use client'
import Link from 'next/link'
import { useCallback, useState } from 'react'
import Dialog from '@/components/plan/Dialog'
import { dueText, progress } from '@/lib/daily/compute'
import { useWork } from '@/lib/daily/hooks'
import type { PlansApi, ProjectPatch } from '@/lib/daily/plans'
import { localYmd } from '@/lib/nutrition'
import type { Goal, Project } from '@/lib/types'
import { Page, Said, Waiting } from './Shell'

const GROUPS = [['active', 'Working on'], ['upcoming', 'Up next'], ['someday', 'Someday'], ['done', 'Finished'], ['archived', 'Put away']] as const
const MOST = 3

export default function Projects({ api }: { api: PlansApi }) {
  const { data, failed, busy, said, setSaid, load, run } = useWork(useCallback(() => api.projects(), [api]))
  const [open, setOpen] = useState<string | null>(null), [old, setOld] = useState(false)
  if (!data) return <Waiting failed={failed} what="projects" onRetry={() => void load()} />
  const today = localYmd(), project = data.projects.find(p => p.id === open), ended = data.projects.filter(p => p.status === 'done' || p.status === 'archived').length
  async function save(id: string | null, p: ProjectPatch) {
    const was = data!.projects.find(x => x.id === id)
    if (p.status === 'active' && was?.status !== 'active' && data!.projects.filter(x => x.status === 'active').length >= MOST) { setSaid({ text: `You are already working on ${MOST} projects. Finish or move one first.` }); return }
    if (await run(() => api.saveProject(id, p), id ? 'Project saved' : `${p.title} added`)) setOpen(null)
  }
  return (
    <Page>
      <header className="hm-head"><h1>Projects</h1><button type="button" className="hm-btn small" onClick={() => setOpen('new')}>New project</button></header>
      {!data.projects.length && <p className="dy-empty">No projects yet. A project is anything that needs more than one step.</p>}
      {GROUPS.map(([status, label]) => {
        const list = data.projects.filter(p => p.status === status).sort((a, b) => (a.target_date ?? '9').localeCompare(b.target_date ?? '9') || (b.ice_score ?? 0) - (a.ice_score ?? 0)), past = status === 'done' || status === 'archived'
        if (!list.length || (past && !old)) return null
        return <section key={status} className="hm-stack" aria-label={label}><h2>{label}</h2><div className="dy-projects">{list.map(p => <Card key={p.id} project={p} goal={data.goals.find(g => g.id === p.goal_id)} today={today} busy={busy} onOpen={() => setOpen(p.id)} onTick={(id, title) => void run(() => api.tickTask(id, true), `${title} is done`, () => void run(() => api.tickTask(id, false), `${title} is not done`))} />)}</div></section>
      })}
      {ended > 0 && <button type="button" className="dy-text left" aria-expanded={old} onClick={() => setOld(o => !o)}>{old ? 'Hide finished projects' : `Show ${ended} finished`}</button>}
      <p className="hm-mu">Tasks for today live on <Link href="/plan">Plan</Link></p>
      {(project || open === 'new') && <Form key={open} was={project ?? null} goals={data.goals} busy={busy} said={said?.text ?? ''} onClose={() => setOpen(null)} onSave={p => void save(project?.id ?? null, p)} onAdd={(title) => run(() => api.addTask(project!.id, title), `${title} added`)} onTick={(id, done) => void run(() => api.tickTask(id, done), done ? 'Task done' : 'Task is open again')} />}
      <Said said={said} onUndone={() => setSaid(null)} />
    </Page>
  )
}

function Card({ project: p, goal, today, busy, onOpen, onTick }: { project: Project; goal?: Goal; today: string; busy: boolean; onOpen: () => void; onTick: (id: string, title: string) => void }) {
  const x = progress(p.tasks), next = p.tasks?.find(t => t.status !== 'done'), past = p.status === 'done' || p.status === 'archived', due = past ? null : dueText(p.target_date, today)
  return <article className={`dy-project${p.status === 'active' ? ' on' : ''}`}>
    <div className="dy-row"><p className="hm-mu">{x.total ? `${x.done} of ${x.total} tasks done` : 'No tasks yet'}</p>{due && <b className={due.late ? 'late' : ''}>{due.text}</b>}</div>
    <button type="button" className="dy-open" onClick={onOpen}>{p.title}</button>
    {p.description && <p>{p.description}</p>}
    {goal && <p className="hm-mu">Towards: {goal.title}</p>}
    <div className="dy-bar"><i style={{ width: `${x.total ? x.done / x.total * 100 : 0}%` }} /></div>
    {!past && (next ? <label className="hm-check"><input type="checkbox" checked={false} disabled={busy} onChange={() => onTick(next.id, next.title)} /><span>{next.title}</span></label> : <button type="button" className="dy-text left" onClick={onOpen}>{x.total ? 'All done. Add a step or finish it' : 'Add the first step'}</button>)}
  </article>
}

function Form({ was, goals, busy, said, onSave, onAdd, onTick, onClose }: { was: Project | null; goals: Goal[]; busy: boolean; said: string; onSave: (p: ProjectPatch) => void; onAdd: (title: string) => Promise<boolean>; onTick: (id: string, done: boolean) => void; onClose: () => void }) {
  const [f, setF] = useState({ title: was?.title ?? '', description: was?.description ?? '', status: was?.status ?? 'upcoming' as Project['status'], date: was?.target_date ?? '', goal: was?.goal_id ?? '', purpose: was?.purpose ?? '', vision: was?.vision ?? '', principles: was?.principles ?? '', i: was?.ice_impact ?? 5, c: was?.ice_confidence ?? 5, e: was?.ice_ease ?? 5 })
  const [step, setStep] = useState(''), t = (s: string) => s.trim() || null
  async function add() { if (step.trim() && await onAdd(step.trim())) setStep('') }
  const rate = (label: string, k: 'i' | 'c' | 'e') => <label>{label}, {f[k]}<input type="range" min="1" max="10" value={f[k]} onChange={e => setF({ ...f, [k]: Number(e.target.value) })} /></label>
  return <Dialog label={was ? 'Edit project' : 'New project'} onClose={onClose}><form className="dy" onSubmit={e => { e.preventDefault(); if (f.title.trim()) onSave({ title: f.title.trim(), description: t(f.description), status: f.status, target_date: f.date || null, goal_id: f.goal || null, purpose: t(f.purpose), vision: t(f.vision), principles: t(f.principles), ice_impact: f.i, ice_confidence: f.c, ice_ease: f.e, ice_score: (f.i + f.c + f.e) / 3 }) }}>
    <h2>{was ? 'Edit project' : 'New project'}</h2>
    <label>Name<input required autoFocus={!was} maxLength={200} value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
    {was && <fieldset><legend>Steps</legend>
      {[...(was.tasks ?? [])].sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done')).map(k => <label key={k.id} className="hm-check"><input type="checkbox" checked={k.status === 'done'} disabled={busy} onChange={e => onTick(k.id, e.target.checked)} /><span>{k.title}</span></label>)}
      <div className="dy-add"><input aria-label="New step" placeholder="Add a step" maxLength={300} value={step} onChange={e => setStep(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void add() } }} /><button type="button" className="hm-btn quiet small" disabled={busy || !step.trim()} onClick={() => void add()}>Add</button></div>
    </fieldset>}
    <label>About<textarea rows={2} value={f.description} onChange={e => setF({ ...f, description: e.target.value })} /></label>
    <fieldset><legend>Where it stands</legend><div className="hm-chips">{GROUPS.map(([v, l]) => <button type="button" key={v} className="hm-btn small quiet" aria-pressed={f.status === v} onClick={() => setF({ ...f, status: v })}>{l}</button>)}</div></fieldset>
    <div className="dy-pair"><label>Finish by<input type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></label><label>Goal<select value={f.goal} onChange={e => setF({ ...f, goal: e.target.value })}><option value="">None</option>{goals.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}</select></label></div>
    <details><summary>Think it through</summary><div className="dy-write">
      <label>Why do it?<textarea rows={2} value={f.purpose} onChange={e => setF({ ...f, purpose: e.target.value })} /></label>
      <label>What does done look like?<textarea rows={2} value={f.vision} onChange={e => setF({ ...f, vision: e.target.value })} /></label>
      <label>Rules to keep<textarea rows={2} value={f.principles} onChange={e => setF({ ...f, principles: e.target.value })} /></label>
      {rate('How much it matters', 'i')}{rate('How sure you are', 'c')}{rate('How easy it is', 'e')}
    </div></details>
    {said && <p role="alert"><b>{said}</b></p>}
    <div className="hm-chips"><button type="submit" className="hm-btn" disabled={busy || !f.title.trim()}>{was ? 'Save project' : 'Add project'}</button><button type="button" className="hm-btn quiet" onClick={onClose}>Cancel</button></div>
  </form></Dialog>
}
