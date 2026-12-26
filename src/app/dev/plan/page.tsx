'use client'
// DEVELOPMENT ONLY: the planning page on made-up data. ?data=full|empty|broken
import dynamic from 'next/dynamic'
import DashboardProviders from '@/components/DashboardProviders'
import Sidebar from '@/components/layout/Sidebar'
import Topbar from '@/components/layout/Topbar'

const Preview = dynamic(async () => {
  const [{ default: Plan }, { samplePlan }] = await Promise.all([import('@/components/plan/Plan'), import('@/lib/plan/sample')])
  const api = samplePlan(new URLSearchParams(window.location.search).get('data') ?? 'full')
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ;(window as any).__calls = api.calls
  return function Preview() { return <Plan api={api} /> }
}, { ssr: false })

export default function DevPlanPage() {
  if (process.env.NODE_ENV !== 'development') return <p>Not available.</p>
  return <DashboardProviders><div className="app-shell"><Sidebar /><div className="main-area"><Topbar /><main className="main-content" id="dev"><Preview /></main></div></div></DashboardProviders>
}
