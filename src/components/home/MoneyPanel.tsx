'use client'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { allowance, entries, flow, niceDate, payCards, payee, rupees, weekBars, exact } from '@/lib/phone/compute'
import type { MoneyData } from '@/lib/phone/api'
import type { Transaction } from '@/lib/types'

const ago = (iso: string) => { const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000)); return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} ${Math.round(m / 1440) === 1 ? 'day' : 'days'} ago` }

export default function MoneyPanel({ money, today, waiting, busy, onSort, onRetry }: { money: MoneyData | null; today: string; waiting: number; busy: boolean; onSort: (tx: Transaction, category: string, name: string) => void; onRetry: () => void }) {
  const [picked, setPicked] = useState(6)
  const v = useMemo(() => money && {
    a: allowance(money.cats, money.wallets, money.txns, today), bars: weekBars(money.txns, today),
    cards: payCards(money.review, money.txns, money.cats), latest: entries(money.txns, [], '', '').slice(0, 4),
  }, [money, today])
  if (!money || !v) return <section aria-label="Money" className="hm-panel money"><h2>Money did not load</h2><p>Check your internet, then try again. Nothing was changed.</p><button type="button" className="hm-btn" onClick={onRetry}>Try again</button></section>

  const { a, bars, cards, latest } = v, top = Math.max(...bars.map(b => b.total), 1), day = bars[picked], card = cards[0]
  const cats = money.cats.filter(c => c.kind === card?.tx.type && !c.is_archived)
  return (
    <section aria-label="Money" className="hm-panel money">
      <div className="hm-split">
        <div>
          <h2>{a.todayLeft < 0 ? 'Over for today' : 'Left to spend today'}</h2>
          <b className="hm-num hm-huge">{rupees(Math.abs(a.todayLeft))}</b>
          <p>{a.overBy ? `You are ${rupees(a.overBy)} over ${a.basis === 'budget' ? 'your budgets this month' : 'what is in your wallets'}.` : `${rupees(a.perDay)} a day until ${niceDate(a.until)}, from ${a.basis === 'budget' ? `your ${new Intl.ListFormat('en-GB').format(a.names)} ${a.names.length > 1 ? 'budgets' : 'budget'}` : 'what is in your wallets'}.`}</p>
        </div>
        <div className="hm-week">
          <div className="hm-bars">{bars.map((b, i) => (
            <button type="button" key={b.date} aria-pressed={i === picked} aria-label={`${b.label}, ${rupees(b.total)}`} onClick={() => setPicked(i)}><i style={{ height: `${Math.max(5, b.total / top * 100)}%` }} /><span>{b.letter}</span></button>
          ))}</div>
          <p className="hm-between"><span>{day.label}</span><b>{rupees(day.total)} spent</b></p>
        </div>
      </div>

      {card && (
        <div className="hm-sort">
          <div className="hm-between"><b>{payee(card.tx)}, {exact(Number(card.tx.amount))}</b><span className="hm-mu">{cards.length === 1 ? 'Last one to sort' : `${cards.length} to sort`}</span></div>
          <div className="hm-chips">
            {card.choices.map(c => <button type="button" key={c.id} className="hm-btn small" disabled={busy} onClick={() => onSort(card.tx, c.id, c.name)}>{c.name}</button>)}
            <select key={card.tx.id} aria-label="Another category" className="hm-select" value="" disabled={busy} onChange={e => { const c = cats.find(x => x.id === e.target.value); if (c) onSort(card.tx, c.id, c.name) }}>
              <option value="">Another</option>{cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        </div>
      )}
      {waiting > 0 && <Link className="hm-line" href="/m?v=catchup"><span>{waiting} older bank {waiting === 1 ? 'message is' : 'messages are'} waiting for you</span><b>Add or skip</b></Link>}

      <div className="hm-split even">
        <div><h3>Wallets</h3>{money.wallets.length ? <ul className="hm-list">{money.wallets.map(w => <li key={w.id}><span className="hm-clip">{w.name}</span><b>{exact(w.balance)}</b></li>)}</ul> : <p>No wallets yet. Add one in Budget.</p>}</div>
        <div><h3>Latest payments</h3>{latest.length ? <ul className="hm-list">{latest.map(t => <li key={t.id}><span className="hm-clip">{payee(t)}</span><b>{flow(t)}{exact(Number(t.amount))}</b></li>)}</ul> : <p>No payments yet.</p>}</div>
      </div>
      <p className="hm-between"><Link href="/budget">Open Budget</Link>{money.lastSms && <span className="hm-mu">Last bank message {ago(money.lastSms)}</span>}</p>
    </section>
  )
}
