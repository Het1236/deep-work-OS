'use client'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTimerStore } from '@/stores/timerStore'
import { localYmd } from '@/lib/nutrition'
import { niceDate, noticed, weekday } from '@/lib/phone/compute'
import { isOffline } from '@/lib/phone/api'
import { dueTasks, homeGoals } from '@/lib/home/compute'
import type { HomeApi, HomeData } from '@/lib/home/api'
import DayStrip from './DayStrip'
import MoneyPanel from './MoneyPanel'
import FocusPanel from './FocusPanel'
import '../phone/tokens.css'
import './home.css'

export default function Home({ api, refresh = 0, children }: { api: HomeApi; refresh?: number; children?: React.ReactNode }) {
  const [data, setData] = useState<HomeData | null>(null)
  const [failed, setFailed] = useState(false), [busy, setBusy] = useState(false), [said, setSaid] = useState('')
  const turn = useRef(0), working = useRef(false)

  const load = useCallback(async () => {
    const mine = ++turn.current
    try {
      const next = await api.load(localYmd())
      if (mine !== turn.current) return
      // A part that fails now keeps what it showed before, as long as it is still the same day.
      setData(old => old && old.today === next.today ? { ...next, name: next.name || old.name, money: next.money ?? old.money, plan: next.plan ?? old.plan, body: next.body ?? old.body, evening: next.evening ?? old.evening, book: next.book ?? old.book, tasks: next.tasks ?? old.tasks, goals: next.goals ?? old.goals, blocks: next.blocks ?? old.blocks } : next)
      setFailed(false)
    } catch (e) { console.error(e); if (mine === turn.current) setFailed(true) }
  }, [api])
  useEffect(() => { void load() }, [load, refresh])
  // Coming back to this tab picks up payments the phone added meanwhile.
  useEffect(() => { const f = () => { if (document.visibilityState === 'visible') void load() }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f) }, [load])
  useEffect(() => { if (!said) return; const t = setTimeout(() => setSaid(''), 5000); return () => clearTimeout(t) }, [said])

  async function run(work: () => Promise<unknown>, message: string): Promise<boolean> {
    if (working.current) return false
    working.current = true; setBusy(true)
    try { await work(); await load(); setSaid(message); return true }
    catch (e) { console.error(e); setSaid(isOffline(e) ? 'No internet. Nothing was changed.' : 'That did not save. Try again.'); void load(); return false }
    finally { working.current = false; setBusy(false) }
  }

  const habits = useMemo(() => data?.evening && noticed({ txns: [], meals: [], proteinGoal: 0, trained: data.body?.trained ?? [], focus: data.evening.focus, tasksDone: [], habits: data.evening.habits, logs: data.evening.logs, journal: !!data.evening.journal, today: data.today }).habits, [data])
  if (!data) return <div className="hm"><p className="hm-wait" role="status">{failed ? 'Your page did not load. Check your internet.' : 'Loading your day'}</p>{failed && <button type="button" className="hm-btn" onClick={() => void load()}>Try again</button>}</div>

  const h = new Date().getHours(), part = h < 5 ? 'evening' : h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'
  const due = data.tasks && dueTasks(data.tasks, data.today), undated = data.tasks?.filter(t => !t.scheduled_date).length ?? 0
  const goals = data.goals && homeGoals(data.goals), done = habits?.filter(x => x.done).length ?? 0
  const protein = Math.round(data.body?.meals.reduce((s, m) => s + Number(m.protein_g), 0) ?? 0), goal = data.body?.proteinGoal ?? 0
  const book = data.book?.current

  return (
    <div className="hm">
      <header className="hm-head"><h1>Good {part}{data.name ? `, ${data.name}` : ''}</h1><p className="hm-mu">{weekday(data.today)}, {niceDate(data.today)}</p></header>
      <Link href="/week" className={`hm-line${weekday(data.today).match(/^(Sun|Mon|Tue)/) ? '' : ' calm'}`}><span>{data.picked ? `This week: ${data.picked}` : weekday(data.today).match(/^(Sun|Mon|Tue)/) ? 'The story of your last week is ready' : 'See your week so far'}</span><b>Play your week</b></Link>
      <DayStrip plan={data.plan} blocks={data.blocks ?? []} />
      <div className="hm-main">
        <MoneyPanel money={data.money} today={data.today} waiting={data.waiting} busy={busy} onRetry={() => void load()} onSort={(tx, c, name) => void run(() => api.sort(tx, c), `Sorted into ${name}`)} />
        <div className="hm-side">
          <FocusPanel focus={data.evening?.focus ?? null} tasks={data.tasks ?? []} today={data.today} busy={busy} said={said}
            onStart={() => void run(async () => useTimerStore.getState().startTimer(await api.start(), 'deepwork'), 'Focus started')}
            onFinish={(id, w) => run(() => api.finish(id, w), `${w.minutes} min of focus saved`)} onDiscard={id => run(() => api.discard(id), 'Session deleted')} />
          <section aria-label="Tasks" className="hm-stack">
            <h2>Tasks due</h2>
            {!due ? <p className="hm-mu">Your tasks did not load.</p> : <>
              {due.length ? <div>{due.slice(0, 6).map(t => <label key={t.id} className="hm-check"><input type="checkbox" checked={false} disabled={busy} onChange={() => void run(() => api.task(t.id, true), `${t.title} is done`)} /><span>{t.title}{t.scheduled_date! < data.today && <small>From {niceDate(t.scheduled_date!)}</small>}</span></label>)}</div> : <p className="hm-mu">Nothing is due today.</p>}
              {(undated > 0 || due.length > 6) && <p><Link href="/plan">{due.length > 6 ? `See all ${due.length}` : `${undated} ${undated === 1 ? 'task has' : 'tasks have'} no date`}</Link></p>}
            </>}
          </section>
        </div>
      </div>

      <section aria-label="Habits" className="hm-stack">
        <div className="hm-between"><h2>Habits</h2>{!!habits?.length && <span className="hm-mu">{done} of {habits.length} done</span>}</div>
        {!habits ? <p className="hm-mu">Your habits did not load.</p> : !habits.length ? <p className="hm-mu">No habits yet. <Link href="/habits">Add one</Link></p>
            : <div className="hm-habits">{habits.map(x => <button type="button" key={x.habit.id} aria-pressed={x.done} disabled={busy} title={x.because ?? undefined} onClick={() => void run(() => api.habit(x.habit.id, data.today, !x.done), x.done ? `${x.habit.name} is not done` : `${x.habit.name} is done`)}>{x.habit.name}</button>)}</div>}
      </section>

      <div className="hm-row">
        <Link href="/fitness" className="hm-tile body">
          {goal > 0 && <i style={{ width: `${Math.min(100, protein / goal * 100)}%` }} />}
          <h2>{data.body?.day?.title ?? 'Body'}</h2>
          <span>{!data.body ? 'Did not load' : <><b className="hm-num">{protein}</b> {goal ? `of ${goal} g protein` : 'g protein today'}</>}</span>
        </Link>
        <Link href="/library" className="hm-tile book">
          {book?.pages ? <i style={{ width: `${Math.min(100, book.page / book.pages * 100)}%` }} /> : null}
          <h2>{book?.title ?? 'Library'}</h2>
          <span>{book ? `Page ${book.page}${book.pages ? ` of ${book.pages}` : ''}` : data.book ? 'Pick a book to read' : 'Did not load'}</span>
        </Link>
        <Link href="/goals" className="hm-tile goals">
          <h2>Goals</h2>
          {!goals ? <span>Did not load</span> : !goals.length ? <span>Set your first goal</span> : <ul>{goals.map(g => <li key={g.id}><span className="hm-clip">{g.title}</span><b>{Math.round(g.progress_pct)}%</b></li>)}</ul>}
        </Link>
      </div>
      {children}
      <div className="hm-said" role="status">{said && <span>{said}</span>}</div>
    </div>
  )
}
