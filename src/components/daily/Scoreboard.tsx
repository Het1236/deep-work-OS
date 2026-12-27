'use client'
import { useCallback, useState } from 'react'
import { useUser } from '@/components/UserContext'
import { getProfile, getScoreboardData } from '@/lib/data'
import { plainNote } from '@/lib/daily/compute'
import { useWork } from '@/lib/daily/hooks'
import { addDays, minutesText, niceDate, weekday } from '@/lib/phone/compute'
import { PartWaiting, Said } from './Shell'

const WEEKS = ['This week', 'Last week', 'Two weeks ago', 'Three weeks ago']

export default function Scoreboard({ me }: { me: string }) {
  const { lastUpdate } = useUser(), [week, setWeek] = useState(0), [all, setAll] = useState(false)
  // lastUpdate is listed so a session saved elsewhere on the site shows here.
  const read = useCallback(async () => { void lastUpdate; return { week, ...await getScoreboardData(me, week) } }, [me, week, lastUpdate])
  const { data, failed, busy, said, setSaid, load, run } = useWork(read)
  if (!data) return <PartWaiting title="Focus" failed={failed} onRetry={() => void load()} />
  const days = data.weeklyChart, top = Math.max(...days.map(d => d.deepMin + d.shallowMin), 1), month = Math.max(...data.trendLine.map(d => d.hours), 1), first = days[0].date
  const inWeek = data.sessions.filter(s => s.session_date && s.session_date >= first && s.session_date <= addDays(first, 6)), shown = all ? inWeek : inWeek.slice(0, 5), total = days.reduce((n, d) => n + d.deepMin + d.shallowMin, 0)
  return (
    <section className={`dy-part${data.week === week ? '' : ' dim'}`} aria-label="Focus">
      <header className="hm-head"><h2>Focus</h2><button type="button" className="hm-btn quiet small" disabled={busy} onClick={() => void run(async () => { const [{ generateReport }, p] = await Promise.all([import('@/lib/reportGenerator'), getProfile(me)]); generateReport({ ...data, sessions: data.sessions.map(s => ({ ...s, notes: plainNote(s.notes) })) }, p?.display_name || 'My focus') }, 'Report downloaded')}>Download report</button></header>
      <div className="hm-chips" role="group" aria-label="Week">{WEEKS.map((w, i) => <button type="button" key={w} className="hm-btn small quiet" aria-pressed={week === i} onClick={() => { setWeek(i); setAll(false) }}>{w}</button>)}</div>
      {failed && <p role="alert"><b>This week did not load. Check your internet.</b></p>}
      <section className="dy-timer dy-score" aria-label={WEEKS[data.week]}>
        <div><b className="hm-num">{minutesText(total)}</b><p>{niceDate(first)} to {niceDate(addDays(first, 6))}</p></div>
        <div className="dy-chart" role="img" aria-label={days.map(d => `${d.day} ${d.deepMin} deep minutes and ${d.shallowMin} light minutes`).join(', ')}>{days.map(d => { const n = d.deepMin + d.shallowMin; return <div key={d.date} className="on"><small>{n ? n < 60 ? n : `${Math.round(n / 6) / 10}h` : ''}</small><i className="light" style={{ height: `${d.shallowMin / top * 100}%` }} /><i style={{ height: `${Math.max(3, d.deepMin / top * 100)}%` }} /><span>{d.day}</span></div> })}</div>
        <p className="dy-key"><i />Deep work<i className="light" />Lighter work</p>
      </section>
      <dl className="dy-facts dy-four"><div><dt>Best day</dt><dd>{data.peakVelocity ? minutesText(Math.round(data.peakVelocity * 60)) : 'None'}</dd></div><div><dt>Deep share</dt><dd>{total ? `${data.deepWorkRatio}%` : 'None'}</dd></div><div><dt>Average intensity</dt><dd>{data.avgIntensity ? `${data.avgIntensity} of 10` : 'None'}</dd></div><div><dt>Last 30 days</dt><dd>{minutesText(Math.round(data.totalHoursMonth * 60))}</dd></div></dl>
      <div className="hm-stack"><h3>Last 30 days</h3><div className="dy-chart dy-month" role="img" aria-label={`${data.trendLine.filter(d => d.hours > 0).length} days with focus in the last 30`}>{data.trendLine.map((d, i) => <div key={d.date} className={d.hours ? 'on' : ''}><i style={{ height: `${Math.max(3, d.hours / month * 100)}%` }} /><span>{i % 10 === 0 && i < 30 ? niceDate(d.date) : ''}</span></div>)}</div></div>
      <div className="hm-stack"><h3>Sessions</h3>
        {!inWeek.length ? <p>No sessions in this week.</p> : <ul className="dy-list">{shown.map(s => <li key={s.id}><div><b>{plainNote(s.notes) || 'Focus'}</b><small>{weekday(s.session_date!)}, {niceDate(s.session_date!)}, {s.deep_work_pct ?? 100}% deep</small></div><b className="hm-num">{minutesText(s.duration_minutes ?? 0)}</b><span>{s.intensity_score ? `${s.intensity_score} of 10` : ''}</span></li>)}</ul>}
        {inWeek.length > 5 && <button type="button" className="dy-text left" onClick={() => setAll(a => !a)}>{all ? 'Show fewer' : `Show all ${inWeek.length}`}</button>}
      </div>
      <Said said={said} onUndone={() => setSaid(null)} />
    </section>
  )
}
