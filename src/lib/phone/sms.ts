// What may leave the phone, and how each message is identified.
// android/.../BankFilter.java holds the same two rules; scripts/test-phone.mts and
// scripts/test-phone-java.sh check both against the same examples.
import { createHash } from 'node:crypto'

export function isBankPayment(body: string): boolean {
  if (/\bOTP\b|one[- ]time password/i.test(body)) return false
  return /KCCBL|\bSBI\b/i.test(body) && /debited|credited|withdrawn/i.test(body)
}

// Banks send from names like AD-KCCBNK. Bank text from a normal mobile number is a known scam.
export function isOrdinaryNumber(sender: string): boolean {
  return /^(?:\+?91|0)?[6-9]\d{9}$/.test(sender.replace(/[\s()-]/g, ''))
}

export function signalId(sender: string, sentMs: number, body: string): string {
  return createHash('sha256').update(`${sender}|${sentMs}|${body}`, 'utf8').digest('hex')
}
