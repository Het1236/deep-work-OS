'use client'
import Link from 'next/link'
import { useState } from 'react'
import { niceDate } from '@/lib/phone/compute'
import { inList, LISTS, type List } from '@/lib/plan/compute'
import type { PlanApi } from '@/lib/plan/api'
import type { Task } from '@/lib/types'
import AddTask from './AddTask'
import TaskForm from './TaskForm'
import type { PlanTools } from './Plan'

const daysSince = (iso: string) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 864e5))

export default function Lists({ list, api, ...tools }: PlanTools & { list: List; api: PlanApi }) {
  const { data, today, busy, go, add, done, edit } = tools
  const [place, setPlace] = useState(''), [energy, setEnergy] = useState(''), [time, setTime] = useState('')
  const every = inList(data.tasks, list), filter = list === 'next_action' && every.length > 1
  const tasks = filter ? every.filter(t => (!place || t.context_id === place) && (!energy || t.energy_level === energy) && (!time || (t.time_estimate_minutes !== null && t.time_estimate_minutes <= Number(time)))) : every
  const note = (t: Task) => [
    list === 'calendar' && t.scheduled_date && (t.scheduled_date < today ? `Late, from ${niceDate(t.scheduled_date)}` : t.scheduled_date === today ? 'Today' : niceDate(t.scheduled_date)),
    list === 'waiting_for' && `Waiting for ${t.waiting_for_who ?? 'someone'}${t.waiting_since ? `, ${daysSince(t.waiting_since)} days` : ''}`,
    list === 'next_action' && data.contexts.find(c => c.id === t.context_id)?.name.replace(/^@/, ''),
    list === 'next_action' && t.energy_level && `${t.energy_level} energy`,
    (list === 'next_action' || list === 'calendar') && t.time_estimate_minutes && `${t.time_estimate_minutes} min`,
    data.projects.find(p => p.id === t.project_id)?.title,
  ].filter(Boolean).join(', ')

  return <>
    <div className="hm-between">
      <div className="hm-chips" role="group" aria-label="List">{LISTS.map(l => { const n = inList(data.tasks, l.key).length; return <button type="button" key={l.key} className="hm-btn quiet small" aria-pressed={l.key === list} onClick={() => go({ list: l.key })}>{l.label}{n > 0 && ` ${n}`}</button> })}</div>
      <Link href="/plan/review">Weekly review</Link>
    </div>
    <div className="pn-lists">
      <AddTask busy={busy} label="Add to your inbox" onAdd={t => add(t, null)} />
      {filter && <div className="pn-filters">
        {data.contexts.length > 0 && <label>Where you are<select className="hm-select" value={place} onChange={e => setPlace(e.target.value)}><option value="">Anywhere</option>{data.contexts.map(c => <option key={c.id} value={c.id}>{c.name.replace(/^@/, '')}</option>)}</select></label>}
        <label>Your energy<select className="hm-select" value={energy} onChange={e => setEnergy(e.target.value)}><option value="">Any</option><option value="high">High</option><option value="low">Low</option></select></label>
        <label>Time you have<select className="hm-select" value={time} onChange={e => setTime(e.target.value)}><option value="">Any</option><option value="2">2 minutes</option><option value="15">15 minutes</option><option value="60">1 hour</option></select></label>
      </div>}
      {list === 'inbox' && tasks[0] && <section aria-label="Sort your inbox" className="pn-sort">
        <h2>{tasks.length === 1 ? 'One thing to sort' : `${tasks.length} things to sort`}</h2>
        <TaskForm key={tasks[0].id} task={tasks[0]} api={api} tools={tools} sorting />
      </section>}
      {!tasks.length ? <p className="hm-mu">{every.length ? 'No task fits that.' : LISTS.find(l => l.key === list)!.empty}</p>
        : <ul>{(list === 'inbox' ? tasks.slice(1) : tasks).map(t => <li key={t.id} className="pn-task">
          {list !== 'reference' && <input type="checkbox" checked={false} disabled={busy} onChange={() => done(t)} aria-label={`${t.title} is done`} />}
          <button type="button" className="pn-title" onClick={() => edit(t)}>{t.title}{note(t) && <small>{note(t)}</small>}</button>
        </li>)}</ul>}
    </div>
  </>
}
