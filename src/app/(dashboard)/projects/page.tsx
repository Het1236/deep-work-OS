'use client'
import dynamic from 'next/dynamic'
import { useMemo } from 'react'
import { useUser } from '@/components/UserContext'
import { plansApi } from '@/lib/daily/plans'

const View = dynamic(() => import('@/components/daily/Projects'), { ssr: false })

export default function ProjectsPage() {
  const { userId } = useUser()
  const api = useMemo(() => userId ? plansApi(userId) : null, [userId])
  return api && <View api={api} />
}
