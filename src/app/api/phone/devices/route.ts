import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createPairCode, sessionUser } from '@/lib/phone/devices'

const no = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

export async function GET() {
  const user = await sessionUser()
  if (!user) return no()
  const { data, error } = await createAdminClient().from('capture_devices')
    .select('id,name,last_seen_at,last_sms_at,sms_permission,app_version,created_at')
    .eq('user_id', user.id).is('revoked_at', null).not('token_hash', 'is', null).order('created_at', { ascending: false })
  // Before the database change is applied there is no table yet. The page explains that state.
  if (error) return NextResponse.json({ ready: false, devices: [] })
  return NextResponse.json({ ready: true, devices: data })
}

export async function POST(request: Request) {
  const user = await sessionUser()
  if (!user) return no()
  let name = 'Phone'
  try { name = String((await request.json())?.name || name) } catch { /* keep default */ }
  try { return NextResponse.json({ code: await createPairCode(createAdminClient(), user.id, name) }) }
  catch (e) { console.error('pair code failed', e); return NextResponse.json({ error: 'Could not connect this phone' }, { status: 500 }) }
}

export async function DELETE(request: Request) {
  const user = await sessionUser()
  if (!user) return no()
  const id = new URL(request.url).searchParams.get('id') ?? ''
  const { error } = await createAdminClient().from('capture_devices')
    .update({ revoked_at: new Date().toISOString(), token_hash: null }).eq('id', id).eq('user_id', user.id)
  return error ? NextResponse.json({ error: 'Could not disconnect' }, { status: 500 }) : NextResponse.json({ ok: true })
}
