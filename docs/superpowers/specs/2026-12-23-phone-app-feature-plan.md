# Life OS Phone App: Full Feature Plan

**Date:** 2026-12-23
**Status:** Draft, awaiting approval
**Release 1 detail:** `2026-12-23-phone-capture-app-design.md`
**Wireframes and visual design:** https://claude.ai/artifact/SCXL84nM8AotgGFXp5UWEg

## The idea

The website is where Het thinks. The phone is where life happens. So the app does what only a phone
can do (read payments, sense movement, listen, scan, remind) and shows the website for the rest.

The usage data points the same way. Habits and tasks were last logged in June, workouts and meals in
August, while money carried on. Anything that depends on daily typing gets dropped. The rule for every
feature: **the app fills it in, Het only corrects it.**

## Shape

Four places and one action:

| Place | Question it answers |
|---|---|
| **Today** | What matters now? |
| **Money** | Where did it go, and am I fine? |
| **+ Capture** | Say, type, snap or scan anything |
| **Body** | Did I train, eat, sleep and recover? |
| **Rooms** | Everything else: focus, library, plans, journal, week story, settings |

Native screens cover daily use. Deep pages (charts, planner, goals, the walk-through library) open the
existing website inside the app, already signed in. Nothing is built twice.

## Features

### 1. Money
| Feature | Release |
|---|---|
| Automatic Kalupur and SBI payment logging, offline retry, missed-message scan | 1 |
| Catch-up from 30 September, balances protected | 1 |
| Payment notification with category buttons, no need to open the app | 1 |
| Name an account ending once, remembered after | 1 |
| Review inbox for anything unclear | 1 |
| Quick cash entry | 2 |
| Udhaar: who owes whom, reminder to yourself, link a repayment (always asks) | 2 |
| Repeating payments found automatically, warning the day before | 2 |
| Month pace: "Rs X a day until the 31st" | 2 |
| Low-balance warning per wallet | 2 |
| Bill photo read into items | 3 |
| Split a payment with friends, creating udhaar after confirmation | 3 |
| GPay/PhonePe notifications for real payee names | 3, only if account names prove insufficient |

### 2. Capture anywhere
| Feature | Release |
|---|---|
| Type or speak, several things in one sentence, with undo | 2 |
| Home-screen widget and quick-settings tile | 2 |
| Share into Life OS from any app: link, text, screenshot | 2 |
| Camera: meal, bill, book barcode | 3 |
| Works offline, sorts itself out on reconnect | 2 |

Speech uses the phone's own recogniser. English first; Gujarati and Hinglish are tested before promised.

### 3. Today
| Feature | Release |
|---|---|
| One timeline from lectures, training, meals and dated tasks | 2 |
| Next up, with a leave-by time that includes the commute | 2 |
| Morning brief: one screen, no feed | 2 |
| Evening close, under a minute: confirm what the app noticed, add one line to the journal | 2 |
| Quiet hours and a daily notification limit | 2 |

### 4. Body
| Feature | Release |
|---|---|
| Steps, sleep, heart rate and exercise from Health Connect | 3 |
| Gym logger with rest timer on the lock screen | 3 |
| Meal plan one-tap, meal photo, protein left today | 3 |
| Coach proposal for tomorrow, applied only when accepted | 3 |

Earlier designs ruled out Samsung watch data because there is no web route. A native app changes that:
Samsung Health can share with Health Connect on the phone. Which readings arrive must be tested on
Het's watch and phone before design depends on them.

### 5. Focus
| Feature | Release |
|---|---|
| Timer that survives a locked screen, turns on Do Not Disturb, restores it after | 3 |
| Honest focus: minutes the phone was picked up during a session (optional permission) | 3 |

### 6. Library
| Feature | Release |
|---|---|
| Continue reading, reading timer, page update | 3 |
| Scan a barcode to shelve a book (lookup must match title, never a guessed cover) | 4 |
| Photograph a line, keep it as a quote | 4 |

### 7. The magic
| Feature | Release |
|---|---|
| Day dial: the whole day as a ring you can turn to see any hour | 2 |
| Habits that tick themselves from evidence (trained, read, slept on time) | 4 |
| Sunday story: the week in a few swipeable scenes, every number real | 4 |
| Ask Life OS: "how much on food since Diwali?", answer shows the entries used | 4 |
| Day dial fills with colour as the day is lived; a missed day dims, never resets or scolds | 4 |

### 8. Trust
| Feature | Release |
|---|---|
| Pairing by one-time code, disconnect from the website | 1 |
| Fingerprint lock, amounts hidden on the lock screen and in recent apps | 1 |
| Capture health screen and Telegram silence alarm | 1 |
| "What left this phone" list | 1 |
| Update notice inside the app | 2 |

## Permissions

Each is asked for only when its feature is first used, with one sentence saying why. Every feature
except payment logging works without SMS access.

| Permission | For | When |
|---|---|---|
| Read and receive SMS | Payments | Release 1 setup |
| Notifications, ignore battery limits | Alerts, reliable capture | Release 1 setup |
| Microphone, camera | Speak, scan | First use |
| Do Not Disturb, usage access | Focus | First session, optional |
| Health Connect | Body | Opening Body, chosen per reading |

## Left out on purpose

iPhone, Play Store, bank logins, moving money, constant location, call logs, reading chats, social
features, and AI that acts without asking. Group and AI Report stay untouched.

## Releases

Each is useful alone and is used for a week before the next is started.

1. **Money never missed.** Install test, pairing, capture, catch-up, alarm, lock. Website inside the app.
2. **The daily companion.** Today, capture everywhere, reminders, udhaar, repeating payments.
3. **Body and focus.** Health Connect, gym, meals, timer, camera.
4. **The magic.** Barcode shelf, self-ticking habits, Sunday story, Ask.

## What could sink it

| Risk | Answer |
|---|---|
| Phone blocks an SMS app | Tested first, before anything else is built |
| Phone maker kills background apps | Inbox rescans plus the silence alarm |
| Watch readings do not reach Health Connect | Tested at the start of release 3 |
| Too many notifications, so they get ignored | Daily limit; payments grouped when busy |
| App grows and stalls | Four releases, one week of use between each |

## Decisions for Het

- Four places plus Capture, with Body earning a place and Focus living in Rooms.
- Website pages inside the app rather than rebuilding all 19.
- Release order above.

## Visual direction (decided by Het, 23 December 2026)

The app follows the overall Life OS theme, made more modern. The haveli look belongs to the library only.

- Ground: obsidian `#0b1110` in dark, warm parchment `#efe6d3` in light. Both themes ship.
- Type: Manrope for the interface and numbers, Fraunces for greetings and story headlines. Same as the website.
- Colour has a job: mint is money, coral is body and food, iris is focus, sky is classes and travel, honey is reading and the week. In dark, mint is also the main brand colour; in light it is clay `#a94e30`.
- Main idea: the day dial on Today. Its centre has the coloured sheen of rainbow obsidian, and it turns as you turn the day.
- Motion answers a touch: screens open from the tab you pressed, payment cards swipe away, bars and rings fill. Nothing important depends on an animation, and the phone's reduced-motion setting turns it off.
