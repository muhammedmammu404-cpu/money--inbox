# Money Inbox

A free, simple Android app for managing money. It reads bank messages and shows three things: the balance in every bank and the cash in hand, what was spent each month, and the EMIs with how many are left. Home shows each bank as a 3D metal card, next to a leather wallet for the cash. People choose their own currency from a world list. It has been tested on made-up messages in English and Arabic, with bank names for India and the Gulf built in. Everything stays on the phone: the app has no internet permission. See the [privacy policy](PRIVACY.md).

## Install

The app asks for SMS access only after it is opened, and it works without it. Even so, Google Play Protect can block an app that is able to ask for SMS access when it is installed from a browser, a chat or a file manager. There are two ways around that which Google supports:

- **Google Play**, as a test release. This is the way for testers.
- **A computer**, for your own phone. Turn on USB debugging, connect the phone, and run `adb install -r MoneyInbox.apk` with Google's [platform tools](https://developer.android.com/tools/releases/platform-tools).

Downloads, for Android 7 or newer:

- [MoneyInbox.apk](https://github.com/muhammedmammu404-cpu/money--inbox/raw/main/MoneyInbox.apk)
- [MoneyInboxLite.apk](https://github.com/muhammedmammu404-cpu/money--inbox/raw/main/MoneyInboxLite.apk), a version that can't read SMS. People paste or share messages into it.

## Where things are

- `core/`: reads messages and works out what is due (`Parser.java`, `Ledger.java`), with tests
- `app/src/main/assets/`: the screens, as web pages
- `app/src/main/java/`: the Android part
- `wallet/`: the 3D cards, wallet, notes and coins, made with three.js. Run `npm install` and `npm run build` there to rebuild `assets/wallet3d.js`. The notes are our own designs, because central banks restrict copies of real ones
- `preview/`: makes the web preview, with made-up data

## Build

    gradle :core:test :app:testInboxDebugUnitTest :app:assembleRelease :app:bundleInboxRelease

Release files are signed when `SIGNING_STORE` and `SIGNING_PASSWORD` are set. The signing key is not in this repository. Updates must be signed with the same key, so don't lose it.

The app's name is in `app/src/main/res/values/strings.xml` and `app/src/lite/res/values/strings.xml`.
