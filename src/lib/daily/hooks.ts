'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { isOffline } from '@/lib/phone/api'
import { awardXP, calculateLevel, checkAndAwardBadges, type XPAction } from '@/lib/data'
import { useUser } from '@/components/UserContext'
import { useXPToast } from '@/components/XPToast'

/** Load a page's data, run one change at a time, and say in words how it went. */
export function useWork<T>(read: (() => Promise<T>) | null) {
  const [data, setData] = useState<T | null>(null), [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false), [said, setSaid] = useState<{ text: string; undo?: () => void } | null>(null)
  const turn = useRef(0), working = useRef(false)
  const load = useCallback(async () => {
    if (!read) return
    const mine = ++turn.current
    try { const next = await read(); if (mine === turn.current) { setData(next); setFailed(false) } }
    catch (e) { console.error(e); if (mine === turn.current) setFailed(true) }
  }, [read])
  useEffect(() => { void load() }, [load])
  useEffect(() => { if (!said) return; const t = setTimeout(() => setSaid(null), said.undo ? 9000 : 5000); return () => clearTimeout(t) }, [said])
  const run = useCallback(async (work: () => Promise<unknown>, text: string, undo?: () => void) => {
    if (working.current) return false
    working.current = true; setBusy(true)
    try { await work(); await load(); setSaid({ text, undo }); return true }
    catch (e) { console.error(e); setSaid({ text: isOffline(e) ? 'No internet. Nothing was changed.' : 'That did not save. Try again.' }); return false }
    finally { working.current = false; setBusy(false) }
  }, [load])
  return { data, failed, busy, said, setSaid, load, run }
}

const BADGES: Record<string, string> = { first_session: 'First Focus', week_warrior: 'Week Warrior', '100_hours': 'Centurion', habit_streak_7: 'Habit Master', quality_8: 'Flow State', shutdown_30: 'Discipline', perfect_week: 'Perfect Week' }
/** XP is a bonus: if it fails, what was saved stays saved. */
export function useReward() {
  const { userId } = useUser(), { showXP, showBadge } = useXPToast()
  return useCallback(async (action: XPAction, label: string, meta: Record<string, unknown>, xp?: number) => {
    if (!userId) return
    try {
      const r = await awardXP(userId, action, meta, xp)
      showXP(r.xpAwarded, label, r.leveledUp, r.leveledUp ? calculateLevel(r.newTotal).level : undefined)
      for (const b of await checkAndAwardBadges(userId)) showBadge(b, BADGES[b] ?? b)
    } catch (e) { console.error('xp', e) }
  }, [userId, showXP, showBadge])
}
