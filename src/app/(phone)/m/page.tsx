'use client'
import dynamic from 'next/dynamic'
import { useMemo } from 'react'
import { useUser } from '@/components/UserContext'
import { liveApi } from '@/lib/phone/api'

// Reads the clock, the address bar and saved drafts from the first paint, so it only runs in the browser.
const PhoneApp = dynamic(() => import('@/components/phone/PhoneApp'), { ssr: false, loading: () => <div style={{ position: 'fixed', inset: 0, background: '#0b1110' }} /> })

export default function PhonePage() {
  const { userId } = useUser()
  const api = useMemo(() => userId ? liveApi(userId) : null, [userId])
  return api && <PhoneApp api={api} />
}
