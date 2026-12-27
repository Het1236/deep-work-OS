'use client'
import type { ReactNode } from 'react'
import '../phone/tokens.css'
import '../home/home.css'
import './daily.css'

/** What a page says while loading, after a failure, and after each change. */
export function Waiting({ failed, what, onRetry }: { failed: boolean; what: string; onRetry: () => void }) {
  return <div className="hm"><p className="hm-wait" role="status">{failed ? `Your ${what} did not load. Check your internet.` : `Loading your ${what}`}</p>{failed && <button type="button" className="hm-btn" onClick={onRetry}>Try again</button>}</div>
}
export function PartWaiting({ title, failed, onRetry }: { title: string; failed: boolean; onRetry: () => void }) {
  return <section className="dy-part" aria-label={title}><h2>{title}</h2><p className="hm-mu" role="status">{failed ? 'This part did not load. Check your internet.' : 'Loading'}</p>{failed && <button type="button" className="hm-btn quiet small dy-self-start" onClick={onRetry}>Try again</button>}</section>
}
export function Said({ said, onUndone }: { said: { text: string; undo?: () => void } | null; onUndone: () => void }) {
  return <div className="hm-said" role="status">{said && <span>{said.text}{said.undo && <button type="button" className="dy-undo" onClick={() => { said.undo!(); onUndone() }}>Undo</button>}</span>}</div>
}
export function Page({ children, className = '' }: { children: ReactNode; className?: string }) { return <div className={`hm dy ${className}`}>{children}</div> }
