import { createClient } from '@/lib/supabase/server'
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { NEXT_COOKIE, safeNext } from '@/lib/phone/next'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const jar = await cookies()
  const next = safeNext(searchParams.get('next') ?? jar.get(NEXT_COOKIE)?.value)

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      const res = NextResponse.redirect(`${origin}${next}`)
      res.cookies.delete(NEXT_COOKIE)
      return res
    }
    // Sign-in began in the Life OS Android app, which holds the matching half of this code.
    // The code is useless without that half, so handing it back through a link is safe.
    if (/Android/i.test(request.headers.get('user-agent') ?? '')) return backToApp(code)
  }

  return NextResponse.redirect(`${origin}/login?error=auth`)
}

function backToApp(code: string) {
  const link = `lifeos://signin?code=${encodeURIComponent(code)}`
  return new NextResponse(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Life OS</title>
<body style="margin:0;min-height:100vh;display:grid;place-content:center;gap:20px;text-align:center;background:#0b1110;color:#eef5f1;font:18px system-ui">
<p>You are signed in.</p><a href="${link}" style="background:#96fac2;color:#0b1110;padding:18px 28px;border-radius:30px;font-weight:700;text-decoration:none">Return to Life OS</a>
<p style="color:#a9b8b1;font-size:15px">No app? <a style="color:inherit" href="/login">Sign in here</a></p>
<script>location.href=${JSON.stringify(link)}</script>`, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } })
}
