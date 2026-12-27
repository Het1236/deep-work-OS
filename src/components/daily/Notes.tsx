'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useWork } from '@/lib/daily/hooks'
import type { PlansApi } from '@/lib/daily/plans'
import type { Note } from '@/lib/types'
import { Page, Said, Waiting } from './Shell'

type Words = { title: string; content: string }

export default function Notes({ api }: { api: PlansApi }) {
  const { data, failed, busy, said, setSaid, load, run } = useWork(useCallback(() => api.notes(), [api]))
  const [open, setOpen] = useState<string | null>(null), [q, setQ] = useState('')
  const [edits, setEdits] = useState<Record<string, Words>>({}), [state, setState] = useState<'saved' | 'saving' | 'failed'>('saved')
  // Each note has its own waiting save, so moving to another note cannot drop the last one.
  const waiting = useRef(new Map<string, { t: ReturnType<typeof setTimeout>; words: Words }>()), sending = useRef(0)
  const send = useCallback(async (id: string) => {
    const w = waiting.current.get(id); if (!w) return true
    clearTimeout(w.t); waiting.current.delete(id); sending.current++
    try { await api.saveNote(id, w.words); if (--sending.current === 0 && !waiting.current.size) setState('saved'); return true }
    catch (e) { console.error(e); sending.current--; if (!waiting.current.has(id)) waiting.current.set(id, w); setState('failed'); return false }
  }, [api])
  useEffect(() => {
    const map = waiting.current, all = () => [...map.keys()].forEach(id => void send(id)), hidden = () => { if (document.visibilityState === 'hidden') all() }
    document.addEventListener('visibilitychange', hidden); window.addEventListener('online', all)
    return () => { document.removeEventListener('visibilitychange', hidden); window.removeEventListener('online', all); all() }
  }, [send])
  if (!data) return <Waiting failed={failed} what="notes" onRetry={() => void load()} />

  const words = (n: Note): Words => edits[n.id] ?? { title: n.title ?? '', content: n.content ?? '' }
  function type(n: Note, p: Partial<Words>) {
    const next = { ...words(n), ...p }
    setEdits(e => ({ ...e, [n.id]: next })); setState('saving')
    clearTimeout(waiting.current.get(n.id)?.t)
    waiting.current.set(n.id, { words: next, t: setTimeout(() => void send(n.id), 700) })
  }
  const find = q.trim().toLowerCase(), list = data.filter(n => !find || `${words(n).title} ${words(n).content}`.toLowerCase().includes(find)), note = data.find(n => n.id === open) ?? null
  async function add() { let id = ''; if (await run(async () => { id = (await api.addNote({ title: '', content: '', note_type: 'blueprint' })).id }, 'New note')) { setQ(''); setOpen(id) } }
  async function remove(n: Note) {
    clearTimeout(waiting.current.get(n.id)?.t); waiting.current.delete(n.id)
    const w = words(n)
    if (await run(() => api.deleteNote(n.id), 'Note deleted', () => void run(() => api.addNote({ ...w, note_type: n.note_type }), 'Note is back'))) { setOpen(null); if (!waiting.current.size) setState('saved') }
  }

  return (
    <Page>
      <header className="hm-head"><h1>Second Brain</h1><button type="button" className="hm-btn small" disabled={busy} onClick={() => void add()}>New note</button></header>
      {!data.length ? <p className="dy-empty">Nothing here yet. Write down a thought, a list or a way of doing something you want to remember.</p> :
        <div className={`dy-notes${note ? ' open' : ''}`}>
          <div className="dy-index">
            <input type="search" aria-label="Search notes" placeholder="Search notes" value={q} onChange={e => setQ(e.target.value)} />
            {list.map(n => { const w = words(n); return <button type="button" key={n.id} aria-pressed={n.id === open} onClick={() => setOpen(n.id)}><b>{w.title || 'Untitled'}</b><span>{w.content.trim() || 'Empty'}</span></button> })}
            {!list.length && <p className="hm-mu">No note has “{q.trim()}”.</p>}
          </div>
          {note ? <article className="dy-note">
            <div className="dy-row"><button type="button" className="dy-text left dy-back" onClick={() => setOpen(null)}>All notes</button><span role="status" className="hm-mu">{state === 'saving' ? 'Saving' : state === 'failed' ? <>Not saved yet. <button type="button" className="dy-text" onClick={() => [...waiting.current.keys()].forEach(id => void send(id))}>Try again</button></> : 'Saved'}</span><button type="button" className="dy-text" disabled={busy} onClick={() => void remove(note)}>Delete</button></div>
            <input aria-label="Title" className="dy-title" placeholder="Title" value={words(note).title} maxLength={200} onChange={e => type(note, { title: e.target.value })} />
            <textarea aria-label="Note" placeholder="Write here" value={words(note).content} onChange={e => type(note, { content: e.target.value })} />
          </article> : <p className="dy-empty dy-hint">Pick a note to read or change it.</p>}
        </div>}
      <Said said={said} onUndone={() => setSaid(null)} />
    </Page>
  )
}
