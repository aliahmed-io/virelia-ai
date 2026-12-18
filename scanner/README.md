# Family Health scanner and staging runbook

The app sends raw upload bytes to one configured HTTPS endpoint. The gateway
passes the bytes to ClamAV and returns 204 for a clean verdict, 422 for a rejected
file, and 503 when scanning could not finish. The gateway does not persist
uploads or receive patient identifiers, filenames or document titles. Limit
infrastructure logs to status, latency and counters. Disable request-body capture.

## Set up the scanner

1. Use a host and data region approved for processing medical files. Deploy
   this directory with Docker Compose. Put a TLS reverse proxy in front of the
   loopback gateway at port 8080. If that host port is in use or reserved, set
   `SCANNER_PORT` and update the reverse proxy upstream to match. Keep port 3310
   private and publish only `POST /scan` on the HTTPS endpoint. Keep the request limit at 10 MiB or above on
   the proxy. The gateway enforces the 10 MiB limit and a concurrency limit.
2. Set a unique random `DOCUMENT_SCANNER_TOKEN` in the gateway's secret store
   and put the same token in the app's secret store. Configure
   `DOCUMENT_SCANNER_URL` as the full HTTPS scan URL. Keep staging and production
   credentials separate. Never point a production deployment at the synthetic
   fixture in `tests/fixtures`.
3. Confirm ClamAV started and signature updates are operating. Pin the engine
   image to the verified digest you deploy, monitor signature age and scan
   failures, and rehearse patch updates. The scanner rejects archives exceeding
   configured limits and encrypted content identified by ClamAV. The engine uses
   the documented INSTREAM protocol. [ClamAV Docker guide](https://docs.clamav.net/manual/Installing/Docker.html) · [ClamAV protocol](https://docs.clamav.net/manual/Usage/ClamdProtocol.html)
4. From staging with synthetic records, verify a clean file succeeds, the
   approved harmless antivirus test specimen is rejected by the gateway, and
   scanner downtime blocks uploads while existing cleared records still work.
   Test the 10 MiB boundary, corrupted or oversized inputs and at least two
   concurrent uploads. The app readiness endpoint checks configuration and schema.
   Use these functional probes to establish scanner availability.

## Stage and promote

1. Create a separate HTTPS staging origin and an isolated PostgreSQL database.
   Use synthetic patients and documents. Put staging behind access control
   compatible with native beta clients. Assign an operator with access to the
   staging deployment, DB backups, scanner configuration and alerts.
2. Apply `pnpm db:apply-release-schema` first, configure `JWT_SECRET` and
   `ADMIN_MFA_KEY`, and enroll test administrators through a private terminal.
   Verify a password alone cannot sign in, code reuse fails, and re-enrollment
   invalidates sessions. Check the no-access route from a patient account.
3. Rehearse `pnpm db:scan-existing-documents` on synthetic legacy files. Existing
   documents without a clean mark cannot be served or previewed. The command
   leaves rejected or malformed records unavailable and stops safely when
   the scanner is unreachable. Keep a backup and review the aggregate totals.
   Use the operator's retention and incident procedures for rejected records.
4. Restore a backup into a new staging database. Check account revocation,
   document access, closure and directory publication. Keep an MFA- and
   scanner-enabled release available for rollback. If only a pre-security build
   can be restored, keep it private while recovering.
5. Publish only approved provider and supplier listings. Confirm both locales and
   audit partner contact destinations. Obtain approval for the production scanner,
   support procedures, retention policy, and on-call ownership before promotion.

## Mobile beta handoff

| Platform | Provide or confirm |
| --- | --- |
| Android | Google Play Console access to `eg.familyhealth.app`, the correct upload signing key in protected CI secrets, the next version code, and Android testers for the internal track. [Play Console testing guide](https://support.google.com/googleplay/android-developer/answer/9845334?hl=en) |
| iOS | Apple Developer team and App Store Connect access, confirmation that the app record uses `eg.familyhealth.app`, signing configured on a Mac or CI runner, the next build number, and iPhone or iPad testers. [TestFlight internal testing](https://developer.apple.com/help/app-store-connect/test-a-beta-version/add-internal-testers/) |
| Both | An approved HTTPS test origin and synthetic reviewer accounts, a support contact, verified privacy disclosures, and a tester who can check the physical-device install, update, login and medical file flows. The two native packages embed the configured origin at build time. |

Use secret managers or protected CI environments for credentials and signing
material. Share project identifiers and access grants through their platform.
