# TeamLano (Android)

The employee app for TeamLano: clock in / clock out with GPS and Google Play
Integrity, see today's shift and upcoming shifts, recent punches, leave
balances, leave requests, missions (مأمورية, approved work away from the
branch) and salary advances. Arabic first (right-to-left) with an English
toggle.

| | |
| --- | --- |
| App name | TeamLano |
| Application id / package | `app.battend.staff` (one constant in `android/app/build.gradle.kts`, mirrored in `lib/src/config.dart`) |
| Flutter | 3.50.x stable (Dart 3.14) |
| Server API | `/api/mobile/**` of the TeamLano web app |

## Build-time settings (`--dart-define`)

| Name | Default | Meaning |
| --- | --- | --- |
| `API_BASE_URL` | `https://b-attend.vercel.app` | TeamLano server, no trailing slash. Change it when the custom domain is live. |
| `PLAY_INTEGRITY_CLOUD_PROJECT_NUMBER` | `0` (off) | Google Cloud **project number** (digits, not the project id) linked to the app in Play Console. With `0` the app sends punches without device proof, which only works while the company does not require device integrity. |

## Develop and verify

```sh
cd mobile
flutter pub get        # also generates lib/l10n/app_localizations*.dart from the ARB files
flutter analyze
flutter test
```

Strings live in `lib/l10n/app_ar.arb` and `lib/l10n/app_en.arb`.

## Build the APK and the Play bundle

These need the Android SDK, which is not installed in the environment this app
was written in.

1. Install Android Studio (or the command-line tools), then accept the SDK
   licences yourself: `flutter doctor --android-licenses`. Check with
   `flutter doctor`.
2. Create an **upload key** once and keep it safe (losing it means asking
   Google to reset it):

   ```sh
   keytool -genkey -v -keystore ~/battend-upload.jks -keyalg RSA \
     -keysize 2048 -validity 10000 -alias upload
   ```

3. Create `mobile/android/key.properties` (git-ignored, never commit it):

   ```properties
   storePassword=...
   keyPassword=...
   keyAlias=upload
   storeFile=/absolute/path/to/battend-upload.jks
   ```

   Without this file release builds fall back to the debug key, which is fine
   for a local test APK but is rejected by Play.
4. Build:

   ```sh
   # Test APK you can install directly
   flutter build apk --release \
     --dart-define=API_BASE_URL=https://b-attend.vercel.app \
     --dart-define=PLAY_INTEGRITY_CLOUD_PROJECT_NUMBER=123456789012

   # Bundle for Google Play
   flutter build appbundle --release \
     --dart-define=API_BASE_URL=https://b-attend.vercel.app \
     --dart-define=PLAY_INTEGRITY_CLOUD_PROJECT_NUMBER=123456789012
   ```

   Outputs: `build/app/outputs/flutter-apk/app-release.apk` and
   `build/app/outputs/bundle/release/app-release.aab`. Bump `version:` in
   `pubspec.yaml` (`1.0.1+2` = name `1.0.1`, versionCode `2`) for every upload.

Note: a directly installed APK is not "Play recognized" and not "licensed", so
Play Integrity will mark it untrusted and its punches go to manager review
when the server provider is on. Test Play Integrity with a build installed from
a Play **internal testing** track.

## How attendance verification works

1. The app takes a burst of high-accuracy GPS fixes and keeps the best one.
   Android 12+ "approximate location" is refused with a message asking for
   precise location.
2. **Mock location.** If Android flags any fix in the burst as mocked
   (`Position.isMocked`, i.e. `Location.isMock()` from a fake-GPS app or
   developer mock location), the app stops, shows "Fake location detected" /
   "تم اكتشاف موقع مزيّف", and sends nothing.
3. Otherwise it asks the server for a one-time challenge
   (`POST /api/mobile/clock/challenge`).
4. **Play Integrity.** When the server's provider is `google_play_integrity`,
   the app computes
   `requestHash = base64url_no_padding(SHA256(UTF8(challenge.value)))` and
   asks Google for a **standard request** token through
   `android/app/src/main/kotlin/app/battend/staff/PlayIntegrityChannel.kt`
   (`StandardIntegrityManager`, `com.google.android.play:integrity`). The
   token is opaque to the app.
5. It sends `POST /api/mobile/clock` with a fresh idempotency UUID, the GPS
   fix, `locationSignals: { isMocked: false }` and the verification block
   (`challengeId`, `challenge`, `deviceIntegrityToken`). Network failures are
   retried with the same key, so a punch is never recorded twice.
6. The server decodes the token with Google, checks the package, the request
   hash, freshness, app recognition, licensing and device integrity, then the
   Attendance Trust Engine combines geofence, GPS accuracy, device trust and
   the mock-location signal into **Accepted**, **Needs manager review** or
   **Rejected**. The app shows that verdict and the reasons.

**Missions.** On a day with an approved mission (`GET /api/mobile/missions`
answers `approvedMissionToday`) the home screen shows a "mission today"
badge and the server accepts a punch outside the geofence. A punch outside
the work area with no mission comes back with `code: "OUTSIDE_WORK_AREA"` and
`suggestedAction: "REQUEST_MISSION"`; the verdict sheet then offers "Request a
mission", which opens the request form for today
(`POST /api/mobile/missions`). The sheet also says when the day is a public
holiday or the employee's day off (`dayType`, `restDayWork`). The Missions
tab lists requests and cancels pending ones, or approved ones that have not
started (`DELETE /api/mobile/missions/{id}`).

Server side, `isMocked: true` is always treated as high risk, and
`isMocked: false` is only believed when Play Integrity verified the same
request (see `docs/MOBILE_ATTENDANCE_VERIFICATION_CONTRACT.md`, section 3.1).

## Google Play Console and Google Cloud setup (owner)

1. **Play Console**: create the app with package `app.battend.staff`, opt into
   Play App Signing, and upload a first bundle to **Internal testing**.
2. **Play Console → Test and release → App integrity → Play Integrity API**:
   link a Google Cloud project (create one if needed). Note its **project
   number** (Google Cloud console → project dashboard) and pass it as
   `PLAY_INTEGRITY_CLOUD_PROJECT_NUMBER`.
3. **Google Cloud** (same project): make sure the *Play Integrity API* is
   enabled, create a **service account** and a JSON key for it. The server uses
   it only to call `decodeIntegrityToken`.
4. **Server environment** (Vercel project settings), read by
   `src/lib/attendance/providers/google-play-integrity.ts` and
   `src/lib/attendance/verification-provider.ts`:

   | Variable | Value |
   | --- | --- |
   | `ATTENDANCE_VERIFICATION_PROVIDER` | `google_play_integrity` (keep `none` until a Play-installed build is tested) |
   | `GOOGLE_PLAY_INTEGRITY_PACKAGE_NAME` | `app.battend.staff` |
   | `GOOGLE_PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON` | the whole service-account JSON key |
   | `GOOGLE_PLAY_INTEGRITY_CERT_SHA256` | optional, comma-separated. The **app signing key** SHA-256 from Play Console → App integrity, as base64url (see below) |
   | `GOOGLE_PLAY_INTEGRITY_REQUIRE_LICENSED` | default `true` |
   | `GOOGLE_PLAY_INTEGRITY_REQUIRE_STRONG` | default `false` (strong integrity excludes many older phones) |
   | `GOOGLE_PLAY_INTEGRITY_MAX_TOKEN_AGE_MS` | default `600000` |

   Play Console shows the certificate as colon-separated hex; Google's verdict
   carries it base64url-encoded. Convert with:

   ```sh
   echo "AB:CD:...:EF" | tr -d ':' | xxd -r -p | base64 | tr '+/' '-_'
   ```

   It is not confirmed here whether Google's value keeps the trailing `=`;
   listing both forms (with and without `=`) is safe because any listed value
   matches.
5. Turn on **Require device integrity** in the company's attendance trust
   settings only after a Play-installed test build punches successfully.

## Google Play policy: location data

- The app uses **precise location in the foreground only**, at the moment of a
  punch. No background location is requested (the manifest removes
  `ACCESS_BACKGROUND_LOCATION` and geolocator's foreground location service).
- Google Play requires a **privacy policy URL** in the store listing for apps
  that access location, and the **Data safety** form must declare: precise
  location collected, purpose "App functionality" (attendance), shared with the
  employer that administers the account, encrypted in transit. Personal info
  (name, email) and device/app identifiers sent for Play Integrity should be
  declared too.
- The privacy policy should say what location data is collected, when (only on
  clock in/out), why, who can see it (the employer's HR/managers), how long it
  is kept, and how employees can request deletion. Arabic and English
  versions are recommended for Egyptian employees.

## iPhone

There is no App Store build. `tool/build_web.sh` builds the same app into the
site's `public/app`; employees open `/app` in Safari and add it to the Home
Screen. Run it and commit `public/app` with every app release. It follows the
website's one-phone rules.

- `web/sw.js` keeps the whole build on the phone, so it opens without internet.
- Notifications use Web Push (`src/lib/notifications/web-push.ts`), which needs
  no Firebase or Apple account; the key comes from `SESSION_SECRET`. iOS 16.4+.
- Reminders: the phone sends only the times; Vercel Queues wakes the server at
  each one (`phone-reminders.ts`) and the phone shows its own text.
