'use client'

// DEVELOPMENT ONLY: mounts the Haveli Library engine with a local data snapshot
// (public/dev/library-fixture.json, git-ignored) so the experience can be verified in a browser
// without signing in. Renders nothing in production builds.
import { useEffect, useRef, useState } from 'react'
import type { LibraryData } from '@/lib/library/types'
import { mountLibrary } from '../../(immersive)/library/engine'
import '../../(immersive)/library/library.css'
import '../../(immersive)/library/library-app.css'

export default function DevLibraryPage() {
  const root = useRef<HTMLDivElement>(null)
  const [msg, setMsg] = useState('')
  useEffect(() => {
    if (process.env.NODE_ENV !== 'development') { setMsg('Not available.'); return }
    let unmount = () => {}
    fetch('/dev/library-fixture.json').then(r => r.json()).then((data: LibraryData) => {
      if (!root.current) return
      unmount = mountLibrary(root.current, data, {
        onFinish: async () => { if ((window as unknown as { __failSaves?: boolean }).__failSaves) throw new Error('offline') },
        onRate: async () => { if ((window as unknown as { __failSaves?: boolean }).__failSaves) throw new Error('offline') },
        onExit: () => setMsg('onExit called'),
      })
    }).catch(e => setMsg('No fixture: ' + e))
    return () => unmount()
  }, [])
  return <><div ref={root} className="hv-mount" />{msg && <p style={{ position: 'fixed', bottom: 8, left: 8, zIndex: 99, color: '#fff' }}>{msg}</p>}</>
}
