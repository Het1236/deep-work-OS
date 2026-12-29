import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { sessionUser } from '@/lib/phone/devices'
import { calendarUrl } from '@/lib/college/ics'
import { CalendarProblem, linkCalendar, syncCalendar } from '@/lib/college/sync'

export const maxDuration = 30
const no = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

// With a url: connect. Without: read the calendar again, at once or only when it is due.
export async function POST(request: Request) {
  const user = await sessionUser()
  if (!user) return no()
  const p: { url?: unknown; due?: boolean } = await request.json().catch(() => ({}))
  try {
    if (p.url !== undefined) {
      const url = calendarUrl(String(p.url))
      if (!url) return NextResponse.json({ error: 'That is not the secret address. It starts with https://calendar.google.com/calendar/ical and ends with basic.ics' }, { status: 400 })
      return NextResponse.json({ result: await linkCalendar(createAdminClient(), user.id, url) })
    }
    return NextResponse.json({ result: await syncCalendar(createAdminClient(), user.id, p.due ? 30 : 0.25) })
  } catch (e) {
    if (e instanceof CalendarProblem) return NextResponse.json({ error: e.message }, { status: 422 })
    console.error('calendar failed', (e as { message?: string })?.message)
    return NextResponse.json({ error: 'The calendar could not be copied. Try again' }, { status: 500 })
  }
}

// Stops the updates. The classes and exams stay, and can be edited here again.
export async function DELETE() {
  const user = await sessionUser()
  if (!user) return no()
  const admin = createAdminClient(), { error } = await admin.from('calendar_links').delete().eq('user_id', user.id)
  if (error) return NextResponse.json({ error: 'Could not disconnect' }, { status: 500 })
  const done = await Promise.all([
    admin.from('class_schedule').update({ source: null }).eq('user_id', user.id).eq('source', 'google'),
    admin.from('day_overrides').update({ source: null }).eq('user_id', user.id).eq('source', 'google'),
    admin.from('tasks').update({ gcal_id: null }).eq('user_id', user.id).not('gcal_id', 'is', null),
  ])
  return done.some(d => d.error) ? NextResponse.json({ error: 'Disconnected, but some classes still say Google' }, { status: 500 }) : NextResponse.json({ ok: true })
}
