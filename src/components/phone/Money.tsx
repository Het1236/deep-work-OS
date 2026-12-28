'use client'
import { useMemo, useRef, useState } from 'react'
import { allowance, entries, exact, niceDate, payCards, payee, rupees, toneOf, weekBars, type PayCard } from '@/lib/phone/compute'
import { payeeKey, payeesToSort, keptLoose, looseToSort } from '@/lib/payees'
import { Icon } from './icons'
import { EntryRow } from './Ledger'
import { bills, moneyWatch } from '@/lib/phone/watch'
import { cashDue } from './Cash'
import { ago, isQuiet, Missing, Screen, usePh } from './ui'

function Pay({ card, onSort }: { card: PayCard; onSort: (catId: string, name: string, label?: string) => void }) {
  const { data } = usePh()
  const { tx, choices, times } = card
  const [dx, setDx] = useState(0)
  const [drag, setDrag] = useState(false)
  const [more, setMore] = useState(false)
  const [label, setLabel] = useState('')
  const x0 = useRef(0)
  const nameless = /^x+\d{3,4}$/.test(tx.merchant ?? '')
  const sort = (id: string, name: string) => onSort(id, name, label.trim() || undefined)
  const drop = () => { if (!drag) return; setDrag(false); if (dx > 90 && choices[0]) sort(choices[0].id, choices[0].name); else setDx(0) }
  return (
    <div className="ph-pay" style={{ transform: `translateX(${dx}px) rotate(${dx / 22}deg)`, transition: drag ? 'none' : 'transform .4s cubic-bezier(.2,1.3,.3,1)' }}
      onPointerDown={e => { if ((e.target as HTMLElement).closest('button,input,select')) return; x0.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); setDrag(true) }}
      onPointerMove={e => { if (drag) setDx(Math.max(-40, e.clientX - x0.current)) }} onPointerUp={drop} onPointerCancel={() => { setDrag(false); setDx(0) }}>
      <div className="ph-row" style={{ alignItems: 'flex-start' }}>
        <div className="ph-grow1"><b className="ph-clip" style={{ display: 'block', fontSize: 20 }}>{payee(tx)}</b><span className="ph-mu" style={{ fontSize: 15 }}>{tx.txn_date === data.today ? 'Today' : niceDate(tx.txn_date)}{times > 1 ? `, ${times} times so far` : ''}</span></div>
        <b className="ph-num" style={{ fontSize: 32 }}>{tx.type === 'income' ? '+' : ''}{rupees(Number(tx.amount))}</b>
      </div>
      <p style={{ fontSize: 15 }}>{choices[0] ? `Swipe right for ${choices[0].name}, or choose:` : 'Choose a category:'}</p>
      <div className="ph-chips">
        {choices.slice(0, more ? 3 : 2).map(c => <button key={c.id} type="button" className="ph-clip" onClick={() => sort(c.id, c.name)} style={{ background: `var(--${toneOf(c.name)})`, color: 'var(--on)' }}>{c.name.split(/ [&/] /)[0]}</button>)}
        {!more && <button type="button" onClick={() => setMore(true)} style={{ background: 'var(--s2)' }}>More</button>}
      </div>
      {more && <>
        <select className="ph-field" aria-label="Another category" value="" onChange={e => { const c = data.money!.cats.find(c => c.id === e.target.value); if (c) sort(c.id, c.name) }}>
          <option value="" disabled>Another category</option>
          {data.money!.cats.filter(c => c.kind === tx.type && !c.is_archived).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        {nameless && <input className="ph-field" value={label} onChange={e => setLabel(e.target.value)} maxLength={40} placeholder="Give it a name first, like Fafda stall" aria-label="Name for this account" />}
      </>}
    </div>
  )
}

const SEEN = 'lifeos.money.seen'
const seenNotes = (): string[] => { try { return JSON.parse(localStorage.getItem(SEEN) ?? '[]') } catch { return [] } }

export default function Money() {
  const { data, go, run, api, say } = usePh()
  const [day, setDay] = useState(6)
  const [gone, setGone] = useState<string[]>([])
  const [seen, setSeen] = useState(seenNotes)
  const m = data.money
  const v = useMemo(() => m && {
    a: allowance(m.cats, m.wallets, m.txns, data.today), bars: weekBars(m.txns, data.today),
    cards: payCards(m.review, m.txns, m.cats), latest: entries(m.txns, m.cats, '', '').slice(0, 4), soon: bills(m.txns, m.bills, m.wallets, data.today), look: moneyWatch({ ...m, rules: m.bills, today: data.today }).filter(w => w.kind !== 'bill'),
    sortable: [...payeesToSort(m.txns, m.cats, m.rules), ...looseToSort(m.txns, m.cats, keptLoose())],
  }, [m, data.today])
  if (!m || !v) return <Screen tabbed ground="var(--gm)" ox="32%"><h1 className="ph-serif" style={{ fontSize: 42 }}>Money</h1><Missing what="Your money" /></Screen>

  const { a, bars, soon } = v
  const cards = v.cards.filter(c => !gone.includes(c.tx.id))
  const notes = v.look.filter(w => !seen.includes(w.id))
  const hide = (id: string) => { const next = [...seen, id].slice(-100); localStorage.setItem(SEEN, JSON.stringify(next)); setSeen(next) }
  const top = Math.max(...bars.map(b => b.total), 1)
  const odd = m.review.filter(r => !r.transaction_id && !gone.includes(r.id))
  const phone = data.phone?.devices[0]
  const quiet = phone && (!phone.sms_permission || isQuiet(phone.last_seen_at))

  async function sort(c: PayCard, catId: string, name: string, label?: string) {
    setGone(g => [...g, c.tx.id])
    const done = c.tx.merchant ? `${label || payee(c.tx)} is ${name} from now on` : `Filed under ${name}`
    const key = payeeKey(c.tx), older = v!.sortable.find(p => p.key === key)?.unsorted.filter(t => t.id !== c.tx.id).length
    if (!await run(() => api.sort(c.tx, catId, label), done)) setGone(g => g.filter(x => x !== c.tx.id))
    else if (older) say(done, { label: `Sort ${older} older`, run: () => go('payee', key) })
  }

  return (
    <Screen tabbed ground="var(--gm)" ox="32%">
      <div>
        <p style={{ fontWeight: 600 }}>{a.overBy ? 'Over budget by' : 'You can spend'}</p>
        <h1 className="ph-num" style={{ margin: '4px 0 6px', fontSize: 'clamp(54px,19vw,76px)', color: a.overBy ? 'var(--coral)' : 'var(--mint)' }}>{rupees(a.overBy || a.perDay)}</h1>
        <p className="ph-mu">{a.overBy ? `with ${niceDate(a.until)} still to come` : `a day until ${niceDate(a.until)}`}. {a.basis === 'budget' ? `From ${a.names.length === 1 ? 'your budget' : 'your budgets'} for ${new Intl.ListFormat('en-IN').format(a.names)}.` : 'From what is in your wallets, because no budgets are set.'}</p>
      </div>

      <button type="button" className="ph-btn big ph-mint" onClick={() => go('quick')}><Icon n="plus" s={22} w={2.4} />Add a payment</button>

      <div>
        <div className="ph-bars">
          {bars.map((b, i) => <button key={b.date} type="button" aria-label={`${b.label}, ${rupees(b.total)}`} aria-pressed={i === day} onClick={() => setDay(i)}><i className="ph-grow" style={{ height: Math.round(b.total / top * 108 + 6) }} />{b.letter}</button>)}
        </div>
        <div className="ph-between" style={{ marginTop: 12, fontSize: 17 }}><b>{bars[day].label}</b><b>{rupees(bars[day].total)}</b></div>
      </div>

      {cashDue(data.today) && m.wallets.some(w => w.type === 'cash') && <button type="button" className="ph-block ph-honey ph-between" style={{ width: '100%', textAlign: 'left', padding: '16px 20px' }} onClick={() => go('cash')}><span><b style={{ display: 'block', fontSize: 17 }}>Count your cash</b><span style={{ fontWeight: 600, fontSize: 15 }}>One minute, once a week</span></span></button>}

      {notes.length > 0 && <div className="ph-card"><b>Worth a look</b><div className="ph-list">{notes.map(w => <div key={w.id}>
        <b style={{ display: 'block' }}>{w.title}</b><p className="ph-mu" style={{ fontSize: 15, margin: '2px 0 10px' }}>{w.text}</p>
        <div className="ph-row" style={{ gap: 8 }}>{(w.tx || w.wallet) && <button type="button" className="ph-btn small ph-mint" onClick={() => w.tx ? go('entry', w.tx) : go('wallet', w.wallet)}>{w.tx ? 'See the payment' : 'Correct it'}</button>}<button type="button" className="ph-btn quiet small" onClick={() => hide(w.id)}>It’s fine</button></div>
      </div>)}</div></div>}

      {cards.length > 0 ? (
        <div>
          <div className="ph-stack"><Pay key={cards[0].tx.id} card={cards[0]} onSort={(id, name, label) => sort(cards[0], id, name, label)} /></div>
          {cards.length > 1 && <p className="ph-mu" style={{ textAlign: 'center', fontSize: 15, marginTop: 18 }}>{cards.length - 1} more to sort</p>}
        </div>
      ) : gone.length > 0 ? <div className="ph-sorted ph-pop"><Icon n="check" s={42} w={2.6} />Every payment is sorted</div> : null}

      {v.sortable.length > 0 && <button type="button" className="ph-card ph-row" style={{ width: '100%', textAlign: 'left' }} onClick={() => go('payees')}>
        <span className="ph-grow1"><b style={{ display: 'block' }}>{v.sortable.reduce((s, p) => s + p.unsorted.length, 0)} payments to sort</b><span className="ph-mu" style={{ fontSize: 15 }}>One tap files everything paid to the same person</span></span>
        <Icon n="pen" s={20} />
      </button>}

      <button type="button" onClick={() => go('health')} className="ph-row" style={{ background: 'none', padding: 0, minHeight: 44, fontSize: 15, fontWeight: 600 }}>
        <span style={{ width: 10, height: 10, borderRadius: 5, background: phone && !quiet ? 'var(--mint)' : 'var(--honey)' }} />
        {!phone ? 'Bank messages are not connected' : quiet ? 'Your phone has gone quiet' : 'Bank messages are arriving'}
        <span className="ph-mu" style={{ marginLeft: 'auto' }}>{ago(m.lastSms)}</span>
      </button>

      {odd.map(s => (
        <div key={s.id} className="ph-card">
          <b>{s.error || 'This message needs a look'}</b>
          <p className="ph-mu" style={{ fontSize: 15, margin: '6px 0 12px', overflowWrap: 'anywhere' }}>{s.subject || s.body.slice(0, 160)}</p>
          <button type="button" className="ph-btn quiet small" onClick={async () => { setGone(g => [...g, s.id]); if (!await run(() => api.dismiss(s.id), 'Dismissed. Nothing was added')) setGone(g => g.filter(x => x !== s.id)) }}>Dismiss</button>
        </div>
      ))}

      <div className="ph-card"><b>Your wallets</b><p className="ph-mu" style={{ fontSize: 14, marginTop: 2 }}>Tap one to correct its balance</p><div className="ph-list" style={{ marginTop: 6 }}>{m.wallets.map(w => <button key={w.id} type="button" className="ph-between" style={{ width: '100%', background: 'none', textAlign: 'left', alignItems: 'center' }} aria-label={`${w.name}, ${exact(w.balance)}`} onClick={() => go('wallet', w.id)}><span>{w.name}</span><span className="ph-row" style={{ gap: 8 }}><b>{rupees(w.balance)}</b><Icon n="pen" s={18} /></span></button>)}</div></div>

      <div className="ph-card"><b>Latest payments</b><div className="ph-list">{v.latest.map(t => <div key={t.id} style={{ padding: 0 }}><EntryRow t={t} /></div>)}</div><button type="button" className="ph-btn quiet" style={{ width: '100%', marginTop: 12 }} onClick={() => go('payments')}>See all and edit</button></div>

      {soon.length > 0 && <div className="ph-card"><b>Coming up</b><div className="ph-list">{soon.map(r => <div key={r.name + r.due} className="ph-between" style={{ alignItems: 'center' }}><span>{r.name}<br /><span className="ph-mu" style={{ fontSize: 14 }}>Around {niceDate(r.due)}{r.short ? `. ${r.short}` : ''}</span></span><b>{rupees(r.amount)}</b></div>)}</div></div>}


    </Screen>
  )
}
