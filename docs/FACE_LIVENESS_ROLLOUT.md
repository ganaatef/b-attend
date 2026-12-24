# Face verification: pilot off, later rollout checklist

**Initial TeamLano rollout: OFF.** The backend provider adapter, enrollment/consent/session endpoints and company rules already exist; this is not a working Android face flow. Do not configure AWS, collect biometric data, or require a face check for the initial rollout.

| Layer | Initial rollout |
| --- | --- |
| Biometric integration | ATTENDANCE_BIOMETRIC_PROVIDER=none (also the code default when absent) |
| Attendance verification adapter | Do not select a face/liveness provider in ATTENDANCE_VERIFICATION_PROVIDER |
| Company rules | Leave trustRequireFace and trustRequireLiveness false |
| Employee app | Existing GPS attendance and normal geofence handling; no biometric enrollment or camera prompts |

Before enabling later, all on a separate test environment and with explicitly consented test users:

1. Ship a real Android capture flow for both enrollment and attendance using the provider-supported SDK. Verify on a physical phone; a backend session ID or a selfie is not proof. The app gets only short-lived, narrowly scoped capture access, never backend credentials.
2. Review the notice, consent, revocation/deletion, regional data handling and the approved non-biometric attendance fallback. Make sure raw captures aren't stored by the app or logged. Confirm provider-side data handling separately.
3. Use a separate AWS test collection in a supported region, least-privilege backend credentials in a secret store, and a billing alert. Pin BIOMETRIC_CONSENT_VERSION. Server settings are loaded by `src/lib/attendance/providers/aws-rekognition-biometric.ts`; leave them blank for the initial rollout.
4. Test both conditions independently: the capture is live, and it matches the employee. Test declines, cancellation, timeouts, wrong user, duplicate submissions, and the existing GPS path for a company with facial checks off. Check that an enforced biometric failure never becomes a successful face check.
5. Only after the test and approval, opt in one company. Track attempts and billing. To roll back, clear both company face requirements **before** removing the configured provider; otherwise an already-enforcing company can block normal punches. Confirm ordinary attendance after rollback.

Do not use production data, run migrations, or enable/bill AWS as part of this prep. See [architecture](BIOMETRIC_IDENTITY_ARCHITECTURE.md) and [mobile contract](MOBILE_ATTENDANCE_VERIFICATION_CONTRACT.md).
