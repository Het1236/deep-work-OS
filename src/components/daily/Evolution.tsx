'use client'
import { useCallback } from 'react'
import { calculateLevel } from '@/lib/data'
import { useWork } from '@/lib/daily/hooks'
import type { DailyApi } from '@/lib/daily/api'
import { niceDate } from '@/lib/phone/compute'
import { PartWaiting } from './Shell'

const EARN = [['An hour of focus', 10], ['A habit done today', 5], ['A new journal entry', 10], ['Closing the day', 15], ['First payment logged in a day', 3]] as const

export default function Evolution({ api }: { api: DailyApi }) {
  const { data, failed, load } = useWork(useCallback(() => api.growth(), [api]))
  if (!data) return <PartWaiting title="Level and badges" failed={failed} onRetry={() => void load()} />
  const { level, xpInLevel, xpForNext, progress } = calculateLevel(data.xp), hours = Math.floor(data.minutes / 60)
  const badges = [
    ['first_session', 'First Focus', 'Finish one focus session', data.sessions, 1, 'sessions'],
    ['week_warrior', 'Week Warrior', 'Focus seven days in a row', data.focusRun, 7, 'days'],
    ['habit_streak_7', 'Habit Master', 'Keep one habit for seven days in a row', data.habitRun, 7, 'days'],
    ['100_hours', 'Centurion', 'Focus for 100 hours in total', hours, 100, 'hours'],
    ['shutdown_30', 'Discipline', 'Close the day in your journal 30 times', data.closed, 30, 'days'],
    // Nothing records the score this one needs any more, so it shows only for those who have it.
    ['quality_8', 'Flow State', 'A session with a quality score of 8', 0, 0, ''],
    ['perfect_week', 'Perfect Week', 'Every habit every day, and 25 hours of focus, in one week', 0, 0, ''],
  ] as const, shown = badges.filter(b => b[0] !== 'quality_8' || data.badges.some(x => x.badge_key === b[0]))
  return (
    <section className="dy-part" aria-label="Level and badges">
      <h2>Level and badges</h2>
      <section className="dy-meter dy-level" style={{ '--p': `${progress}%` } as React.CSSProperties} aria-label="Level"><b className="hm-num">Level {level}</b><span>{xpInLevel.toLocaleString('en-IN')} of {xpForNext.toLocaleString('en-IN')} XP towards level {level + 1}</span><span className="dy-total">{data.xp.toLocaleString('en-IN')} XP in total</span></section>
      <div className="dy-two">
        <section className="hm-stack" aria-label="Badges"><h3>Badges</h3>{shown.map(([key, name, how, now, need, unit]) => {
          const got = data.badges.find(b => b.badge_key === key)
          return <div key={key} className={`dy-badge${got ? ' got' : ''}`}><div><b>{name}</b><small>{how}</small></div><span>{got ? got.earned_at ? `Earned ${niceDate(got.earned_at.slice(0, 10))}` : 'Earned' : need ? `${Math.min(now, need)} of ${need} ${unit}` : 'Not yet'}</span>{!got && need > 0 && <div className="dy-bar"><i style={{ width: `${Math.min(100, now / need * 100)}%` }} /></div>}</div>
        })}</section>
        <section className="dy-facts" aria-label="How you earn XP"><h3>How you earn XP</h3><ul>{EARN.map(([what, xp]) => <li key={what} className="dy-row"><span>{what}</span><b>{xp}</b></li>)}</ul></section>
      </div>
    </section>
  )
}
