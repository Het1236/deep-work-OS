'use client'
// Name someone once, and everything paid to them is sorted, past and future.
import { useMemo, useState } from 'react'
import { exact, niceDate } from '@/lib/phone/compute'
import { allPayees, payeesToSort, type Payee } from '@/lib/payees'
import { Back, Missing, Screen, usePh } from './ui'

const count = (n: number) => `${n} ${n === 1 ? 'payment' : 'payments'}`

export function Payees() {
  const { data, go } = usePh(), m = data.money
  const list = useMemo(() => m ? payeesToSort(m.txns, m.cats, m.rules) : [], [m])
  return (
    <Screen ground="var(--gm)">
      <Back title="Payees to name" to="money" />
      {!m ? <Missing what="Your payments" /> : list.length === 0 ? <p className="ph-note">Everyone is sorted. New payments to them sort themselves.</p> : <>
        <p className="ph-mu">Name each one once. Their past payments get sorted now, and new ones sort themselves.</p>
        <div className="ph-card" style={{ padding: '4px 20px' }}><div className="ph-list">{list.map(p => (
          <div key={p.key} style={{ padding: 0 }}><button type="button" className="ph-row" style={{ width: '100%', background: 'none', padding: '12px 0', textAlign: 'left' }} onClick={() => go('payee', p.key)}>
            <span className="ph-grow1"><b className="ph-clip" style={{ display: 'block' }}>{p.name}</b><span className="ph-mu" style={{ fontSize: 14 }}>{count(p.unsorted.length)}, last on {niceDate(p.unsorted[0].txn_date)}</span></span>
            <b>{p.type === 'income' ? '+' : ''}{exact(p.total)}</b>
          </button></div>))}</div></div>
      </>}
    </Screen>
  )
}

export function PayeePage() {
  const { data, id } = usePh(), m = data.money
  const p = useMemo(() => m ? allPayees(m.txns, m.cats, m.rules).find(p => p.key === id) : undefined, [m, id])
  if (!m || !p) return <Screen ground="var(--gm)"><Back title="Payee" to="payees" />{m ? <p className="ph-note">There are no payments with this payee any more.</p> : <Missing what="Your payments" />}</Screen>
  return <Screen ground="var(--gm)"><Back title={p.name} to="payees" /><Sort p={p} /></Screen>
}

function Sort({ p }: { p: Payee }) {
  const { data, api, run, leave } = usePh(), m = data.money!
  const [name, setName] = useState(p.nameless ? '' : p.name)
  const [cat, setCat] = useState(p.suggest)
  const [picked, setPicked] = useState(() => new Set(p.unsorted.map(t => t.id)))
  const [remember, setRemember] = useState(true)
  const [busy, setBusy] = useState(false)
  const cats = m.cats.filter(c => c.kind === p.type && !c.is_archived), chosen = p.payments.filter(t => picked.has(t.id))
  const total = chosen.reduce((s, t) => s + Number(t.amount), 0), catName = cats.find(c => c.id === cat)?.name
  const toggle = (id: string) => setPicked(old => { const n = new Set(old); if (!n.delete(id)) n.add(id); return n })

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!catName || !chosen.length || busy) return
    setBusy(true)
    if (await run(() => api.fileAll(chosen, cat, name === p.name ? p.label : name, remember), `${count(chosen.length)} filed under ${catName}`)) leave('payees'); else setBusy(false)
  }

  return (
    <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {p.nameless && <p className="ph-mu">The bank gave only this account ending. The dates and amounts below may help you remember who it is.</p>}
      <label><span className="ph-label">Who is it?</span><input className="ph-field" value={name} maxLength={40} onChange={e => setName(e.target.value)} placeholder="Like Fafda stall" /></label>
      <label><span className="ph-label">Category</span><select className="ph-field" value={cat} onChange={e => setCat(e.target.value)}><option value="" disabled>Choose a category</option>{cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label className="ph-between" style={{ alignItems: 'center', minHeight: 48 }}><span>Sort new ones this way too</span><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} /></label>
      <button className="ph-btn big ph-mint" disabled={!catName || !chosen.length || busy}>{busy ? 'Saving…' : !catName ? 'Choose a category' : !chosen.length ? 'Tick at least one payment' : `File ${count(chosen.length)}, ${exact(total)}`}</button>
      <div className="ph-between" style={{ alignItems: 'center' }}><b>Payments</b><button type="button" className="ph-btn quiet small" onClick={() => setPicked(chosen.length === p.payments.length ? new Set() : new Set(p.payments.map(t => t.id)))}>{chosen.length === p.payments.length ? 'Untick all' : 'Tick all'}</button></div>
      {p.nameless && <p className="ph-mu" style={{ fontSize: 14 }}>Two accounts can share an ending. Untick any that were someone else.</p>}
      <div className="ph-card" style={{ padding: '4px 20px' }}><div className="ph-list">{p.payments.map(t => (
        <label key={t.id} className="ph-row" style={{ minHeight: 52 }}><input type="checkbox" checked={picked.has(t.id)} onChange={() => toggle(t.id)} />
          <span className="ph-grow1"><span style={{ display: 'block' }}>{niceDate(t.txn_date)}{t.txn_date.slice(0, 4) === data.today.slice(0, 4) ? '' : ` ${t.txn_date.slice(0, 4)}`}</span><span className="ph-mu" style={{ fontSize: 14 }}>{m.cats.find(c => c.id === t.category_id)?.name ?? 'No category'}</span></span>
          <b>{exact(Number(t.amount))}</b></label>))}</div></div>
    </form>
  )
}
