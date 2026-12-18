# Family Health release guide

The browser app and native packages share the same HTTPS deployment and PostgreSQL database. The install page is available at `/ar/download` and `/en/download`.

## Confirm the mobile and web release target

Use the same bare HTTPS website origin for Android and iOS. Set
`APP_SERVER_URL`, `APP_VERSION`, and `APP_BUILD_NUMBER`, then run
`node native/check-release-origin.mjs` before building. The release workflow
runs the same check. It verifies the website's health response, the Arabic and
English directories, and the patient sign-in redirects. The mobile version and
build number identify the packaged apps. Website deployments can change while
the apps keep using the same origin.

The protected Vercel staging site redirects to Vercel sign-in. That redirect
leaves the origin permitted by the native apps. Keep protection enabled and
keep bypass credentials out of app packages. Use the approved mobile-accessible
origin for a signed test or store build once its backend passes the checks.
On Windows, `node native/ios/prepare.mjs --config-only` verifies the generated
origin and version settings. The iOS app still requires a Mac build and device test.

| Platform | Package | Installation |
| --- | --- | --- |
| Android | Signed AAB or APK | Google Play for the AAB. Host an APK for direct installation. Chrome also installs the web app. |
| iPhone and iPad | Signed Xcode archive | TestFlight and the App Store after review. Safari supports Add to Home Screen. |
| Windows | NSIS EXE | Signed installer or browser installation in Chrome or Edge. |
| macOS | DMG | Signed and notarized installer or Safari Add to Dock. |
| Linux | AppImage | Direct download or browser installation. |

## Web deployment

Family Health uses `https://virelia-ai-six.vercel.app` for the website and the Android bundle. In Vercel, the PostgreSQL integration can use the `FAMILY_HEALTH` prefix to supply `FAMILY_HEALTH_DATABASE_URL` and `FAMILY_HEALTH_DATABASE_URL_UNPOOLED`. The app prefers these project variables when available. Use `FAMILY_HEALTH_JWT_SECRET` for the production signing key on this project.

1. Use Node.js 22, pnpm, and PostgreSQL. Set `DATABASE_URL`, a randomly generated `JWT_SECRET` of at least 32 bytes, and `NEXT_PUBLIC_APP_URL` to the public HTTPS origin. Generate a secret with `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"` and store it in the hosting service's secrets.
2. Run `pnpm install --frozen-lockfile` and `pnpm build`. Run `pnpm db:apply-release-schema --initialize-empty` once for a new database. It creates the schema and directory categories. For an existing database, take a backup and run `pnpm db:apply-release-schema` before promoting the deployment.
3. To provision the first administrator, set `ADMIN_NATIONAL_ID`, `ADMIN_PASSWORD`, `ADMIN_NAME`, and `ADMIN_PHONE` in the environment for `pnpm db:create-admin`. Use a unique password of at least 14 characters and at most 72 UTF-8 bytes. Retire any demo accounts carried over from development and load only verified provider and supplier listings into production.
4. Deploy to Vercel with the project's PostgreSQL connection and production secrets, or run `pnpm start` behind an HTTPS proxy. Configure persistent database backups and rate limiting for sign-in. Patient uploads up to 10 MiB are sent in parts of at most 3 MiB.
5. Confirm `/api/health` returns 200. On the deployed site, test patient sign-in, upload, download, deletion, logout and a second account's access controls. Verify Android, iOS and desktop builds with test accounts and synthetic documents.

On Vercel, stage the release with `vercel deploy --prod --skip-domain`. Verify the staged health response, the public directory and install pages, and the signed-out portal redirect before promoting the staged deployment to the public hostname.

## Account operations and rollout

- Enroll each administrator with `pnpm db:enroll-admin-mfa`. Set `MFA_ADMIN_ID` to
  the internal admin account ID and run the command with the correct database
  and `ADMIN_MFA_KEY` in a private operator terminal. Add the printed key to a
  time-based authenticator using six digits and a 30-second period. Keep the
  printed key out of chat, CI logs and shared terminals. Running the command again
  replaces that admin's authenticator and revokes their sessions. Verify identity
  and record the authorization before replacing a lost authenticator.
- Set `ADMIN_MFA_KEY` to 32 random bytes in hex, separate from the JWT secret.
  Store a protected recovery copy. If the key is lost or replaced, re-enroll
  each administrator. Keep database and key access separate.
- See the [scanner and staging runbook](../scanner/README.md) before accepting
  patient uploads. Configure the approved scanner endpoint, verify it on
  synthetic files, and scan legacy documents before promoting the app.

- Apply the additive database update before promoting the matching app build. The
  readiness endpoint checks the new account tables and session version column.
  Existing sign-in cookies use an older format. Users will need to sign in again.
- For patient recovery, verify the requester's identity according to the approved
  support procedure. Set `VERIFIED_PATIENT_ID` and `RECOVERY_OPERATOR_ID` to the
  internal account IDs and run `pnpm db:issue-recovery` from a trusted operator
  terminal against the intended database. Give the requester the one-time code
  through the verified channel and direct them to `/ar/recover` or `/en/recover`.
  Treat the printed code as a temporary credential. It expires after 30 minutes.
- Schedule `pnpm db:prune-expired` from your hosting scheduler to remove expired
  uploads, sign-in counters and recovery codes. Alert on job failure.
- Run CI on a clean checkout. In staging, rehearse upgrade, restore and rollback
  against the actual hosted PostgreSQL service before promoting. Keep the prior
  compatible deployment and back up the database before applying changes.
- Verify that both directory languages list approved providers and suppliers with
  current contact details. A healthy deployment may still have empty catalogs.
- Test the signed Android update and a TestFlight build with synthetic records on
  physical devices. Confirm production administrator MFA, host-level rate
  limiting, storage scanning, support recovery and retention procedures before
  accepting real patient files.

## Android

Install a supported JDK (17 or 21), Android SDK platform 36 and build tools 35.0.0. Set `ANDROID_HOME`, `APP_SERVER_URL`, `APP_VERSION` and `APP_BUILD_NUMBER` in your environment. The app ID is `eg.familyhealth.app`. Keep the build number increasing on every upload.

```powershell
./native/android/gradlew.bat -p native/android assembleDebug lintDebug
./native/android/gradlew.bat -p native/android bundleRelease
./native/android/gradlew.bat -p native/android assembleRelease
```

On macOS and Linux use `bash native/android/gradlew` in place of the batch file. Release builds read `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD` from the environment. The AAB is written to `native/android/app/build/outputs/bundle/release`. The APK is written to `native/android/app/build/outputs/apk/release`.

Upload the AAB to a Play Console test track with Play App Signing. For direct distribution, sign the APK with the appropriate app signing key. If both channels use the same application ID, their app signing certificates must match for users to switch channels without reinstalling. The Play upload key can be different from the key Google uses to sign installed apps. [Android app signing](https://developer.android.com/studio/publish/app-signing) · [Target API requirements](https://support.google.com/googleplay/android-developer/answer/11926878)

## iPhone and iPad

On a Mac with Node.js 22, Xcode 26 or later, and XcodeGen, set `APP_SERVER_URL`, `APP_VERSION` and `APP_BUILD_NUMBER`. Then generate the project and open it.

```bash
node native/ios/prepare.mjs
open native/ios/FamilyHealth.xcodeproj
```

Select your Apple Developer team under Signing & Capabilities. Select a generic iOS device, archive the FamilyHealth scheme, and upload the signed archive to TestFlight. Test the directory and records home-screen shortcuts, document downloads through the native share sheet, phone and WhatsApp links, and the app-switcher privacy cover. Use App Store Connect to submit the tested build for review. Apple reviews minimum native functionality under guideline 4.2. [Apple SDK requirements](https://developer.apple.com/news/upcoming-requirements/?id=04282026a) · [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)

## Desktop

On each target operating system, set `APP_SERVER_URL` and `APP_VERSION`. Build from the desktop package directory with Node.js 22.

```bash
cd native/desktop
npm ci
npm run build
```

Output goes to `dist/desktop/windows`, `dist/desktop/macos`, or `dist/desktop/linux`. For production Windows and macOS builds, set `REQUIRE_DESKTOP_SIGNING=1` and supply the certificate using `CSC_LINK` and `CSC_KEY_PASSWORD`. macOS notarization uses `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, and `APPLE_TEAM_ID`.

## Release and distribution

The manually triggered **Build app releases** GitHub workflow builds signed Android and desktop packages and compiles the iOS simulator app. Set GitHub environment secrets in `android-release`, `windows-release`, and `macos-release`. The workflow decodes `ANDROID_KEYSTORE_BASE64` into temporary storage for Android signing. The iOS store archive is signed on a Mac with your Apple team.

Review the bilingual privacy page with the service operator before submission. Confirm the legal operator, contact channel, retention schedule, backup handling and deletion request process. Complete Google Play's Data safety and Health apps declarations and Apple's App Privacy fields. Give reviewers working test accounts with synthetic records, plus accurate store metadata and screenshots. [Google Play Health apps declaration](https://support.google.com/googleplay/android-developer/answer/14738291) · [Apple App Privacy details](https://developer.apple.com/app-store/app-privacy-details/)

Set `APP_GOOGLE_PLAY_URL` and `APP_APP_STORE_URL` after the listings are live. Set `APP_ANDROID_DOWNLOAD_URL`, `APP_WINDOWS_DOWNLOAD_URL`, `APP_MACOS_DOWNLOAD_URL`, and `APP_LINUX_DOWNLOAD_URL` to the HTTPS URLs of the verified installers you distribute. Unconfigured channels show browser installation instructions.
