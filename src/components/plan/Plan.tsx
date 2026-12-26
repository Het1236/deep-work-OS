'use client'
// One page for tasks, the day and the month. The address holds the view, so links and the back button work.
import { useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { localYmd } from '@/lib/nutrition'
import { isOffline } from '@/lib/phone/api'
import { fit, inList, isDate, LISTS, monthOf, slotsFor, type List, type View } from '@/lib/plan/compute'
import type { BlockDraft, PlanApi, PlanData } from '@/lib/plan/api'
import type { PlannerBlock, Task } from '@/lib/types'
import BlockForm from './BlockForm'
import Day from './Day'
import Dialog from './Dialog'
import Lists from './Lists'
import Month from './Month'
import TaskForm from './TaskForm'
import '../phone/tokens.css'
import '../home/home.css'
import './plan.css'

type Go = { view?: View; date?: string; list?: List }
type Run = (work: () => Promise<unknown>, message: string, undo?: () => Promise<unknown>) => Promise<boolean>
export type PlanTools = {
  data: PlanData; date: string; today: string; busy: boolean; go: (g: Go) => void; run: Run
  add: (title: string, date: string | null) => Promise<boolean>; done: (t: Task) => void; edit: (t: Task) => void
  block: (b: BlockDraft & { id?: string }) => void; place: (t: Task, slot: number) => void; move: (b: PlannerBlock, start: number, end: number) => void
}
const VIEWS: [View, string][] = [['day', 'Day'], ['month', 'Month'], ['lists', 'Lists']]

export default function Plan({ api }: { api: PlanApi }) {
  const params = useSearchParams(), [today, setToday] = useState(localYmd)
  const asked = params.get('view'), day = params.get('date'), wanted = params.get('list')
  const view: View = asked === 'month' || asked === 'lists' ? asked : 'day', date = isDate(day) ? day : today
  const month = monthOf(date), from = month[0], to = month[month.length - 1]
  const [data, setData] = useState<PlanData | null>(null), [failed, setFailed] = useState(false), [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<{ text: string; undo?: () => Promise<unknown> } | null>(null)
  const [task, setTask] = useState<Task | null>(null), [block, setBlock] = useState<(BlockDraft & { id?: string }) | null>(null)
  const turn = useRef(0), working = useRef(false)

  const load = useCallback(async () => {
    const mine = ++turn.current
    try { const next = await api.load(from, to); if (mine === turn.current) { setData(next); setFailed(false) } }
    catch (e) { console.error(e); if (mine === turn.current) setFailed(true) }
  }, [api, from, to])
  useEffect(() => { void load() }, [load])
  useEffect(() => { const f = () => { if (document.visibilityState === 'visible') { setToday(localYmd()); void load() } }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f) }, [load])
  useEffect(() => { if (!said) return; const t = setTimeout(() => setSaid(null), said.undo ? 8000 : 5000); return () => clearTimeout(t) }, [said])

  const run: Run = async (work, text, undo) => {
    if (working.current) return false
    working.current = true; setBusy(true)
    try { await work(); await load(); setSaid({ text, undo }); return true }
    catch (e) { console.error(e); setSaid({ text: isOffline(e) ? 'No internet. Nothing was changed.' : 'That did not save. Try again.' }); void load(); return false }
    finally { working.current = false; setBusy(false) }
  }
  const go = (g: Go) => {
    const q = new URLSearchParams(window.location.search)
    for (const [k, v] of Object.entries(g)) q.set(k, v)
    if (q.get('date') === today) q.delete('date')
    window.history.pushState(null, '', `${window.location.pathname}${q.size ? `?${q}` : ''}`)
  }

  const ready = data && data.from <= from && data.to >= to
  const first: List = data && inList(data.tasks, 'inbox').length ? 'inbox' : 'next_action'
  const list = LISTS.find(l => l.key === wanted)?.key ?? first
  const tools: PlanTools | null = ready ? {
    data, date, today, busy, go, run,
    add: (title, on) => run(() => api.addTask(title, on), on ? 'Task added' : 'Added to your inbox'),
    done: t => void run(() => api.done(t.id, t.status !== 'done'), t.status === 'done' ? `${t.title} is open again` : `${t.title} is done`, () => api.done(t.id, t.status === 'done')),
    edit: setTask, block: setBlock,
    place: (t, slot) => void run(async () => {
      await api.addBlock({ block_date: date, ...fit(slot, slotsFor(t)), title: t.title, task_id: t.id, project_id: t.project_id, block_type: 'deep_work' })
      if (t.scheduled_date !== date && t.gtd_bucket !== 'waiting_for') await api.saveTask(t.id, { title: t.title, gtd_bucket: 'calendar', scheduled_date: date })
    }, `${t.title} has a time`),
    move: (b, start, end) => void run(() => api.saveBlock(b.id, { start_slot: start, end_slot: end }), 'Time changed', () => api.saveBlock(b.id, { start_slot: b.start_slot, end_slot: b.end_slot })),
  } : null
  const inbox = data ? inList(data.tasks, 'inbox').length : 0

  return (
    <div className="hm pn">
      <header className="hm-head pn-head">
        <h1>Plan</h1>
        <div className="pn-tabs" role="group" aria-label="View">{VIEWS.map(([k, label]) => <button type="button" key={k} aria-pressed={view === k} onClick={() => go({ view: k })}>{label}{k === 'lists' && inbox > 0 && <span className="pn-count" title={`${inbox} in your inbox`}>{inbox}</span>}</button>)}</div>
      </header>
      {!tools ? <div><p className="hm-wait" role="status">{failed ? 'Your plan did not load. Check your internet.' : 'Loading your plan'}</p>{failed && <button type="button" className="hm-btn" onClick={() => { setFailed(false); void load() }}>Try again</button>}</div>
        : view === 'month' ? <Month {...tools} /> : view === 'lists' ? <Lists key={list} list={list} api={api} {...tools} /> : <Day key={date} api={api} {...tools} />}
      {tools && task && <Dialog label="Task" onClose={() => setTask(null)}><TaskForm task={task} api={api} tools={tools} onDone={() => setTask(null)} /></Dialog>}
      {tools && block && <Dialog label="Time block" onClose={() => setBlock(null)}><BlockForm block={block} api={api} tools={tools} onDone={() => setBlock(null)} /></Dialog>}
      <div className="hm-said" role="status">{said && <span>{said.text}{said.undo && <button type="button" className="pn-undo" disabled={busy} onClick={() => { const undo = said.undo!; void run(undo, 'Undone') }}>Undo</button>}</span>}</div>
    </div>
  )
}
