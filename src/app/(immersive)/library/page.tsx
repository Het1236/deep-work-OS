'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useUser } from '@/components/UserContext'
import { getLibrary, finishBook, rateBook } from '@/lib/library/data'
import { mountLibrary } from './engine'
import './library.css'
import './library-app.css'

// The Haveli Library. React only loads data and mounts the engine; the engine owns the DOM
// so camera moves and shelf animations never trigger re-renders.
export default function LibraryPage() {
  const { userId } = useUser()
  const router = useRouter()
  const root = useRef<HTMLDivElement>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!userId || !root.current) return
    let unmount = () => {}
    let cancelled = false
    getLibrary(userId)
      .then(data => {
        if (cancelled || !root.current) return
        unmount = mountLibrary(root.current, data, {
          onFinish: (b, iso) => finishBook(b.id, iso),
          onRate: (b, n) => rateBook(b.id, n),
          onExit: () => router.push('/'),
        })
      })
      .catch(e => setError(String(e?.message || e)))
    return () => { cancelled = true; unmount() }
  }, [userId, router])

  return (
    <>
      <div ref={root} className="hv-mount" />
      {error && (
        <div className="hv-error">
          <p>Couldn’t open the library.</p><small>{error}</small>
          <button onClick={() => router.push('/')}>‹ Back to Life OS</button>
        </div>
      )}
    </>
  )
}
