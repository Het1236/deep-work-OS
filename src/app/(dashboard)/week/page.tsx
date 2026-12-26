'use client'
import dynamic from 'next/dynamic'
import { useMemo } from 'react'
import { useUser } from '@/components/UserContext'
import { storyApi } from '@/lib/story/api'

// Reads the clock and the address from the first paint, so it only runs in the browser.
const Story = dynamic(() => import('@/components/story/Story'), { ssr: false })

export default function WeekPage() {
  const { userId } = useUser()
  const api = useMemo(() => userId ? storyApi(userId) : null, [userId])
  return api && <Story api={api} />
}
