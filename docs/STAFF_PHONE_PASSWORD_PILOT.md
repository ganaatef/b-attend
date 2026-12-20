# Staff pilot: mobile number and password
Use a separate preview and database. Apply the parent PR's
`20261222120000_mobile_phone_login` migration there before testing.
Set `MOBILE_PHONE_PASSWORD_PILOT=true` on preview only and leave
`MOBILE_PHONE_LOGIN_ENABLED=false`. No SMS account or secret is needed.
Use a staff build pointing to the preview API.

1. Company owner: add an active employee, then choose them in **Access →
   Employee sign-in by phone**. Set their login number and a unique temporary
   password (12 characters or more, an ASCII digit, at most 72 UTF-8 bytes).
   Hand it to the employee privately. Withdraw any pending email invite first.
2. Staff: sign in with mobile number and password. Choose a different password
   before a session is issued. The temporary password expires after 48 hours.
   The old email/password entry remains available to employees with email accounts.
3. A company owner can reset a phone-only employee's password in the same card.
   This invalidates the old phone sessions and requires a new password again.
4. The pilot does not verify SIM or phone ownership. The company owner confirms
   the employee and their number before handing over credentials. This feature
   is not for public self-registration. Before switching to SMS, test delivery
   and recovery separately and plan migration for pilot accounts with no email.
