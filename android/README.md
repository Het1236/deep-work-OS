# Life OS for Android

A small app around `/m` on the website: same sign-in, same data. It adds what a website cannot do: read bank SMS,
payment notifications with buttons, home widget, quick tile, sharing into Life OS, quiet mode, "leave by" alerts, fingerprint lock.

**Builds cleanly, not tried on a phone yet** (24 Dec 2026). `BankFilter.java` also has its own test: `sh scripts/test-phone-java.sh`.

## Before the first build
On Het's PC the tools are in `~/.lifeos-android` (`sdk`, `gradle-9.6.0`). Set `ANDROID_HOME` to the `sdk` folder.
- JDK 17 or newer, Gradle 9.6.0 or newer, Android SDK platform 36 and build tools 36.0.0 (Google's licence must be accepted).
- `supabase_scripts/2026-12-23-phone-app.sql` applied, and the website with `/m` and `/api/phone/*` deployed.

## Signing key
Make it once, outside this folder, and keep a copy somewhere safe. Updates must be signed with the same key.

    keytool -genkeypair -keystore ~/.lifeos-android/lifeos.jks -alias lifeos -keyalg RSA -keysize 4096 -validity 10000

Then write `~/.lifeos-android/signing.properties` with `storeFile`, `storePassword`, `keyAlias`, `keyPassword`.

## Build and install
    gradle --project-cache-dir ~/.lifeos-android/cache assembleRelease
    adb install -r ~/.lifeos-android/build/app/outputs/apk/release/app-release.apk

Installing by cable avoids Android's block on SMS access. If the APK is opened on the phone instead: App info, three dots, "Allow restricted settings".

## First run on the phone
1. Sign in. The phone connects itself; there is no code to type.
2. Rooms, Phone: turn on SMS, notifications and background work. On Xiaomi, Oppo, Vivo and Realme also allow Autostart.
3. "Catch up" lists missed payments. Nothing is added without a tick.
4. Test: turn mobile data and Wi-Fi off, receive a payment SMS, restart the phone, turn data back on, and check the payment was recorded exactly once.

## Good to know
- Only KCCBL and SBI payment messages leave the phone. Codes (OTP) and everything else are read and dropped on the phone.
- Another bank: change the rule in both `BankFilter.java` and `src/lib/phone/sms.ts`; both tests must pass.
- "Leave by" alerts are set when the app is opened and are lost if the phone restarts before then. They may be a few minutes late.
- File downloads from the website (PDF and CSV export) do not work inside the app; use the browser.
