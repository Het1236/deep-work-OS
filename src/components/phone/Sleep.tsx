'use client'
import { useEffect, useMemo, useState } from 'react'
import { hm, look, shift, type Lane, type Night } from '@/lib/health/sleep'
import { isNative, onNative, send } from '@/lib/phone/native'
import { Icon } from './icons'
import { ago, Back, Missing, Screen, usePh } from './ui'

const NEED = 'lifeos.sleep.need'
const usualNeed = () => { const n = Number(typeof window === 'undefined' ? 0 : localStorage.getItem(NEED)); return n >= 360 && n <= 600 ? n : 480 }
const time = (t: number) => new Date(t).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
const day = (d: string, weekday: 'narrow' | 'long' = 'long') => new Date(`${d}T12:00:00`).toLocaleDateString('en-IN', { weekday })
const LANES: { lane: Lane; name: string }[] = [{ lane: 'awake', name: 'Awake' }, { lane: 'rem', name: 'REM' }, { lane: 'light', name: 'Light' }, { lane: 'deep', name: 'Deep' }]

/** The night from left to right, one row per kind of sleep. The minutes stand beside each row. */
function NightMap({ n }: { n: Night }) {
  const long = n.end - n.start
  return <div>
    {LANES.map(({ lane, name }) => (
      <div key={lane} className="ph-lane"><span>{name}</span>
        <div aria-hidden="true">{n.stages.filter(s => s.lane === lane).map(s => <i key={s.at} className={lane} style={{ left: `${(s.at - n.start) / long * 100}%`, width: `${(s.end - s.at) / long * 100}%` }} />)}</div>
        <b>{hm(n[lane])}</b></div>
    ))}
    <div className="ph-between ph-mu" style={{ fontSize: 14, marginTop: 8 }}><span>Asleep around {time(n.start)}</span><span>Up at {time(n.end)}</span></div>
  </div>
}

/** The calmest heart rate of each night, a dot per night, so a gap stays a gap. */
function HeartDots({ list, today }: { list: Night[]; today: string }) {
  const pts = list.filter(n => n.low != null && n.date > shift(today, -28)), lo = Math.min(...pts.map(n => n.low!)) - 2, hi = Math.max(...pts.map(n => n.low!)) + 2
  if (pts.length < 3) return null
  const x = (d: string) => 6 + (27 - Math.round((Date.parse(today) - Date.parse(d)) / 86_400_000)) / 27 * 308, y = (v: number) => 8 + (hi - v) / (hi - lo) * 74
  return <figure style={{ margin: '12px 0 0' }}>
    <svg viewBox="0 0 320 90" width="100%" role="img" aria-label={`Resting heart rate over ${pts.length} nights, from ${lo + 2} to ${hi - 2} beats a minute`}>
      {pts.map(n => <circle key={n.date} cx={x(n.date)} cy={y(n.low!)} r={n.date === today ? 6 : 4} fill="var(--iris)" opacity={n.date === today ? 1 : .6}><title>{`${n.date}: ${n.low}`}</title></circle>)}
    </svg>
    <figcaption className="ph-mu" style={{ fontSize: 14 }}>Last four weeks, between {lo + 2} and {hi - 2}</figcaption>
  </figure>
}

export function useSleep() {
  const { data } = usePh()
  const [usual, setUsual] = useState(usualNeed)
  const set = (n: number) => { const v = Math.max(360, Math.min(600, n)); localStorage.setItem(NEED, String(v)); setUsual(v) }
  const l = useMemo(() => data.health && look(data.health.nights, data.health.days, data.today, usual), [data.health, data.today, usual])
  return { l, usual, set }
}

export default function Sleep() {
  const { data, native, refresh, say } = usePh()
  const { l, usual, set } = useSleep()
  const [pick, setPick] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => onNative('health', r => { setBusy(false); if (r.error) say(r.error); refresh() }), [say, refresh])
  if (!data.health || !l) return <Screen ground="var(--gi)"><Back title="Sleep and heart" to="body" /><Missing what="Sleep and heart" /></Screen>

  const all = data.health.nights, empty = !all.length
  const week = Array.from({ length: 7 }, (_, i) => shift(data.today, i - 6)).map(d => ({ d, n: all.find(n => n.date === d) ?? null }))
  const top = Math.max(usual + 60, ...week.map(w => w.n?.asleep ?? 0))
  const n = pick ? all.find(x => x.date === pick) ?? null : l.last
  const setup = native && native.health !== 'on'

  return (
    <Screen ground="var(--gi)" className="ph-sleep">
      <Back title="Sleep and heart" to="body" />
      {setup ? <div className="ph-block ph-iris">
        <h2 className="ph-serif" style={{ fontSize: 32 }}>{!native.health ? 'Install the newest Life OS app' : native.health === 'none' ? 'This needs Android 14 or newer' : 'Let Life OS read your watch'}</h2>
        <p style={{ margin: '10px 0 16px', fontWeight: 600 }}>{!native.health ? 'Version 1.2 can read your sleep and heart rate.' : native.health === 'none' ? 'Older versions do not have Health Connect built in.' : 'Samsung Health passes your readings to Health Connect on this phone. Choose Allow all on the next screen. Life OS only reads.'}</p>
        {native.health === 'off' && <button type="button" className="ph-setbtn" onClick={() => send('askHealth')}>Turn on</button>}
      </div> : <div className="ph-block ph-iris">
        <h2 className="ph-serif" style={{ fontSize: 32 }}>{empty ? 'No nights here yet' : l.say.title}</h2>
        <p style={{ marginTop: 10, fontWeight: 600 }}>{!empty ? l.say.text : native ? 'Check that Samsung Health shares sleep and heart rate with Health Connect, open Samsung Health once so the watch syncs, then read again.' : 'Turn on sleep and heart data in the Life OS app on your phone. The readings then show here too.'}</p>
      </div>}

      {!empty && <div className="ph-card">
        <div className="ph-between"><b style={{ fontSize: 17 }}>This week</b><span className="ph-mu" style={{ fontSize: 14 }}>Line: {hm(usual)}</span></div>
        <div style={{ position: 'relative', marginTop: 14 }}>
          <span className="ph-needline" aria-hidden="true" style={{ bottom: `${26 + usual / top * 112}px` }} />
          <div className="ph-bars">{week.map(({ d, n: w }) => <button key={d} type="button" disabled={!w} aria-pressed={n?.date === d} aria-label={`${day(d)}, ${w ? `${hm(w.asleep)} asleep` : 'no reading'}`} onClick={() => setPick(d)}><i style={{ height: w ? w.asleep / top * 112 : 4 }} />{day(d, 'narrow')}</button>)}</div>
        </div>
      </div>}

      {n && <div className="ph-card">
        <div className="ph-between"><b style={{ fontSize: 17 }}>{n.date === data.today ? 'Last night' : `Night before ${day(n.date)}`}</b><span className="ph-mu" style={{ fontSize: 14 }}>{hm(n.inBed)} in bed</span></div>
        <b className="ph-num" style={{ display: 'block', fontSize: 52, margin: '6px 0 14px' }}>{hm(n.asleep)}</b>
        {n.staged ? <NightMap n={n} /> : <p className="ph-mu" style={{ fontSize: 15 }}>From {time(n.start)} to {time(n.end)}. The watch sent no sleep stages for this night.</p>}
        <div className="ph-list" style={{ marginTop: 8 }}>
          {n.nap > 0 && <div className="ph-between" style={{ alignItems: 'center' }}><span>Naps that day</span><b>{hm(n.nap)}</b></div>}
          {n.staged && <div className="ph-between" style={{ alignItems: 'center' }}><span>Woke for 5 minutes or more</span><b>{n.wakeUps === 0 ? 'Never' : n.wakeUps === 1 ? 'Once' : `${n.wakeUps} times`}</b></div>}
          {n.spo2 != null && <div className="ph-between" style={{ alignItems: 'center' }}><span>Blood oxygen, average</span><b>{Math.round(n.spo2)}%</b></div>}
        </div>
        {n.staged && <p className="ph-mu" style={{ fontSize: 14, marginTop: 6 }}>Total sleep is measured well. Deep, REM and light are the watch’s best guess.</p>}
      </div>}

      {!empty && <div className="ph-card">
        <b style={{ fontSize: 17 }}>Tonight</b>
        <div className="ph-between" style={{ marginTop: 8 }}><b className="ph-num" style={{ fontSize: 40 }}>{hm(l.need)}</b>{l.bed && <span style={{ textAlign: 'right' }}>In bed by<b style={{ display: 'block', fontSize: 19 }}>{l.bed}</b></span>}</div>
        <p className="ph-mu" style={{ fontSize: 15, margin: '6px 0 12px' }}>{l.needWhy.join(', ')}.{!l.bed && ' A bedtime appears after five nights in a week.'}</p>
        <div className="ph-between" style={{ alignItems: 'center' }}><span style={{ fontSize: 15 }}>Your usual need</span>
          <span className="ph-row" style={{ gap: 10 }}><button type="button" className="ph-round" aria-label="Less sleep needed" onClick={() => set(usual - 15)}><Icon n="minus" s={18} /></button><b aria-live="polite">{hm(usual)}</b><button type="button" className="ph-round" aria-label="More sleep needed" onClick={() => set(usual + 15)}><Icon n="plus" s={18} /></button></span></div>
      </div>}

      {!empty && <div className="ph-card">
        <div className="ph-between"><b style={{ fontSize: 17 }}>Resting heart rate</b>{l.last?.low != null && <b className="ph-num" style={{ fontSize: 30 }}>{l.last.low}</b>}</div>
        <p className="ph-mu" style={{ fontSize: 15, marginTop: 4 }}>{l.resting ? `Your normal is ${l.resting.usual}. ${l.resting.diff === 0 ? 'Last night was the same.' : `Last night was ${Math.abs(l.resting.diff)} ${l.resting.diff > 0 ? 'above' : 'below'}.`}`
          : l.last && l.last.low == null ? 'Not enough heart readings last night.' : `Your normal appears after seven earlier nights. ${l.heartNights} so far.`}</p>
        <HeartDots list={all} today={data.today} />
      </div>}

      {!empty && <div className="ph-card"><div className="ph-list">
        <div className="ph-between" style={{ alignItems: 'center' }}><span>Sleep owed<br /><span className="ph-mu" style={{ fontSize: 14 }}>Over the last week</span></span><b>{l.debt == null ? 'Needs 3 nights' : l.debt < 15 ? 'None' : hm(l.debt)}</b></div>
        <div className="ph-between" style={{ alignItems: 'center' }}><span>Bed and wake times<br /><span className="ph-mu" style={{ fontSize: 14 }}>{l.regular ? `Usually ${l.regular.bed} to ${l.regular.wake}` : 'Needs 5 nights in a week'}</span></span>{l.regular && <b style={{ textAlign: 'right' }}>within {l.regular.spread} min</b>}</div>
        <div className="ph-between" style={{ alignItems: 'center' }}><span>Effort today<br /><span className="ph-mu" style={{ fontSize: 14 }}>{l.today.effort != null ? `From ${Math.round(l.today.covered / 60)} h of heart rate` : 'Needs 3 hours of heart rate'}</span></span>{l.today.effort != null && <b>{l.today.effort} of 21</b>}</div>
        {l.today.steps != null && <div className="ph-between" style={{ alignItems: 'center' }}><span>Steps today</span><b>{l.today.steps.toLocaleString('en-IN')}</b></div>}
      </div></div>}

      <details className="ph-card"><summary style={{ fontWeight: 700, cursor: 'pointer' }}>How these are worked out</summary>
        <dl className="ph-how" style={{ marginTop: 12 }}>
          <dt>Sleep owed</dt><dd>Your usual need minus what you slept, added up over seven days. Extra sleep pays it back. Nights without a reading are left out.</dd>
          <dt>Resting heart rate</dt><dd>The calmest half hour of the night. Your normal is the middle value of the last four weeks. Samsung may show another number, because it uses its own method.</dd>
          <dt>Effort</dt><dd>Our own scale from 0 to 21, built from how long and how hard your heart worked. It uses the highest and resting heart rate set in Fitness. Lifting reads low, since the heart works less than the muscles.</dd>
          <dt>Tonight</dt><dd>Your usual need, up to 45 minutes of the sleep you owe, and a little more after a hard day. The bedtime is never more than an hour before your usual one.</dd>
        </dl>
        <p className="ph-mu" style={{ fontSize: 14, marginTop: 12 }}>For habits and training, not medical advice.</p>
      </details>

      {isNative() && native?.health === 'on' && <>
        {!native.healthAlways && <div className="ph-note">Life OS reads your watch only while it is open. <button type="button" className="ph-btn quiet small" style={{ marginTop: 10 }} onClick={() => send('askHealth')}>Also read while closed</button></div>}
        {native.healthError && <p className="ph-note" role="alert">{native.healthError}</p>}
        <button type="button" className="ph-btn quiet" disabled={busy} onClick={() => { setBusy(true); setTimeout(() => setBusy(false), 60_000); send('healthNow') }}>{busy ? 'Reading…' : 'Read the watch again'}</button>
        <p className="ph-mu" style={{ fontSize: 14 }}>Last read: {native.healthAt ? ago(new Date(native.healthAt).toISOString()).toLowerCase() : 'not yet'}</p>
      </>}
    </Screen>
  )
}

/** On the Body tab. */
export function SleepCard() {
  const { data, go } = usePh()
  const { l } = useSleep()
  if (!data.health || !l) return null
  const last = l.last
  return <button type="button" className="ph-block ph-iris" style={{ textAlign: 'left', width: '100%', display: 'block' }} onClick={() => go('sleep')}>
    <span className="ph-between"><b style={{ fontSize: 17 }}>Sleep and heart</b><Icon n="moon" s={22} /></span>
    {last ? <><b className="ph-num" style={{ display: 'block', fontSize: 40, margin: '8px 0 4px' }}>{hm(last.asleep)}</b><span style={{ fontWeight: 600 }}>{l.say.title}</span></>
      : <span style={{ display: 'block', marginTop: 8, fontWeight: 600 }}>{data.health.nights.length ? 'No reading for last night yet' : 'Connect your watch to see your sleep'}</span>}
  </button>
}
