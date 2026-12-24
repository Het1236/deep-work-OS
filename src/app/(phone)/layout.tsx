import type { Viewport } from 'next'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { UserProvider } from '@/components/UserContext'
import { ThemeProvider } from '@/components/ThemeProvider'

export const viewport: Viewport = { themeColor: '#0b1110', width: 'device-width', initialScale: 1, viewportFit: 'cover' }

// Same sign-in as the website, without its sidebar and shortcuts.
export default async function PhoneLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login?next=/m')
  const { data: profile, error } = await supabase.from('profiles').select('identity_statement').eq('id', user.id).maybeSingle()
  if (!error && !profile?.identity_statement) redirect('/onboarding')
  return <UserProvider initialUser={user}><ThemeProvider>{children}</ThemeProvider></UserProvider>
}
