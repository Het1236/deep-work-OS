'use client'

import { Bell, User, Shield, Palette, Save, Loader2, Check } from 'lucide-react'
import { useState, useEffect, useCallback } from 'react'
import { useUser } from '@/components/UserContext'
import { getProfile, updateProfile, getNotificationSettings, updateNotificationSettings } from '@/lib/data'
import type { Profile, NotificationSettings } from '@/lib/types'
import TelegramConnect from './TelegramConnect'
import PhoneCapture from './PhoneCapture'
import PasswordForm from './PasswordForm'
import { useTheme } from '@/components/ThemeProvider'

export default function SettingsPage() {
  const { userId } = useUser()
  const { theme, setTheme } = useTheme()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const [displayName, setDisplayName] = useState('')
  const [identity, setIdentity] = useState('')
  const [problem, setProblem] = useState('')
  const [notif, setNotif] = useState<NotificationSettings | null>(null)

  const loadData = useCallback(async () => {
    if (!userId) return
    setLoading(true)
    const [p, n] = await Promise.all([getProfile(userId), getNotificationSettings(userId).catch(() => null)])
    setProfile(p)
    setNotif(n)
    if (p) {
      setDisplayName(p.display_name || '')
      setIdentity(p.identity_statement || '')
    }
    setLoading(false)
  }, [userId])

  useEffect(() => { loadData() }, [loadData])

  // Notification toggles persist immediately (optimistic).
  async function patchNotif(updates: Partial<NotificationSettings>) {
    if (!userId || !notif) return
    const next = { ...notif, ...updates }
    setNotif(next); setProblem('')
    try { await updateNotificationSettings(userId, updates) } catch (err) { console.error(err); setNotif(notif); setProblem('That reminder did not change. Try again.') }
  }

  async function handleSave() {
    if (!userId) return
    setSaving(true); setProblem('')
    try {
      await updateProfile(userId, {
        display_name: displayName,
        identity_statement: identity,
      })
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } catch (err) {
      console.error(err)
      setProblem('Your profile did not save. Check your internet and try again.')
    }
    setSaving(false)
  }

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '60vh', color: 'var(--text-tertiary)' }}>
        <Loader2 size={24} style={{ animation: 'spin 1s linear infinite' }} />
        <style jsx>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      </div>
    )
  }

  return (
    <div className="settings-page">
      <div className="settings-header animate-fade-in">
        <h1 className="page-title">Settings</h1>
        <button className="btn btn-primary btn-sm" onClick={handleSave} disabled={saving || !profile}>
          {saving ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : saved ? <Check size={14} /> : <Save size={14} />}
          {saving ? 'Saving' : saved ? 'Saved' : 'Save profile'}
        </button>
      </div>

      {problem && <p role="alert" style={{ color: 'var(--status-danger)', fontWeight: 600 }}>{problem}</p>}
      <div className="settings-grid animate-fade-in" style={{ animationDelay: '0.05s' }}>
        {/* Profile */}
        <div className="settings-section card">
          <h3 className="settings-section-title"><User size={16} /> Profile</h3>
          <div className="settings-field">
            <label className="settings-label" htmlFor="set-your">Your name</label>
            <input id="set-your" className="input" value={displayName} onChange={e => setDisplayName(e.target.value)} />
          </div>
          <div className="settings-field">
            <label className="settings-label" htmlFor="set-email">Email</label>
            <input id="set-email" className="input" defaultValue={profile?.username || ''} disabled style={{ opacity: 0.5 }} />
          </div>
          <div className="settings-field">
            <label className="settings-label" htmlFor="set-who">Who you want to be</label>
            <textarea id="set-who" className="input" rows={3} value={identity} onChange={e => setIdentity(e.target.value)} style={{ resize: 'vertical' }} placeholder="I am a disciplined builder who ships meaningful products..." />
          </div>
          <div className="settings-field">
            <span className="settings-label">Level and XP</span>
            <div style={{ display: 'flex', gap: '16px', fontSize: '0.875rem' }}>
              <span className="text-mono" style={{ color: 'var(--accent)', fontWeight: 600 }}>Level {profile?.level || 1}</span>
              <span className="text-mono" style={{ color: 'var(--text-secondary)' }}>{(profile?.xp_total || 0).toLocaleString()} XP</span>
            </div>
          </div>
        </div>

        {/* Appearance */}
        <div className="settings-section card">
          <h3 className="settings-section-title"><Palette size={16} /> Appearance</h3>
          <div className="settings-field">
            <span className="settings-label">Theme</span>
            <div className="settings-toggle-group">
              {(['dark', 'light'] as const).map(t => (
                <button key={t} type="button" className={`settings-toggle ${theme === t ? 'settings-toggle-active' : ''}`} aria-pressed={theme === t} onClick={() => setTheme(t)}>{t === 'dark' ? 'Dark' : 'Light'}</button>
              ))}
            </div>
          </div>
        </div>

        {/* Notifications — GTD reminders via Telegram */}
        <div className="settings-section card">
          <h3 className="settings-section-title"><Bell size={16} /> Reminders</h3>
          {!notif ? (
            <p>Reminders did not load. Open this page again to change them.</p>
          ) : (
            <>
              <p style={{ fontSize: '0.8125rem', color: 'var(--text-tertiary)', marginBottom: 'var(--space-lg)' }}>
                Sent to your linked Telegram. Connect Telegram below to receive these.
              </p>
              <div className="settings-field">
                <div className="settings-switch-row">
                  <span id="set-morning_agenda">Morning plan</span>
                  <button type="button" role="switch" aria-checked={notif.morning_agenda} aria-labelledby="set-morning_agenda" className={`switch ${notif.morning_agenda ? 'switch-on' : ''}`} onClick={() => patchNotif({ morning_agenda: !notif.morning_agenda })} />
                </div>
              </div>
              <div className="settings-field">
                <div className="settings-switch-row">
                  <span id="set-inbox_nudge">Tasks waiting to be sorted</span>
                  <button type="button" role="switch" aria-checked={notif.inbox_nudge} aria-labelledby="set-inbox_nudge" className={`switch ${notif.inbox_nudge ? 'switch-on' : ''}`} onClick={() => patchNotif({ inbox_nudge: !notif.inbox_nudge })} />
                </div>
              </div>
              <div className="settings-field">
                <div className="settings-switch-row">
                  <span id="set-weekly_review">Weekly review</span>
                  <button type="button" role="switch" aria-checked={notif.weekly_review} aria-labelledby="set-weekly_review" className={`switch ${notif.weekly_review ? 'switch-on' : ''}`} onClick={() => patchNotif({ weekly_review: !notif.weekly_review })} />
                </div>
              </div>
              <div className="settings-field">
                <div className="settings-switch-row">
                  <span id="set-waiting_followup">Things you are waiting for</span>
                  <button type="button" role="switch" aria-checked={notif.waiting_followup} aria-labelledby="set-waiting_followup" className={`switch ${notif.waiting_followup ? 'switch-on' : ''}`} onClick={() => patchNotif({ waiting_followup: !notif.waiting_followup })} />
                </div>
              </div>
              {notif.evening_checkin !== undefined && (
                <div className="settings-field">
                  <div className="settings-switch-row">
                    <span id="set-evening">Evening check-in</span>
                    <button type="button" role="switch" aria-checked={notif.evening_checkin} aria-labelledby="set-evening" className={`switch ${notif.evening_checkin ? 'switch-on' : ''}`} onClick={() => patchNotif({ evening_checkin: !notif.evening_checkin })} />
                  </div>
                </div>
              )}
              <p className="settings-label">Morning messages arrive between 8:30 and 9:30 am, evening ones between 8:30 and 9:30 pm.</p>
            </>
          )}
        </div>

        {/* Security */}
        <div className="settings-section card">
          <h3 className="settings-section-title"><Shield size={16} /> Security</h3>
          <PasswordForm />
        </div>

        {/* Telegram Capture */}
        <TelegramConnect />

        {/* Phone app */}
        <PhoneCapture />
      </div>

      <style jsx>{`
        .settings-page { display: flex; flex-direction: column; gap: var(--space-xl); }
        .settings-header { display: flex; align-items: center; justify-content: space-between; }
        .settings-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: var(--space-xl); }
        .settings-section-title { display: flex; align-items: center; gap: var(--space-sm); font-size: 0.9375rem; font-weight: 600; margin-bottom: var(--space-xl); }
        .settings-field { margin-bottom: var(--space-lg); }
        .settings-label { display: block; font-size: 0.8125rem; font-weight: 500; color: var(--text-secondary); margin-bottom: var(--space-sm); }
        .settings-toggle-group { display: flex; gap: var(--space-sm); }
        .settings-toggle { min-height: 44px; padding: var(--space-sm) var(--space-lg); font-size: 0.8125rem; background: var(--bg-hover); border: 0; border-radius: 22px; color: var(--text-secondary); cursor: pointer; font-family: var(--font-sans); }
        .settings-toggle-active { background: var(--accent); color: var(--on-accent); border-color: var(--accent); font-weight: 600; }
        .settings-toggle:disabled { opacity: 0.4; cursor: not-allowed; }
        .settings-switch-row { gap: 16px; min-height: 44px; display: flex; align-items: center; justify-content: space-between; font-size: 0.875rem; color: var(--text-secondary); }
        .switch { width: 56px; height: 34px; border: 0; padding: 0; flex-shrink: 0; border-radius: var(--radius-full); background: var(--bg-hover); position: relative; cursor: pointer; transition: background var(--transition-fast); }
        .switch::after { content: ''; position: absolute; width: 26px; height: 26px; border-radius: 50%; background: var(--text-tertiary); top: 4px; left: 4px; transition: all var(--transition-fast); }
        .switch-on { background: var(--accent); }
        .switch-on::after { left: 26px; background: var(--on-accent); }
        @media (max-width: 900px) { .settings-grid { grid-template-columns: minmax(0, 1fr); } }
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  )
}
