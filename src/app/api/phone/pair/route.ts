import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { redeemPairCode } from '@/lib/phone/devices'

// The app swaps the one-time code for its own token. The code is the proof, so no session here.
export async function POST(request: Request) {
  let code = ''
  try { code = String((await request.json())?.code ?? '') } catch { /* handled below */ }
  if (!/^[A-Z2-9]{12}$/i.test(code.trim())) return NextResponse.json({ ok: false }, { status: 400 })
  const token = await redeemPairCode(createAdminClient(), code)
  return token ? NextResponse.json({ ok: true, token }) : NextResponse.json({ ok: false, error: 'Code expired' }, { status: 401 })
}
