'use client'
import dynamic from 'next/dynamic'
import { useMemo } from 'react'
import { useUser } from '@/components/UserContext'
import { planApi } from '@/lib/plan/api'

// Reads the clock from the first paint, so it only runs in the browser.
const Plan = dynamic(() => import('@/components/plan/Plan'), { ssr: false })

export default function PlanPage() {
  const { userId } = useUser()
  const api = useMemo(() => userId ? planApi(userId) : null, [userId])
  return api && <Plan api={api} />
}
