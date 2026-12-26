'use client'
// DEVELOPMENT ONLY: the weekly story on made-up data. ?story=full|little|empty|broken|part
import dynamic from 'next/dynamic'
import DashboardProviders from '@/components/DashboardProviders'
import Sidebar from '@/components/layout/Sidebar'
import Topbar from '@/components/layout/Topbar'

const Preview = dynamic(async () => {
  const [{ default: Story }, { sampleStory }] = await Promise.all([import('@/components/story/Story'), import('@/lib/story/sample')])
  const api = sampleStory()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ;(window as any).__calls = api.calls
  return function Preview() { return <Story api={api} /> }
}, { ssr: false })

export default function DevWeekPage() {
  if (process.env.NODE_ENV !== 'development') return <p>Not available.</p>
  return <DashboardProviders><div className="app-shell"><Sidebar /><div className="main-area"><Topbar /><main className="main-content" id="dev"><Preview /></main></div></div></DashboardProviders>
}
