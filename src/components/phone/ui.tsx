'use client'
import { createContext, useContext, type CSSProperties, type ReactNode } from 'react'
import type { PhoneApi, PhoneData } from '@/lib/phone/api'
import type { View } from '@/lib/phone/compute'
import type { NativeStatus } from '@/lib/phone/native'
import { Icon } from './icons'

export type Ph = {
  api: PhoneApi
  data: PhoneData
  native: NativeStatus | null
  id: string | null
  go: (v: View, id?: string) => void
  // Back to where this screen was opened from, or to `to` when it was opened directly.
  leave: (to: View) => void
  say: (text: string, action?: { label: string; run: () => void }) => void
  // Runs a change, shows what went wrong if it fails, then reloads. True when it worked.
  run: (job: () => Promise<unknown>, done?: string) => Promise<boolean>
  refresh: () => Promise<void>
}
export const PhContext = createContext<Ph | null>(null)
export const usePh = () => useContext(PhContext)!

const PARENT: Partial<Record<View, View>> = { focus: 'rooms', story: 'rooms', library: 'rooms', close: 'rooms', ask: 'rooms', udhaar: 'rooms', sleep: 'body', college: 'rooms', due: 'college', timetable: 'college', cash: 'money', health: 'money', catchup: 'health', payments: 'money', entry: 'money', quick: 'money', wallet: 'money', payees: 'money', payee: 'money' }
export const tabOf = (v: View): View => { let t = v; while (PARENT[t]) t = PARENT[t]!; return t }

export function Screen({ ground, ox = '50%', tabbed, className = '', children, style }: { ground?: string; ox?: string; tabbed?: boolean; className?: string; children: ReactNode; style?: CSSProperties }) {
  return <main className={`ph-v ${tabbed ? 'ph-tabbed' : ''} ${className}`} style={{ '--ground': ground, '--ox': ox, ...style } as CSSProperties}>{children}</main>
}

export function Back({ title, to, glass }: { title: string; to: View; glass?: boolean }) {
  const { leave } = usePh()
  return (
    <div className="ph-row">
      <button type="button" className="ph-round" aria-label="Back" onClick={() => leave(to)} style={glass ? { background: 'rgba(12,7,4,.7)' } : undefined}><Icon n="back" s={21} /></button>
      <h1 className="ph-clip" style={{ fontSize: 20, fontWeight: 700 }}>{title}</h1>
    </div>
  )
}

export function Missing({ what }: { what: string }) {
  const { refresh } = usePh()
  return (
    <div className="ph-card" role="alert">
      <b>{what} did not load</b>
      <p className="ph-mu" style={{ margin: '4px 0 14px', fontSize: 15 }}>Nothing is lost. Check your internet, then try again.</p>
      <button type="button" className="ph-btn quiet small" onClick={() => refresh()}>Try again</button>
    </div>
  )
}

export const ago = (iso: string | null) => {
  if (!iso) return 'Never'
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000))
  return m < 1 ? 'Just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} ${m < 2160 ? 'day' : 'days'} ago`
}

export const isQuiet = (lastSeen: string) => Date.now() - Date.parse(lastSeen) > 24 * 3600_000
