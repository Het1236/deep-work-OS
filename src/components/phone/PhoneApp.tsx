'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { isOffline, type PhoneApi, type PhoneData } from '@/lib/phone/api'
import { allowance, clock, dialEvents, eventAt, type View } from '@/lib/phone/compute'
import { onNative, send, type NativeStatus } from '@/lib/phone/native'
import { localYmd } from '@/lib/nutrition'
import { useTheme } from '@/components/ThemeProvider'
import { Icon, type IconName } from './icons'
import { PhContext, tabOf, type Ph } from './ui'
import Today from './Today'
import Money from './Money'
import Body from './Body'
import Sleep from './Sleep'
import Cash from './Cash'
import { College, COLLEGE_GROUND, Due, Timetable } from './College'
import Focus from './Focus'
import Capture, { queued } from './Capture'
import { Quick } from './Quick'
import { kept, sendKept } from '@/lib/phone/quick'
import { Ask, CloseDay, Library, Rooms, Story } from './Rooms'
import { Entry, Payments, WalletPage } from './Ledger'
import { Payees, PayeePage } from './Payees'
import { CatchUp, ThisPhone, Udhaar } from './Records'
import './tokens.css'
import './phone.css'

const VIEWS: Record<View, () => React.ReactNode> = { today: Today, money: Money, body: Body, sleep: Sleep, cash: Cash, college: College, due: Due, timetable: Timetable, rooms: Rooms, focus: Focus, story: Story, library: Library, health: ThisPhone, catchup: CatchUp, udhaar: Udhaar, close: CloseDay, ask: Ask, payments: Payments, entry: Entry, wallet: WalletPage, payees: Payees, payee: PayeePage, quick: Quick }
const TABS: { view: View; label: string; icon: IconName; tone: string }[] = [
  { view: 'today', label: 'Today', icon: 'sun', tone: 'sky' }, { view: 'money', label: 'Money', icon: 'rs', tone: 'mint' }, { view: 'body', label: 'Body', icon: 'body', tone: 'coral' }, { view: 'rooms', label: 'Rooms', icon: 'rooms', tone: 'honey' },
]
const GROUND: Partial<Record<View, string>> = { money: 'var(--gm)', health: 'var(--gm)', catchup: 'var(--gm)', payments: 'var(--gm)', entry: 'var(--gm)', wallet: 'var(--gm)', payees: 'var(--gm)', payee: 'var(--gm)', quick: 'var(--gm)', cash: 'var(--gm)', body: 'var(--gc)', sleep: 'var(--gi)', college: COLLEGE_GROUND, due: COLLEGE_GROUND, timetable: COLLEGE_GROUND, focus: 'var(--gi)', library: '#1a0f08' }

const blank = (stale: boolean): PhoneData => ({ name: '', today: localYmd(), stale, money: null, plan: null, body: null, evening: null, book: null, phone: null, health: null, college: null })

type Place = { view: View; id?: string | null; cap: 'type' | 'speak' | 'open' | null }
const place = (): Place => {
  const q = new URLSearchParams(window.location.search), v = q.get('v') as View, c = q.get('c')
  return { view: v in VIEWS ? v : 'today', id: q.get('id'), cap: c === 'type' || c === 'speak' || c === 'open' ? c : null }
}

export default function PhoneApp({ api }: { api: PhoneApi }) {
  const [data, setData] = useState<PhoneData | null>(null)
  const [at, setAt] = useState<Place>(place)
  const [prev, setPrev] = useState<View | null>(null)
  const [toast, setToast] = useState<{ text: string; action?: { label: string; run: () => void } } | null>(null)
  const [native, setNative] = useState<NativeStatus | null>(null)
  const [offline, setOffline] = useState(false)
  const [shared, setShared] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const loading = useRef<Promise<void> | null>(null)
  const pushed = useRef(false)

  const refresh = useCallback(() => loading.current ??= (async () => {
    try {
      if (navigator.onLine && kept.get().length) await sendKept((p, mine) => api.quickAdd(p, mine))
      const next = await api.load(localYmd())
      const parts = ['money', 'plan', 'body', 'evening', 'book', 'phone', 'health', 'college'] as const
      const none = parts.every(k => !next[k])
      setOffline(!navigator.onLine || none)
      // A part that fails keeps its last good copy for the same day, instead of going blank.
      setData(old => old && old.today === next.today ? { ...next, name: next.name || old.name, ...Object.fromEntries(parts.map(k => [k, next[k] ?? old[k]])) } as PhoneData : next)
    } catch (e) { setOffline(isOffline(e)); setData(old => old ?? blank(true)) }
    finally { loading.current = null }
  })(), [api])

  // In step with Google Calendar too. The server skips it when it was read a short while ago.
  const asked = useRef(0), linked = !!data?.college?.cal
  useEffect(() => {
    if (!linked) return
    const look = async () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine || Date.now() - asked.current < 30 * 60_000) return
      asked.current = Date.now()
      try { if ((await api.syncCalendar(true))?.changed) { await loading.current; await refresh() } } catch (e) { console.error('calendar', e) }
    }
    look()
    const t = setInterval(look, 60_000)
    document.addEventListener('visibilitychange', look)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', look) }
  }, [linked, api, refresh])

  // In step with the website: on opening, on coming back, after every change, and each minute while visible.
  useEffect(() => {
    refresh()
    const wake = () => { if (document.visibilityState === 'visible') refresh() }
    const t = setInterval(wake, 60_000)
    const events = ['focus', 'online', 'offline'] as const
    events.forEach(e => window.addEventListener(e, wake)); document.addEventListener('visibilitychange', wake)
    return () => { clearInterval(t); events.forEach(e => window.removeEventListener(e, wake)); document.removeEventListener('visibilitychange', wake) }
  }, [refresh])

  const say = useCallback<Ph['say']>((text, action) => { clearTimeout(timer.current); setToast({ text, action }); timer.current = setTimeout(() => setToast(null), action ? 8000 : 3200) }, [])
  const run = useCallback<Ph['run']>(async (job, done) => {
    try { await job() } catch (e) { console.error(e); say(isOffline(e) ? 'No internet. Nothing was changed' : (e as Error)?.message || 'That did not work. Try again'); return false }
    if (done) say(done)
    // Let an older reload finish first, so its answer cannot cover this change.
    await loading.current; await refresh()
    return true
  }, [say, refresh])

  const move = useCallback((next: Place) => {
    const q = new URLSearchParams(window.location.search)
    q.set('v', next.view); if (next.cap) q.set('c', next.cap); else q.delete('c')
    if (next.id) q.set('id', next.id); else q.delete('id')
    // Leaving the capture sheet for a screen takes the sheet's place, so Back does not open it again.
    const depth = window.history.state?.ph ?? 0, url = `${window.location.pathname}?${q}`
    const from = new URLSearchParams(window.location.search)
    // The long payment form takes the number pad's place too, so saving it lands on Money.
    if ((from.has('c') && !next.cap) || (from.get('v') === 'quick' && next.view === 'entry')) window.history.replaceState({ ph: depth }, '', url)
    else window.history.pushState({ ph: depth + 1 }, '', url)
    pushed.current = true
    setAt(old => { if (old.view !== next.view) setPrev(old.view); return next })
  }, [])
  const go = useCallback((view: View, id?: string) => move({ view, id, cap: null }), [move])
  const leave = useCallback((to: View) => { if (window.history.state?.ph) window.history.back(); else go(to) }, [go])
  const closeCap = () => { setShared(''); if (pushed.current) window.history.back(); else { window.history.replaceState(null, '', `${window.location.pathname}?v=${at.view}`); setAt({ ...at, cap: null }) } }
  useEffect(() => {
    const pop = () => { const n = place(); setAt(old => { if (old.view !== n.view) setPrev(old.view); return n }) }
    window.addEventListener('popstate', pop)
    return () => window.removeEventListener('popstate', pop)
  }, [])

  // The Android app around these screens, when there is one.
  const pairing = useRef(false)
  useEffect(() => {
    const stop = [
      onNative('status', s => {
        setNative(s)
        if (s.paired || pairing.current) return
        pairing.current = true
        api.pairCode(/Android [^;]*; ([^;)]+)/.exec(navigator.userAgent)?.[1]?.replace(/ Build.*/, '') || 'Android phone')
          .then(code => send('pair', { code }), e => console.error('pairing failed', e)).finally(() => { setTimeout(() => { pairing.current = false }, 60_000) })
      }),
      onNative('open', o => { const [v, c] = o.view.split(':') as [View, Place['cap']]; move({ view: v in VIEWS ? v : 'today', cap: c ?? null }) }),
      onNative('shared', s => { setShared(s.text); move({ view: 'today', cap: 'open' }) }),
    ]
    send('ready')
    return () => stop.forEach(f => f())
  }, [api, move])
  useEffect(() => {
    if (!data) return
    const events = dialEvents(data.plan), d = new Date(), h = d.getHours() + d.getMinutes() / 60, next = eventAt(events, h).next
    const day = new Date(); day.setHours(0, 0, 0, 0)
    send('today', {
      left: data.money ? allowance(data.money.cats, data.money.wallets, data.money.txns, data.today).todayLeft : null,
      next: next ? `${next.title}, ${clock(next.start)}` : '',
      reminders: (data.plan?.blocks ?? []).flatMap((b, i, all) => {
        const to = b.kind === 'travel' ? all.find(x => x.kind !== 'travel' && x.start === b.end) : null
        if (!to) return []
        const [hh, mm] = b.start.split(':').map(Number)
        return [{ at: +day + (hh * 60 + mm - 10) * 60_000, title: `Leave by ${clock(hh + mm / 60)} for ${to.title}`, text: to.meta || to.detail || '' }]
      }),
    })
  }, [data])

  // The strips behind the clock and the gesture bar take the colour of the screen.
  const { theme } = useTheme(), shown = !!data
  useEffect(() => {
    const el = document.querySelector('.ph-v')
    const rgb = el && getComputedStyle(el).backgroundColor.match(/\d+/g)?.slice(0, 3).map(Number)
    if (rgb) send('ground', { color: `#${rgb.map(n => n.toString(16).padStart(2, '0')).join('')}`, light: rgb[0] * .3 + rgb[1] * .59 + rgb[2] * .11 > 140 })
  }, [at.view, theme, shown])

  // Adding a payment does not wait for everything else to load.
  const [early] = useState(() => blank(false))
  const shownData = data ?? (at.view === 'quick' ? early : null)
  const ctx = useMemo(() => shownData && { api, data: shownData, native, id: at.id ?? null, go, leave, say, run, refresh }, [api, shownData, native, at.id, go, leave, say, run, refresh])
  const tab = tabOf(at.view), slot = TABS.findIndex(t => t.view === tab), Now = VIEWS[at.view]
  const waiting = typeof window !== 'undefined' && !at.cap && queued().length > 0

  return (
    <div className={`ph ph-live ${prev ? 'ph-moving' : ''}`} style={{ background: (prev && GROUND[prev]) || 'var(--bg)' }}>
      {!ctx ? <div className="ph-wait" role="status" aria-label="Opening Life OS"><i className="ph-breathe" /></div> : (
        <PhContext.Provider value={ctx}>
          <div inert={!!at.cap} style={{ display: 'contents' }}>
            <Now key={`${at.view}${at.id ?? ''}`} />
            {at.view === tab && <nav className="ph-nav" aria-label="Main">
              <span className={`ph-slide ph-${TABS[slot].tone}`} style={{ transform: `translateX(calc(${slot * 100}% + ${slot > 1 ? 76 : 0}px))` }} />
              {TABS.map((t, i) => <button key={t.view} type="button" aria-current={i === slot ? 'page' : undefined} onClick={() => { if (at.view !== t.view) go(t.view) }} style={{ gridColumn: i < 2 ? i + 1 : i + 2, gridRow: 1 }}><Icon n={t.icon} s={23} />{t.label}</button>)}
              <button type="button" className="ph-plus" aria-label={waiting ? 'Capture, one note is waiting' : 'Capture'} style={{ gridColumn: 3, gridRow: 1 }} onClick={() => move({ ...at, cap: 'open' })}><Icon n="plus" s={30} w={2.6} />{waiting && <span className="ph-dot" />}</button>
            </nav>}
          </div>
          {offline && <div className="ph-off" role="status">No internet. Showing what was last loaded</div>}
          {at.cap && <Capture close={closeCap} mode={at.cap === 'open' ? null : at.cap} shared={shared} />}
        </PhContext.Provider>
      )}
      {toast && <div key={toast.text} className="ph-toast ph-pop" role="status">{toast.text}{toast.action && <button type="button" onClick={() => { setToast(null); toast.action!.run() }}>{toast.action.label}</button>}</div>}
    </div>
  )
}
