'use client'
// DEVELOPMENT ONLY: the home page and menu on made-up data, to check them without signing in.
import dynamic from 'next/dynamic'
import DashboardProviders from '@/components/DashboardProviders'
import Sidebar from '@/components/layout/Sidebar'
import Topbar from '@/components/layout/Topbar'

const Preview = dynamic(async () => {
  const [{ default: Home }, { sampleHome }] = await Promise.all([import('@/components/home/Home'), import('@/lib/home/sample')])
  const api = sampleHome()
  return function Preview() { return <Home api={api} /> }
}, { ssr: false })

export default function DevHomePage() {
  if (process.env.NODE_ENV !== 'development') return <p>Not available.</p>
  return <DashboardProviders><div className="app-shell"><Sidebar /><div className="main-area"><Topbar /><main className="main-content"><Preview /></main></div></div></DashboardProviders>
}
