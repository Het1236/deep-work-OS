'use client'
// How life is going, focus by week, and level and badges. Each part loads by itself, so one failure leaves the others.
import Link from 'next/link'
import { useCallback, type CSSProperties } from 'react'
import { useUser } from '@/components/UserContext'
import type { DailyApi } from '@/lib/daily/api'
import { useWork } from '@/lib/daily/hooks'
import type { LifeParts } from '@/lib/life-score'
import { niceDate } from '@/lib/phone/compute'
import Evolution from './Evolution'
import Scoreboard from './Scoreboard'
import { Page, PartWaiting } from './Shell'

type Life = { lifeScore: number | null; unsortedPct: number; breakdown: LifeParts; correlations: { text: string }[]; timeline: { date: string; text: string }[] }
const PARTS: [keyof LifeParts, string][] = [['focus', 'Focus'], ['habits', 'Habits'], ['money', 'Money'], ['goals', 'Goals']]
const readLife = async (): Promise<Life> => { const r = await fetch('/api/life', { cache: 'no-store' }); if (!r.ok) throw new Error('life'); return r.json() }

export default function Progress({ me, api }: { me: string; api: DailyApi }) {
  return (
    <Page>
      <header className="hm-head"><h1>Progress</h1></header>
      <Score />
      <Scoreboard me={me} />
      <Evolution api={api} />
    </Page>
  )
}

export function Score() {
  const { lastUpdate } = useUser()
  const { data, failed, load } = useWork(useCallback(() => { void lastUpdate; return readLife() }, [lastUpdate]))
  if (!data) return <PartWaiting title="How life is going" failed={failed} onRetry={() => void load()} />
  const score = data.lifeScore, counted = PARTS.filter(([k]) => data.breakdown[k] != null).map(([, l]) => l.toLowerCase())
  const verdict = score === null ? 'Not enough yet' : score >= 75 ? 'Thriving' : score >= 55 ? 'On track' : score >= 35 ? 'Finding your rhythm' : 'Rebuilding'
  return (
    <section className="dy-part" aria-label="How life is going">
      <h2>How life is going</h2>
      <div className="dy-meter dy-life" style={{ '--p': `${score ?? 0}%` } as CSSProperties}>
        {score !== null && <b className="hm-num">{score}<small> of 100</small></b>}
        <span><strong>{verdict}</strong>{score === null ? 'Record at least two of focus, habits, money and goals to get a score.' : `Based on ${new Intl.ListFormat('en').format(counted)}.`}</span>
      </div>
      <dl className="dy-shares">{PARTS.map(([k, label]) => { const v = data.breakdown[k]; return <div key={k}><dt>{label}</dt><dd>{v ?? <small>Nothing in 30 days</small>}</dd><div className="dy-bar"><i style={{ width: `${v ?? 0}%` }} /></div></div> })}</dl>
      {data.breakdown.money != null && data.unsortedPct >= 30 && <p>{data.unsortedPct}% of this month’s spending has no real category, so Money may look better than it is. <Link href="/budget?sort=1">Sort it now</Link></p>}
      {data.correlations.length > 0 && <div className="dy-facts"><h3>Patterns we noticed</h3><ul>{data.correlations.map(c => <li key={c.text}>{c.text}</li>)}</ul></div>}
      {data.timeline.length > 0 && <details><summary>What you logged lately</summary><ul>{data.timeline.map((e, i) => <li key={i} className="dy-row dy-late"><span>{e.text}</span><span className="hm-mu">{niceDate(e.date)}</span></li>)}</ul></details>}
    </section>
  )
}
