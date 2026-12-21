# Android staff notifications: isolated FCM pilot

**Off by default.** Nothing in the existing employee bell, sign-in or punches
should depend on FCM. The bell reads the authenticated
`GET /api/mobile/me/updates` feed; a push is only a prompt to read that feed.
This package does not send manager notifications: the staff Android app and the
manager's web experience are distinct destinations. The overtime approval PR
owns recipients and business rules.

## Before enabling any push

1. Create or select an owner-controlled Firebase **test** project and register
   Android package `app.battend.staff`. Use the test project's
   `mobile/android/app/google-services.json` in the QA build only; never commit it. See
   [Flutter setup](https://firebase.google.com/docs/flutter/setup) and
   [FCM client setup](https://firebase.google.com/docs/cloud-messaging/flutter/get-started).
2. In the isolated server environment, apply the device registration migration
   and configure access to the same test project with a narrowly scoped service
   identity. Prefer managed/short-lived credentials; never place Firebase admin
   credentials in the APK, repo, logs or chat. In QA only, set `MOBILE_PUSH_ENABLED=true` and
   `MOBILE_PUSH_FIREBASE_PROJECT_ID` for that test project, and build Flutter with
   `--dart-define=FCM_PUSH_ENABLED=true`. Do not set either flag on production.
3. Build a new Android APK. Run
   `python3 scripts/verify-staff-apk-plugins.py --firebase-push PATH_TO_APK`
   to catch missing native plugins, then install it for the QA account. Normal attendance
   and polling should work even when push is off or the permission is declined.
   Test permission allowed/denied on Android 13+, foreground/background, tapping
   a notification into authenticated updates, logout on a shared phone,
   a fresh login and a refreshed token.
4. Approve or reject a real **QA** leave request. That committed decision is
   the first producer. A console test push can prove transport only, not
   authorization or delivery from a business event.
   Verify with two test accounts that one cannot receive the other's
   notifications, including after signin on the same phone.
5. Once the notification works on a physical phone, only then review production
   prerequisites: server secret handling, private lock-screen copy, localization,
   notification preferences and the separate manager channel. Restrict first
   rollout to the test cohort. Keep the existing bell as a fallback.

Do not put employee names, salary figures, attendance times, notes or reasons
in lock-screen payloads. Treat a delayed push as an uninformative reminder; the
authenticated app is the only source for current status. If something fails,
turn off sending first; the existing bell must remain usable.
