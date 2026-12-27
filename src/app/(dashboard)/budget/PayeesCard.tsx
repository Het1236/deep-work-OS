'use client'

// Every payment with no real category, sorted with one press each. A payee is remembered, so new payments sort themselves.
// Modal is portaled (transformed ancestors trap position:fixed).

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronRight, Users, X } from 'lucide-react'
import type { FinanceCategory, Transaction } from '@/lib/types'
import { getPayeeData, sortPayments, unsortPayments } from '@/lib/data'
import { isVague, keepLoose, keptLoose, likely, looseToSort, payeesToSort, type Payee, type PayeeRule } from '@/lib/payees'
import { exact, niceDate } from '@/lib/phone/compute'

type File = (txs: Transaction[], categoryId: string, name: string, remember: boolean) => Promise<void>
type Unfile = (before: Transaction[], rule: PayeeRule | null) => Promise<void>
const count = (n: number) => `${n} ${n === 1 ? 'payment' : 'payments'}`
const which = (p: Payee) => { const few = p.unsorted.slice(0, 3).map(t => p.unsorted.length === 1 ? niceDate(t.txn_date) : `${exact(Number(t.amount))} on ${niceDate(t.txn_date)}`).join(', '); return p.unsorted.length === 1 ? few : `${count(p.unsorted.length)}: ${few}${p.unsorted.length > 3 ? ' and more' : ''}` }

export default function PayeesCard({ userId, categories, version, onChanged }: { userId: string; categories: FinanceCategory[]; version: unknown; onChanged: () => void }) {
  const [data, setData] = useState<{ txns: Transaction[]; rules: PayeeRule[] } | null>(null)
  const load = useCallback(() => getPayeeData(userId).then(setData, e => console.error('payees load failed', e)), [userId])
  useEffect(() => { load() }, [load, version])
  if (!data) return null
  return <PayeesPanel {...data} categories={categories} onFile={async (...a) => { await sortPayments(userId, ...a); await load() }} onUnfile={async (...a) => { await unsortPayments(userId, ...a); await load() }} onClose={onChanged} />
}

export function PayeesPanel({ txns, rules, categories, onFile, onUnfile, onClose }: { txns: Transaction[]; rules: PayeeRule[]; categories: FinanceCategory[]; onFile: File; onUnfile: Unfile; onClose: () => void }) {
  const [open, setOpen] = useState(() => new URLSearchParams(window.location.search).has('sort'))
  const [at, setAt] = useState<string | null>(null)
  const [changed, setChanged] = useState(false)
  const [said, setSaid] = useState<{ text: string; bad?: boolean; undo?: () => Promise<void> } | null>(null)
  const [busy, setBusy] = useState(false)
  const [kept, setKept] = useState(keptLoose)
  const list = useMemo(() => [...payeesToSort(txns, categories, rules), ...looseToSort(txns, categories, kept)], [txns, categories, rules, kept])
  const chips = useMemo(() => new Map(list.map(p => [p.key, likely(p.unsorted, txns, categories)])), [list, txns, categories])
  const payments = list.reduce((s, p) => s + p.unsorted.length, 0)
  // The page behind reloads once, on closing, so the window does not disappear while sorting.
  const close = useCallback(() => { setOpen(false); setAt(null); setSaid(null); if (changed) { setChanged(false); onClose() } }, [changed, onClose])
  // Opened from a link. The address is cleaned, so a reload does not open it again.
  useEffect(() => { const u = new URL(window.location.href); if (u.searchParams.has('sort')) { u.searchParams.delete('sort'); window.history.replaceState(window.history.state, '', u) } }, [])
  useEffect(() => {
    if (!open) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [open, close])
  if (!list.length && !open) return null

  async function file(p: Payee, txs: Transaction[], cat: string, name: string, remember: boolean) {
    const rule = rules.find(r => r.match === p.merchant) ?? null, loose = !p.merchant, stay = isVague(categories, cat)
    setBusy(true)
    try {
      await onFile(txs, cat, name, remember)
      if (loose && stay) { keepLoose(txs[0].id); setKept(keptLoose()) }
      setChanged(true); setAt(null)
      setSaid({ text: `${count(txs.length)} filed under ${categories.find(c => c.id === cat)?.name}.`, undo: async () => {
        setBusy(true)
        try { await onUnfile(txs, rule); if (loose) { keepLoose(txs[0].id, false); setKept(keptLoose()) } setSaid({ text: 'Put back as it was.' }) }
        catch (e) { console.error(e); setSaid({ text: 'That was not put back. Try again.', bad: true }) }
        setBusy(false)
      } })
    } finally { setBusy(false) }
  }
  const quick = (p: Payee, cat: string) => file(p, p.unsorted, cat, p.label, true).catch(e => { console.error(e); setSaid({ text: 'That did not save. Check your internet and try again.', bad: true }) })

  return (
    <>
      <button className="bg-card rv-card" onClick={() => setOpen(true)}>
        <div className="rv-card-icon"><Users size={18} /></div>
        <div className="rv-card-main">
          <div className="rv-card-title">Payments to sort <span className="rv-badge">{payments}</span></div>
          <div className="rv-card-sub">They have no real category yet</div>
        </div>
        <span className="rv-card-open">Sort</span>
      </button>
      {open && createPortal(
        <div className="bg-overlay" onClick={close}>
          <div className="bg-modal" role="dialog" aria-modal="true" aria-label="Payments to sort" onClick={e => e.stopPropagation()} style={{ maxWidth: 620 }}>
            <div className="bg-modal-head">
              <div><div className="bg-modal-title">Payments to sort</div>{payments > 0 && <span className="py-note">{payments} left</span>}</div>
              <button className="bg-icon-btn" aria-label="Close" onClick={close}><X size={16} /></button>
            </div>
            <div className="bg-modal-body">
              <p className={`py-said${said?.bad ? ' bad' : ''}`} role="status">{said?.text ?? 'Press a category to file everything paid to that person or shop. New payments to them will sort themselves.'}{said?.undo && <button disabled={busy} onClick={said.undo}>Undo</button>}</p>
              {!list.length && <p className="py-note">Every payment is sorted.</p>}
              <div className="py-list">
                {list.map(p => (
                  <div key={p.key} className="rv-item">
                    <button className="py-row" aria-expanded={at === p.key} onClick={() => setAt(at === p.key ? null : p.key)}>
                      <ChevronRight size={15} style={{ transform: at === p.key ? 'rotate(90deg)' : undefined, transition: 'transform .15s' }} />
                      <span className="py-main"><b>{p.name}</b><small>{which(p)}</small></span>
                      <b>{p.type === 'income' ? '+' : ''}{exact(p.total)}</b>
                    </button>
                    {at === p.key
                      ? <SortForm p={p} categories={categories} onFile={(...a) => file(p, ...a)} />
                      : <div className="py-chips" role="group" aria-label={`Category for ${p.name}`}>
                          {chips.get(p.key)!.map(c => <button key={c.id} disabled={busy} onClick={() => void quick(p, c.id)}>{c.name}</button>)}
                          <button className="more" disabled={busy} onClick={() => setAt(p.key)}>More</button>
                        </div>}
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
    try { await onFile(chosen, cat, !p.merchant || name === p.name ? p.label : name, remember) }
    catch (err) { setError((err as Error)?.message || 'That did not save. Try again.'); setBusy(false) }
  }

  return (
    <form className="py-form" onSubmit={save}>
      <div className="bg-row-2">
        {p.merchant && <label className="bg-field"><span className="bg-field-label">Who is it?</span><input className="bg-input" value={name} maxLength={40} placeholder="Like Fafda stall" onChange={e => setName(e.target.value)} /></label>}
        <label className="bg-field"><span className="bg-field-label">Category</span><select className="bg-select" value={cat} onChange={e => setCat(e.target.value)}><option value="" disabled>Choose a category</option>{cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      </div>
      {p.nameless && <p className="py-note">The bank gave only this account ending, and two accounts can share one. Untick any payment that was someone else.</p>}
      <div className="py-pays">{p.payments.map(t => (
        <label key={t.id} className="py-check"><input type="checkbox" checked={picked.has(t.id)} onChange={() => toggle(t.id)} />
          <span className="py-main">{niceDate(t.txn_date)} {t.txn_date.slice(0, 4)}<small>{categories.find(c => c.id === t.category_id)?.name ?? 'No category'}</small></span>{exact(Number(t.amount))}</label>))}</div>
      {p.merchant && <label className="py-check"><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} />Sort new ones this way too</label>}
      {error && <p className="rv-error" role="alert">{error}</p>}
      <button className="bg-btn bg-btn--primary" disabled={busy || !cat || !chosen.length}>{busy ? 'Saving…' : !cat ? 'Choose a category' : `File ${count(chosen.length)}`}</button>
    </form>
  )
}
