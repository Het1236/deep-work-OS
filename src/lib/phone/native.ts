'use client'
// The line between these screens and the Android app around them.
// In a normal browser there is no app, isNative() is false and every call is a no-op.
type Bridge = { postMessage: (s: string) => void; onmessage: ((e: { data: string }) => void) | null }
declare global { interface Window { LifeOSNative?: Bridge } }

export type Alerts = { morning: boolean; at: string; money: boolean; cash: boolean }
export type NativeStatus = {
  paired: boolean; sms: boolean; notifications: boolean; battery: boolean; dnd: boolean
  waiting: number; lastSmsAt: number; lastSentAt: number; sentToday: number; lock: boolean; lockAvailable: boolean; version: string; error: string | null
  // From app 1.2. "none" means Android is older than 14.
  health?: 'none' | 'off' | 'on'; healthAlways?: boolean; healthAt?: number; healthNights?: boolean; healthError?: string | null
  // From app 1.3.
  alerts?: Alerts
}
export type NativeEvents = {
  status: NativeStatus
  heard: { text: string; done: boolean; error?: string }
  scanned: { found: number; error?: string }
  health: { error?: string }
  shared: { text: string }
  open: { view: string }
}

const listeners = new Map<string, Set<(p: never) => void>>()

export const isNative = () => typeof window !== 'undefined' && !!window.LifeOSNative

export function send(type: string, payload: Record<string, unknown> = {}) {
  if (isNative()) window.LifeOSNative!.postMessage(JSON.stringify({ type, ...payload }))
}

export function onNative<K extends keyof NativeEvents>(type: K, fn: (p: NativeEvents[K]) => void): () => void {
  if (!isNative()) return () => {}
  window.LifeOSNative!.onmessage ??= e => {
    try { const m = JSON.parse(e.data); listeners.get(m.type)?.forEach(f => f(m as never)) } catch { /* not ours */ }
  }
  const set = listeners.get(type) ?? new Set()
  listeners.set(type, set)
  set.add(fn as never)
  return () => { set.delete(fn as never) }
}
