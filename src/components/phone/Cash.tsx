'use client'
// Once a week: count the cash, then say where the difference went.
import { useState } from 'react'
import { amountOf, exact } from '@/lib/phone/compute'
import { send } from '@/lib/phone/native'
import { countDue } from '@/lib/phone/watch'
import { Icon } from './icons'
import { Back, Missing, Screen, usePh } from './ui'

const KEY = 'lifeos.cash.counted'
export const cashDue = (today: string) => countDue(localStorage.getItem(KEY), today)

export default function Cash() {
  const { data, api, run, go, say } = usePh(), m = data.money
  const [i, setI] = useState(0), [text, setText] = useState(''), [counted, setCounted] = useState<number | null>(null)
  const [skipped, setSkipped] = useState(false)
  const [part, setPart] = useState(''), [busy, setBusy] = useState(false), [found, setFound] = useState(0), [done, setDone] = useState(false)
  if (!m) return <Screen ground="var(--gm)"><Back title="Count your cash" to="money" /><Missing what="Your wallets" /></Screen>
  const list = m.wallets.filter(w => w.type === 'cash'), w = list[i]
  if (!w && !done) return <Screen ground="var(--gm)"><Back title="Count your cash" to="money" /><p className="ph-card">You have no cash wallet. Add one in Budget on the website.</p></Screen>

  if (done) return <Screen ground="var(--gm)"><Back title="Count your cash" to="money" />
    <div className="ph-sorted ph-pop"><Icon n="check" s={42} w={2.6} />Your cash is right</div>
    <p className="ph-mu" style={{ textAlign: 'center' }}>{found > 0 ? `${exact(found)} that was missing is written down now.` : 'Nothing was missing.'} Next count on Sunday.</p>
    <button type="button" className="ph-btn ph-mint" onClick={() => go('money')}>Go to Money</button></Screen>

  const typed = amountOf(text), good = text.trim() !== '' && Number.isFinite(typed) && typed >= 0
  // Worked out from the wallet each time, so every part you explain makes it smaller.
  const diff = counted === null ? 0 : Math.round((counted - w.balance) * 100) / 100, gap = Math.abs(diff)
  const p = amountOf(part), piece = part.trim() === '' ? gap : p, fits = Number.isFinite(piece) && piece > 0 && piece <= gap
  const cats = m.cats.filter(c => c.kind === (diff < 0 ? 'expense' : 'income') && !c.is_archived), banks = m.wallets.filter(x => x.id !== w.id && x.type !== 'cash')

  const next = (skip = false) => {
    setText(''); setCounted(null); setPart('')
    if (i + 1 < list.length) { setSkipped(s => s || skip); setI(i + 1); return }
    localStorage.setItem(KEY, data.today); send('cashDone')
    // Never say the cash is right when a wallet was not counted.
    if (skip || skipped) { say(list.length > 1 ? 'Finished. A skipped wallet was not checked' : 'Skipped until Sunday'); go('money') } else setDone(true)
  }
  async function save(job: () => Promise<unknown>, said: string, n: number) {
    if (busy) return
    setBusy(true)
    if (await run(job, said)) { setPart(''); setFound(f => Math.round((f + n) * 100) / 100) }
    setBusy(false)
  }
  const spend = (categoryId: string, name: string, family: boolean) => save(() => api.saveEntry({ type: diff < 0 ? 'expense' : 'income', amount: piece, categoryId, walletId: w.id, toId: '', date: data.today, note: 'Found in the cash count', family: diff < 0 && family }, null), `${exact(piece)} in ${name}`, piece)

  return (
    <Screen ground="var(--gm)">
      <Back title={list.length > 1 ? `Count your cash, ${i + 1} of ${list.length}` : 'Count your cash'} to="money" />
      {counted === null ? <form key={w.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 16 }} onSubmit={e => { e.preventDefault(); if (good) setCounted(typed) }}>
        <h2 className="ph-serif" style={{ fontSize: 34 }}>How much is in {w.name}?</h2>
        <label className="ph-amount"><span aria-hidden="true">₹</span><input inputMode="decimal" autoComplete="off" autoFocus value={text} placeholder="0" aria-label={`Cash in ${w.name}`} onChange={e => setText(e.target.value)} /></label>
        <p className="ph-mu">Count notes and coins. You see what Life OS expected after you type it, so the count stays honest.</p>
        <button className="ph-btn big ph-mint" disabled={!good}>Compare</button>
        <button type="button" className="ph-btn quiet" onClick={() => next(true)}>{list.length > 1 ? 'Skip this wallet' : 'Skip this week'}</button>
      </form> : gap < .01 ? <>
        <div className="ph-sorted ph-pop"><Icon n="check" s={42} w={2.6} />{w.name} matches</div>
        <button type="button" className="ph-btn big ph-mint" onClick={() => next()}>{i + 1 < list.length ? 'Next wallet' : 'Finish'}</button>
      </> : <>
        <div className="ph-block ph-honey"><b className="ph-num" style={{ display: 'block', fontSize: 48 }}>{exact(gap)}</b>
          <p style={{ marginTop: 6, fontWeight: 600 }}>{diff < 0 ? 'was spent and not written down' : 'more than Life OS knew about'}. You have {exact(counted)}, it expected {exact(w.balance)}.</p></div>
        <label><span className="ph-label">{diff < 0 ? 'What was it spent on? Change the amount to split it.' : 'Where did it come from? Change the amount to split it.'}</span><input className="ph-field" inputMode="decimal" autoComplete="off" value={part} placeholder={exact(gap)} onChange={e => setPart(e.target.value)} /></label>
        {part.trim() !== '' && !fits && <p role="alert" style={{ marginTop: -8, fontSize: 15 }}>Enter up to {exact(gap)}.</p>}
        {diff > 0 && banks.length > 0 && <div><span className="ph-label">Taken out from</span><div className="ph-pick">{banks.map(b => <button key={b.id} type="button" disabled={!fits || busy} onClick={() => save(() => api.saveEntry({ type: 'transfer', amount: piece, categoryId: '', walletId: b.id, toId: w.id, date: data.today, note: 'Cash taken out', family: false }, null), `${exact(piece)} moved from ${b.name}`, piece)}>{b.name}</button>)}</div></div>}
        {cats.length > 0 && <div>{diff > 0 && <span className="ph-label">Or received as</span>}<div className="ph-pick" role="group" aria-label="Category">{cats.map(c => <button key={c.id} type="button" disabled={!fits || busy} onClick={() => spend(c.id, c.name, c.default_scope === 'family')}>{c.name}</button>)}</div></div>}
        <button type="button" className="ph-btn quiet" disabled={busy} onClick={() => save(() => api.setBalance(w.id, counted), `${w.name} is now ${exact(counted)}`, 0)}>I don’t remember, just correct it</button>
        <button type="button" className="ph-btn quiet" disabled={busy} onClick={() => { setCounted(null); setPart('') }}>Count again</button>
      </>}
    </Screen>
  )
}
