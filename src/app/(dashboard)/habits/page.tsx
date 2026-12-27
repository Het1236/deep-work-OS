'use client'
import dynamic from 'next/dynamic'
import { useMemo } from 'react'
import { useUser } from '@/components/UserContext'
import { dailyApi } from '@/lib/daily/api'

// Reads the clock and this device's saved words from the first paint, so it only runs in the browser.
const View = dynamic(() => import('@/components/daily/Habits'), { ssr: false })

export default function HabitsPage() {
  const { userId } = useUser()
  const api = useMemo(() => userId ? dailyApi(userId) : null, [userId])
  return api && <View api={api} />
}
