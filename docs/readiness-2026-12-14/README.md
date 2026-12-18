# Family Health production readiness review

14 December 2026 · Website, installed web app, Android and iOS · Decision **hold general release**

A user opening the deployed app today can reach the directory, but cannot find a single provider or supplier. A patient can store documents in the local build, but account recovery, session termination and deletion need work before inviting people to entrust it with real records. The shortest credible release is a verified directory with direct contact, followed by a separately approved records service. If both must launch together, complete both sets of gates first.

## What was reviewed

The candidate was the working directory based on `dcc9d68`, including extensive modified and untracked code. The commit alone will not reproduce these results. The public hostname came from [the release guide](../../native/README.md). No evidence ties that deployment to this exact checkout. No live sign-in, patient changes, messages, purchases, deployments or store submissions were performed. All account and file tests used disposable synthetic data.

| Check | Outcome | Interpretation |
|---|---|---|
| Next lint, Vitest, production build | Passed, 9 tests across 3 files, Next 15.5.29 compiled and type-checked | Unit tests cover token handling, booking formatting and mocked document operations. Booking formatting does not show a booking journey exists. |
| [Playwright run](browser-suite.txt) | 20/20 in 44.3 s, desktop Chromium and emulated Pixel 7 | Ten cases repeated. Includes locale, search state, specialties, contact links, protected navigation, retired verification, simulated install prompt and offline fallback. No authenticated cases in this suite. |
| [Small-screen checks](viewport-checks.txt) | 42 page loads across Chromium, Firefox and WebKit | Seven public routes × Arabic and English × three engines at 320 × 640. Checked HTTP status, root width, direction and main landmark. Last column counts inputs without aria-label, which can still have other labels. No page-level width overflow observed. This cannot detect overlays. |
| [Authenticated checks](synthetic-flows.txt) | Two patients and one admin signed in, patient opening admin returned to portal, logout blocked portal access | Production-mode localhost with an in-memory PGlite instance. Repeated after correcting the harness to use IPv4 and wait for hydration before deletion. |
| Database setup | Partial | Empty initialization and Prisma push failed with this emulator. A prepared statement collision was observed. Generated schema SQL loaded directly into fresh PGlite, then additive release script and demo seeding passed with pooled-client mode. Real PostgreSQL initialization, upgrades, concurrency and restores remain unverified. |
| Live read-only check | [Health](https://virelia-ai-six.vercel.app/api/health) returned 200 and ok. Both homepages, English directory, download, privacy and Arabic companies returned 200. Signed-out English portal ended at login. | Both locales also inspected in a browser. Health checks a key and a small schema query. It cannot establish useful content, authenticated writes or recoverability. |
| Android | Offline Gradle debug assembly and lint succeeded. 0 errors, 5 warnings. Unit task reported NO-SOURCE. | Installed the debug APK in a disposable API 36 emulator overlay. Cold activity launch reported 4.828 s once. Home → directory → My Records → sign-in worked on public content. No signed update or private native flow tested. |
| iOS | Swift and configuration reviewed | No Xcode or Apple device on this Windows host. WebKit on Windows cannot establish WKWebView, Safari install, share sheet or TestFlight behavior. |

## Launch blockers

### 1. Populate or narrow the public offering · Product and operations

[English directory](https://virelia-ai-six.vercel.app/en/directory) and [Arabic directory](https://virelia-ai-six.vercel.app/ar/directory) showed zero results without filters. [English suppliers](https://virelia-ai-six.vercel.app/en/companies) and [Arabic suppliers](https://virelia-ai-six.vercel.app/ar/companies) also had no matching companies. This describes what users saw. The cause could be unpublished content, configuration or missing rows. The local seed provides provider fixtures, while release initialization creates categories. Neither is a production content plan.

- Confirm the deployed database binding and active counts with the operator. Assign a named reviewer per city and category. Verify publication permission, bilingual names, specialty, location, hours, current phone and WhatsApp destination, discount conditions and last verification date.
- Hide unserved shortcuts and unsupported offers. Give first-time empty categories a clear availability message. Only suggest clearing filters if filters are applied. Provide a way to report incorrect information.
- **Pass when** every promoted shortcut leads to verified results or an explicit availability notice in both languages. Sample each destination with partner approval. Alert on unexpected drops to zero independently of uptime. Never promote demo rows.

### 2. Make suspension and recovery reliable · Identity team

**Reproduced** in [session handling](../../src/lib/auth.ts) and [status changes](../../src/lib/data.ts). Sign in as patient B, disable the synthetic account, revisit portal and observe login. Reactivate without signing in again and revisit portal. The old browser regains access. Suspension is checked, but the 30-day signed session survives reactivation. Logout clears the current browser cookie. I found no account-wide revocation or password-change flow. The signed payload also carries national ID, names, phone and membership number.

- Add a session version or revocable session records. Invalidate existing sessions on suspension, password reset, role change and account closure. Require fresh authentication on reactivation. Keep identity fields server-side where possible. Define idle and absolute timeouts for shared phones and administrators.
- Replace staff-chosen long-lived patient passwords with expiring activation and first-use password setup. Add a verified recovery process, password change, sign out everywhere and administrator MFA. Preserve admin-controlled enrollment if intended. Confirm sign-in throttling and alerts at the host or application layer. No deployment configuration was verified.
- **Pass when** two existing devices both require fresh login after each revocation event. Expired or reused recovery requests fail, staff cannot retrieve passwords, and recovery and suspension produce a reviewable event without raw identifiers in logs.

### 3. Protect medical files throughout their lifetime · Backend and mobile

**Reproduced** with 3,200,000 bytes of harmless filler named `sample.pdf`. The multipart upload accepted it and the owner retrieved identical bytes with private, no-store. Patient B received 404, admin and guest 401. After owner deletion the same URL returned 404. These are good access checks. They also confirm a file can be stored under an incorrect format. See [format mapping](../../src/lib/document-files.ts), [upload action](../../src/actions/documents.ts), [storage](../../src/lib/patient-documents.ts) and [download](../../src/app/api/patient-documents/%5Bid%5D/route.ts).

- Validate the assembled content against allowed formats, restrict legacy Word if unnecessary, quarantine pending scanning and explain rejections in both languages. Verify real PDFs, Office files and images on each supported device. Decide how to handle HEIC, currently absent from the allowlist.
- Current storage is base64 inside PostgreSQL. A full 50 MiB allowance uses roughly 67 MiB before indexes, logs and backups. Downloads decode the full file in memory. Benchmark realistic concurrent use and restore cost. Evaluate private object storage with protected retrieval and deletion tracking if needed. Keep ownership checks on every operation.
- One staged upload per user can displace another device's transfer. Expiry is 15 minutes and cleanup runs on another initial chunk. Schedule removal even during idle periods. Show interruption and retry state. Test two simultaneous uploads, lost final responses and a disabled account mid-transfer.
- [Android downloads](../../native/android/app/src/main/java/eg/familyhealth/app/MainActivity.java) explicitly write into public Downloads. Explain persistence before export and offer a private viewer or user-selected destination. Verify the shared-device experience after logout. iOS removes temporary files on share completion or failure. Check interrupted shares and next-launch cleanup.
- **Pass when** malformed files are rejected, valid files round-trip byte-for-byte, abandonment is cleaned on schedule, quotas hold under concurrent writes, and the operator has verified access, encryption, retention, export and restore procedures. Test 0 bytes, 3 MiB boundaries, exactly 10 MiB, over 10 MiB and the 50 MiB account boundary.

### 4. Separate ordinary account deletion from death status · Operations and backend

[Privacy copy](../../src/app/%5Blocale%5D/privacy/page.tsx) offers access, correction and deletion via support. [Admin actions](../../src/actions/admin.ts) and the data layer require a deceased patient for permanent deletion. [Schema cascades](../../prisma/schema.prisma) remove documents, staged uploads and dependents. Booking rows can keep copied identity fields after their user link is cleared. I found no complete ordinary closure workflow in the app. External support procedures were unavailable.

- Add a verified request workflow for active patients, distinct from deceased status. Include request ownership, identity checks, export, correction, revocation, any retention exceptions, deletion confirmation and backup handling. Do not mark living patients deceased to close an account.
- Record actor, reason, time and result for privileged actions, with a protected audit history and no file contents. Require explicit confirmation for destructive actions and test cancellation. Publish operator details, response channel and retention schedule after appropriate review.
- **Pass when** support can complete a synthetic request without changing vital status, demonstrate what was removed or retained, and prevent an old backup from silently restoring closed accounts. This review makes no legal compliance determination.

### 5. Enforce unpublishing on detail pages · Directory team

**Reproduced** locally. Disable a provider, then open its saved English URL. The page returned 200 with the clinic name. An inactive synthetic company also returned 200 with its name. In [data.ts](../../src/lib/data.ts) the public detail lookups near lines 265 and 964 query only by slug. The pages call notFound only for missing records.

Require active status in both public lookups, keep separate authenticated admin previews, invalidate both locales and remove stale links. **Pass when** a saved link returns 404 without listing details in Arabic and English after suspension, search and shortcuts agree, and reactivation restores the page. Include direct navigation and in-app navigation in regression tests.

## User experience and feature decisions

### Mobile and accessibility fixes before launch

- The [Android directory capture](android-directory.png) shows support covering the empty-state advice. The gesture bar intersects the bottom navigation labels. The [login capture](android-login.png) shows the header and bottom bar near system controls and the outdated card promise. Check WebView container padding, system bars and keyboard insets with gesture and three-button navigation. Reserve room for support or collapse it on small screens. Repeat at large text sizes, in landscape and with the keyboard open. Verify that every primary control remains readable and tappable.
- [axe-core output](accessibility.txt) covers 14 local public pages at 360 × 800. It flagged a serious visible-label mismatch on a shared .group element on all seven English pages. Start with [the support widget](../../src/components/layout/FloatingSupportWidget.tsx), whose accessible name omits the displayed number. Align visible and spoken labels. Fix serious contrast on the English companies link, skipped heading order on both company lists and missing H1 on both login pages. Rerun with populated and empty pages. Automated checks do not certify accessibility.
- Test keyboard-only navigation, focus return after closing admin and preview dialogs, error announcements, high zoom, Arabic names and numerals, right-to-left ordering and long file names. Verify VoiceOver and TalkBack with actual users or trained testers.
- Android lint flagged JavaScript enabled, backup rules for pre-Android 12, obsolete resource qualifier, missing monochrome icon and Gradle availability. Keep navigation restricted to trusted origins, verify backup exclusion on API 29–30, and triage each warning. The manifest disables backup. The lint warning alone does not demonstrate data exposure.
- The public English install page exposed browser guides, with no Play, Apple or APK links detected in main content. Offer only tested channels. Hide browser-only installation prompts inside installed clients. A simulated prompt does not prove real install or upgrade behavior.

### Decide what the product promises

| User expectation | Evidence | Recommended first release |
|---|---|---|
| Find nearby care and contact it | Directory and category shortcuts exist. Unfiltered live results were empty. | Verified listings, searchable Arabic and English names, city, contact fallback, update dates and correction reporting. Add maps only with verified addresses and native link support. |
| Book and track an appointment | [Current tests](../../tests/e2e.spec.ts) expect contact without a booking form. README describes dispatch, logs and CSV. | Label the action “Contact on WhatsApp”. Explain that the provider confirms availability. Do not count a link click as a confirmed booking. If booking is required, design requests, confirmation, duplicate handling, cancellation, status and staff reconciliation together. |
| Manage a discount card and dependents | Login still says manage your card. Portal renders records only. Public verification deliberately returns 404. Admin retains family operations. | Update login, onboarding, README and screenshots to records-only unless membership is essential. If promised, add authenticated eligibility, dates, covered people and consent-aware verification with limited disclosure. Keep the retired public route closed. |
| Buy equipment in installments | Company details render supplied plans. Admin creation starts with no products and sets installments available. No complete in-app product and plan editor found. | Choose supplier inquiry or a managed catalog. For inquiry, hide empty product sections and unverified finance claims. For a catalog, support editing, availability, explicit currency, down payment, term, total cost, review dates and quote confirmation. |
| Join or recover access | Admin creates patients. Login offers support numbers. | Explain eligibility and how to request access. Provide secure activation, recovery, correction and closure. Open registration is optional. |
| Keep private records | Upload, download, delete and image preview paths exist. PDF and Word preview panels offer downloads. | Explain format limits, available storage, progress, retry, export and deletion before upload. Add search and category/date filtering as actual record volumes grow. |
| Operate an accurate directory | Admin can create and toggle records. Several optimistic handlers ignore action errors before refreshing. | Return explicit success or failure, disable duplicate actions, roll back failed changes, show localized feedback, log changes and add a review queue. Test simultaneous edits. |

The [README](../../README.md) still reports 6 unit and 16 browser tests. Update counts from CI and remove stale release claims. Keep product choices separate from defects. Restoring every historical feature would expand the launch scope.

## Release engineering and test plan

### Reliability work

1. **Make releases reproducible.** Inventory working changes including native projects, SQL, API routes, privacy page, tests and workflow. Exclude secrets, signing material and ignored utilities. Build a clean checkout with Node 22 and a frozen lockfile. Record the commit, artifact checksums, environment and deployment ID. Existing manual packaging workflow does not replace web CI. Run lint, types, tests, production build, browser flows and Android lint on changes. Address Next lint, Prisma config and Vite config deprecation notices in a separate upgrade.
2. **Rehearse database changes.** [Release script](../../prisma/apply-release-schema.ts) checks some schema objects and executes statements split by semicolons. Add ordered, versioned migrations and applied-version tracking. Rehearse empty setup, upgrade from a sanitized previous version, repeat run, partial failure and rollback on the actual PostgreSQL version. Verify role, foreign keys, indexes, counts, files and login after restore. Keep changes compatible with the prior build until rollback expires.
3. **Limit data and measure scale.** Admin fetches all users with family members, then filters and clears sensitive fields before handing results to the dashboard. Select only patient list fields in the database, mask identifiers by default and fetch details on demand. Paginate directory, supplier and patient queries. Measure query time, memory, payload sizes and pool usage with realistic synthetic volumes. Verify no raw identifiers, tokens or files enter telemetry.
4. **Instrument business failures.** Track public availability, unexpected empty categories, auth failure spikes, upload completion, download errors, latency, database saturation and app crashes by release. Use synthetic probes with controlled accounts. Give alerts an owner, escalation channel and runbook. Confirm backup frequency, recovery goals and pager delivery with an actual drill.
5. **Review deployment configuration.** Verify host-level throttling, TLS, response policies, production secrets and rotation, third-party processors, log retention, restricted database access, dependency review and signing custody. Limit the broad remote image configuration to intended sources. Recheck old demo accounts through authorized administration. No production credential testing was performed.

### Regression matrix still required

| Area | Test cases | Required evidence |
|---|---|---|
| Identity | Arabic digits, incorrect and expired credentials, first use, recovery, admin MFA, multiple devices, suspension, deactivation, logout and browser back | Correct role destinations, no stale private view, old sessions rejected and recoverable errors |
| Admin | Create, edit, suspend, republish, duplicate slug and ID, family changes, taxonomy, supplier editing, failed saves and concurrent operators | Database matches both language views after refresh. Unauthorized roles denied. Review history retained. |
| Documents | Real image, PDF, Word, unsupported and mismatched formats, loss of network, concurrent transfers, full quota, canceled picker, preview, second user, deletion and restore | Exact file hashes, expected access decisions, no orphaned data or private offline copies |
| Discovery | Each homepage shortcut, query plus category plus city, empty and reset states, inactive saved links, spelling variants, language switch, external contact with and without WhatsApp | Approved partner destination, visible fallbacks and no accidental message transmission |
| Browser and PWA | Desktop and mobile Chrome, Safari, Edge and Firefox. Real installation, service worker upgrade, old tabs, offline, reconnect and logout | Correct language and icons, no cached patient records, no permanent stale build |
| Android | API 29 and 36, physical midrange device, gesture and button navigation, process death, rotation, camera/file picker, downloads, app switching, external links, signed upgrade | Recorded device/version, install and upgrade results, no clipped controls, correct file handling and no private recent-app snapshots |
| iOS | Supported minimum and current iPhone plus iPad, TestFlight, camera and Files, share completion/cancel, shortcuts, privacy cover, background termination and retry | Archive and device evidence, safe temp-file cleanup, no lost work or wrong-origin navigation |
| Operations | Slow network, database unavailable, storage failure, interrupted deployment, backup restore and rollback | Clear degraded state, no demo fallback, alerts received, known-good release restored and verified |

### Suggested execution order

| Phase | Responsible leads | Exit condition |
|---|---|---|
| 0 · Scope and data | Product, partner operations | Select contact-only versus booking, records versus membership, inquiry versus catalog. Assign cities and providers. Remove unsupported claims. |
| 1 · Public release candidate | Directory, design, QA | Verified content, inactive routes closed, mobile overlap and accessibility findings resolved, public monitoring and bilingual smoke checks passing. If releasing early, disable unapproved patient access server-side and remove entry points. |
| 2 · Patient pilot | Identity, backend, support, privacy lead | Revocation, recovery, upload controls, deletion and audit trail proven. Restore exercise completed. Start with synthetic accounts and approve real-record handling separately. |
| 3 · Native beta | Android, iOS, QA | Signed internal Android and TestFlight builds tested against the same approved origin. Confirm store disclosures, contact, support, reviewer accounts and update path. |
| 4 · Controlled rollout | Release owner and support | Record release ID, monitoring baseline, on-call contacts and tested rollback. Expand gradually only after reviewing errors and support reports. |

**Stop rollout** for unauthorized access, lost records, unintended publication, failed revocation, failed restore, unexpected empty launch categories or a blocked core journey. Disable the affected operation, preserve privacy-safe evidence, revert to a compatible known-good version, verify both languages and mobile clients, and document the decision before resuming.

**Remaining uncertainty** includes production configuration and data quality beyond public pages, full administrative mutations, real messaging destinations, load and fault testing, real-device accessibility, iOS execution, signed distribution and independent privacy and security review. The attached evidence supports the specific checks listed above. It cannot establish that the system is defect-free.

