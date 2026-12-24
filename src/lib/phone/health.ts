export const SILENT_MS = 24 * 3600_000
export type DeviceHealth = { last_seen_at: string; sms_permission: boolean; alerted_at: string | null }

// One message per outage, one on recovery. "No payments lately" is not an outage: only check-ins count.
export function healthDecision(d: DeviceHealth, now = Date.now()): 'alert' | 'recovered' | null {
  const down = !d.sms_permission || now - Date.parse(d.last_seen_at) > SILENT_MS
  if (down) return d.alerted_at ? null : 'alert'
  return d.alerted_at ? 'recovered' : null
}
