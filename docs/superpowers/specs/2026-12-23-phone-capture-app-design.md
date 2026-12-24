# Life OS Phone App: Design

**Date:** 2026-12-23
**Status:** Draft, awaiting approval
**Replaces:** the MacroDroid part of `2026-09-24-bank-sms-auto-logging-design.md`
**Next, separately:** push the library live, then revive the home page

## Why

Bank payments should log themselves. MacroDroid stopped forwarding SMS on 30 September 2026
and nobody was told for 12 weeks. The server is fine: Gmail forwarding uses the same server
and secret and still works. We want a small app of our own that cannot fail silently.

## Goals

1. New Kalupur and SBI payment SMS reach Life OS without Het doing anything.
2. Messages missed while offline, killed or restarted are picked up later.
3. Every payment since 30 September can be recovered, after Het reviews the list.
4. If capture stops, Telegram says so within about a day.
5. An account Het has categorised once is recognised next time.

**Not goals:** iPhone, Play Store release, sending SMS, reading personal chats, moving money,
GPay/PhonePe notifications (possible later), automatic udhaar entries.

**This fails if** it double-counts money, changes today's wallet balances during catch-up,
uploads personal messages or OTPs, or goes quiet without a warning.

## Approaches

| Approach | For | Against |
|---|---|---|
| **Own Android app (picked by Het)** | Catch-up, retries, health checks, no third party | We maintain it; Android restricts SMS apps |
| Repair MacroDroid | Quickest | Same silent failure, weak catch-up |
| Read payment emails only | Already running | Only covers shops that send email, not UPI |

## How it works

    bank SMS -> phone inbox -> Life OS app -> /api/ingest/phone -> existing parser -> budget + Telegram

### The app

Kotlin, in `android/`, one screen, WorkManager as the only added library.

- **The SMS inbox is the source of truth.** An incoming SMS only triggers an inbox scan. The same
  scan runs every 6 hours and when the app opens, so a missed trigger costs hours, not data.
- **Phone-side filter.** Only messages that mention KCCBL or SBI and a debit, credit or withdrawal
  leave the phone. OTPs and everything else never do.
- **Stable ID.** Hash of sender, sent time and body. Resending is always harmless.
- **Queue.** The app moves its marker forward only after the server confirms storage. No network
  means retry later.
- **Check-in.** Each scan reports app version, SMS permission status and last bank SMS time.
- **Permissions.** Read SMS, receive SMS, internet; plus a request to skip battery optimisation.

    +--------------------------------+
    |  Life OS Capture               |
    |  * Working                     |
    |  Last bank SMS   12 min ago    |
    |  Last sent       12 min ago    |
    |  Waiting         0             |
    |  [ Scan now ]                  |
    |  [ Catch up from 30 Sep ]      |
    +--------------------------------+

### Pairing

Settings gets a "Phone capture" card that shows a one-time code, valid for 10 minutes. Typing it
into the app gives that phone its own token. The server stores only a hash, and Settings can
disconnect the phone. The shared `INGEST_SECRET` never goes on the phone.

### Server

- **`capture_devices` table:** user, name, token hash, last seen, last bank SMS, app version,
  permission status, last alert, revoked time. Owner-only read; writes through the server.
- **`POST /api/ingest/phone`:** a batch of messages, reusing the existing parser and classifier.
  The reply lists each stored ID. `inbound_signals.external_id` blocks repeats.
- **Use the SMS time, not arrival time.** Self-transfer pairing and order-email matching currently
  compare arrival times, which breaks when a message is delivered late.
- **Suspicious senders.** Bank text from an ordinary 10-digit number goes to review, never straight
  to the budget. Fake "credited" SMS are a known scam.
- `/api/ingest/sms` stays until the new app has worked for a week, then goes.

### Silence alarm

The Gmail script already calls the server every 10 minutes, so that call also checks the phone.
Silent for 24 hours, or SMS permission lost: one Telegram message per outage, and one when it
recovers. The daily reminder job runs the same check and also reports if the Gmail script stops.
"No payments lately" alone is not an outage.

### Recognising accounts

Kalupur debits name only an account ending such as `XX0099`. That ending becomes the remembered
key, so choosing a category once applies next time. `merchant_rules` gains an optional `label`, set
from the review screen ("XX0099 = Snack shop"). Two people can share an ending, so the Telegram
message always shows the ending and keeps the change button.

## Catch-up from 30 September

1. The app sends old messages marked as catch-up. They are stored with a new `backfill` status.
   Nothing enters the budget and Telegram stays quiet.
2. A review screen on the Budget page groups them:
   - **New:** ticked.
   - **Probably already added:** same wallet, direction and amount within 2 days of a hand-entered
     or order-email row (balance adjustments excluded). Unticked, with both shown side by side.
   - **Unclear:** unticked until fixed.
3. Het changes categories if needed and confirms. Everything saves in one database transaction, or
   nothing does.

### Keeping balances right

Het corrected balances on 3 October and 6 December. Those corrections already include the missed
payments, so importing them alone would count that money twice.

For each imported payment, the first "Balance adjustment" made after it on the same wallet absorbs
the opposite amount. Example: a missed Rs 500 expense is added, and the later correction rises by
Rs 500. Past spending becomes accurate and today's balance does not move. Payments after the last
correction change the balance normally. Transfers apply this to both wallets.

The screen shows each correction before and after. The original amounts are saved with the import,
which can be undone as a whole.

## Failure handling

| Problem | Result |
|---|---|
| No internet | Stays queued, retried |
| Server cannot parse | Raw text kept in the review inbox |
| Same SMS sent twice | Ignored |
| Token revoked | App shows "Reconnect" and stops sending |
| Phone kills the app | Next scan catches up; alarm after 24 hours |

## Installing

Install over USB. Google's fraud protection in India targets SMS-reading apps installed from
browsers, chats and file managers; whether USB installs pass on this phone is **unproven**.

So the first build step is a tiny app that only asks for SMS permission and counts bank messages.
If the phone refuses it, we stop and choose again before building the rest. Google also plans to
expand developer verification globally in 2027, which may later require a free registration.

This PC has Java 25 but no Android tools. Downloads and licence acceptance are asked for separately.
The signing key stays out of the repo and is backed up, because updates need the same key. Build
output goes outside OneDrive.

## Testing

- Parser and matching fixtures added to `scripts/test-autolog.mts`: late delivery, repeated IDs,
  account endings, suspicious senders, already-added matching.
- Balance proof on invented data: every wallet balance is identical before and after a catch-up
  that sits before the last correction, and after undo.
- App unit tests for the filter and ID.
- On the phone: a real payment, airplane mode, restart, removed permission, 24-hour alarm.
- Type check, production build and Supabase security check before release.

## Build order

1. Install test on the real phone
2. Database, pairing, ingest route, silence alarm
3. Full app, live capture
4. Catch-up review and import
5. Retire MacroDroid after a good week

## Calls made for Het to check

- Scan every 6 hours; alarm after 24 hours.
- Catch-up needs a review; live payments log instantly as before.
- Old balance corrections are adjusted so today's balances stay put.
- GPay/PhonePe notifications wait for a later version.
