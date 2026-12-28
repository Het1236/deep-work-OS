'use client'
// The screen behind the "Add payment" icon: amount, one tap on a category, saved.
import { useEffect, useMemo, useState } from 'react'
import { isOffline } from '@/lib/phone/api'
import { exact, payee, type EntryDraft } from '@/lib/phone/compute'
import { bankTwin, kept, kit, lastWallet, makeKit, mine, press, type QuickPay } from '@/lib/phone/quick'
import { Back, Missing, Screen, usePh } from './ui'
import { Icon } from './icons'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back']

export function Quick() {
  const { data, api, say, refresh, go } = usePh(), m = data.money
  const [had] = useState(kit.get)
  const live = useMemo(() => m && makeKit(m), [m])
  useEffect(() => { if (live) kit.set(live) }, [live])
  const [type, setType] = useState<'expense' | 'income'>('expense')
  const [amount, setAmount] = useState(''), [note, setNote] = useState('')
  const [chosen, setWallet] = useState(lastWallet.get)
  const [all, setAll] = useState(false), [busy, setBusy] = useState(''), [waiting, setWaiting] = useState(kept.get)
  const [opened, setOpened] = useState(() => new Date().toISOString())
  const k = live ?? had
  if (!k) return <Screen ground="var(--gm)"><Back title="Add payment" to="money" />{data.stale ? <Missing what="Your categories" /> : <p className="ph-mu" role="status">Loading</p>}</Screen>

  const walletId = (k.wallets.find(w => w.id === chosen) ?? k.wallets.find(w => w.type === 'cash') ?? k.wallets[0])?.id ?? ''
  const mineCats = k.cats.filter(c => c.kind === type)
  // The order stays as it was when the screen opened, so a button never moves under your finger.
  const top = (had ?? k).top[type].flatMap(id => mineCats.find(c => c.id === id) ?? [])
  const cats = all || !top.length ? mineCats : top
  const n = Number(amount)
  const draft = (categoryId: string): EntryDraft => ({ type, amount: n, categoryId, walletId, toId: '', date: data.today, note: note.trim(), family: type === 'expense' && mineCats.find(c => c.id === categoryId)?.default_scope === 'family' })
  const twin = m && n > 0 ? bankTwin(m.txns, { at: opened, draft: draft('') }, mine.get()) : undefined

  const fresh = () => { setAmount(''); setNote(''); setAll(false); setOpened(new Date().toISOString()) }
  async function send(p: QuickPay, name: string, apart = false) {
    setBusy(p.draft.categoryId)
    try {
      const r = await api.quickAdd(p, mine.get(), apart)
      mine.add(r.tx.id); fresh()
      const undo = () => { api.quickUndo(r).then(() => { say('Undone'); return refresh() }, e => say(isOffline(e) ? 'No internet. It is still saved' : 'That was not undone. Try again')) }
      if (r.before) say(`Your bank had already added this. Now in ${name}`, { label: 'Add another', run: () => { void (async () => { try { await api.quickUndo(r) } catch { say('That did not work. Try again'); return } await send({ ...p, id: crypto.randomUUID() }, name, true) })() } })
      else say(`${exact(p.draft.amount)} in ${name}`, { label: 'Undo', run: undo })
      void refresh()
    } catch (e) {
      console.error(e)
      if (isOffline(e) && kept.add(p)) { setWaiting(kept.get()); fresh(); say('No internet. Kept on this phone and saved later') }
      else say(isOffline(e) ? 'No internet. This was not saved' : 'That did not save. Try again')
    } finally { setBusy('') }
  }
  const pick = (id: string, name: string) => { if (n > 0 && walletId && !busy) { lastWallet.set(walletId); void send({ id: crypto.randomUUID(), at: new Date().toISOString(), draft: draft(id) }, name) } }

  return (
    <Screen ground="var(--gm)" className="ph-quick">
      <Back title="Add payment" to="money" />
      <div className="ph-chips" role="group" aria-label="Kind">{([['expense', 'Spent'], ['income', 'Received']] as const).map(([t, l]) => <button key={t} type="button" aria-pressed={type === t} onClick={() => { setType(t); setAll(false) }} style={type === t ? { background: 'var(--mint)', color: 'var(--on)' } : { background: 'var(--s2)' }}>{l}</button>)}</div>
      <label className="ph-amount"><span aria-hidden="true">₹</span><input inputMode="none" autoComplete="off" autoFocus value={amount} placeholder="0" aria-label="Amount in rupees" onChange={e => { if (/^(\d{1,7}(\.\d{0,2})?)?$/.test(e.target.value)) setAmount(e.target.value) }} /></label>
      <div className="ph-two">
        <select className="ph-field" value={walletId} onChange={e => setWallet(e.target.value)} aria-label={type === 'income' ? 'Into' : 'Paid from'}>{k.wallets.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
        <input className="ph-field" value={note} maxLength={120} onChange={e => setNote(e.target.value)} placeholder="What for?" aria-label="What was it for? You can leave this empty" />
      </div>
      <div className="ph-pad" role="group" aria-label="Number pad">{KEYS.map(key => <button key={key} type="button" aria-label={key === 'back' ? 'Delete last digit' : key === '.' ? 'Point' : undefined} onClick={() => setAmount(a => press(a, key))}>{key === 'back' ? <Icon n="erase" s={24} /> : key}</button>)}</div>
      <p className="ph-mu" style={{ fontSize: 15 }} role="status">{twin ? `Your bank already added this ${exact(Number(twin.amount))}: ${payee(twin)}. A category sorts it, and nothing is counted twice.` : n > 0 ? 'Tap a category to save' : 'Type the amount, then tap a category'}</p>
      <div className="ph-pick" role="group" aria-label="Category">
        {cats.map(c => <button key={c.id} type="button" disabled={!(n > 0) || !!busy} aria-busy={busy === c.id} onClick={() => pick(c.id, c.name)}>{busy === c.id ? 'Saving' : c.name}</button>)}
        {!all && top.length > 0 && top.length < mineCats.length && <button type="button" className="more" onClick={() => setAll(true)}>More</button>}
      </div>
      {waiting.length > 0 && <div className="ph-card"><b>Waiting for internet</b><div className="ph-list">{waiting.map(p => <div key={p.id} className="ph-between" style={{ alignItems: 'center' }}><span>{exact(p.draft.amount)}, {k.cats.find(c => c.id === p.draft.categoryId)?.name}</span><button type="button" className="ph-btn quiet small" onClick={() => { kept.drop(p.id); setWaiting(kept.get()) }}>Remove</button></div>)}</div></div>}
      <button type="button" className="ph-btn quiet" onClick={() => go('entry')}>Another date, or money moved between wallets</button>
    </Screen>
  )
}
