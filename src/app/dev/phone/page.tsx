'use client'
// DEVELOPMENT ONLY: the phone screens on made-up data, to check them without signing in.
import dynamic from 'next/dynamic'
import { ThemeProvider } from '@/components/ThemeProvider'

const Preview = dynamic(async () => {
  const [{ default: PhoneApp }, { sampleApi }] = await Promise.all([import('@/components/phone/PhoneApp'), import('@/lib/phone/sample')])
  const api = sampleApi()
  return function Preview() { return <PhoneApp api={api} /> }
}, { ssr: false })

export default function DevPhonePage() {
  if (process.env.NODE_ENV !== 'development') return <p>Not available.</p>
  return <ThemeProvider><Preview /></ThemeProvider>
}
