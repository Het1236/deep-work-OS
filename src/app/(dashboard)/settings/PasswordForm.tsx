'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'

type Check = (current: string, next: string) => Promise<string | null>

// Returns what went wrong, or null when the password changed.
const change: Check = async (current, next) => {
  const auth = createClient().auth
  const { data: { user } } = await auth.getUser()
  if (!user?.email) return 'You are signed out. Sign in again, then try once more.'
  if (!user.identities?.some(i => i.provider === 'email')) return 'You sign in with Google, so there is no Life OS password to change.'
  const { error: wrong } = await auth.signInWithPassword({ email: user.email, password: current })
  if (wrong) return wrong.code === 'invalid_credentials' ? 'The current password is not right.' : wrong.message
  const { error } = await auth.updateUser({ password: next })
  return error?.message ?? null
}

export default function PasswordForm({ onChange = change }: { onChange?: Check }) {
  const [open, setOpen] = useState(false)
  const [v, setV] = useState({ current: '', next: '', again: '' })
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    if (v.next.length < 8) { setNote({ ok: false, text: 'Use at least 8 characters.' }); return }
    if (v.next !== v.again) { setNote({ ok: false, text: 'The two new passwords are different.' }); return }
    setBusy(true); setNote(null)
    const problem = await onChange(v.current, v.next).catch(() => 'That did not work. Check your internet and try again.')
    setBusy(false)
    if (problem) { setNote({ ok: false, text: problem }); return }
    setV({ current: '', next: '', again: '' }); setOpen(false); setNote({ ok: true, text: 'Password changed.' })
  }

  const field = (k: keyof typeof v, label: string, auto: string) => (
    <label style={{ display: 'grid', gap: 6, fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>{label}
      <input className="input" type="password" autoComplete={auto} required value={v[k]} onChange={e => setV({ ...v, [k]: e.target.value })} />
    </label>)

  return (
    <>
      {!open ? <button type="button" className="btn btn-secondary" style={{ width: '100%' }} onClick={() => { setOpen(true); setNote(null) }}>Change password</button> : (
        <form onSubmit={save} style={{ display: 'grid', gap: 14 }}>
          {field('current', 'Current password', 'current-password')}
          {field('next', 'New password', 'new-password')}
          {field('again', 'New password again', 'new-password')}
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-primary" disabled={busy}>{busy ? 'Changing…' : 'Change password'}</button>
            <button type="button" className="btn btn-ghost" onClick={() => { setOpen(false); setNote(null); setV({ current: '', next: '', again: '' }) }}>Cancel</button>
          </div>
        </form>
      )}
      {note && <p role={note.ok ? 'status' : 'alert'} style={{ marginTop: 12, fontSize: '0.8125rem', color: note.ok ? 'var(--status-success)' : 'var(--status-danger)' }}>{note.text}</p>}
    </>
  )
}
