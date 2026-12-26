'use client'
import { useState } from 'react'

export default function AddTask({ busy, label, onAdd }: { busy: boolean; label: string; onAdd: (title: string) => Promise<boolean> }) {
  const [title, setTitle] = useState('')
  return (
    <form className="pn-add" onSubmit={async e => { e.preventDefault(); if (title.trim() && await onAdd(title.trim())) setTitle('') }}>
      <input value={title} onChange={e => setTitle(e.target.value)} aria-label={label} placeholder={label} maxLength={300} enterKeyHint="done" />
      <button className="hm-btn small" disabled={busy || !title.trim()}>Add</button>
    </form>
  )
}
