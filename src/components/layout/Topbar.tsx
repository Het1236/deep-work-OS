'use client'

import { Search, Settings, Sun, Moon, Menu, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { useUser } from '@/components/UserContext'
import { useTheme } from '@/components/ThemeProvider'

function openPalette() {
  window.dispatchEvent(new Event('lifeos:command'))
}
function toggleNav() {
  document.documentElement.classList.toggle('nav-open')
}
function openCapture() {
  window.dispatchEvent(new Event('lifeos:capture'))
}
function closeNav() {
  document.documentElement.classList.remove('nav-open')
}

export default function Topbar() {
  const { userId } = useUser()
  const { theme, toggleTheme } = useTheme()
  const [menu, setMenu] = useState(false), avatar = useRef<HTMLDivElement>(null)
  const [user, setUser] = useState<{ email?: string; display_name?: string } | null>(null)
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    async function load() {
      const { data: { user: authUser } } = await supabase.auth.getUser()
      if (authUser) {
        setUser({
          email: authUser.email,
          display_name: authUser.user_metadata?.full_name || authUser.email?.split('@')[0],
        })
      }
    }
    load()
  }, [userId, supabase.auth])

  useEffect(() => {
    if (!menu) return
    const away = (e: PointerEvent) => { if (!avatar.current?.contains(e.target as Node)) setMenu(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setMenu(false); avatar.current?.querySelector('button')?.focus() } }
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', key)
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', key) }
  }, [menu])

  async function handleSignOut() {
    await supabase.auth.signOut()
    router.push('/login')
  }

  return (
    <>
      <header className="topbar">
        <button className="topbar-burger" onClick={toggleNav} title="Menu" aria-label="Menu"><Menu size={18} /></button>

        <button className="topbar-search" onClick={openPalette} title="Search (Ctrl K)">
          <Search size={14} className="topbar-search-icon" />
          <span className="topbar-search-text">Search or jump to a page</span>
          <kbd className="topbar-kbd">Ctrl K</kbd>
        </button>

        <div className="topbar-actions">
          <button className="topbar-icon-btn topbar-capture" title="Quick capture (Ctrl J)" aria-label="Quick capture" onClick={openCapture}><Sparkles size={18} /></button>
          <button className="topbar-icon-btn" title="Change theme" aria-label="Change theme" onClick={toggleTheme}>
            {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          </button>
          <Link className="topbar-icon-btn" href="/settings" title="Settings" aria-label="Settings"><Settings size={18} /></Link>
          <div className="topbar-me" ref={avatar}>
            <button className="topbar-avatar" onClick={() => setMenu(m => !m)} aria-expanded={menu} aria-label="Your account">
              {user?.display_name?.charAt(0)?.toUpperCase() || 'U'}
            </button>
            {menu && <div className="topbar-menu">
              {user?.email && <p>{user.email}</p>}
              <button type="button" onClick={handleSignOut}>Sign out</button>
            </div>}
          </div>
        </div>
      </header>

      {/* Mobile drawer scrim */}
      <div className="nav-scrim" onClick={closeNav} aria-hidden="true" />

      <style jsx>{`
        .topbar {
          height: var(--topbar-height);
          min-height: var(--topbar-height);
          background: var(--nav-bg);
          display: flex;
          align-items: center;
          gap: var(--space-md);
          padding: 0 var(--space-xl);
          z-index: 10;
        }
        .topbar-burger {
          display: none;
          background: transparent; border: none; color: var(--text-secondary);
          cursor: pointer; width: 44px; height: 44px; align-items: center; justify-content: center;
        }
        .topbar-search {
          display: flex;
          align-items: center;
          gap: var(--space-sm);
          background: var(--bg-hover);
          border: 0;
          border-radius: 22px;
          min-height: 44px;
          padding: 7px var(--space-md);
          width: 280px;
          cursor: pointer;
          transition: border-color var(--transition-fast);
          font-family: var(--font-sans);
        }
        :global(.topbar-search-icon) { color: var(--text-tertiary); flex-shrink: 0; }
        .topbar-search-text { flex: 1; text-align: left; color: var(--text-tertiary); font-size: 0.8125rem; }
        .topbar-kbd {
          font-size: 0.8125rem; color: var(--text-tertiary);
          border: 0;
          padding: 1px 5px; font-family: inherit;
        }
        .topbar-actions {
          display: flex;
          align-items: center;
          gap: var(--space-sm);
          margin-left: auto;
        }
        .topbar-icon-btn {
          width: 44px; height: 44px;
          border-radius: 50%;
          background: transparent; border: none;
          color: var(--text-tertiary);
          display: flex; align-items: center; justify-content: center;
          cursor: pointer; transition: all 0.15s ease;
        }
        .topbar-icon-btn:hover { background: var(--bg-hover); color: var(--text-primary); }
        .topbar-capture { color: var(--accent); }
        .topbar-capture:hover { color: var(--accent); background: var(--accent-muted); }
        .topbar-avatar {
          width: 40px; height: 40px;
          border-radius: var(--radius-full);
          background: var(--primary-gradient);
          color: var(--on-accent);
          display: flex; align-items: center; justify-content: center;
          font-size: 0.8125rem; font-weight: 700;
          border: none; cursor: pointer; transition: all 0.2s ease;
          font-family: var(--font-sans); margin-left: 4px;
        }
        .topbar-avatar:hover { filter: brightness(1.05); }

        .topbar-me { position: relative; }
        .topbar-menu { position: absolute; right: 0; top: calc(100% + 10px); min-width: 220px; padding: 16px; border-radius: 22px; background: var(--bg-hover); color: var(--text-primary); z-index: 60; }
        .topbar-menu p { font-size: 0.875rem; margin-bottom: 12px; overflow-wrap: anywhere; }
        .topbar-menu button { width: 100%; min-height: 44px; border: 0; border-radius: 22px; background: var(--accent); color: var(--on-accent); font: inherit; font-weight: 700; cursor: pointer; }

        .nav-scrim { display: none; }

        @media (max-width: 860px) {
          .topbar-burger { display: flex; }
          .topbar-search { width: auto; }
          .topbar-search-text, .topbar-kbd { display: none; }
          :global(:root.nav-open) .nav-scrim {
            display: block; position: fixed; inset: 0;
            background: rgba(0, 0, 0, 0.5); z-index: 55;
          }
        }
      `}</style>
    </>
  )
}
