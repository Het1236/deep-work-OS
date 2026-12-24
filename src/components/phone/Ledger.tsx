'use client'
// Every payment by hand: the list, the add and edit form, and correcting a wallet's balance.
import { useMemo, useState } from 'react'
import { ADJUSTMENT, entries, exact, flow, niceDate, payee, sameAlready, walletChange, type EntryDraft } from '@/lib/phone/compute'
import { allPayees, payeeKey } from '@/lib/payees'
import type { Transaction } from '@/lib/types'
import { Back, Missing, Screen, usePh } from './ui'

const amountOf = (s: string) => Math.round(Number(s.replace(/[,₹\s]/g, '')) * 100) / 100
const DEBTS = ['lend', 'borrow', 'repayment']

export function EntryRow({ t }: { t: Transaction }) {
  const { data, go } = usePh(), m = data.money!
  const name = (id: string | null) => m.wallets.find(w => w.id === id)?.name
  const about = t.type === 'transfer' ? `${name(t.account_id) ?? 'Savings'} to ${name(t.to_account_id) ?? 'savings'}`
    : [DEBTS.includes(t.type) ? 'Udhaar' : t.note === ADJUSTMENT ? null : m.cats.find(c => c.id === t.category_id)?.name ?? 'No category', name(t.account_id ?? t.to_account_id)].filter(Boolean).join(', ')
  return (
    <button type="button" className="ph-row" style={{ width: '100%', background: 'none', padding: '10px 0', textAlign: 'left' }} onClick={() => go('entry', t.id)}>
      <span className="ph-grow1"><b className="ph-clip" style={{ display: 'block' }}>{t.person ? `${payee(t)}, ${t.person}` : payee(t)}</b><span className="ph-mu ph-clip" style={{ display: 'block', fontSize: 14 }}>{about}</span></span>
      <b style={{ color: flow(t) === '+' ? 'var(--mint)' : undefined }}>{flow(t)}{exact(Number(t.amount))}</b>
    </button>
  )
}

function Days({ rows }: { rows: Transaction[] }) {
  const { data } = usePh()
  const [show, setShow] = useState(60)
  const days = useMemo(() => { const by = new Map<string, Transaction[]>(); for (const t of rows.slice(0, show)) by.set(t.txn_date, [...(by.get(t.txn_date) ?? []), t]); return [...by] }, [rows, show])
  return <>
    {days.map(([date, list]) => <section key={date}><h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 6 }}>{date === data.today ? 'Today' : `${niceDate(date)}${date.slice(0, 4) === data.today.slice(0, 4) ? '' : ` ${date.slice(0, 4)}`}`}</h2>
      <div className="ph-card" style={{ padding: '4px 20px' }}><div className="ph-list">{list.map(t => <div key={t.id} style={{ padding: 0 }}><EntryRow t={t} /></div>)}</div></div></section>)}
    {rows.length > show && <button type="button" className="ph-btn quiet" onClick={() => setShow(show + 60)}>Show older</button>}
  </>
}

export function Payments() {
  const { data, go } = usePh(), m = data.money
  const [q, setQ] = useState('')
  const [wallet, setWallet] = useState('')
  const rows = useMemo(() => m ? entries(m.txns, m.cats, q, wallet) : [], [m, q, wallet])
  return (
    <Screen ground="var(--gm)">
      <Back title="All payments" to="money" />
      {!m ? <Missing what="Your payments" /> : <>
        <button type="button" className="ph-btn big ph-mint" onClick={() => go('entry')}>Add a payment</button>
        <input className="ph-field" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search a name, category or amount" aria-label="Search payments" />
        <select className="ph-field" value={wallet} onChange={e => setWallet(e.target.value)} aria-label="Wallet"><option value="">All wallets</option>{m.wallets.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
        {rows.length ? <Days key={q + wallet} rows={rows} /> : <p className="ph-mu">{q || wallet ? 'Nothing matches. Try another word or wallet.' : 'No payments yet.'}</p>}
      </>}
    </Screen>
  )
}

export function Entry() {
  const { data, id } = usePh()
  const old = id ? data.money?.txns.find(t => t.id === id) : null
  const title = id ? 'Edit payment' : 'Add a payment'
  if (!data.money) return <Screen ground="var(--gm)"><Back title={title} to="money" /><Missing what="Your payments" /></Screen>
  if (id && !old) return <Screen ground="var(--gm)"><Back title={title} to="payments" /><p className="ph-note">This payment is no longer there. It may have been deleted on the website.</p></Screen>
  if (old && (DEBTS.includes(old.type) || old.goal_id || old.note === ADJUSTMENT)) return <Fixed t={old} />
  return <Form old={old ?? null} />
}

function Remove({ t, label, done }: { t: Transaction; label: string; done: string }) {
  const { api, run, leave } = usePh()
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  return <button type="button" className="ph-btn quiet" disabled={busy} style={sure ? { background: 'var(--coral)', color: 'var(--on)' } : undefined}
    onClick={async () => { if (!sure) { setSure(true); return } setBusy(true); if (await run(() => api.removeEntry(t), done)) leave('payments'); else setBusy(false) }}>{sure ? 'Tap again to delete' : label}</button>
}

// Rows that belong to something else. Changing them here would break that other thing.
function Fixed({ t }: { t: Transaction }) {
  const { go } = usePh()
  const debt = DEBTS.includes(t.type)
  return (
    <Screen ground="var(--gm)">
      <Back title={payee(t)} to="payments" />
      <div><b className="ph-num" style={{ fontSize: 56 }}>{flow(t)}{exact(Number(t.amount))}</b><p className="ph-mu" style={{ marginTop: 8 }}>{niceDate(t.txn_date)}</p></div>
      <p className="ph-note">{debt ? 'This is udhaar. Record money coming back on the Udhaar page.' : t.goal_id ? 'This belongs to a savings goal. Change it under Goals on the website.' : 'This is a balance correction. To change it, delete it and set the balance again.'}</p>
      {debt ? <button type="button" className="ph-btn ph-mint" onClick={() => go('udhaar')}>Open Udhaar</button> : !t.goal_id && <Remove t={t} label="Delete this correction" done="Correction deleted" />}
    </Screen>
  )
}

function Form({ old }: { old: Transaction | null }) {
  const { data, api, run, leave, go: open, say } = usePh(), m = data.money!
  const [remember, setRemember] = useState(true)
  const [d, setD] = useState<EntryDraft>(() => ({
    type: (old?.type as EntryDraft['type']) ?? 'expense', amount: Number(old?.amount ?? 0), categoryId: old?.category_id ?? '',
    walletId: old?.account_id ?? (old ? '' : (m.wallets.find(w => w.type === 'cash') ?? m.wallets[0])?.id ?? ''), toId: old?.to_account_id ?? '',
    date: old?.txn_date ?? data.today, note: old?.note ?? '', family: old?.scope === 'family',
  }))
  const [amount, setAmount] = useState(old ? String(Number(old.amount)) : '')
  const [busy, setBusy] = useState(false)
  const set = (p: Partial<EntryDraft>) => setD(x => ({ ...x, ...p }))
  const n = amountOf(amount), draft = { ...d, amount: n }
  const cats = m.cats.filter(c => c.kind === d.type && (!c.is_archived || c.id === old?.category_id))
  const twin = !old && n > 0 ? sameAlready(m.txns, draft) : undefined
  const missing = !(n > 0) ? 'Enter an amount' : !d.walletId ? 'Choose a wallet' : d.type === 'transfer' ? (!d.toId ? 'Choose where it went' : d.toId === d.walletId ? 'Choose two different wallets' : '') : !d.categoryId ? 'Choose a category' : !d.date ? 'Choose a date' : ''
  const after = missing ? [] : m.wallets.map(w => ({ w, by: walletChange(draft, w.id) - (old ? walletChange(old, w.id) : 0) })).filter(x => Math.abs(x.by) > .004)
  const pick = (label: string, value: string, on: (id: string) => void) => (
    <label><span className="ph-label">{label}</span><select className="ph-field" value={value} onChange={e => on(e.target.value)}><option value="" disabled>Choose a wallet</option>
      {value && !m.wallets.some(w => w.id === value) && <option value={value}>A closed wallet</option>}{m.wallets.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>)

  // The bank named who this went to, so a new category can hold for them from now on.
  const learn = !!old?.merchant && d.type === old.type && d.type !== 'transfer' && !!d.categoryId && d.categoryId !== old.category_id
  const who = learn ? allPayees(m.txns, m.cats, m.rules).find(p => p.key === payeeKey(old!)) : undefined
  const older = who?.unsorted.filter(t => t.id !== old!.id).length ?? 0

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (missing || busy) return
    setBusy(true)
    if (!await run(() => api.saveEntry({ ...draft, note: d.note.trim() }, old, learn && remember), old ? 'Changes saved' : `${exact(n)} saved`)) { setBusy(false); return }
    leave(old ? 'payments' : 'money')
    if (learn && remember && older) say(`Changes saved. ${older} older to sort`, { label: 'Sort', run: () => open('payee', who!.key) })
  }

  return (
    <Screen ground="var(--gm)">
      <Back title={old ? 'Edit payment' : 'Add a payment'} to={old ? 'payments' : 'money'} />
      <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="ph-chips" role="group" aria-label="Kind">{([['expense', 'Spent'], ['income', 'Received'], ['transfer', 'Moved']] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={d.type === k} onClick={() => { if (d.type !== k) set({ type: k, categoryId: '', toId: '' }) }} style={d.type === k ? { background: 'var(--mint)', color: 'var(--on)' } : { background: 'var(--s2)' }}>{l}</button>)}</div>
        <label className="ph-amount"><span aria-hidden="true">₹</span><input inputMode="decimal" autoComplete="off" autoFocus={!old} value={amount} onChange={e => setAmount(e.target.value)} placeholder="0" aria-label="Amount in rupees" /></label>
        {d.type !== 'transfer' && <label><span className="ph-label">Category</span><select className="ph-field" value={d.categoryId} onChange={e => { const c = cats.find(c => c.id === e.target.value); set({ categoryId: e.target.value, ...(old ? {} : { family: d.type === 'expense' && c?.default_scope === 'family' }) }) }}><option value="" disabled>Choose a category</option>{cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
        {learn && <label className="ph-between" style={{ alignItems: 'center', minHeight: 48 }}><span>Do this for {who?.name ?? payee(old!)} from now on</span><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} /></label>}
        {pick(d.type === 'income' ? 'Into' : 'From', d.walletId, walletId => set({ walletId }))}
        {d.type === 'transfer' && pick('To', d.toId, toId => set({ toId }))}
        <label><span className="ph-label">What was it?</span><input className="ph-field" value={d.note} maxLength={120} onChange={e => set({ note: e.target.value })} placeholder="Like chai at canteen" /></label>
        <label><span className="ph-label">Date</span><input className="ph-field" type="date" value={d.date} max={data.today} onChange={e => set({ date: e.target.value })} /></label>
        {d.type === 'expense' && <label className="ph-between" style={{ alignItems: 'center', minHeight: 48 }}><span>For the family</span><input type="checkbox" checked={d.family} onChange={e => set({ family: e.target.checked })} /></label>}
        {twin && <p className="ph-note" role="status">There is already a {exact(Number(twin.amount))} payment on {niceDate(twin.txn_date)}: {payee(twin)}. Save only if this is a different one.</p>}
        {!old && !twin && m.wallets.find(w => w.id === d.walletId)?.type === 'bank' && data.phone?.devices.length ? <p className="ph-mu" style={{ fontSize: 14 }}>Bank payments record themselves from your messages. Add one here only if it is missing.</p> : null}
        {after.length > 0 && <p style={{ fontSize: 15, fontWeight: 600 }}>{after.map(({ w, by }) => `${w.name} will show ${exact(w.balance + by)}`).join('. ')}.</p>}
        <button className="ph-btn big ph-mint" disabled={!!missing || busy}>{busy ? 'Saving…' : missing || (old ? 'Save changes' : 'Save payment')}</button>
      </form>
      {old?.merchant && (old.type === 'expense' || old.type === 'income') && <button type="button" className="ph-btn quiet" onClick={() => open('payee', payeeKey(old))}>See everything with this payee</button>}
      {old && <Remove t={old} label="Delete this payment" done="Payment deleted" />}
    </Screen>
  )
}

export function WalletPage() {
  const { data, id, api, run } = usePh()
  const w = data.money?.wallets.find(w => w.id === id)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const rows = useMemo(() => data.money && id ? entries(data.money.txns, data.money.cats, '', id) : [], [data.money, id])
  if (!data.money || !w) return <Screen ground="var(--gm)"><Back title="Wallet" to="money" /><Missing what="This wallet" /></Screen>
  const actual = amountOf(text), typed = text.trim() !== '' && Number.isFinite(actual), diff = typed ? Math.round((actual - w.balance) * 100) / 100 : 0
  return (
    <Screen ground="var(--gm)">
      <Back title={w.name} to="money" />
      <div><p style={{ fontWeight: 600 }}>Life OS shows</p><b className="ph-num" style={{ display: 'block', marginTop: 6, fontSize: 'clamp(40px,14vw,60px)' }}>{exact(w.balance)}</b></div>
      <form className="ph-card" style={{ display: 'grid', gap: 12 }} onSubmit={async e => { e.preventDefault(); if (!diff || busy) return; setBusy(true); if (await run(() => api.setBalance(w.id, actual), `${w.name} is now ${exact(actual)}`)) setText(''); setBusy(false) }}>
        <label><span className="ph-label">{w.type === 'cash' ? 'What do you really have?' : 'What does your bank show?'}</span><input className="ph-field" inputMode="decimal" autoComplete="off" value={text} onChange={e => setText(e.target.value)} placeholder="Enter the real balance" /></label>
        {typed && <p style={{ fontSize: 15 }}>{diff ? `Adds a correction of ${diff > 0 ? '+' : '−'}${exact(Math.abs(diff))}. It does not count as ${diff > 0 ? 'income' : 'spending'} here.` : 'That already matches.'}</p>}
        <button className="ph-btn ph-mint" disabled={!diff || busy}>{busy ? 'Saving…' : 'Set this balance'}</button>
        <p className="ph-mu" style={{ fontSize: 14 }}>If a payment is missing, adding that payment is better than a correction.</p>
      </form>
      {rows.length > 0 && <Days rows={rows} />}
    </Screen>
  )
}
