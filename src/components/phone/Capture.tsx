'use client'
import { useEffect, useRef, useState } from 'react'
import { addDays, niceDate, rupees, toneOf, type Tone } from '@/lib/phone/compute'
import { isNative, onNative, send } from '@/lib/phone/native'
import { isOffline, type Bill } from '@/lib/phone/api'
import { blobToBase64, compressImage } from '@/lib/nutrition'
import type { CaptureAction } from '@/lib/ai/intent'
import type { MealDraftItem, MealType, Transaction } from '@/lib/types'
import { Icon } from './icons'
import { usePh } from './ui'

const QUEUE = 'lifeos.phone.queue'
export const queued = (): string[] => { try { return JSON.parse(localStorage.getItem(QUEUE) ?? '[]') } catch { return [] } }
const setQueue = (q: string[]) => localStorage.setItem(QUEUE, JSON.stringify(q))

type Item = { title: string; sub: string; value: string; tone: Tone }
function describe(a: CaptureAction, today: string): Item {
  switch (a.module) {
    case 'budget': return { title: a.note || a.categoryName || (a.type === 'income' ? 'Money in' : 'Spent'), sub: [a.categoryName ?? 'No category', a.walletName && `${a.type === 'income' ? 'into' : 'from'} ${a.walletName}`].filter(Boolean).join(', '), value: `${a.type === 'income' ? '+' : ''}${rupees(a.amount)}`, tone: 'mint' }
    case 'transfer': return { title: 'Move money', sub: `${a.fromWallet ?? 'Which wallet?'} to ${a.toWallet ?? 'which wallet?'}`, value: rupees(a.amount), tone: 'mint' }
    case 'debt': return { title: { lent: `Lent to ${a.person}`, borrowed: `Borrowed from ${a.person}`, returned_to_me: `${a.person} paid you back`, i_returned: `Paid ${a.person} back` }[a.kind], sub: `${a.walletName ?? 'Default wallet'}. Check this one`, value: rupees(a.amount), tone: 'mint' }
    case 'savings': return { title: a.goalName ?? 'Savings', sub: a.direction === 'add' ? 'Put aside' : 'Taken out', value: rupees(a.amount), tone: 'mint' }
    case 'budget_set': return { title: `Budget for ${a.categoryName ?? 'which category?'}`, sub: 'Every month', value: rupees(a.amount), tone: 'mint' }
    case 'meal': return { title: a.description, sub: `${a.mealType ? a.mealType[0].toUpperCase() + a.mealType.slice(1) : 'Meal'}, protein worked out when saved`, value: '', tone: 'coral' }
    case 'task': return { title: a.title, sub: a.projectName ? `Task in ${a.projectName}` : 'New task', value: !a.scheduledDate ? '' : a.scheduledDate === today ? 'Today' : a.scheduledDate === addDays(today, 1) ? 'Tomorrow' : niceDate(a.scheduledDate), tone: 'sky' }
    case 'habit': return { title: a.habitName, sub: 'Habit done', value: '', tone: 'coral' }
    case 'journal': return { title: a.text, sub: 'Journal', value: '', tone: 'honey' }
    case 'new_project': return { title: a.title, sub: 'New project', value: '', tone: 'iris' }
    case 'new_goal': return { title: a.title, sub: 'New goal', value: a.targetAmount ? rupees(a.targetAmount) : '', tone: 'iris' }
    default: return { title: 'Not sure about part of this', sub: a.reason, value: '', tone: 'honey' }
  }
}
const COUNT = ['nothing', 'one thing', 'two things', 'three things', 'four things', 'five things']
const mealNow = (): MealType => { const h = new Date().getHours(); return h < 11 ? 'breakfast' : h < 16 ? 'lunch' : h < 19 ? 'snack' : 'dinner' }

/* eslint-disable @typescript-eslint/no-explicit-any */
export default function Capture({ close, mode, shared }: { close: () => void; mode: 'type' | 'speak' | null; shared: string }) {
  const { api, data, go, run, say, refresh } = usePh()
  const [text, setText] = useState(() => shared || queued()[0] || '')
  const [fromQueue] = useState(() => !shared && !!queued()[0])
  const [actions, setActions] = useState<CaptureAction[] | null>(null)
  const [off, setOff] = useState<number[]>([])
  const [listening, setListening] = useState(false)
  const [busy, setBusy] = useState('')
  const [meal, setMeal] = useState<{ name: string; items: MealDraftItem[]; photo: Blob } | null>(null)
  const [bill, setBill] = useState<Bill | null>(null)
  const [cat, setCat] = useState('')
  const [wallet, setWallet] = useState('')
  const box = useRef<HTMLTextAreaElement>(null), panel = useRef<HTMLElement>(null)
  const rec = useRef<any>(null)
  const textRef = useRef(text)
  const change = (t: string) => { textRef.current = t; setText(t); setActions(null); setOff([]) }

  async function read(t = textRef.current) {
    if (!t.trim()) { box.current?.focus(); return }
    setBusy('Reading it')
    try { setActions(await api.parse(t.trim())) } catch (e) {
      if (isOffline(e)) { if (!fromQueue) setQueue([...queued(), t.trim()]); say('No internet. Kept on this phone for later'); close() } else say((e as Error).message)
    }
    setBusy('')
  }

  function listen() {
    if (listening) { if (isNative()) send('stopListening'); else rec.current?.stop(); return }
    if (isNative()) { change(''); setListening(true); send('listen'); return }
    const Speech = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition
    if (!Speech) { say('This browser cannot listen. Type it instead'); box.current?.focus(); return }
    const r = new Speech()
    Object.assign(r, { lang: 'en-IN', interimResults: true, continuous: false })
    r.onresult = (e: any) => change(Array.from(e.results as any[]).map((x: any) => x[0].transcript).join(' '))
    r.onerror = (e: any) => { setListening(false); if (e.error !== 'aborted') say(e.error === 'not-allowed' ? 'The microphone is not allowed yet' : 'Did not catch that. Try again') }
    r.onend = () => { setListening(false); if (textRef.current.trim()) read() }
    rec.current = r
    change(''); setListening(true); r.start()
  }
  const live = useRef({ read, change })
  useEffect(() => { live.current = { read, change } })
  useEffect(() => onNative('heard', h => { if (h.error) { setListening(false); say(h.error); return } live.current.change(h.text); if (h.done) { setListening(false); if (h.text.trim()) live.current.read(h.text) } }), [say])
  const begin = useRef(listen)
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null
    if (mode === 'type') box.current?.focus(); else panel.current?.focus()
    if (mode === 'speak') begin.current()
    return () => { rec.current?.abort?.(); send('stopListening'); from?.focus?.() }
  }, [mode])

  async function photo(e: React.ChangeEvent<HTMLInputElement>, kind: 'meal' | 'bill') {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setActions(null); setMeal(null); setBill(null)
    setBusy(kind === 'meal' ? 'Looking at your plate' : 'Reading the bill')
    try {
      const small = await compressImage(file), b64 = await blobToBase64(small)
      if (kind === 'meal') setMeal({ ...await api.readMeal(b64), photo: small })
      else { setBill(await api.readBill(b64)); setWallet(data.money?.wallets.find(w => w.type === 'cash')?.id ?? data.money?.wallets[0]?.id ?? '') }
    } catch (err) { say(isOffline(err) ? 'Photos need internet. Try again in a moment' : (err as Error).message) }
    setBusy('')
  }

  // The bank message may have recorded this bill already. Then the items join that payment.
  const match: Transaction | null = bill && data.money ? data.money.txns.find(t => t.type === 'expense' && Math.abs(Number(t.amount) - bill.total) < .01 && !t.details?.items?.length && Math.abs(Date.parse(t.txn_date) - Date.parse(bill.date ?? data.today)) <= 2 * 86_400_000) ?? null : null
  const good = actions?.flatMap((a, i) => a.module !== 'unknown' && !off.includes(i) ? [a] : []) ?? []

  async function save() {
    if (meal) { setBusy('Saving'); if (await run(() => api.saveMeal(meal.name, mealNow(), meal.items, meal.photo), `${meal.name} saved`)) close(); setBusy(''); return }
    if (bill) { setBusy('Saving'); if (await run(() => api.saveBill(bill, cat, wallet, match), match ? 'Items added to that payment' : `${rupees(bill.total)} saved`)) close(); setBusy(''); return }
    if (!actions) { read(); return }
    if (!good.length) { say('Tick at least one'); return }
    setBusy('Saving')
    try {
      const results = await api.apply(good), bad = results.filter(r => !r.ok)
      if (fromQueue) setQueue(queued().slice(1))
      if (bad.length) { say(bad[0].detail.replace(/<[^>]+>/g, '')); setActions(good.filter((_, i) => !results[i]?.ok)); setOff([]) }
      else { say(good.length === 1 ? 'Saved' : `${COUNT[good.length] ? COUNT[good.length][0].toUpperCase() + COUNT[good.length].slice(1) : `${good.length} things`} saved`); close() }
      refresh()
    } catch (e) { say(isOffline(e) ? 'No internet. Nothing was saved, so try again' : (e as Error).message) }
    setBusy('')
  }

  const title = busy ? `${busy}…` : listening ? 'Listening' : meal ? 'Your plate' : bill ? 'Your bill' : actions ? `Heard ${COUNT[actions.length] ?? `${actions.length} things`}` : fromQueue ? 'Kept from when you were offline' : 'Tell me anything'
  const label = meal ? 'Save meal' : bill ? (match ? 'Add items' : 'Save bill') : !actions ? 'Read it' : good.length > 1 ? `Save all ${['', '', 'two', 'three', 'four', 'five'][good.length] ?? good.length}` : 'Save'
  const ready = !busy && (meal || bill ? !bill || !!match || !!(cat && wallet) : !!text.trim())

  return <>
    <div className="ph-veil" onClick={close} />
    <section ref={panel} tabIndex={-1} className="ph-sheet" role="dialog" aria-modal="true" aria-label="Capture" onKeyDown={e => { if (e.key === 'Escape') close() }} style={{ outline: 'none' }}>
      <div className="ph-between" style={{ alignItems: 'center' }}><h2 aria-live="polite" style={{ fontSize: 20, fontWeight: 700 }}>{title}</h2><button type="button" className="ph-btn quiet small" onClick={close}>Close</button></div>
      {meal ? <input className="ph-field" value={meal.name} onChange={e => setMeal({ ...meal, name: e.target.value })} aria-label="Meal name" />
        : bill ? <div><b className="ph-num" style={{ fontSize: 52 }}>{rupees(bill.total)}</b><p className="ph-mu" style={{ marginTop: 6 }}>{bill.shop ?? 'Shop name not printed'}</p></div>
          : <textarea ref={box} className="ph-said ph-serif" value={text} onChange={e => change(e.target.value)} placeholder="Money, food, tasks. Say it all at once." aria-label="What happened" maxLength={1000} />}

      <div className="ph-heard">
        {actions?.map((a, i) => { const d = describe(a, data.today), on = a.module !== 'unknown' && !off.includes(i); return (
          <button key={i} type="button" className={`ph-item ph-pop ph-${d.tone} ${on ? '' : 'off'}`} aria-pressed={on} disabled={a.module === 'unknown'} onClick={() => setOff(on ? [...off, i] : off.filter(x => x !== i))}>
            <span className="ph-grow1"><b style={{ display: 'block' }}>{d.title}</b><span style={{ fontSize: 14, fontWeight: 600 }}>{on || a.module === 'unknown' ? d.sub : 'Will not be saved'}</span></span><b>{d.value}</b></button>) })}
        {meal?.items.map((it, i) => <button key={i} type="button" className="ph-item ph-coral ph-pop" aria-label={`Remove ${it.name}`} onClick={() => setMeal({ ...meal, items: meal.items.filter((_, k) => k !== i) })}><span className="ph-grow1"><b style={{ display: 'block' }}>{it.name}</b><span style={{ fontSize: 14, fontWeight: 600 }}>{it.portion}. Tap to remove</span></span><b>{Math.round(it.protein_g)} g</b></button>)}
        {meal && <p className="ph-mu" style={{ fontSize: 14 }}>These are estimates from the photo.</p>}
        {bill && <>
          {match ? <p className="ph-note">This matches a payment that is already recorded{match.note ? ` (${match.note})` : ''}. The items will be added to it, not counted twice.</p> : <>
            <select className="ph-field" value={cat} onChange={e => setCat(e.target.value)} aria-label="Category"><option value="" disabled>Choose a category</option>{data.money?.cats.filter(c => c.kind === 'expense' && !c.is_archived).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            <select className="ph-field" value={wallet} onChange={e => setWallet(e.target.value)} aria-label="Paid from">{data.money?.wallets.map(w => <option key={w.id} value={w.id}>Paid from {w.name}</option>)}</select>
            {data.money?.wallets.find(w => w.id === wallet)?.type === 'bank' && <p className="ph-mu" style={{ fontSize: 14 }}>If your bank texts you about this payment, wait for that and scan again, so it is not counted twice.</p>}
          </>}
          {bill.items.map((it, i) => <div key={i} className="ph-between" style={{ fontSize: 15 }}><span>{it.qty > 1 ? `${it.qty} × ` : ''}{it.name}</span><b>{it.price ? rupees(it.price) : ''}</b></div>)}
        </>}
      </div>

      <div className="ph-row">
        {!meal && !bill && <button type="button" className="ph-mic" aria-label={listening ? 'Stop listening' : 'Start listening'} onClick={listen}>{listening ? [22, 36, 28, 34].map((h, i) => <i key={i} className="ph-wave" style={{ height: h, animationDelay: `-${i * .23}s` }} />) : <Icon n="mic" s={32} w={2.2} />}</button>}
        <button type="button" disabled={!ready || (!!meal && !meal.items.length)} onClick={save} className="ph-btn ink" style={{ flex: 1, minHeight: 76, borderRadius: 28, fontSize: 18, background: bill && !match && cat ? `var(--${toneOf(data.money?.cats.find(c => c.id === cat)?.name ?? '')})` : undefined, color: bill && !match && cat ? 'var(--on)' : undefined }}>{label}</button>
      </div>
      <div className="ph-ways">
        <button type="button" onClick={() => go('entry')}><Icon n="pen" />Form</button>
        <button type="button" onClick={() => { setMeal(null); setBill(null); setTimeout(() => box.current?.focus()) }}><Icon n="key" />Type</button>
        <label><Icon n="cam" />Meal<input className="ph-hide" type="file" accept="image/*" capture="environment" onChange={e => photo(e, 'meal')} /></label>
        <label><Icon n="rs" />Bill<input className="ph-hide" type="file" accept="image/*" capture="environment" onChange={e => photo(e, 'bill')} /></label>
      </div>
    </section>
  </>
}
