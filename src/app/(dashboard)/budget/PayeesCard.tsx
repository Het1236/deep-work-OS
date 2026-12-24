'use client'

// Name a payee once, and every payment to them is sorted, past and future.
// Modal is portaled (transformed ancestors trap position:fixed).

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronRight, Users, X } from 'lucide-react'
import type { FinanceCategory, Transaction } from '@/lib/types'
import { getPayeeData, sortPayments } from '@/lib/data'
import { payeesToSort, type Payee, type PayeeRule } from '@/lib/payees'
import { exact, niceDate } from '@/lib/phone/compute'

type File = (txs: Transaction[], categoryId: string, name: string, remember: boolean) => Promise<void>
const count = (n: number) => `${n} ${n === 1 ? 'payment' : 'payments'}`

export default function PayeesCard({ userId, categories, version, onChanged }: { userId: string; categories: FinanceCategory[]; version: unknown; onChanged: () => void }) {
  const [data, setData] = useState<{ txns: Transaction[]; rules: PayeeRule[] } | null>(null)
  const load = useCallback(() => getPayeeData(userId).then(setData, e => console.error('payees load failed', e)), [userId])
  useEffect(() => { load() }, [load, version])
  if (!data) return null
  return <PayeesPanel {...data} categories={categories} onFile={async (...a) => { await sortPayments(userId, ...a); await load() }} onClose={onChanged} />
}

export function PayeesPanel({ txns, rules, categories, onFile, onClose }: { txns: Transaction[]; rules: PayeeRule[]; categories: FinanceCategory[]; onFile: File; onClose: () => void }) {
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState<string | null>(null)
  const [done, setDone] = useState('')
  const list = useMemo(() => payeesToSort(txns, categories, rules), [txns, categories, rules])
  const payments = list.reduce((s, p) => s + p.unsorted.length, 0)
  // The page behind reloads once, on closing, so the window does not disappear while sorting.
  const close = useCallback(() => { setOpen(false); setAt(null); if (done) { setDone(''); onClose() } }, [done, onClose])
  useEffect(() => {
    if (!open) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [open, close])
  if (!list.length && !open) return null

  return (
    <>
      <button className="bg-card rv-card" onClick={() => setOpen(true)}>
        <div className="rv-card-icon"><Users size={18} /></div>
        <div className="rv-card-main">
          <div className="rv-card-title">Payees to name <span className="rv-badge">{list.length}</span></div>
          <div className="rv-card-sub">Sorts {count(payments)} with no real category</div>
        </div>
        <span className="rv-card-open">Sort →</span>
      </button>
      {open && createPortal(
        <div className="bg-overlay" onClick={close}>
          <div className="bg-modal" role="dialog" aria-modal="true" aria-label="Payees to name" onClick={e => e.stopPropagation()} style={{ maxWidth: 560 }}>
            <div className="bg-modal-head">
              <div className="bg-modal-title">Payees to name</div>
              <button className="bg-icon-btn" aria-label="Close" onClick={close}><X size={16} /></button>
            </div>
            <div className="bg-modal-body">
              <p className="py-note" role="status">{done || 'Name each one once. Past payments get sorted now, and new ones sort themselves.'}</p>
              {!list.length && <p className="py-note">Everyone is sorted.</p>}
              <div className="py-list">
                {list.map(p => (
                  <div key={p.key} className="rv-item">
                    <button className="py-row" aria-expanded={at === p.key} onClick={() => setAt(at === p.key ? null : p.key)}>
                      <ChevronRight size={15} style={{ transform: at === p.key ? 'rotate(90deg)' : undefined, transition: 'transform .15s' }} />
                      <span className="py-main"><b>{p.name}</b><small>{count(p.unsorted.length)}, last on {niceDate(p.unsorted[0].txn_date)}</small></span>
                      <b>{p.type === 'income' ? '+' : ''}{exact(p.total)}</b>
                    </button>
                    {at === p.key && <SortForm p={p} categories={categories} onFile={async (txs, cat, name, remember) => { await onFile(txs, cat, name, remember); setAt(null); setDone(`${count(txs.length)} filed under ${categories.find(c => c.id === cat)?.name}.`) }} />}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}

function SortForm({ p, categories, onFile }: { p: Payee; categories: FinanceCategory[]; onFile: File }) {
  const [name, setName] = useState(p.nameless ? '' : p.name)
  const [cat, setCat] = useState(p.suggest)
  const [picked, setPicked] = useState(() => new Set(p.unsorted.map(t => t.id)))
  const [remember, setRemember] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const cats = categories.filter(c => c.kind === p.type && !c.is_archived), chosen = p.payments.filter(t => picked.has(t.id))
  const toggle = (id: string) => setPicked(old => { const n = new Set(old); if (!n.delete(id)) n.add(id); return n })

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (busy || !cat || !chosen.length) return
    setBusy(true); setError('')
    try { await onFile(chosen, cat, name === p.name ? p.label : name, remember) }
    catch (err) { setError((err as Error)?.message || 'That did not save. Try again.'); setBusy(false) }
  }

  return (
    <form className="py-form" onSubmit={save}>
      <div className="bg-row-2">
        <label className="bg-field"><span className="bg-field-label">Who is it?</span><input className="bg-input" value={name} maxLength={40} placeholder="Like Fafda stall" onChange={e => setName(e.target.value)} /></label>
        <label className="bg-field"><span className="bg-field-label">Category</span><select className="bg-select" value={cat} onChange={e => setCat(e.target.value)}><option value="" disabled>Choose a category</option>{cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      </div>
      {p.nameless && <p className="py-note">The bank gave only this account ending, and two accounts can share one. Untick any payment that was someone else.</p>}
      <div className="py-pays">{p.payments.map(t => (
        <label key={t.id} className="py-check"><input type="checkbox" checked={picked.has(t.id)} onChange={() => toggle(t.id)} />
          <span className="py-main">{niceDate(t.txn_date)} {t.txn_date.slice(0, 4)}<small>{categories.find(c => c.id === t.category_id)?.name ?? 'No category'}</small></span>{exact(Number(t.amount))}</label>))}</div>
      <label className="py-check"><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} />Sort new ones this way too</label>
      {error && <p className="rv-error" role="alert">{error}</p>}
      <button className="bg-btn bg-btn--primary" disabled={busy || !cat || !chosen.length}>{busy ? 'Saving…' : !cat ? 'Choose a category' : `File ${count(chosen.length)}`}</button>
    </form>
  )
}
