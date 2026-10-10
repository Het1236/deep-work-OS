import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { UserProvider } from '@/components/UserContext'
import DashboardProviders from '@/components/DashboardProviders'

// Full-screen experiences (no sidebar/topbar) that still require a signed-in, onboarded user.
export default async function ImmersiveLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('identity_statement').eq('id', user.id).single()
  if (!profile || !profile.identity_statement) redirect('/onboarding')

  return (
    <UserProvider initialUser={user}>
      <DashboardProviders>{children}</DashboardProviders>
    </UserProvider>
  )
}
