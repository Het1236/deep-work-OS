import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getAIProvider } from '@/lib/ai'
import { allRows } from '@/lib/phone/rows'
import { answer, checkQuery, type AskRow } from '@/lib/phone/ask'

export const maxDuration = 60

// The AI only turns the question into a search. The number is added up here, from real entries.
export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  let q = ''
  try { q = String((await request.json())?.question ?? '').trim().slice(0, 300) } catch { /* handled below */ }
  if (!q) return NextResponse.json({ error: 'Ask something first' }, { status: 400 })

  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
  const { data: cats } = await supabase.from('finance_categories').select('id,name,kind').eq('user_id', user.id)
  const names = [...new Set((cats ?? []).map(c => c.name as string))]
  try {
    const raw = await getAIProvider().complete([
      { role: 'system', content: 'You output only valid minified JSON.' },
      { role: 'user', content: `Turn a question about someone's own records into a search. Today is ${today} (India).
Return ONLY {"metric":"spent"|"received"|"protein"|"calories"|"focus"|"workouts"|"runs"|null,"from":"YYYY-MM-DD","to":"YYYY-MM-DD","category":string|null,"text":string|null}
- metric null if none of these can answer it.
- category: exactly one of [${names.join(', ')}] or null. text: a shop or person name to look for, or null.
- Festival names mean their real date in the right year. No period given means this month.
Question: ${JSON.stringify(q)}` },
    ], { json: true, temperature: 0, maxTokens: 600 })
    const query = checkQuery(JSON.parse(raw), names, today)
    if (!query) return NextResponse.json({ error: 'I can answer questions about spending, money received, food, focus, workouts and runs.' }, { status: 422 })

    let rows: AskRow[]
    const { from, to } = query
    // Day edges in India time.
    const lo = `${from}T00:00:00+05:30`, hi = `${to}T23:59:59+05:30`
    const day = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
    /* eslint-disable @typescript-eslint/no-explicit-any */
    if (query.metric === 'spent' || query.metric === 'received') {
      const ids = (cats ?? []).filter(c => c.name === query.category).map(c => c.id)
      rows = (await allRows<any>((a, b) => supabase.from('transactions').select('id,amount,txn_date,note,merchant,category_id')
        .eq('user_id', user.id).eq('type', query.metric === 'spent' ? 'expense' : 'income').gte('txn_date', from).lte('txn_date', to).order('id').range(a, b)))
        .filter(t => t.note !== 'Balance adjustment' && (!query.category || ids.includes(t.category_id)))
        .filter(t => !query.text || `${t.note ?? ''} ${t.merchant ?? ''}`.toLowerCase().includes(query.text.toLowerCase()))
        .map(t => ({ date: t.txn_date, title: t.note || t.merchant || (cats ?? []).find(c => c.id === t.category_id)?.name || 'No note', value: Number(t.amount) }))
    } else if (query.metric === 'protein' || query.metric === 'calories') {
      rows = (await allRows<any>((a, b) => supabase.from('meals').select('id,name,meal_date,kcal,protein_g').eq('user_id', user.id).gte('meal_date', from).lte('meal_date', to).order('id').range(a, b)))
        .map(m => ({ date: m.meal_date, title: m.name, value: Number(query.metric === 'protein' ? m.protein_g : m.kcal) }))
    } else if (query.metric === 'focus') {
      rows = (await allRows<any>((a, b) => supabase.from('deep_work_sessions').select('id,started_at,duration_minutes').eq('user_id', user.id).gte('started_at', lo).lte('started_at', hi).order('id').range(a, b)))
        .filter(s => s.duration_minutes).map(s => ({ date: day(s.started_at), title: 'Focus session', value: s.duration_minutes }))
    } else if (query.metric === 'workouts') {
      rows = (await allRows<any>((a, b) => supabase.from('workouts').select('id,title,started_at').eq('user_id', user.id).gte('started_at', lo).lte('started_at', hi).order('id').range(a, b)))
        .map(w => ({ date: day(w.started_at), title: w.title, value: 1 }))
    } else {
      rows = (await allRows<any>((a, b) => supabase.from('runs').select('id,name,started_at,distance_m').eq('user_id', user.id).gte('started_at', lo).lte('started_at', hi).order('id').range(a, b)))
        .map(r => ({ date: day(r.started_at), title: r.name || 'Run', value: Math.round(Number(r.distance_m) / 10) / 100 }))
    }
    /* eslint-enable @typescript-eslint/no-explicit-any */
    return NextResponse.json(answer(query, rows))
  } catch (e) { console.error('ask failed', e); return NextResponse.json({ error: 'Could not work that out. Try asking another way.' }, { status: 500 }) }
}
