'use client'
import { useEffect, useState } from 'react'
import { addDays, minutesText } from '@/lib/phone/compute'
import type { DraftExercise, DraftSet, ProgramDay, SessionDraft, WorkoutSet } from '@/lib/types'
import { Icon } from './icons'
import { SleepCard } from './Sleep'
import { Missing, Screen, usePh } from './ui'

// Kept on the phone after every set, so bad gym wifi or a closed app loses nothing.
const DRAFT_KEY = 'lifeos.phone.session.draft'
type Saved = { draft: SessionDraft; index: number; restUntil: number }
type Field = { key: 'weight_kg' | 'reps' | 'hold_seconds' | 'duration_seconds' | 'distance_km'; unit: string; step: number; start: number; scale?: number }

const KG: Field = { key: 'weight_kg', unit: 'kg', step: 2.5, start: 20 }
const FIELDS: Record<DraftExercise['metric_type'], Field[]> = {
  weight_reps: [KG, { key: 'reps', unit: 'reps', step: 1, start: 10 }],
  weighted_bodyweight: [{ ...KG, unit: 'kg added', start: 0 }, { key: 'reps', unit: 'reps', step: 1, start: 8 }],
  assisted_bodyweight: [{ ...KG, unit: 'kg of help' }, { key: 'reps', unit: 'reps', step: 1, start: 8 }],
  reps: [{ key: 'reps', unit: 'reps', step: 1, start: 10 }],
  duration: [{ key: 'duration_seconds', unit: 'seconds', step: 5, start: 40 }],
  weight_duration: [{ ...KG, start: 0 }, { key: 'hold_seconds', unit: 'seconds held', step: 5, start: 40 }],
  distance_duration: [{ key: 'distance_km', unit: 'km', step: .5, start: 2 }, { key: 'duration_seconds', unit: 'minutes', step: 1, start: 15, scale: 60 }],
}

const blank = (): DraftSet => ({ key: crypto.randomUUID(), weight_kg: null, reps: null, hold_seconds: null, duration_seconds: null, distance_km: null, rpe: null, is_warmup: false, done: false })

function fromDay(day: ProgramDay): SessionDraft {
  return {
    title: day.title, startedAt: '', programDayId: day.id,
    exercises: (day.program_exercises ?? []).map(p => ({
      key: p.id, exercise_id: p.exercise_id, name: p.exercises?.name ?? 'Exercise', metric_type: p.exercises?.metric_type ?? 'weight_reps', primary_muscle: p.exercises?.primary_muscle ?? 'Other',
      form_cues: p.exercises?.form_cues ?? [], is_isometric: p.exercises?.is_isometric ?? false, rest_seconds: p.rest_seconds, target_sets: p.target_sets,
      target_reps_min: p.target_reps_min, target_reps_max: p.target_reps_max, target_hold_seconds: p.target_hold_seconds, sets: [],
    })),
  }
}
const read = (): Saved | null => { try { return JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null') } catch { return null } }

function Logger({ day, onSaved }: { day: ProgramDay; onSaved: () => void }) {
  const { api, run, say } = usePh()
  const [s, setS] = useState<Saved>(() => read() ?? { draft: fromDay(day), index: 0, restUntil: 0 })
  const [last, setLast] = useState<Record<string, WorkoutSet[]>>({})
  const [edits, setEdits] = useState<Record<string, number>>({})
  const [now, setNow] = useState(() => Date.now())
  const [saving, setSaving] = useState(false)
  const ex = s.draft.exercises[Math.min(s.index, s.draft.exercises.length - 1)]
  const id = ex?.exercise_id
  const rest = Math.max(0, Math.ceil((s.restUntil - now) / 1000))
  const total = s.draft.exercises.reduce((n, e) => n + e.sets.length, 0)

  useEffect(() => { if (total) localStorage.setItem(DRAFT_KEY, JSON.stringify(s)) }, [s, total])
  useEffect(() => { if (id && !last[id]) api.lastSets(id).then(r => setLast(l => ({ ...l, [id]: r })), () => {}) }, [id, last, api])
  const resting = rest > 0
  useEffect(() => {
    if (!resting) return
    const t = setInterval(() => { const n = Date.now(); setNow(n); if (n >= s.restUntil) navigator.vibrate?.([180, 80, 180]) }, 500)
    return () => clearInterval(t)
  }, [resting, s.restUntil])
  // Keep the screen on while lifting.
  const lifting = total > 0
  useEffect(() => {
    if (!lifting || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null, live = true
    navigator.wakeLock.request('screen').then(l => { if (live) lock = l; else l.release() }, () => {})
    return () => { live = false; lock?.release() }
  }, [lifting])

  if (!ex) return <div className="ph-card">This day has no exercises yet. Add them in Fitness on the website.</div>
  const fields = FIELDS[ex.metric_type], n = ex.sets.length, done = n >= ex.target_sets, prev = last[ex.exercise_id]?.[n] ?? last[ex.exercise_id]?.at(-1)
  const value = (f: Field) => {
    const scale = f.scale ?? 1, mine = ex.sets.at(-1)?.[f.key]
    const planned = f.key === 'reps' ? ex.target_reps_max : f.key === 'hold_seconds' || f.key === 'duration_seconds' ? ex.target_hold_seconds : null
    return edits[`${ex.key}.${f.key}`] ?? (Number(mine ?? prev?.[f.key] ?? planned ?? f.start * scale) / scale)
  }
  const bump = (f: Field, d: number) => setEdits(e => ({ ...e, [`${ex.key}.${f.key}`]: Math.max(0, Math.round((value(f) + d * f.step) * 100) / 100) }))
  const patch = (sets: DraftSet[], o: Partial<Saved>) => setS(p => ({ ...p, ...o, draft: { ...p.draft, startedAt: p.draft.startedAt || new Date().toISOString(), exercises: p.draft.exercises.map(e => e.key === ex.key ? { ...e, sets } : e) } }))

  function finishSet() {
    const set = { ...blank(), done: true }
    for (const f of fields) set[f.key] = value(f) * (f.scale ?? 1)
    setNow(Date.now())
    patch([...ex.sets, set], { restUntil: Date.now() + ex.rest_seconds * 1000 })
  }
  const lastOne = s.index >= s.draft.exercises.length - 1
  async function save() {
    setSaving(true)
    if (await run(() => api.saveWorkout(s.draft), `${s.draft.title} saved, ${total} sets`)) { localStorage.removeItem(DRAFT_KEY); setS({ draft: fromDay(day), index: 0, restUntil: 0 }); onSaved() }
    setSaving(false)
  }
  const main = () => done ? (lastOne ? save() : setS(p => ({ ...p, index: p.index + 1, restUntil: 0 }))) : resting ? setS(p => ({ ...p, restUntil: 0 })) : finishSet()
  const lastText = prev && fields.map(f => prev[f.key] == null ? null : `${Number(prev[f.key]) / (f.scale ?? 1)} ${f.unit}`).filter(Boolean).join(', ')
  const target = ex.target_reps_max ? `${ex.target_reps_min && ex.target_reps_min !== ex.target_reps_max ? `${ex.target_reps_min} to ` : ''}${ex.target_reps_max} reps` : ex.target_hold_seconds ? `${ex.target_hold_seconds} seconds` : ''

  return <>
    <p className="ph-mu" style={{ marginTop: -10 }}>{ex.name}, exercise {s.index + 1} of {s.draft.exercises.length}</p>
    <div className="ph-block ph-coral" style={{ padding: 20 }}>
      {fields.map((f, i) => (
        <div key={f.key} className="ph-row" style={{ justifyContent: 'space-between', marginTop: i ? 14 : 0 }}>
          <button type="button" className={`ph-step ${i ? 's' : ''}`} aria-label={`Less ${f.unit}`} onClick={() => bump(f, -1)}><Icon n="minus" s={i ? 20 : 26} w={2.6} /></button>
          <div style={{ textAlign: 'center' }} aria-live="polite">{i ? <b style={{ fontSize: 19 }}>{value(f)} {f.unit}</b> : <><b className="ph-num" style={{ display: 'block', fontSize: 'clamp(56px,20vw,80px)' }}>{value(f)}</b><b>{f.unit}</b></>}</div>
          <button type="button" className={`ph-step ${i ? 's' : ''}`} aria-label={`More ${f.unit}`} onClick={() => bump(f, 1)}><Icon n="plus" s={i ? 20 : 26} w={2.6} /></button>
        </div>
      ))}
      <div className="ph-sets" style={{ margin: '18px 0 14px' }} role="img" aria-label={`${n} of ${ex.target_sets} sets done`}>{Array.from({ length: Math.max(ex.target_sets, n) }, (_, i) => <i key={i} className={i < n ? 'on' : ''} />)}</div>
      <button type="button" className="ph-setbtn" disabled={saving} onClick={main}>
        <i style={{ width: resting ? `${Math.min(100, rest / ex.rest_seconds * 100)}%` : 0 }} />
        <span>{saving ? 'Saving…' : done ? (lastOne ? 'Save workout' : 'Next exercise') : resting ? `Rest ${rest} s, tap to skip` : `Finish set ${n + 1}`}</span>
      </button>
      <p style={{ marginTop: 12, fontSize: 14, fontWeight: 600, textAlign: 'center' }}>{[lastText && `Last time ${lastText}`, target && `Aim for ${target}`].filter(Boolean).join('. ') || ex.form_cues[0]}</p>
    </div>
    <div className="ph-chips">
      <button type="button" style={{ background: 'var(--s2)' }} disabled={!n} onClick={() => { patch(ex.sets.slice(0, -1), { restUntil: 0 }); say(`Set ${n} removed`) }}>Undo set</button>
      <button type="button" style={{ background: 'var(--s2)' }} disabled={!done} onClick={finishSet}>Extra set</button>
      <button type="button" style={{ background: 'var(--s2)' }} disabled={lastOne} onClick={() => setS(p => ({ ...p, index: p.index + 1, restUntil: 0 }))}>Skip</button>
    </div>
    {total > 0 && !(done && lastOne) && <button type="button" className="ph-btn quiet" disabled={saving} onClick={() => { if (window.confirm(`Finish now and save ${total} ${total === 1 ? 'set' : 'sets'}?`)) save() }}>Finish early</button>}
    {s.index > 0 && <button type="button" className="ph-btn quiet" onClick={() => setS(p => ({ ...p, index: p.index - 1, restUntil: 0 }))}>Previous exercise</button>}
  </>
}

export default function Body() {
  const { data, api, run } = usePh()
  const [again, setAgain] = useState(false)
  const [busy, setBusy] = useState('')
  const [unfinished, setUnfinished] = useState(() => !!read())
  const b = data.body
  if (!b) return <Screen tabbed ground="var(--gc)" ox="68%"><h1 className="ph-serif" style={{ fontSize: 42 }}>Body</h1><Missing what="Training and food" /></Screen>

  const today = b.trained.filter(t => t.date === data.today)
  const week = b.trained.filter(t => t.date > addDays(data.today, -7))
  const protein = Math.round(b.meals.reduce((s, m) => s + Number(m.protein_g), 0))
  const kg = Math.round(week.reduce((s, t) => s + t.kg, 0)), km = Math.round(week.reduce((s, t) => s + t.km, 0) * 10) / 10
  const d = b.day, lift = d?.day_type === 'lift' && !!d.program_exercises?.length

  return (
    <Screen tabbed ground="var(--gc)" ox="68%">
      <h1 className="ph-serif" style={{ fontSize: 42 }}>{d?.title ?? 'Body'}</h1>
      {lift && (unfinished || again || !today.some(t => t.kg || t.title === d.title)) ? <Logger key={d.id} day={d} onSaved={() => { setUnfinished(false); setAgain(false) }} /> : (
        <div className="ph-block ph-coral">
          <h2 className="ph-serif" style={{ fontSize: 32 }}>{today.length ? `Done: ${today.map(t => t.title).join(' and ')}` : d?.day_type === 'run' ? `${d.target_distance_km ? `${d.target_distance_km} km` : 'Run'}${d.run_type ? `, ${d.run_type}` : ''}` : d ? 'Rest today' : 'Nothing planned today'}</h2>
          <p style={{ marginTop: 10, fontWeight: 600 }}>{today.length ? today.map(t => t.minutes ? minutesText(t.minutes) : '').filter(Boolean).join(', ') || 'Saved to your training log.' : d?.day_type === 'run' ? `${d.scheduled_time ? `Planned for ${d.scheduled_time.slice(0, 5)}. ` : ''}It appears here after Strava syncs.` : 'Your next session is in the day plan.'}</p>
          {lift && <button type="button" className="ph-setbtn" style={{ marginTop: 16 }} onClick={() => setAgain(true)}>Log another session</button>}
        </div>)}

      <SleepCard />
      <div className="ph-card">
        <div className="ph-between"><b style={{ fontSize: 17 }}>Protein</b><b style={{ fontSize: 17 }}>{protein}{b.proteinGoal ? ` of ${b.proteinGoal}` : ''} g</b></div>
        {b.proteinGoal > 0 && <div className="ph-meter" style={{ margin: '10px 0 6px' }}><i style={{ width: `${Math.min(100, protein / b.proteinGoal * 100)}%` }} /></div>}
        <div className="ph-list">
          {b.plan.map(p => {
            const eaten = b.meals.find(m => m.source === 'plan' && m.name === p.title && m.meal_type === p.meal_type)
            return <div key={p.id} className="ph-row"><span className="ph-grow1" style={{ fontSize: 15 }}><b style={{ display: 'block' }}>{p.title}</b><span className="ph-mu">{p.slot_label}, {Math.round(p.protein_g)} g protein</span></span>
              <button type="button" className={`ph-btn small ${eaten ? 'quiet' : 'ph-honey'}`} disabled={!!busy} onClick={async () => { setBusy(p.id); await run(() => eaten ? api.unate(eaten.id) : api.ate(p, data.today)); setBusy('') }}>{busy === p.id ? '…' : eaten ? 'Undo' : 'Ate it'}</button></div>
          })}
          {b.meals.filter(m => m.source !== 'plan').map(m => <div key={m.id} className="ph-between" style={{ alignItems: 'center', fontSize: 15 }}><span className="ph-clip">{m.name}</span><b>{Math.round(m.protein_g)} g</b></div>)}
        </div>
        {!b.plan.length && !b.meals.length && <p className="ph-mu" style={{ fontSize: 15 }}>Nothing logged yet. Snap your plate from the + button.</p>}
      </div>

      <div className="ph-stats">{[[String(new Set(week.map(t => t.date)).size), 'days trained'], [`${kg.toLocaleString('en-IN')}`, 'kg lifted'], [String(km), 'km run']].map(([v, l]) => <div key={l}><b className="ph-num">{v}</b><p className="ph-mu" style={{ fontSize: 14, marginTop: 5 }}>{l}</p></div>)}</div>
      <p className="ph-mu" style={{ fontSize: 14, marginTop: -8 }}>In the last seven days</p>
    </Screen>
  )
}
