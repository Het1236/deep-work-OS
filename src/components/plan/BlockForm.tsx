'use client'
import Link from 'next/link'
import { useState } from 'react'
import { clock } from '@/lib/phone/compute'
import { fit, KINDS, length } from '@/lib/plan/compute'
import type { BlockDraft, PlanApi } from '@/lib/plan/api'
import type { PlanTools } from './Plan'

const NEW = 'new'
export default function BlockForm({ block, api, tools, onDone }: { block: BlockDraft & { id?: string }; api: PlanApi; tools: PlanTools; onDone: () => void }) {
  const { data, busy, run } = tools, { id, ...was } = block
  const [title, setTitle] = useState(was.title), [kind, setKind] = useState(was.block_type), [start, setStart] = useState(was.start_slot), [end, setEnd] = useState(was.end_slot)
  const [task, setTask] = useState(was.task_id ?? ''), [project, setProject] = useState(was.project_id ?? '')
  const tasks = data.tasks.filter(t => t.id === was.task_id || (t.status !== 'done' && t.gtd_bucket !== 'reference' && t.gtd_bucket !== 'someday'))
  const linked = tasks.find(t => t.id === task), name = title.trim() || linked?.title || ''

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (await run(async () => {
      const task_id = task === NEW ? (await api.addTask(name, was.block_date)).id : task || null
      const next: BlockDraft = { block_date: was.block_date, start_slot: start, end_slot: end, title: name, block_type: kind, task_id, project_id: project || null }
      await (id ? api.saveBlock(id, next) : api.addBlock(next))
    }, id ? 'Block saved' : 'Block added')) onDone()
  }
  return (
    <form className="pn-form" onSubmit={save}>
      <label>What is this time for?<input value={title} onChange={e => setTitle(e.target.value)} placeholder={linked?.title} maxLength={200} required={!linked} /></label>
      <div className="pn-fields">
        <label>From<select value={start} onChange={e => { const s = Number(e.target.value), f = fit(s, end - start); setStart(s); setEnd(f.start_slot === s ? f.end_slot : 48) }}>{Array.from({ length: 48 }, (_, s) => <option key={s} value={s}>{clock(s / 2)}</option>)}</select></label>
        <label>To<select value={end} onChange={e => setEnd(Number(e.target.value))}>{Array.from({ length: 48 - start }, (_, i) => start + i + 1).map(s => <option key={s} value={s}>{s === 48 ? 'Midnight' : clock(s / 2)} ({length(s - start)})</option>)}</select></label>
      </div>
      <fieldset><legend>Kind</legend><div className="hm-chips">{KINDS.map(k => <button type="button" key={k.key} className="hm-btn quiet small" aria-pressed={kind === k.key} onClick={() => setKind(k.key)}>{k.label}</button>)}</div></fieldset>
      <div className="pn-fields">
        <label>Task<select value={task} onChange={e => setTask(e.target.value)}><option value="">None</option><option value={NEW} disabled={!title.trim()}>Add this as a new task</option>{tasks.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}</select></label>
        <label>Project<select value={project} onChange={e => setProject(e.target.value)}><option value="">None</option>{data.projects.filter(p => p.id === was.project_id || (p.status !== 'archived' && p.status !== 'done')).map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select></label>
      </div>
      <div className="hm-chips">
        <button className="hm-btn" disabled={busy || !name}>{id ? 'Save' : 'Add block'}</button>
        {id && <Link className="hm-btn quiet pn-link" href={`/timer?${new URLSearchParams({ taskId: was.task_id ?? '', projectId: was.project_id ?? '', label: was.title })}`}>Focus on this</Link>}
        {id && <button type="button" className="hm-btn quiet" disabled={busy} onClick={async () => { if (await run(() => api.removeBlock(id), 'Block deleted', () => api.addBlock(was))) onDone() }}>Delete</button>}
      </div>
    </form>
  )
}
