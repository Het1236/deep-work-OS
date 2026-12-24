import { createHash, randomBytes, randomInt } from 'node:crypto'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { notify } from '@/lib/autolog/notify'
import { healthDecision } from './health'

type Admin = ReturnType<typeof createAdminClient>
const hash = (s: string) => createHash('sha256').update(s).digest('hex')
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export async function sessionUser() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return user
}

export async function chatIdOf(admin: Admin, userId: string): Promise<string | null> {
  const { data } = await admin.from('profiles').select('telegram_chat_id').eq('id', userId).maybeSingle()
  return data?.telegram_chat_id ? String(data.telegram_chat_id) : null
}

// A one-time code that lasts ten minutes. Used once, it becomes that phone's own token.
export async function createPairCode(admin: Admin, userId: string, name: string): Promise<string> {
  await admin.from('capture_devices').delete().eq('user_id', userId).is('token_hash', null)
  const code = Array.from({ length: 12 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
  const { error } = await admin.from('capture_devices').insert({
    user_id: userId, name: name.slice(0, 60) || 'Phone', pair_code_hash: hash(code),
    pair_expires_at: new Date(Date.now() + 10 * 60_000).toISOString(),
  })
  if (error) throw error
  return code
}

export async function redeemPairCode(admin: Admin, code: string): Promise<string | null> {
  const token = randomBytes(32).toString('base64url')
  const { data } = await admin.from('capture_devices')
    .update({ token_hash: hash(token), pair_code_hash: null, pair_expires_at: null, last_seen_at: new Date().toISOString() })
    .eq('pair_code_hash', hash(code.trim().toUpperCase())).gt('pair_expires_at', new Date().toISOString())
    .select('id').maybeSingle()
  return data ? token : null
}

export async function phoneFromRequest(admin: Admin, request: Request): Promise<{ id: string; userId: string } | null> {
  const token = request.headers.get('authorization')?.match(/^Bearer (.{20,})$/)?.[1]
  if (!token) return null
  const { data } = await admin.from('capture_devices').select('id,user_id').eq('token_hash', hash(token)).is('revoked_at', null).maybeSingle()
  return data ? { id: data.id, userId: data.user_id } : null
}

const ago = (iso: string) => `${Math.round((Date.now() - Date.parse(iso)) / 3600_000)} hours`

// Called by the 10-minute Gmail request, every phone check-in and the daily job.
// Never throws: a broken alarm must not stop payments from being saved.
export async function checkPhones(admin: Admin, userId: string, chatId: string | null): Promise<void> {
  try {
    const { data } = await admin.from('capture_devices').select('id,name,last_seen_at,sms_permission,alerted_at')
      .eq('user_id', userId).is('revoked_at', null).not('token_hash', 'is', null)
    for (const d of data ?? []) {
      const what = healthDecision(d)
      if (!what || !chatId) continue
      // Only the request that flips the flag sends the message.
      const q = admin.from('capture_devices').update({ alerted_at: what === 'alert' ? new Date().toISOString() : null }).eq('id', d.id)
      const { data: won } = await (what === 'alert' ? q.is('alerted_at', null) : q.not('alerted_at', 'is', null)).select('id')
      if (!won?.length) continue
      await notify(chatId, what === 'recovered'
        ? '✅ Your phone is sending bank messages again. Anything missed is being picked up now.'
        : d.sms_permission
          ? `🔕 Your phone has been quiet for ${ago(d.last_seen_at)}, so new payments may be missing. Open the Life OS app once to wake it.`
          : '🔕 Life OS lost permission to read SMS, so payments are not being recorded. Open the app, then Phone, to turn it back on.')
    }
  } catch (e) { console.error('phone check failed', e) }
}

export async function markEmailSeen(admin: Admin, userId: string, chatId: string | null): Promise<void> {
  try {
    const { data } = await admin.from('capture_health').select('email_alerted_at').eq('user_id', userId).maybeSingle()
    await admin.from('capture_health').upsert({ user_id: userId, email_seen_at: new Date().toISOString(), email_alerted_at: null })
    if (data?.email_alerted_at) await notify(chatId, '✅ Order emails are being read again.')
  } catch (e) { console.error('email heartbeat failed', e) }
}

export async function checkEmail(admin: Admin, userId: string, chatId: string | null): Promise<void> {
  try {
    const { data } = await admin.from('capture_health').select('*').eq('user_id', userId).maybeSingle()
    if (!data || !chatId || data.email_alerted_at || Date.now() - Date.parse(data.email_seen_at) < 24 * 3600_000) return
    await admin.from('capture_health').update({ email_alerted_at: new Date().toISOString() }).eq('user_id', userId)
    await notify(chatId, `🔕 The Gmail script has not called for ${ago(data.email_seen_at)}, so order emails are not being read.`)
  } catch (e) { console.error('email check failed', e) }
}
