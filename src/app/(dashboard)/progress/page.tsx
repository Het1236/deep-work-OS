'use client'
import dynamic from 'next/dynamic'
import { useMemo } from 'react'
import { useUser } from '@/components/UserContext'
import { dailyApi } from '@/lib/daily/api'

const View = dynamic(() => import('@/components/daily/Progress'), { ssr: false })

export default function ProgressPage() {
  const { userId } = useUser()
  const api = useMemo(() => userId ? dailyApi(userId) : null, [userId])
  return api && userId && <View me={userId} api={api} />
}
