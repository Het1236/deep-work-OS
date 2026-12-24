'use client'
import dynamic from 'next/dynamic'
import { useMemo } from 'react'
import AICoachCard from '@/components/AICoachCard'
import { useUser } from '@/components/UserContext'
import { homeApi } from '@/lib/home/api'

// Reads the clock and the saved timer from the first paint, so it only runs in the browser.
const Home = dynamic(() => import('@/components/home/Home'), { ssr: false })

export default function HomePage() {
  const { userId, lastUpdate } = useUser()
  const api = useMemo(() => userId ? homeApi(userId) : null, [userId])
  return api && <Home api={api} refresh={lastUpdate}><AICoachCard /></Home>
}
