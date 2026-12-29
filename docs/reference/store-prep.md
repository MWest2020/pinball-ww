# Store prep: the app wrapper and the full version

Status 28 Dec 2026 (branch `store-prep`): a signed **internal-test APK** exists. Nothing has gone to Google Play or
the App Store: no upload, no store API call, no public repo, page or listing. Everything below that needs a store
account, a public page or a name waits on Mark (the numbered list at the end).

Modelled on Bazibo (MWest2020/bazibo: `docs/reference/full-version.md`, `one-code-all-apps.md`,
`store-compliance.md`, `docs/how-to/partner-apk.md`) and its younger siblings Cortibo and Attago, which already take
the same code.

## The free part and the full version

One config constant, `FREE_TABLES` in `web/js/unlock.js`:

| Free | Full version (one purchase, or a code) |
| --- | --- |
| Lantern Festival, Tide Garden, Star Atlas (the three original tables) and Around the World in 80 Days (one classic) | Alice in Wonderland, Moby-Dick |

Round 11 (Mark, 29 Dec 2026: "Maybe make at least one literary machine free"): **Around the World in 80 Days** joined
the free part. Why this one: both reviewers rated it the best table overall in round 8 (Opus and agy, fun/feel/look
7/7/7), and it makes the strongest first impression: it opens in London on the wager, with the travel-poster
backgrounds and the brass calendar dial. Alternative: Alice (the best-known title for children). Mark can swap it
(`waiting-on-mark` issue); it is the same one-line change.

The menu ends with a quiet, non-clickable card **"More tables coming"** (nl **"Binnenkort meer tafels"**, "New tables
are being built. They will appear here."): no dates, no titles, no promise of a price (`menu.moreSoon.*` in
`web/js/i18n.js`, tested in `tests/unit/r11a.test.js`).

Both modes (Calm and Classic) are open on every table that is open. Changing the split is that one list
(`tests/unit/store-gate.test.js` names the current default, so a change also changes that test on purpose).

**Where Bazibo's docs point elsewhere.** Bazibo gives a free part *of every game* (for example Bubbels levels 1-10,
declared per game in its `meta.js`) and offers the full version at the end of that free part, rather than whole games
free and whole games paid. Attago gives 7 free days. The pinball analogue of Bazibo's way would be "every table free
up to rank 2 of its story" (or Calm mode free everywhere, Classic paid). The default here keeps three whole tables
free because a table cut off mid-story feels worse than a table you cannot open yet; since round 11 one classic is
free as well, so a new player sees what the illustrated classics are like before paying. Mark decides (list item 2).

## Where the gate is active

`gateActive()` in `web/js/unlock.js`:

| Where | Gate |
| --- | --- |
| The Android app | on |
| The iOS app | off until `IOS_STORE_PURCHASE` (`web/js/billing-native.js`) is `true`: an app with locks and no way to buy would be refused in review |
| The web preview (pinball-ww.pages.dev) | off: every table plays, no unlock UI at all, nothing stored |
| The web preview with `?gate` in the address | on, for testing the cards in a browser (no store there, only the code) |

The native app does not register the service worker (`main.js`): it carries its files in the package, and a
cache-first worker would keep serving the old version after an app update.

## The unlock flow

1. A locked table shows **Full version** on its card and **Unlock** instead of Play. Tapping it opens the
   full-version card ("Some tables are part of the full version. One payment opens every table, for good. No ads, no
   subscription."). Settings has a **Full version** row with the same card (or "Open" once it is).
2. Every action on the card sits behind the **parental gate** (`web/js/parental-gate.js`, Bazibo's): a sum written
   out in words ("What is seven times eight?"), the answer typed in digits; a wrong answer gives a new question,
   three wrong answers close the gate. Google's Families policy and Apple's Kids category both ask for one.
3. **For parents: buy the full version** (Android): Google Play Billing through `cordova-plugin-purchase` (MIT), the
   non-consumable product **`full_unlock`** (the id Cortibo and Attago use). The price on the button is Google
   Play's own text, never one of ours. No receipt server: Play's own record on the device is the truth; the last
   clear answer is kept so a buyer also plays offline; a refund ("not owned") closes it again. The purchase is
   acknowledged (`finish()`), else Google refunds it after three days.
4. **Restore purchase**: Play's `restorePurchases`.
5. **I have a code**: the parent pastes a `BZB1.` code (or the mail's `#unlock=` link). It is Bazibo's code, the
   same format and the same issuer public key (`UNLOCK_PUBLIC_KEY`) as Bazibo, Cortibo and Attago: **one code opens
   all of Mark's apps** (Mark, 16 Dec 2026, `one-code-all-apps.md`), so this reuses it. Checked **offline** with
   Ed25519 in WebCrypto (`web/js/unlock-code.js`, ported from Attago's `unlockCode.ts`), against the revocation
   list `REVOKED` (keep level with Bazibo's `web/js/revoked.js`). A WebView too old for Ed25519 gets "update Android
   System WebView" and keeps a stored code for later.
6. The unlock is kept in `localStorage` under `pinball_ww_unlock_v1` (`{bought}` and/or `{code}`), next to the
   settings and scores; at each start a kept code is checked again offline (a forged or revoked one is dropped).

What the app does **not** do (Bazibo's store-compliance rules 4 and 6): no price of ours, no link, button or text about
buying elsewhere, no mention of the website or the other apps before a code is in. And it sends nothing: the issuer's
device count (`/bazibo/activate`) and "store claim" are not used, so `connect-src 'self'` stays and the Data safety
answer stays "no data collected". Like Attago, devices are not counted until the issuer knows this app (item 11).

## Privacy and network

- No ads, analytics, trackers, accounts or third-party SDKs; nothing sent. The only native additions are Capacitor,
  `@capacitor/app` and `cordova-plugin-purchase` with Google Play's billing library (Bazibo's allowed list).
- `web/index.html` now carries the same CSP as `web/_headers` as a `<meta>` (without `frame-ancestors`, which a meta
  cannot set), so the app, which has no `_headers`, gets it too: `connect-src 'self'`, scripts and styles only from
  the app. `noindex` stays in `index.html`, `_headers` and `robots.txt` (tested).
- Android permissions in the APK: `INTERNET` (Capacitor), `BILLING` and `ACCESS_NETWORK_STATE` (Play Billing).

## What is done

| What | Evidence |
| --- | --- |
| Capacitor 8 wrapper, Android and iOS projects (`android/`, `ios/`), app id `work.westerweel.pinball`, name "Once Upon a Pinball" | `capacitor.config.json`; `npx cap add android/ios` |
| Launcher icon, adaptive icon and splash from `web/icon.svg` (dark splash, no Capacitor logo) | `android/app/src/main/res/` |
| Portrait lock (as `manifest.webmanifest`), Android back button (close card, pause game, leave from the menu), pause when the app goes to the background | `AndroidManifest.xml`, `main.js` |
| Free part, gate, store purchase, restore, offline code, parental gate, nl/en strings | `web/js/unlock.js`, `billing-native.js`, `unlock-code.js`, `parental-gate.js`, `main.js`, `i18n.js` |
| Unit tests: free tables open, classics locked, valid and invalid codes, revoked code, unlock persists after a restart, store purchase and refund, gate only in the app or with `?gate`, parental gate, no network in the unlock code, noindex and CSP | `tests/unit/store-gate.test.js` (15 tests) |
| Browser check (Chromium): the web build without `?gate` plays every table, no unlock UI, 0 requests outside; with `?gate` the cards, gate and code errors work; an Android stand-in (`window.Capacitor`) shows buy and restore, "store cannot be reached" without Play, back button, no service worker, no CSP errors | run by hand on 28 Dec 2026 |
| Signed internal-test APK, versionCode 1, versionName 0.1.0, signed with a new upload/test key | `docs/how-to/android.md`; APK at `~/pinball-ww-builds/0.1.0-1/` on the agent host |

Not done: no device or emulator run (there is none on the agent host); purchases can only be tested from Play's
internal test track once the app and product exist; iOS not built (no Mac).

## iOS

`ios/` is the Capacitor Xcode project (Swift Package Manager, `cordova-plugin-purchase` included). It cannot be built
here: there is no Mac, and Bazibo's way (the `ios` workflow on a macOS GitHub runner) cannot start in this repo while
it is private, because the account's Actions budget is 0 (`docs/how-to/preview.md`). Before an iOS build:

1. Port Bazibo's StoreKit 1 handling: `web/js/apple-receipt.js` and the `kept` cache in its `billing-native.js`
   (StoreKit 1 without a receipt server does not report an old purchase at the next start; Bazibo 1.19.x/1.20.0
   relocked every buyer, bazibo #501). Only then set `IOS_STORE_PURCHASE = true`.
2. Add `PrivacyInfo.xcprivacy` (no data collected, `NSPrivacyAccessedAPICategoryUserDefaults` reason `CA92.1`, as
   Bazibo) and copy Bazibo's `.github/workflows/ios.yml` with this bundle id.
3. Mark's Apple steps, list item 13.

## What Mark must provide or decide

Each with the default the work continues on if there is no answer.

1. **The app's name. Decided:** Mark (mail, 30 Dec 2026): **Once Upon a Pinball** (19 characters, within Play's 30). It is
   the same in English and Dutch (a brand name; the Dutch subtitle stays Dutch). The web build, the manifest, the
   Android and iOS wrappers and this page use it. **Package id: kept** `work.westerweel.pinball` (neutral, already in
   the signed internal-test APKs, so testers' phones update in place; it can never change after the first Play
   upload). The alternative `work.westerweel.onceuponapinball` is possible until that first upload.
2. **The free/paid split.** *Default (round 11):* `FREE_TABLES = ['lantern', 'tide', 'atlas', 'eighty']`, Alice and
   Moby-Dick paid.
   Alternative in Bazibo's style: every table free up to rank 2, or Calm free and Classic paid (one constant, a small
   change).
3. **"Mag openbaar" for a new public app.** A Play listing (also internal testing needs the app created in Play
   Console) and the App Store listing are public, and both stores require a **public privacy policy URL**. *Default:*
   nothing public until his word; proposal: `https://westerweel.work/pinball/privacy/` (English and Dutch, "the app
   collects nothing").
4. **Play Console: create the app** (Mark's existing developer account): `play.google.com/console` > **Create app** >
   App name `Once Upon a Pinball` (item 1), default language `English (United States) – en-US`, **Game**, **Free**,
   tick both declarations > **Create app**.
5. **The in-app product and price.** Play Console > the app > **Monetise with Play** > **Products** > **One-time
   products** > **Create one-time product**: product ID `full_unlock` (exactly; it can never change), name
   `Full version`, description `Every table, one payment.`, purchase option **Buy**, price `€ 1,00` > **Activate**.
   *Default:* € 1,00 (as Bazibo, Cortibo and Attago; Apple € 0,99).
6. **Internal testing.** Testing > **Internal testing** > **Create new release**, upload the `.aab` (`bundleRelease`,
   same upload key; enrol in Play App Signing when asked), and a testers list of e-mail addresses; Settings >
   **License testing** with the same list so test purchases cost nothing. The agent may build the `.aab`, the upload
   is Mark's (no store upload without his word).
7. **Store listing texts.** Drafts to approve or change:
   - Short (80): `Calm, ad-free pinball: six story tables, a calm and a classic mode.` / nl `Rustig flipperen zonder
     reclame: zes verhaaltafels, rustig of klassiek.`
   - Full: "Six pinball tables with real ball feel and a story on each: Lantern Festival, Tide Garden, Star Atlas and
     Around the World in 80 Days are free; Alice in Wonderland and Moby-Dick come with the full version, one payment.
     Calm mode: endless balls, no timers, no tilt. Classic mode: three balls, missions, a local top 5. Choose music,
     effects or only the mechanical sounds of a real machine. No ads, no account, no tracking; it plays offline and
     stores only your settings and scores on the device. More tables are being built."
   - nl Full: "Zes flipperkasten met echt balgevoel en een verhaal op elke tafel: Lantaarnfeest, Getijdentuin,
     Sterrenatlas en De reis om de wereld in 80 dagen zijn gratis; Alice in Wonderland en Moby-Dick horen bij de
     volledige versie, één betaling. Rustig: eindeloos ballen, geen tijdslimiet, geen tilt. Klassiek: drie ballen,
     missies, een eigen top 5. Kies muziek, effecten of alleen het geluid van een echte kast. Geen reclame, geen
     account, niets wordt gevolgd; werkt offline en bewaart alleen je instellingen en scores op het apparaat. Er worden
     nieuwe tafels gebouwd."
8. **Screenshots and graphics.** Play needs at least 2 phone screenshots (portrait, e.g. 1080 x 1920), a 512 x 512
   icon and a 1024 x 500 feature graphic. *Default:* the agent makes them from the web build (Playwright, a free and
   a classic table, the menu) and the icon from `web/icon.svg`, for Mark to approve.
9. **Target audience and Families.** Play asks for the age groups. If they include children under 13, Google's
   Families policy applies (we already meet it: no ads, no data, parental gate before buying) and Apple's Kids
   category is an option. *Default:* "all ages" including under 13, as the app says.
10. **Data safety and content rating.** Data safety: **No data collected, no data shared** (true while item 11 stays
    off). Content rating: the IARC questionnaire (no violence beyond a cartoon whale hunt in Moby-Dick, no user
    interaction, no purchases of physical goods, an in-app purchase: yes). *Default:* the agent fills a draft of both
    for Mark to submit.
11. **Counting devices for codes** (Bazibo's limit of 3 devices in each other app). Needs the issuer to know this app
    (`pinball` in `NETNL_BAZIBO_APP_LIMITS`, MWest2020/internetnl-cli) and then one allowed address in the CSP and a
    Data safety change. *Default:* off, codes checked offline only (as Attago today).
12. **A Pinball buyer's code for the other apps** ("Mijn code", Bazibo's store claim): needs the issuer to accept
    package `work.westerweel.pinball`, product `full_unlock`. *Default:* not now.
13. **Apple** (team `3FWK4VPKK8`, Mark's individual account, as Bazibo): register the bundle id
    `work.westerweel.pinball` with In-App Purchase; App Store Connect > Apps > **+** > New App: iOS, name (item 1),
    primary language English (U.S.), bundle id `work.westerweel.pinball`, SKU `pinball-ios`; In-App Purchases >
    Non-Consumable, reference name `Full version`, product id `full_unlock`, price € 0,99; and a way to build: a Mac,
    or making the repo's Actions minutes available (macOS runner). *Default:* iOS waits; Android first.
14. **Backup of the new upload key.** `~/.config/pinball-ww/keys/` exists only on the agent host. *Default:* the
    agent copies it to OpenBao `kv/pinball-ww/upload` (fields `keystore_b64`, `store_password`) as Bazibo's keys are,
    before any Play upload.
