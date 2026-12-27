'use client'
// DEVELOPMENT ONLY: signed-in pages on a made-up database. ?page=habits&data=full|empty|broken
import dynamic from 'next/dynamic'
import type { User } from '@supabase/supabase-js'
import DashboardProviders from '@/components/DashboardProviders'
import { UserProvider } from '@/components/UserContext'
import Sidebar from '@/components/layout/Sidebar'
import Topbar from '@/components/layout/Topbar'

const PAGES: Record<string, () => Promise<{ default: React.ComponentType }>> = {
  habits: () => import('@/app/(dashboard)/habits/page'), journal: () => import('@/app/(dashboard)/journal/page'), timer: () => import('@/app/(dashboard)/timer/page'),
  notes: () => import('@/app/(dashboard)/second-brain/page'), goals: () => import('@/app/(dashboard)/goals/page'), projects: () => import('@/app/(dashboard)/projects/page'),
  progress: () => import('@/app/(dashboard)/progress/page'),
  settings: () => import('@/app/(dashboard)/settings/page'), fitness: () => import('@/app/(dashboard)/fitness/page'), budget: () => import('@/app/(dashboard)/budget/page'), group: () => import('@/app/(dashboard)/group/page'), report: () => import('@/app/(dashboard)/ai-report/page'), review: () => import('@/app/(dashboard)/plan/review/page'),
}
const Preview = dynamic(async () => {
  const { installFakeDb, ME } = await import('@/lib/dev/fakeDb'), q = new URLSearchParams(window.location.search)
  installFakeDb(q.get('data') ?? 'full')
  const { default: Page } = await (PAGES[q.get('page') ?? 'habits'] ?? PAGES.habits)(), user = { id: ME, email: 'sam@example.test', user_metadata: {} } as unknown as User
  return function Preview() { return <UserProvider initialUser={user}><DashboardProviders><div className="app-shell"><Sidebar /><div className="main-area"><Topbar /><main className="main-content" id="dev"><Page /></main></div></div></DashboardProviders></UserProvider> }
}, { ssr: false })

export default function DevPages() {
  return process.env.NODE_ENV === 'development' ? <Preview /> : <p>Not available.</p>
}
