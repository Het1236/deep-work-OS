'use client'
import { useEffect, useMemo, useState } from 'react'
import { rupees } from '@/lib/phone/compute'
import { isNative, onNative, send } from '@/lib/phone/native'
import type { CatchUp as CatchUpData } from '@/lib/phone/api'
import type { BackfillRow, ImportPlan } from '@/lib/phone/backfill'
import type { DebtStatus } from '@/lib/types'
import { ago, Back, isQuiet, Missing, Screen, usePh } from './ui'

const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })

export function ThisPhone() {
  const { data, native, go, run, api, say } = usePh()
  const [busy, setBusy] = useState(false)
  const p = data.phone
  useEffect(() => onNative('scanned', r => { setBusy(false); say(r.error || (r.found ? `${r.found} bank ${r.found === 1 ? 'message' : 'messages'} sent` : 'No new bank messages')) }), [say])

  const device = p?.devices[0]
  const problem = native && !native.sms ? 'Life OS cannot read your SMS yet' : native && !native.paired ? 'Connecting this phone'
    : device && isQuiet(device.last_seen_at) ? 'Your phone has gone quiet' : null
  const good = !problem && !!device
  const scan = (since?: string) => { setBusy(true); send('scan', since ? { since: Date.parse(since) } : {}) }

  return (
    <Screen ground="var(--gm)">
      <Back title="This phone" to="money" />
      {!p ? <Missing what="The connection status" /> : <>
        <div className="ph-block ph-mint" style={good ? undefined : { background: 'var(--honey)' }}>
          <h2 className="ph-serif" style={{ fontSize: 38 }}>{!p.ready ? 'One setup step is left' : problem ?? (device ? 'Everything is getting through' : 'No phone is connected')}</h2>
          <p style={{ marginTop: 12, fontWeight: 600 }}>{!p.ready ? 'The database change for phone capture has not been applied yet. Everything else in the app works.'
            : device ? `Last bank message: ${ago(data.money?.lastSms ?? null)}` : isNative() ? 'Open this page again in a moment.' : 'Payments record themselves once the Life OS Android app is installed and signed in.'}</p>
        </div>
        {native && <div className="ph-list">
          {([
            ['Read bank SMS', native.sms, 'askSms'], ['Payment notifications', native.notifications, 'askNotifications'], ['Work in the background', native.battery, 'askBattery'], ['Quiet phone during focus', native.dnd, 'askDnd'],
          ] as const).map(([label, on, ask]) => <div key={ask} className="ph-between" style={{ alignItems: 'center' }}><span>{label}</span>{on ? <b>On</b> : <button type="button" className="ph-btn quiet small" onClick={() => send(ask)}>Turn on</button>}</div>)}
          {native.health && native.health !== 'none' && <div className="ph-between" style={{ alignItems: 'center' }}><span>Sleep and heart from the watch</span>{native.health === 'on' ? <button type="button" className="ph-btn quiet small" onClick={() => go('sleep')}>See it</button> : <button type="button" className="ph-btn quiet small" onClick={() => send('askHealth')}>Turn on</button>}</div>}
          <div className="ph-between" style={{ alignItems: 'center' }}><span>Waiting to send</span><b>{native.waiting || 'Nothing'}</b></div>
          {native.lockAvailable && <label className="ph-between" style={{ alignItems: 'center' }}><span>Ask for fingerprint when opening</span><input type="checkbox" checked={native.lock} onChange={e => send('lock', { on: e.target.checked })} /></label>}
        </div>}
        {native?.alerts && <div className="ph-card"><b>Alerts</b><div className="ph-list">
          <label className="ph-between" style={{ alignItems: 'center' }}><span>Morning summary<br /><span className="ph-mu" style={{ fontSize: 14 }}>Sleep, first plan, money for the day</span></span><input type="checkbox" checked={native.alerts.morning} onChange={e => send('alerts', { ...native.alerts, morning: e.target.checked })} /></label>
          {native.alerts.morning && <div className="ph-between" style={{ alignItems: 'center' }}><label htmlFor="ph-at">Time</label><input id="ph-at" type="time" className="ph-field" style={{ width: 140 }} defaultValue={native.alerts.at} onChange={e => { if (e.target.value) { send('alerts', { ...native.alerts, at: e.target.value }); say('Morning time saved') } }} /></div>}
          <label className="ph-between" style={{ alignItems: 'center' }}><span>Money and college<br /><span className="ph-mu" style={{ fontSize: 14 }}>Unusual payments, bills, exams, attendance</span></span><input type="checkbox" checked={native.alerts.money} onChange={e => send('alerts', { ...native.alerts, money: e.target.checked })} /></label>
          <label className="ph-between" style={{ alignItems: 'center' }}><span>Cash count<br /><span className="ph-mu" style={{ fontSize: 14 }}>Sunday at 8 pm</span></span><input type="checkbox" checked={native.alerts.cash} onChange={e => send('alerts', { ...native.alerts, cash: e.target.checked })} /></label>
        </div>
          {native.notifications ? <button type="button" className="ph-btn quiet small" onClick={() => { send('briefNow'); say('It comes in a few seconds') }}>Show me one now</button> : <p className="ph-note">Turn on notifications above first.</p>}</div>}
        {native && <div className="ph-card"><b>Double tap to add a payment</b>
          {parseFloat(native.version) < 1.1 ? <p style={{ marginTop: 6 }}>Install the newest Life OS app first. It adds an icon called Add payment.</p> : <>
            <p style={{ margin: '6px 0 10px' }}>Your phone’s back tap can open the app called <b>Add payment</b>.</p>
            <dl className="ph-how"><dt>Samsung</dt><dd>Install Good Lock from the Galaxy Store, add RegiStar, then turn on Back-Tap action.</dd>
              <dt>Pixel</dt><dd>Settings, System, Gestures, Quick Tap, Open app.</dd>
              <dt>Xiaomi, Redmi, Poco</dt><dd>Search for Back tap in Settings.</dd>
              <dt>Any phone</dt><dd>Hold the Life OS icon, or pull down, press edit and add the Add payment button.</dd></dl></>}
          <button type="button" className="ph-btn quiet small" style={{ marginTop: 12 }} onClick={() => go('quick')}>See the screen</button></div>}
        {native && <p className="ph-mu" style={{ fontSize: 15 }}>{native.sentToday || 'No'} bank {native.sentToday === 1 ? 'message' : 'messages'} left this phone today. Codes and personal chats never do.</p>}
        {native?.error && <p className="ph-note" role="alert">{native.error}</p>}
        {native && p.gapFrom && <button type="button" className="ph-btn big ph-mint" disabled={busy} onClick={() => { scan(p.gapFrom!); go('catchup') }}>Catch up from {shortDate(p.gapFrom)}</button>}
        {native && <button type="button" className="ph-btn quiet" disabled={busy} onClick={() => scan()}>{busy ? 'Looking…' : 'Scan messages now'}</button>}
        {!native && p.ready && <button type="button" className="ph-btn quiet" onClick={() => go('catchup')}>See missed payments</button>}
        {p.devices.length > 0 && <div className="ph-card"><b>Connected phones</b><div className="ph-list">{p.devices.map(d => (
          <div key={d.id} className="ph-between" style={{ alignItems: 'center' }}><span>{d.name}<br /><span className="ph-mu" style={{ fontSize: 14 }}>Seen {ago(d.last_seen_at).toLowerCase()}</span></span>
            <button type="button" className="ph-btn quiet small" onClick={() => { if (window.confirm(`Disconnect ${d.name}? It will stop recording payments.`)) run(() => api.disconnect(d.id), 'Disconnected') }}>Disconnect</button></div>))}</div></div>}
      </>}
    </Screen>
  )
}

export function CatchUp() {
  const { data, api, go, run, say } = usePh()
  const [list, setList] = useState<CatchUpData | null>(null)
  const [error, setError] = useState('')
  const [picks, setPicks] = useState<Record<string, boolean>>({})
  const [cats, setCats] = useState<Record<string, string>>({})
  const [plan, setPlan] = useState<ImportPlan['adjustments'] | null>(null)
  const [busy, setBusy] = useState(false)
  const [tick, setTick] = useState(0)

  useEffect(() => { let live = true; api.catchUp().then(r => { if (live) { setList(r); setError('') } }, e => { if (live) setError(e.message) }); return () => { live = false } }, [api, tick])
  useEffect(() => onNative('scanned', r => { if (r.error) say(r.error); setTick(t => t + 1) }), [say])

  const rows = useMemo(() => [...(list?.rows ?? [])].sort((a, b) => 'nmu'.indexOf(a.group[0]) - 'nmu'.indexOf(b.group[0])), [list])
  const on = (r: BackfillRow) => r.group !== 'unclear' && (picks[r.id] ?? r.group === 'new')
  const chosen = rows.filter(on).map(r => ({ id: r.id, categoryId: cats[r.id] ?? r.categoryId }))
  const key = chosen.map(c => c.id).join()
  useEffect(() => {
    if (!key) return
    let live = true
    const t = setTimeout(() => { api.catchUpPreview(key.split(',').map(id => ({ id, categoryId: null }))).then(p => { if (live) setPlan(p) }, () => { if (live) setPlan(null) }) }, 400)
    return () => { live = false; clearTimeout(t) }
  }, [key, api])

  const wallet = (id: string) => data.money?.wallets.find(w => w.id === id)?.name ?? 'Wallet'
  const signed = (s: { type: string; amount: number } | null) => s ? `${s.type === 'income' ? '+' : '−'}${rupees(s.amount)}` : 'removed'
  async function add() {
    setBusy(true)
    if (await run(async () => { const n = await api.catchUpAdd(chosen); say(`${n} payments added`) })) { setPicks({}); setTick(t => t + 1) }
    setBusy(false)
  }

  return (
    <Screen ground="var(--gm)">
      <Back title="Catch up" to="health" />
      {error ? <div className="ph-card" role="alert"><b>The list did not load</b><p className="ph-mu" style={{ margin: '4px 0 14px' }}>{error}</p><button type="button" className="ph-btn quiet small" onClick={() => setTick(t => t + 1)}>Try again</button></div>
        : !list ? <p className="ph-mu">Finding missed payments…</p> : <>
          {list.last && <div className="ph-note"><b>{list.last.count} payments were added on {shortDate(list.last.at)}.</b><button type="button" className="ph-btn quiet small" style={{ marginTop: 10, background: 'var(--s1)' }} onClick={async () => { if (window.confirm('Remove those payments and put your balance corrections back?') && await run(() => api.catchUpUndo(list.last!.id), 'Put back as before')) setTick(t => t + 1) }}>Undo</button></div>}
          {rows.length === 0 ? <div className="ph-block ph-mint"><h2 className="ph-serif" style={{ fontSize: 34 }}>Nothing is missing</h2><p style={{ marginTop: 10, fontWeight: 600 }}>Old bank messages from your phone show up here before they are added.</p></div> : <>
            <div className="ph-row" style={{ alignItems: 'baseline' }}><b className="ph-num" style={{ fontSize: 72, color: 'var(--mint)' }}>{chosen.length}</b><b style={{ fontSize: 17 }}>of {rows.length} payments to add</b></div>
            <div className="ph-card" style={{ padding: '6px 20px' }}><div className="ph-list">{rows.map(r => (
              <div key={r.id}>
                <label className="ph-row" style={{ minHeight: 44 }}>
                  <input type="checkbox" checked={on(r)} disabled={r.group === 'unclear'} onChange={e => setPicks({ ...picks, [r.id]: e.target.checked })} />
                  <span className="ph-grow1"><b className="ph-clip" style={{ display: 'block' }}>{r.note.replace(/^a\/c\s*/i, '')}</b>
                    <span style={{ fontSize: 14, color: r.group === 'new' ? 'var(--mu)' : 'var(--honey)' }}>{shortDate(r.date)}. {r.why ?? (r.match ? `Probably already there as ${r.match.note || 'an entry'}` : r.type === 'transfer' ? 'Between your wallets' : wallet(r.accountId!))}</span></span>
                  <b>{r.type === 'income' ? '+' : ''}{rupees(r.amount)}</b>
                </label>
                {on(r) && r.type !== 'transfer' && <select className="ph-field" style={{ minHeight: 44, marginTop: 8, padding: '8px 14px', fontSize: 15 }} aria-label={`Category for ${r.note}`} value={cats[r.id] ?? r.categoryId ?? ''} onChange={e => setCats({ ...cats, [r.id]: e.target.value })}>
                  <option value="">No category</option>{data.money?.cats.filter(c => c.kind === r.type && !c.is_archived).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
              </div>))}</div></div>
            {chosen.length > 0 && plan && <div className="ph-card" style={{ fontSize: 15 }}>
              <b>{plan.length ? 'Payments you already corrected for will not change your balance' : 'No balance corrections are affected'}</b>
              {plan.map(p => <p key={p.id} className="ph-mu" style={{ marginTop: 6 }}>{wallet(p.wallet)} correction of {shortDate(p.date)}: {signed(p.from)} becomes {signed(p.to)}</p>)}
            </div>}
            <button type="button" className="ph-btn big ph-mint" disabled={!chosen.length || busy} onClick={add}>{busy ? 'Adding…' : `Add ${chosen.length} ${chosen.length === 1 ? 'payment' : 'payments'}`}</button>
          </>}
          <button type="button" className="ph-btn quiet" onClick={() => go('money')}>Back to Money</button>
        </>}
    </Screen>
  )
}

function Debt({ d }: { d: DebtStatus }) {
  const { data, api, run } = usePh()
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState(String(d.outstanding))
  const [wallet, setWallet] = useState(data.money!.wallets[0]?.id ?? '')
  const [busy, setBusy] = useState(false)
  const n = Number(amount), lent = d.direction === 'lent'
  return (
    <div className="ph-card">
      <div className="ph-row"><span className="ph-grow1"><b style={{ fontSize: 18 }}>{d.person}</b><br /><span className="ph-mu" style={{ fontSize: 15 }}>{lent ? 'Owes you' : 'You owe'}, {d.daysOut ? `${d.daysOut} ${d.daysOut === 1 ? 'day' : 'days'}` : 'since today'}{d.overdue ? ', overdue' : ''}</span></span><b className="ph-num" style={{ fontSize: 30, color: lent ? 'var(--mint)' : 'var(--coral)' }}>{rupees(d.outstanding)}</b></div>
      {!open ? <button type="button" className="ph-btn quiet small" style={{ marginTop: 14, width: '100%' }} onClick={() => setOpen(true)}>{lent ? 'Money came back' : 'I paid some back'}</button> : (
        <form style={{ display: 'grid', gap: 10, marginTop: 14 }} onSubmit={async e => { e.preventDefault(); setBusy(true); if (await run(() => api.repay(d, n, wallet), n >= d.outstanding ? `Settled with ${d.person}` : `${rupees(n)} recorded`)) setOpen(false); setBusy(false) }}>
          <input className="ph-field" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} aria-label="Amount" />
          <select className="ph-field" value={wallet} onChange={e => setWallet(e.target.value)} aria-label="Wallet">{data.money!.wallets.map(w => <option key={w.id} value={w.id}>{lent ? 'Into' : 'From'} {w.name}</option>)}</select>
          <button className="ph-btn ph-mint" disabled={busy || !(n > 0) || n > d.outstanding || !wallet}>{n > d.outstanding ? `At most ${rupees(d.outstanding)}` : 'Record it'}</button>
        </form>)}
    </div>
  )
}

export function Udhaar() {
  const { data } = usePh()
  const open = data.money?.debts.filter(d => d.outstanding > 0) ?? []
  const sum = (dir: string) => open.filter(d => d.direction === dir).reduce((s, d) => s + d.outstanding, 0)
  return (
    <Screen>
      <Back title="Udhaar" to="rooms" />
      {!data.money ? <Missing what="Udhaar" /> : open.length === 0 ? <div className="ph-block ph-mint"><h2 className="ph-serif" style={{ fontSize: 34 }}>Nobody owes anybody</h2><p style={{ marginTop: 10, fontWeight: 600 }}>Say “Gave Rohan 500 cash” in Capture to start one.</p></div> : <>
        <div className="ph-tiles" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <div className="ph-tile" style={{ background: 'var(--mint)', color: 'var(--on)' }}><b>Coming to you</b><b className="ph-num" style={{ fontSize: 34 }}>{rupees(sum('lent'))}</b></div>
          <div className="ph-tile" style={{ background: 'var(--gc)' }}><b>You owe</b><b className="ph-num" style={{ fontSize: 34 }}>{rupees(sum('borrowed'))}</b></div>
        </div>
        {open.map(d => <Debt key={d.tx.id} d={d} />)}
      </>}
    </Screen>
  )
}
