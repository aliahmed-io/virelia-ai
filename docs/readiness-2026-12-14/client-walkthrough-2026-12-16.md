# Family Health client walkthrough

16 December 2026

## What changed

| Client issue | Change |
| --- | --- |
| Could not find where to add a doctor or clinic | The home and directory pages link to a bilingual listing request. The admin dashboard has a direct **Add a doctor or clinic** action. Staff can save an Arabic-only listing and get a public URL automatically. Invalid input leaves the form open with its values and a specific message. |
| Could not find where to register a patient | The home and sign-in pages link to a bilingual account request. The admin dashboard has a direct **Create a patient account** action. Staff confirm the password before the account is saved and get an explicit confirmation or error. |
| Patient sign-in reported a mismatch and the password was unclear | The sign-in form explains how the patient receives a password. It has a password visibility control, a specific message for an invalid ID format, and a visible recovery link. Enrollment, sign-in and staff search accept Western, Arabic-Indic and Eastern Arabic-Indic digits. |

## Staff walkthrough

1. Open the home page, choose **Request an account or listing**, then choose **Administrator sign-in**. Enter the administrator credentials and a current authenticator code.
2. To add a doctor or clinic, select **Add a doctor or clinic**. Enter the Arabic name, correct category or specialty, city, address, phone and WhatsApp. An Egyptian mobile number can be entered as it is dialed locally. The English name and listing URL are optional. When staff save an active listing, it appears in the directory. Search for it and open the details page in each language.
3. To create a patient account, select **Create a patient account**. Enter the name, 14-digit National ID and phone. Set and confirm a separate password of at least eight characters, then select **Create Patient**. Use the success message and Patient accounts search to confirm the entry. Provide the patient with the sign-in URL and their password through the verified enrollment process.
4. If an account with that National ID already exists, search for the account under **Patient accounts** and use the identity-verified recovery workflow if the patient needs a new password.

## للمريض

1. افتح **سجل المريض** من الصفحة الرئيسية. إذا لم يكن لديك حساب، اختر **اطلب حساب مريض** وتواصل مع فريق الدعم لمعرفة خطوات التفعيل.
2. بعد تفعيل الحساب، أدخل الرقم القومي المكوّن من 14 رقمًا وكلمة المرور التي حصلت عليها عند إعداد الحساب. يمكنك الضغط على **إظهار** لمراجعة الكتابة قبل تسجيل الدخول.
3. إذا نسيت كلمة المرور، افتح **نسيت كلمة المرور؟** واتصل بالدعم للتحقق من هويتك. أدخل رمز الاستعادة الذي يصدره الدعم ثم أنشئ كلمة مرور جديدة. يظهر في صفحة الاستعادة الحد الأدنى لطول كلمة المرور الجديدة.
4. من سجل المريض، افتح تبويب المستندات لإضافة ملفاتك الطبية الخاصة وعرضها. احتفظ بالرقم القومي وكلمة المرور والملفات الطبية بعيدًا عن رسائل واتساب.

## Doctor and clinic accounts

1. In the admin dashboard, find the doctor or clinic and open **Listing logins**. Create a login with a unique name and a password of at least eight characters.
2. On the sign-in page, choose **Doctor or clinic** and enter the name and password. **Patient**, **Doctor or clinic**, and **Admin** stay visible above the form. Providers can update the listing’s public phone, WhatsApp, address, and opening hours. Administration manages the listing name, specialty, and publication status.
3. Use **Listing logins** to change a name, reset a password, suspend an account, or reactivate it. Changing the name or password and suspending the login end previous sessions.

The migration assigned sign-in names to existing providers with unique names. Shared names were left for administration to resolve. All 32 desktop Chrome and Pixel checks and both targeted Mobile WebKit checks passed. The new sign-in is available in [protected staging](https://virelia-ai-staging-7shpj25br-ali-ahmeds-projects-547e04c0.vercel.app/en/login). The live site still uses its prior deployment.

## Verification scope

The browser walkthrough uses an isolated PostgreSQL-compatible database, generated test credentials and synthetic records. The scanner fixture exercises clean, rejected and unavailable upload responses. Hosted ClamAV verification and store release status are tracked in the separate [staging and restore drill](./staging-2026-12-15.md).

| Verification | Result |
| --- | --- |
| Production-mode build and type checking | Passed locally and on Vercel. |
| Unit, scanner gateway and mobile configuration tests | 22 passed. |
| Desktop Chrome and Pixel 7 browser profile | 30 passed. Includes Arabic and English navigation and screen fit, directory lookup and filtering, companies, installation and offline guidance, staff MFA, listing creation and paused listing edits, duplicate patient enrollment, patient sign-in, document validation and ownership, password recovery, session revocation and account closure. |
| Mobile WebKit | A focused HTTPS check accepted Arabic-Indic sign-in and opened the protected patient portal. The full automated WebKit run did not pass consistently, including some sign-in and navigation transitions. Native iPhone verification remains open. |
| Native Android emulator | The debug app opened the updated access and sign-in screens, signed in with Arabic-Indic digits, showed a document uploaded from the web and confirmed that another patient received HTTP 404. Authenticated web export matched the original file checksum. The emulator reported a System UI error while the Android file picker was open. Native export and selection need a repeat on a healthy device. |
| Automated accessibility scan | Zero axe violations detected across 12 combinations of public access, sign-in and recovery pages, language and viewport. |
| Protected Vercel candidate | The Arabic access page and English sign-in page returned HTTP 200 with the new copy. Vercel Authentication is required. Candidate readiness returned HTTP 503. The persistent scanner is still unresolved. [Staging candidate](https://virelia-ai-staging-mzdha7vu1-ali-ahmeds-projects-547e04c0.vercel.app/ar/access) |
| Public site | The home page returned HTTP 200. The new access route is awaiting production promotion. [Live site](https://virelia-ai-six.vercel.app/en) |

## Release follow-up with a zero-dollar budget

- The official ClamAV container downloaded updated signatures and passed the gateway checks with synthetic data. An unauthenticated request returned 401, clean input returned 204, and the standard harmless antivirus test specimen returned 422. Two concurrent scans and an exact 10 MiB payload succeeded. Oversized input was rejected. The gateway returned 503 with ClamAV stopped and resumed clean scans after restart.
- The focused Mobile WebKit journey passed against the ClamAV container over local HTTPS. It covered sign-in with Arabic-Indic digits, upload, preview, exact-byte download, account isolation, deletion and logout.
- The native Android 36 emulator passed the client access page, Arabic-Indic sign-in, document visibility across app and web, cross-patient access denial, native file selection and upload, deletion sync, and logout. The authenticated web download matched the source checksum. The Android system download handoff still needs a retest on a trusted hosted endpoint.
- Android bundle 1.0.1 build 2 passed signature verification and still targets the public web origin. iOS configuration generation confirmed the same origin and build identifiers. A signed iPhone build and device test require an Apple development environment.
- The connected Cloudflare account has no Containers entitlement. The Docker verification ran on the workstation and used synthetic records. An approved persistent host remains necessary for the scanner that handles patient files.
- The production alias remains on the previous deployment pending the hosted scanner and mobile release checks. Google Play and TestFlight publishing also require access to the respective developer accounts.
