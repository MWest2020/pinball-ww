# Android: build, sign and install the test APK

The Android app is the web game in `web/`, wrapped with Capacitor 8 (as Bazibo, Cortibo and Attago). `web/` ships
as it is: no build step. The gate for the full version is active only in this app
([store prep](../reference/store-prep.md)); the private web preview stays fully playable.

| | |
| --- | --- |
| Package | `work.westerweel.pinball` (working id, see store-prep.md) |
| Name on the phone | `Pinball (working title)` |
| minSdk / target | 24 (Android 7.0) / 36 |
| Plugins | `@capacitor/app` (back button, pause on leaving), `cordova-plugin-purchase` (Google Play Billing) |
| Permissions | `INTERNET` (Capacitor's default; the app's CSP still allows only its own files) and `BILLING` (the plugin) |

Nothing in the app sends anything: the code is checked offline, Google Play Billing runs in native code, and
`connect-src 'self'` in `web/index.html` keeps the WebView from reaching any other address.

## Tools (on the agent host)

The same as Bazibo's local APK builds: Node 22, JDK 21 and the Android SDK (platform 36, build-tools 36) under
`~/.local/opt/`, loaded by one script. Nothing is installed system-wide.

```sh
. ~/.local/opt/android-env.sh
node --version     # v22.x
java -version      # 21.x
```

The agent host has 4 CPUs and 16 GB shared with other agents: always run Gradle with `--no-daemon`, two workers and
a 2 GB heap, as below.

## Build

```sh
cd ~/pinball-ww        # or the worktree you work in
. ~/.local/opt/android-env.sh
npm ci
npx cap telemetry off   # once per host: no Capacitor CLI telemetry
npx cap sync android   # copies web/ and the plugins into android/ (those copies are gitignored)
echo "sdk.dir=$ANDROID_HOME" > android/local.properties
cd android
./gradlew --no-daemon --max-workers=2 -Dorg.gradle.jvmargs=-Xmx2g assembleRelease \
  -PpinballVersionCode=1 -PpinballVersionName=0.1.0
```

The signed APK: `android/app/build/outputs/apk/release/app-release.apk`. Run `npx cap sync android` again after every
change in `web/`. For a Play upload later, `bundleRelease` makes the `.aab` with the same key
(`app/build/outputs/bundle/release/app-release.aab`). Raise `-PpinballVersionCode` by one for every new build: Android refuses to
install a lower versionCode over a higher one, and Play refuses a code it has seen.

## Signing

The release build is signed with the upload/test key made for this app on 28 Dec 2026. It never goes in the repo
(`*.jks`, `*.keystore` and `keystore.properties` are gitignored).

| File (agent host, mode 600, folder 700) | Holds |
| --- | --- |
| `~/.config/pinball-ww/keys/pinball-upload.jks` | the key (PKCS12, RSA 4096, alias `upload`, valid until 2056) |
| `~/.config/pinball-ww/keys/keystore.properties` | `storeFile`, `storePassword`, `keyAlias`, `keyPassword` (read by `android/app/build.gradle`) |
| `~/.config/pinball-ww/keys/password.txt` | the same password on its own (for `keytool -storepass:file`) |

`build.gradle` reads `$PINBALL_KEYSTORE_PROPERTIES`, else that path. With neither, `assembleRelease` gives an unsigned
APK (a misspelled `PINBALL_KEYSTORE_PROPERTIES` fails the build instead). The certificate's SHA-256:

```
4C:6C:38:29:A4:28:22:6E:AF:A9:15:93:A9:02:EE:10:4F:74:85:CF:A8:97:1C:96:77:FF:E5:BA:F5:AB:73:1A
```

Check an APK:

```sh
$ANDROID_HOME/build-tools/36.0.0/apksigner verify --print-certs android/app/build/outputs/apk/release/app-release.apk
```

If the key is lost, every phone must uninstall the test app once before a build with a new key installs. When the
app goes to Google Play, this key becomes the **upload key** (Play App Signing keeps the app signing key): back it up
first (Bazibo's keys are in OpenBao under `kv/bubbels/...`; a `kv/pinball-ww/upload` next to them is the obvious
place).

## Install on a phone

1. Copy `app-release.apk` to the phone (USB, or a private share such as a mail to yourself). It is a test build
   and must not be posted anywhere public.
2. On the phone, open the file. Android asks to allow installing from that app (Files, Gmail, Chrome): allow it
   once.
3. Tap **Install**. Play Protect may warn about an unknown developer: **More details** > **Install anyway**.
4. With USB debugging on, from the agent host or a laptop instead:

   ```sh
   adb install -r android/app/build/outputs/apk/release/app-release.apk
   ```

What to expect in the test APK:

- Lantern Festival, Tide Garden and Star Atlas play at once; Alice, Moby-Dick and 80 Days show **Full version**.
- **For parents: buy the full version** says the store cannot be reached: Google Play sells nothing to an app it
  does not know yet. Buying is tested only after the app and the product `full_unlock` exist in Play Console and the
  app is installed from the internal test track ([store prep](../reference/store-prep.md)).
- **I have a code** works now, offline: a real `BZB1.` code (from Bazibo's website, `bazibo-mint`, or Mark's own)
  opens the three classics, and they stay open after closing the app.
- The back button closes a card, pauses a game, or leaves the app from the menu.

## Rollback

The test APK lives only on the phones it was installed on: uninstall it, or install the previous APK (same key,
same or higher versionCode). Nothing is on a server.
