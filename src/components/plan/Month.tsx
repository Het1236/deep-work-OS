'use client'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { niceDate, weekday } from '@/lib/phone/compute'
import { monthItems, monthOf, shiftMonth } from '@/lib/plan/compute'
import type { PlanTools } from './Plan'

export default function Month({ data, date, today, go }: PlanTools) {
  const days = monthOf(date), month = date.slice(0, 7)
  const name = new Date(`${month}-01T12:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
  return <>
    <div className="hm-between">
      <h2>{name}</h2>
      <div className="hm-chips">
        {month !== today.slice(0, 7) && <button type="button" className="hm-btn quiet small" onClick={() => go({ date: today })}>Go to today</button>}
        <button type="button" className="pn-icon" aria-label="Month before" onClick={() => go({ date: shiftMonth(date, -1) })}><ChevronLeft size={22} /></button>
        <button type="button" className="pn-icon" aria-label="Month after" onClick={() => go({ date: shiftMonth(date, 1) })}><ChevronRight size={22} /></button>
      </div>
    </div>
    <div className="pn-month">
      {days.slice(0, 7).map(d => <span key={d} className="pn-dow">{weekday(d).slice(0, 3)}</span>)}
      {days.map(d => {
        const items = monthItems(d, data)
        return <button type="button" key={d} className={`pn-cell${d.startsWith(month) ? '' : ' out'}${d === today ? ' today' : ''}`} aria-label={`${weekday(d)}, ${niceDate(d)}${items.length ? `: ${items.map(i => i.title).join(', ')}` : ', nothing planned'}`} onClick={() => go({ view: 'day', date: d })}>
          <b>{Number(d.slice(8))}</b>
          {items.slice(0, 3).map(i => <span key={i.kind + i.id} className={`pn-item ${i.kind}${i.done ? ' done' : ''}`} style={{ '--t': `var(--${i.tone})` } as React.CSSProperties}>{i.title}</span>)}
          {items.length > 3 && <small>{items.length - 3} more</small>}
        </button>
      })}
    </div>
  </>
}
