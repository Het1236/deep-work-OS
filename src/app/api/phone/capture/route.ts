import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { applyAction, loadCaptureContext, type ApplyResult } from '@/lib/capture/apply'
import { parseCapture, type CaptureAction } from '@/lib/ai/intent'

export const maxDuration = 60
const KNOWN = new Set(['budget', 'transfer', 'task', 'journal', 'habit', 'savings', 'budget_set', 'new_project', 'new_goal', 'meal', 'debt'])

// Two steps, so the phone can show what it heard before anything is saved:
// { text } → { actions }, then { actions } → { results }.
export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  let b: { text?: unknown; actions?: unknown }
  try { b = await request.json() } catch { return NextResponse.json({ error: 'bad json' }, { status: 400 }) }

  try {
    const ctx = await loadCaptureContext(supabase, user.id)
    if (Array.isArray(b.actions)) {
      const results: ApplyResult[] = []
      for (const a of b.actions.slice(0, 12) as CaptureAction[]) {
        if (a && KNOWN.has(a.module)) results.push(await applyAction(supabase, user.id, a, ctx))
      }
      return NextResponse.json({ results })
    }
    const text = String(b.text ?? '').trim().slice(0, 1000)
    if (!text) return NextResponse.json({ error: 'Nothing to read' }, { status: 400 })
    return NextResponse.json({ actions: await parseCapture(text, ctx) })
  } catch (e) { console.error('phone capture failed', e); return NextResponse.json({ error: 'Could not do that. Try again.' }, { status: 500 }) }
}
