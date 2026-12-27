'use client'

import { Camera, BarChart3, Dumbbell, Loader2, Sunrise, UtensilsCrossed } from 'lucide-react'
import { useState, useEffect, useCallback } from 'react'
import { useUser } from '@/components/UserContext'
import { getNutritionTargets, getMealsForDate, getMacroTrend, getMealPhotoUrl } from '@/lib/data'
import { getActiveProgram, getExercises } from '@/lib/fitness/data'
import { localYmd } from '@/lib/nutrition'
import type { NutritionTargets, Meal, MacroDay, Program, Exercise } from '@/lib/types'
import TodayTab from './TodayTab'
import LogMealTab from './LogMealTab'
import TargetsTab from './TargetsTab'
import SuggestTab from './SuggestTab'
import WorkoutsTab from './WorkoutsTab'
import TrainTab from './TrainTab'
import StatsTab from './StatsTab'
import RunsTab from './RunsTab'
import MealPlanTab from './MealPlanTab'
import DayTab from './DayTab'
import FitnessExtraStyles from './FitnessExtraStyles'
import DayStyles from './DayStyles'

type Tab = 'today' | 'train' | 'food' | 'progress'
type Part = 'plan' | 'runs' | 'gym' | 'eaten' | 'meals' | 'ideas' | 'targets' | 'log'

const TABS: { key: Tab; label: string; icon: typeof Dumbbell; parts: [Part, string][] }[] = [
  { key: 'today', label: 'Today', icon: Sunrise, parts: [] },
  { key: 'train', label: 'Train', icon: Dumbbell, parts: [['plan', 'This week'], ['runs', 'Runs and Strava'], ['gym', 'Gym history']] },
  { key: 'food', label: 'Food', icon: UtensilsCrossed, parts: [['eaten', 'Eaten today'], ['meals', 'Meal plan'], ['ideas', 'Ideas'], ['targets', 'Targets']] },
  { key: 'progress', label: 'Progress', icon: BarChart3, parts: [] },
]

// The open tab is in the address, so reloading, bookmarks and coming back from Strava land in the right place.
function placeNow(): { tab: Tab; part: Part | null } {
  const q = new URLSearchParams(window.location.search)
  if (q.has('strava')) return { tab: 'train', part: 'runs' }
  const tab = TABS.find(t => t.key === q.get('tab')) ?? TABS[0], part = q.get('part') as Part
  return { tab: tab.key, part: tab.parts.some(p => p[0] === part) || (tab.key === 'food' && part === 'log') ? part : tab.parts[0]?.[0] ?? null }
}

export default function Fitness() {
  const { userId } = useUser()
  const [{ tab, part }, setPlace] = useState(placeNow)
  const go = (tab: Tab, part: Part | null = TABS.find(t => t.key === tab)!.parts[0]?.[0] ?? null) => {
    setPlace({ tab, part })
    const q = new URLSearchParams(window.location.search)
    q.set('tab', tab); if (part) q.set('part', part); else q.delete('part')
    window.history.replaceState(window.history.state, '', `${window.location.pathname}?${q}`)
  }
  const [failed, setFailed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [targets, setTargets] = useState<NutritionTargets | null>(null)
  const [meals, setMeals] = useState<Meal[]>([])
  const [trend, setTrend] = useState<MacroDay[]>([])
  const [program, setProgram] = useState<Program | null>(null)
  const [exercises, setExercises] = useState<Exercise[]>([])

  const loadAll = useCallback(async () => {
    if (!userId) return
    const today = localYmd()
    try {
      const [t, m, tr, p, ex] = await Promise.all([
        getNutritionTargets(userId), getMealsForDate(userId, today), getMacroTrend(userId, 14), getActiveProgram(userId), getExercises(),
      ])
      setTargets(t); setMeals(m); setTrend(tr); setProgram(p); setExercises(ex)
      setFailed(false); setLoading(false)
    } catch (e) { console.error('fitness load failed', e); setFailed(true) }
  }, [userId])

  useEffect(() => { loadAll() }, [userId]) // eslint-disable-line react-hooks/exhaustive-deps

  const parts = TABS.find(t => t.key === tab)!.parts

  return (
    <div className="ft-wrap">
      <header className="ft-head">
        <div>
          <h1 className="page-title">Fitness</h1>
        </div>
      </header>

      <nav className="ft-tabs" aria-label="Fitness">
        {TABS.map(t => {
          const Icon = t.icon
          return (
            <button key={t.key} aria-current={tab === t.key ? 'page' : undefined} className={`ft-tab${tab === t.key ? ' ft-tab--active' : ''}`} onClick={() => go(t.key)}>
              <Icon size={17} /><span>{t.label}</span>
            </button>
          )
        })}
      </nav>
      {parts.length > 0 && (
        <div className="ft-parts">
          {parts.map(([key, label]) => <button key={key} className="ft-part" aria-pressed={part === key} onClick={() => go(tab, key)}>{label}</button>)}
          {tab === 'food' && <button className="ft-btn ft-btn--accent" aria-pressed={part === 'log'} onClick={() => go('food', 'log')}><Camera size={16} /> Log a meal</button>}
        </div>
      )}

      {loading ? failed ? (
        <div className="ft-empty" role="alert">Fitness did not load. Check your internet. <button className="ft-btn" onClick={() => void loadAll()}>Try again</button></div>
      ) : (
        <div className="ft-loading" role="status"><Loader2 size={22} className="ft-spin" /> Loading</div>
      ) : !userId ? null : tab === 'today' ? (
        <DayTab userId={userId} />
      ) : tab === 'progress' ? (
        <StatsTab userId={userId} program={program} />
      ) : part === 'runs' ? (
        <RunsTab userId={userId} onGoHistory={() => go('train', 'gym')} />
      ) : part === 'gym' ? (
        <WorkoutsTab userId={userId} />
      ) : tab === 'train' ? (
        <TrainTab userId={userId} program={program} exercises={exercises} onChanged={loadAll} />
      ) : part === 'log' ? (
        <LogMealTab userId={userId} onLogged={loadAll} />
      ) : part === 'meals' ? (
        <MealPlanTab userId={userId} targets={targets} onLogged={loadAll} />
      ) : part === 'ideas' ? (
        <SuggestTab userId={userId} onLogged={loadAll} />
      ) : part === 'targets' ? (
        <TargetsTab userId={userId} targets={targets} onSaved={loadAll} />
      ) : (
        <TodayTab userId={userId} targets={targets} meals={meals} trend={trend}
          onChanged={loadAll} onGoTargets={() => go('food', 'targets')} getPhotoUrl={getMealPhotoUrl} />
      )}

      <FitnessStyles />
      <FitnessExtraStyles />
      <DayStyles />
    </div>
  )
}

function FitnessStyles() {
  return (
    <style jsx global>{`
      .ft-wrap { padding: 0 0 64px; }
      .ft-head { margin-bottom: 18px; display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
      .ft-title { display: flex; align-items: center; gap: 9px; font-size: 1.5rem; font-weight: 700; color: var(--text-primary); letter-spacing: -0.02em; }
      .ft-title svg { color: var(--accent); }
      .ft-sub { color: var(--text-tertiary); font-size: 0.875rem; margin-top: 4px; }

      .ft-tabs { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; padding: 6px; margin-bottom: 14px; border-radius: 30px; background: var(--bg-surface); max-width: 640px; }
      .ft-tab { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 48px; padding: 0 6px; border-radius: 24px;
        border: 0; background: none; color: var(--text-secondary); font-size: 0.9375rem; font-weight: 600; cursor: pointer; transition: background-color .18s; }
      .ft-tab:hover { background: var(--bg-hover); color: var(--text-primary); }
      .ft-tab--active, .ft-tab--active:hover { background: var(--accent); color: var(--on-accent); }
      @media (max-width: 480px) { .ft-tab svg { display: none; } .ft-tab { font-size: 0.875rem; } }
      .ft-parts { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 20px; }
      .ft-part { min-height: 44px; padding: 0 16px; border-radius: 22px; border: 0; background: none; color: var(--text-secondary); font-size: 0.875rem; font-weight: 600; cursor: pointer; }
      .ft-part:hover { color: var(--text-primary); background: var(--bg-hover); }
      .ft-part[aria-pressed=true] { background: var(--bg-hover); color: var(--text-primary); }
      .ft-parts .ft-btn { margin-left: auto; }

      .ft-loading, .ft-empty { display: flex; align-items: center; justify-content: center; gap: 10px;
        padding: 56px 20px; color: var(--text-tertiary); font-size: 0.9rem; text-align: center; }

      .ft-card { background: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: 28px; }
      .ft-pad { padding: 22px; }
      .ft-card-title { display: flex; align-items: center; gap: 8px; font-size: 0.95rem; font-weight: 700; color: var(--text-primary); margin-bottom: 12px; }
      .ft-card-title svg { color: var(--accent); }
      .ft-hint { font-size: 0.8125rem; color: var(--text-tertiary); line-height: 1.45; margin-bottom: 12px; }
      .ft-badge { font-size: 0.8125rem; font-weight: 600; padding: 2px 8px; border-radius: 7px;
        background: color-mix(in srgb, var(--accent) 15%, transparent); color: var(--accent); }

      .ft-input { width: 100%; padding: 9px 14px; min-height: 44px; border-radius: 16px; border: 1px solid var(--border-subtle);
        background: var(--bg-input); color: var(--text-primary); font-size: 0.875rem; outline: none; }
      .ft-input:focus { border-color: var(--accent); }
      .ft-sm { padding: 7px 8px; font-size: 0.8125rem; }
      .ft-num { text-align: right; }
      .ft-field { display: flex; flex-direction: column; gap: 5px; }
      .ft-field span { font-size: 0.8125rem; color: var(--text-tertiary); font-weight: 600; }
      .ft-grid3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 12px; }
      .ft-grid4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 14px; }
      @media (max-width: 640px) { .ft-grid3, .ft-grid4 { grid-template-columns: repeat(2, 1fr); } }

      .ft-btn { display: inline-flex; align-items: center; gap: 7px; padding: 9px 18px; min-height: 44px; border-radius: 22px; cursor: pointer;
        font-size: 0.83rem; font-weight: 600; border: 1px solid var(--border-subtle);
        background: var(--bg-hover); color: var(--text-secondary); transition: all .15s; }
      .ft-btn:hover:not(:disabled) { background: var(--bg-hover); color: var(--text-primary); }
      .ft-btn:disabled { opacity: 0.5; cursor: default; }
      .ft-btn--accent { background: var(--primary-gradient, var(--accent)); color: var(--on-accent); border: none; }
      .ft-btn--ghost { border-style: dashed; background: transparent; }
      .ft-mini { display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px; border-radius: 50%; cursor: pointer;
        border: 1px solid var(--border-subtle); background: var(--bg-hover); color: var(--text-tertiary); transition: all .15s; }
      .ft-mini:hover:not(:disabled) { background: var(--bg-hover); color: var(--text-primary); }
      .ft-mini--danger:hover:not(:disabled) { color: var(--status-danger); border-color: color-mix(in srgb, var(--status-danger) 40%, transparent); }
      .ft-chip { display: inline-flex; align-items: center; gap: 4px; padding: 6px 11px; border-radius: 8px; cursor: pointer; font-size: 0.8125rem; font-weight: 500;
        border: 1px solid var(--border-subtle); background: var(--bg-hover); color: var(--text-tertiary); transition: all .15s; }
      .ft-chip.on { border-color: var(--accent); color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, transparent); font-weight: 600; }

      /* Meal editor */
      .ft-editor { display: flex; flex-direction: column; gap: 14px; }
      .ft-editor-name { font-size: 1rem; font-weight: 600; }
      .ft-typerow { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 9px; }
      .ft-items { display: flex; flex-direction: column; gap: 6px; }
      .ft-item { display: grid; grid-template-columns: 1.6fr 1.3fr 62px 52px 52px 52px 52px; gap: 6px; align-items: center; }
      .ft-item--header { font-size: 0.8125rem; font-weight: 700; color: var(--text-tertiary); padding: 0 2px; }
      .ft-item--low .ft-input { border-color: color-mix(in srgb, #f5a623 45%, transparent); }
      .ft-item-tail { display: flex; align-items: center; gap: 4px; justify-content: flex-end; }
      .ft-conf { font-size: 0.8125rem; }
      .ft-conf--high { color: var(--status-success); } .ft-conf--medium { color: #f5a623; } .ft-conf--low { color: var(--status-danger); }
      @media (max-width: 720px) { .ft-item { grid-template-columns: 1.4fr 1fr 52px 44px 44px 44px 44px; } }

      .ft-editor-foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
        border-top: 1px dashed var(--border-subtle); padding-top: 12px; }
      .ft-totals { display: flex; gap: 12px; flex-wrap: wrap; font-size: 0.8125rem; color: var(--text-tertiary); }
      .ft-total b { color: var(--text-primary); font-variant-numeric: tabular-nums; }
      .ft-total--p b { color: #5B9BD5; } .ft-total--c b { color: #F5A623; } .ft-total--f b { color: #E770A5; }
      .ft-editor-actions { display: flex; gap: 8px; }

      /* Today */
      .ft-today { display: flex; flex-direction: column; gap: 14px; }
      .ft-banner { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 12px 16px; border-radius: 11px; cursor: pointer;
        font-size: 0.85rem; font-weight: 600; color: var(--accent); background: color-mix(in srgb, var(--accent) 11%, transparent);
        border: 1px solid color-mix(in srgb, var(--accent) 24%, transparent); width: 100%; }
      .ft-rings { display: flex; justify-content: space-around; flex-wrap: wrap; gap: 8px; }
      .ft-ring { display: flex; flex-direction: column; align-items: center; gap: 4px; }
      .ft-ring-label { font-size: 0.8125rem; color: var(--text-tertiary); font-weight: 600; }
      .ft-ring-label--over { color: #f5a623; }
      .ft-meals { display: flex; flex-direction: column; gap: 8px; }
      .ft-meal { display: flex; align-items: center; gap: 11px; padding: 10px 12px; border-radius: 11px;
        border: 1px solid var(--border-subtle); background: var(--bg-hover); }
      .ft-meal-main { flex: 1; min-width: 0; }
      .ft-meal-name { font-size: 0.875rem; font-weight: 600; color: var(--text-primary); }
      .ft-meal-macros { font-size: 0.8125rem; color: var(--text-tertiary); margin-top: 2px; font-variant-numeric: tabular-nums; }
      .ft-meal-actions { display: flex; gap: 5px; flex-shrink: 0; }
      .ft-thumb { width: 44px; height: 44px; border-radius: 9px; object-fit: cover; flex-shrink: 0; }

      /* Targets + Log */
      .ft-targets, .ft-log { display: flex; flex-direction: column; gap: 14px; }
      .ft-modes { display: flex; gap: 6px; }
      .ft-file { display: none; }
      .ft-drop { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 40px 20px;
        border: 2px dashed var(--border-subtle); border-radius: 13px; cursor: pointer;
        color: var(--text-tertiary); font-size: 0.85rem; transition: all .18s; }
      .ft-drop:hover { border-color: var(--accent); color: var(--accent); background: color-mix(in srgb, var(--accent) 5%, transparent); }
      .ft-photo-stage { display: flex; flex-direction: column; gap: 10px; }
      .ft-preview { width: 100%; max-height: 300px; object-fit: contain; border-radius: 11px; background: rgba(0,0,0,0.25); margin-bottom: 10px; }
      .ft-photo-actions { display: flex; gap: 8px; justify-content: flex-end; }
      .ft-error { display: flex; align-items: center; gap: 7px; padding: 10px 13px; border-radius: 9px; margin-bottom: 12px; font-size: 0.8125rem;
        color: var(--status-danger); background: color-mix(in srgb, var(--status-danger) 10%, transparent); border: 1px solid color-mix(in srgb, var(--status-danger) 25%, transparent); }
      .ft-saved { display: flex; align-items: center; gap: 8px; padding: 11px 15px; border-radius: 10px; font-size: 0.83rem; font-weight: 600;
        color: var(--status-success); background: color-mix(in srgb, var(--status-success) 11%, transparent); border: 1px solid color-mix(in srgb, var(--status-success) 24%, transparent); }

      /* Suggest */
      .ft-suggest { display: flex; flex-direction: column; gap: 14px; }
      .ft-pantry { display: flex; flex-wrap: wrap; gap: 7px; margin-bottom: 12px; }
      .ft-pantry-chip { display: inline-flex; align-items: center; gap: 6px; padding: 6px 11px; border-radius: 9px; font-size: 0.8125rem;
        color: var(--text-primary); border: 1px solid var(--border-subtle); background: var(--bg-hover); }
      .ft-pantry-x { display: inline-flex; cursor: pointer; color: var(--text-tertiary); background: none; border: none; padding: 0; }
      .ft-pantry-x:hover { color: var(--status-danger); }
      .ft-pantry-add { display: flex; gap: 8px; }
      .ft-dishes { display: flex; flex-direction: column; gap: 12px; }
      .ft-dish { padding: 15px 17px; }
      .ft-dish-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 8px; }
      .ft-dish-tag { display: inline-flex; align-items: center; gap: 6px; font-size: 0.8125rem; font-weight: 700; color: var(--accent); }
      .ft-dish-log { padding: 6px 11px; font-size: 0.8125rem; }
      .ft-dish-name { font-size: 1.02rem; font-weight: 700; color: var(--text-primary); }
      .ft-dish-macros { font-size: 0.8125rem; color: var(--text-tertiary); margin-top: 4px; font-variant-numeric: tabular-nums; }
      .ft-dish-macros b { color: #5B9BD5; }
      .ft-dish-why { font-size: 0.8125rem; color: var(--text-secondary); margin-top: 8px; line-height: 1.45; }
      .ft-dish-recipe { font-size: 0.8125rem; color: var(--text-tertiary); margin-top: 6px; line-height: 1.45;
        border-left: 2px solid color-mix(in srgb, var(--accent) 35%, transparent); padding-left: 9px; }

      /* Workouts */
      .ft-workouts { display: flex; flex-direction: column; gap: 14px; }
      .ft-import-preview { display: flex; flex-direction: column; gap: 10px; font-size: 0.85rem; color: var(--text-secondary); }
      .ft-two { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
      @media (max-width: 720px) { .ft-two { grid-template-columns: 1fr; } }
      .ft-muscles { display: flex; flex-direction: column; gap: 8px; }
      .ft-muscle { display: flex; align-items: center; gap: 9px; }
      .ft-muscle-name { width: 76px; font-size: 0.8125rem; color: var(--text-secondary); flex-shrink: 0; }
      .ft-muscle-bar { flex: 1; height: 8px; border-radius: 4px; background: var(--bg-hover); overflow: hidden; }
      .ft-muscle-fill { height: 100%; background: var(--primary-gradient, var(--accent)); border-radius: 4px; }
      .ft-muscle-n { width: 30px; text-align: right; font-size: 0.8125rem; color: var(--text-tertiary); font-variant-numeric: tabular-nums; }
      .ft-prs { display: flex; flex-direction: column; gap: 7px; }
      .ft-pr { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; }
      .ft-pr-ex { font-size: 0.8125rem; color: var(--text-secondary); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .ft-pr-val { font-size: 0.8125rem; color: var(--accent); font-weight: 600; flex-shrink: 0; font-variant-numeric: tabular-nums; }
      .ft-sessions { display: flex; flex-direction: column; gap: 8px; }
      .ft-session { border: 1px solid var(--border-subtle); border-radius: 11px; background: var(--bg-hover); overflow: hidden; }
      .ft-session-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; width: 100%;
        padding: 12px 14px; background: none; border: none; cursor: pointer; color: var(--text-tertiary); text-align: left; }
      .ft-session-main { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
      .ft-session-title { font-size: 0.875rem; font-weight: 600; color: var(--text-primary); }
      .ft-session-meta { font-size: 0.8125rem; color: var(--text-tertiary); font-variant-numeric: tabular-nums; }
      .ft-session-body { padding: 4px 14px 13px; display: flex; flex-direction: column; gap: 10px; border-top: 1px dashed var(--border-subtle); }
      .ft-ex-name { font-size: 0.8125rem; font-weight: 600; color: var(--text-secondary); margin: 8px 0 5px; }
      .ft-ex-sets { display: flex; flex-wrap: wrap; gap: 5px; }
      .ft-set { font-size: 0.8125rem; padding: 3px 8px; border-radius: 6px; background: var(--bg-hover); color: var(--text-tertiary); font-variant-numeric: tabular-nums; }

      .ft-spin { animation: ftspin 1s linear infinite; }
      @keyframes ftspin { to { transform: rotate(360deg); } }
    `}</style>
  )
}
