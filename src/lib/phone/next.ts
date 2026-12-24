// Where to go after signing in. Only pages of this site.
export function safeNext(v: string | null | undefined): string {
  if (!v || !/^\/(?![/\\])/.test(v) || /[\\\s]/.test(v) || /^\/(login|signup|auth)\b/.test(v)) return '/'
  return v
}
export const NEXT_COOKIE = 'lifeos_next'
