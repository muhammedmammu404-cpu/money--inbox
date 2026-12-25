# Money Inbox

A free Android app that reads bank messages and shows salary, spending, EMIs and bills in one place. It reads Indian and Gulf bank SMS, in English and Arabic. Everything stays on the phone: the app has no internet permission.

There are two versions, built from the same code:

- **Money Inbox** reads the SMS inbox. Google Play Protect can block it when it is installed from a link or a chat, so testers should get it through Google Play.
- **Money Inbox Lite** has no SMS permission. People paste a bank message into it, or share one from their messages app.

## Install

Open this page on an Android phone (Android 7 or newer) and download one:

- [MoneyInbox.apk](https://github.com/muhammedmammu404-cpu/money--inbox/raw/main/MoneyInbox.apk)
- [MoneyInboxLite.apk](https://github.com/muhammedmammu404-cpu/money--inbox/raw/main/MoneyInboxLite.apk)

## Where things are

- `core/`: reads messages and works out what is due (`Parser.java`, `Ledger.java`), with tests
- `app/src/main/assets/`: the screens, as web pages
- `app/src/main/java/`: the Android part
- `preview/`: makes the web preview, with made-up data

## Build

    gradle :core:test :app:testInboxDebugUnitTest :app:assembleRelease

Release files are signed when `SIGNING_STORE` and `SIGNING_PASSWORD` are set. The signing key is not in this repository. Updates must be signed with the same key, so don't lose it.

The app's name is in `app/src/main/res/values/strings.xml` and `app/src/lite/res/values/strings.xml`.
