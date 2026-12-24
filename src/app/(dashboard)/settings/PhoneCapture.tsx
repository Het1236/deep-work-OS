'use client'

import { useCallback, useEffect, useState } from 'react'
import { Smartphone } from 'lucide-react'
import type { PhoneDevice } from '@/lib/phone/api'

export default function PhoneCapture() {
  const [state, setState] = useState<{ ready: boolean; devices: PhoneDevice[] } | 'loading' | 'failed'>('loading')
  const load = useCallback(() => fetch('/api/phone/devices', { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error(); return r.json() }).then(setState, () => setState('failed')), [])
  useEffect(() => { load() }, [load])

  async function disconnect(d: PhoneDevice) {
    if (!window.confirm(`Disconnect ${d.name}? It will stop recording payments.`)) return
    const r = await fetch(`/api/phone/devices?id=${d.id}`, { method: 'DELETE' })
    if (r.ok) load(); else window.alert('Could not disconnect. Try again.')
  }
  const text = { fontSize: '0.8125rem', color: 'var(--text-secondary)' }

  return (
    <div className="settings-section card">
      <h3 className="settings-section-title"><Smartphone size={16} /> Phone app</h3>
      <p style={{ ...text, marginBottom: 'var(--space-lg)' }}>Same account and same data as this website. The Android app also records bank payments by itself.</p>
      {state === 'loading' ? <p style={text}>Checking…</p> : state === 'failed' ? <button className="btn btn-ghost" onClick={load}>Could not check. Try again</button>
        : !state.ready ? <p style={text}>Payment capture still needs its database change.</p>
          : state.devices.length === 0 ? <p style={text}>No phone is connected yet. Sign in on the Android app and it appears here.</p>
            : state.devices.map(d => (
              <div key={d.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 8, fontSize: '0.875rem' }}>
                <span>{d.name}<br /><span style={{ ...text, color: 'var(--text-tertiary)' }}>{d.sms_permission ? 'Last seen' : 'SMS permission is off. Last seen'} {new Date(d.last_seen_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span></span>
                <button className="btn btn-ghost" style={{ color: 'var(--status-danger)' }} onClick={() => disconnect(d)}>Disconnect</button>
              </div>))}
      <a className="btn btn-secondary" href="/m" style={{ marginTop: 'var(--space-md)', display: 'inline-flex' }}>Open the phone screens</a>
    </div>
  )
}
