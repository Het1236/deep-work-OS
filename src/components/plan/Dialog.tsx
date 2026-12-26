'use client'
import { useEffect, useRef } from 'react'

export default function Dialog({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal() }, [])
  return <dialog ref={ref} className="hm-dialog" aria-label={label} onClose={onClose} onMouseDown={e => { if (e.target === ref.current) ref.current?.close() }}>{children}</dialog>
}
