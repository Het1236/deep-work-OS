'use client'
// DEVELOPMENT ONLY: website money, planner, Life, fitness and password pieces on made-up data. ?show=payees|edit|planner|life|fitness|password
import './guard'
import dynamic from 'next/dynamic'
import { useState } from 'react'
import DashboardProviders from '@/components/DashboardProviders'
import { UserProvider } from '@/components/UserContext'
import '../../(dashboard)/budget/budget.css'

/* eslint-disable @typescript-eslint/no-explicit-any */
const Preview = dynamic(async () => {
  const q = new URLSearchParams(window.location.search), show = q.get('show') ?? 'payees'
  const [{ sampleApi }, { PayeesPanel }, { default: Modal }, { default: Planner }, { default: Life }, { default: PasswordForm }, { localYmd }, { default: Fitness }] = await Promise.all([
    import('@/lib/phone/sample'), import('../../(dashboard)/budget/PayeesCard'), import('../../(dashboard)/budget/TransactionModal'),
    import('../../(dashboard)/planner/page'), import('../../(dashboard)/life/page'), import('../../(dashboard)/settings/PasswordForm'), import('@/lib/nutrition'), import('../../(dashboard)/fitness/page')])
  const api = sampleApi(), first = (await api.load(localYmd())).money!
  return function Preview() {
    const [m, setM] = useState(first)
    const reload = async () => setM((await api.load(localYmd())).money!)
    if (show === 'planner') return <Planner />
    if (show === 'life') return <Life />
    if (show === 'fitness') return <Fitness />
    if (show === 'password') return <div className="card" style={{ maxWidth: 420 }}><PasswordForm onChange={async c => c === 'right-one' ? null : 'The current password is not right.'} /></div>
    if (show === 'edit') return <Modal open onClose={() => {}} userId="sample" categories={m.cats} accounts={m.wallets} editing={m.txns.find(t => t.id === 'p1')} onSaved={() => {}} />
    return <PayeesPanel txns={m.txns} rules={m.rules} categories={m.cats} onFile={async (...a) => { await api.fileAll(...a); await reload() }} onClose={() => {}} />
  }
}, { ssr: false })

export default function DevBudgetPage() {
  if (process.env.NODE_ENV !== 'development') return <p>Not available.</p>
  return <UserProvider initialUser={{ id: 'sample' } as any}><DashboardProviders><main className="main-content" id="dev" style={{ padding: 24 }}><Preview /></main></DashboardProviders></UserProvider>
}
