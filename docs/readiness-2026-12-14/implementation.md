# Readiness implementation

The changes are in the local working tree. The original audit records the condition of the previous checkout and live deployment.

## Administrator MFA and malware scanning follow-up

- Administrators authenticate with a password and a six-digit time-based code. An atomic database update consumes each accepted code. Authenticator secrets are encrypted with a separate deployment key, and re-enrollment invalidates sessions.
- Upload and legacy rescan paths require a clean scan before a file can be served. A missing verdict, an unavailable scanner or a scanner rejection withholds access. Infected new uploads are discarded. Legacy records remain unavailable until cleared by the rescan command.
- The second verification pass completed all 26 desktop and mobile browser checks, 15 unit checks and the scanner gateway socket test. Next.js production build, lint, TypeScript and Android debug packaging passed. Android lint retained four warnings.
- A portable ClamAV instance returned clean and rejection verdicts through the gateway using harmless test content and a synthetic detection signature. The legacy rescan marked a clean synthetic file once and skipped it on a repeat run. The database change applied twice to the prior schema in PGlite. Hosted PostgreSQL restore, live scanner signature updates, and signed hardware releases still require the target environments.

[Security deployment and mobile handoff runbook](../../scanner/README.md) · [Follow-up browser results](mfa-browser-suite.txt)

## Initial implementation

| Phase | Implemented | Remaining before release |
| --- | --- | --- |
| Public catalog | Direct links to inactive providers and companies return 404. Empty catalogs and filtered searches have distinct messages. Current documentation describes the contact and inquiry workflows. | Load operator-approved listings and check that promoted categories and contact destinations work. Decide whether booking, membership and managed installments belong in a future release. |
| Patient accounts | Session revocation after suspension and reactivation, shorter admin and patient sessions, per-account sign-in limits, password changes, sign-out across devices, one-time support recovery, self-service closure and account events. | Approve the recovery procedure and retention rules, enforce administrator MFA and host-wide rate limits, and rehearse deletion after restoring a backup. |
| Document storage | Format signature checks run after chunk assembly. Other patient accounts cannot retrieve files. Added a cleanup job command and guarded against competing staged transfers. | Configure periodic cleanup and malware scanning. Validate all file formats and quota boundaries, and measure the existing PostgreSQL storage approach under realistic load. |
| Responsive and native app | Fixed shared support overlap, login heading and catalog accessibility findings. Fixed the Android system insets and added a confirmation before saving to Downloads. Added iOS cleanup for temporary exports abandoned during an earlier process. | Run signed Android upgrade tests and iOS TestFlight, including pickers, backgrounding, file sharing, TalkBack and VoiceOver on physical devices. |
| Release engineering | Added repeatable web CI using PostgreSQL, authenticated checks in Playwright, readiness checks for the account schema, and a release guide for migration, recovery and pruning. | Run CI on the remote, test staging against hosted PostgreSQL, exercise restore and rollback, and assign monitoring and incident ownership. |

Apply the additive schema update before promoting the matching app. The new session cookie format requires existing users to sign in again. See the [release guide](../../native/README.md) for commands and sequencing.

The local database was disposable PGlite. The rebuilt Android debug app launched against the existing public URL, so its screenshot verifies the native system insets. The Chromium, Firefox and WebKit checks exercised the new web build locally. [Updated Android screenshot](android-insets-after.png)

## Verification

- Next.js production build passed lint and TypeScript validation. Vitest passed 10 tests.
- Playwright passed all 24 desktop and mobile runs. The added cases verify bilingual publication, document rejection and ownership, session revocation across account state changes, one-time recovery and patient account closure.
- Chromium, Firefox and WebKit passed 48 bilingual route and viewport checks at 320 pixels. Axe reported zero violations on 16 public page scans.
- Android debug assembly, installation and launch passed. Android lint reported zero errors and four warnings. The Android unit task found no tests. iOS was edited on Windows and still needs a Mac build and device verification.
