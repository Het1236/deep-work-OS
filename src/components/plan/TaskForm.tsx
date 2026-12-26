'use client'
// One form for every task: sort it out of the inbox, move it, date it, change it or delete it.
import { useState } from 'react'
import { LISTS, listOf, type List } from '@/lib/plan/compute'
import type { PlanApi, TaskPatch } from '@/lib/plan/api'
import type { Task } from '@/lib/types'
import type { PlanTools } from './Plan'

export default function TaskForm({ task, api, tools, sorting = false, onDone }: { task: Task; api: PlanApi; tools: PlanTools; sorting?: boolean; onDone?: () => void }) {
  const { data, busy, run, today } = tools
  const at = listOf(task) as List
  const [title, setTitle] = useState(task.title), [to, setTo] = useState<List | 'project'>(sorting ? 'next_action' : at)
  const [date, setDate] = useState(task.scheduled_date ?? today), [who, setWho] = useState(task.waiting_for_who ?? '')
  const [place, setPlace] = useState(task.context_id ?? ''), [energy, setEnergy] = useState(task.energy_level ?? ''), [mins, setMins] = useState(task.time_estimate_minutes ? String(task.time_estimate_minutes) : '')
  const [project, setProject] = useState(task.project_id ?? ''), [sure, setSure] = useState(false)
  const active = to === 'next_action' || to === 'calendar'
  const projects = data.projects.filter(p => p.id === task.project_id || (p.status !== 'archived' && p.status !== 'done'))

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const name = title.trim()
    if (!name) return
    const patch: TaskPatch = {
      title: name, gtd_bucket: to === 'project' ? 'next_action' : to, project_id: project || null,
      // A date set while waiting for someone stays. Every other list but the dated one has none.
      scheduled_date: to === 'calendar' ? date : to === 'waiting_for' ? task.scheduled_date : null,
      waiting_for_who: to === 'waiting_for' ? who.trim() || null : null,
      waiting_since: to === 'waiting_for' ? task.waiting_since ?? new Date().toISOString() : null,
      ...(active ? { context_id: place || null, energy_level: (energy || null) as Task['energy_level'], time_estimate_minutes: Math.round(Number(mins)) > 0 ? Math.round(Number(mins)) : null } : {}),
    }
    const label = to === 'project' ? `${name} is a project now` : to === at ? 'Task saved' : `Moved to ${LISTS.find(l => l.key === to)!.label}`
    if (await run(async () => {
      if (to === 'project') patch.project_id = await api.addProject(name)
      await api.saveTask(task.id, patch)
    }, label)) onDone?.()
  }

  return (
    <form className="pn-form" onSubmit={save}>
      <label>{sorting ? 'What needs doing?' : 'Task'}<input value={title} onChange={e => setTitle(e.target.value)} maxLength={300} required /></label>
      <fieldset>
        <legend>{sorting ? 'Where does it go?' : 'List'}</legend>
        <div className="hm-chips">
          {LISTS.filter(l => !sorting || l.key !== 'inbox').map(l => <button type="button" key={l.key} className="hm-btn quiet small" aria-pressed={to === l.key} onClick={() => setTo(l.key)}>{l.label}</button>)}
          <button type="button" className="hm-btn quiet small" aria-pressed={to === 'project'} onClick={() => setTo('project')}>New project</button>
        </div>
      </fieldset>
      {to === 'project' && <p className="hm-mu">Makes a project with this name and puts this task in it as the first step.</p>}
      {to === 'calendar' && <label>Date<input type="date" value={date} onChange={e => setDate(e.target.value)} required /></label>}
      {to === 'waiting_for' && <label>Who are you waiting for?<input value={who} onChange={e => setWho(e.target.value)} maxLength={120} /></label>}
      {active && <div className="pn-fields">
        <label>Minutes it takes<input type="number" min="1" max="1440" inputMode="numeric" value={mins} onChange={e => setMins(e.target.value)} /></label>
        <label>Energy<select value={energy} onChange={e => setEnergy(e.target.value)}><option value="">Any</option><option value="high">High</option><option value="low">Low</option></select></label>
        {data.contexts.length > 0 && <label>Place<select value={place} onChange={e => setPlace(e.target.value)}><option value="">Anywhere</option>{data.contexts.map(c => <option key={c.id} value={c.id}>{c.name.replace(/^@/, '')}</option>)}</select></label>}
        {projects.length > 0 && <label>Project<select value={project} onChange={e => setProject(e.target.value)}><option value="">None</option>{projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select></label>}
      </div>}
      <div className="hm-chips">
        <button className="hm-btn" disabled={busy || !title.trim()}>Save</button>
        {to !== 'reference' && <button type="button" className="hm-btn quiet" disabled={busy} onClick={() => { tools.done(task); onDone?.() }}>Already done</button>}
        <button type="button" className="hm-btn quiet" disabled={busy} onClick={async () => { if (!sure) return setSure(true); if (await run(() => api.removeTask(task.id), 'Task deleted')) onDone?.() }}>{sure ? 'Yes, delete for good' : 'Delete'}</button>
      </div>
    </form>
  )
}
