# Family Health · صحة الأسرة

Family Health is a bilingual Arabic and English healthcare directory and private patient records service. The website, installable web app, Android WebView and iOS WKWebView share the same application.

## Current product

| Area | Supported workflow |
| --- | --- |
| Care directory | Search published providers by name, location or specialty. Call or open WhatsApp from a listing. The provider confirms appointments directly. |
| Suppliers | Browse published medical companies and contact them about products and installment terms. A listing can display supplied product and installment data. Online purchase and credit approval are outside the current service. |
| Patient records | Sign in with a provisioned account, upload and organize supported images, PDF and Word files, and view, download or delete your own files. The maximum is 10 MiB per file and 50 MiB per account. |
| Account security | Change your password, sign out across devices, close your patient account, or request a one-time recovery code from support. |
| Administration | Manage provider publication, suppliers, taxonomy, patient enrollment and status, and linked dependents. |
| Installation | Open the localized install page for browser installation. Native and desktop packaging instructions are in the release guide. |

Membership cards, public QR verification, in-app appointment confirmation, and automated booking history are outside the current release scope. Existing public card verification URLs return 404.

## Run locally

Use Node.js 22, pnpm and a disposable PostgreSQL database. Copy `.env.example` to `.env` for local configuration. Set `DATABASE_URL`, a unique `JWT_SECRET`, and the local `NEXT_PUBLIC_APP_URL`.

```powershell
pnpm install --frozen-lockfile
node --env-file=.env node_modules/tsx/dist/cli.mjs prisma/apply-release-schema.ts --initialize-empty
$env:SEED_DEMO_DATA = '1'
pnpm db:seed
pnpm dev
```

Apply release SQL through `pnpm db:apply-release-schema` when the database variables are injected by your environment. See [the release guide](native/README.md) for production enrollment, recovery, cleanup, deployment and signing.

## Verify changes

```powershell
pnpm lint
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm start
```

Run `pnpm test:e2e` in a second terminal while the app is serving the same disposable database. Set `PLAYWRIGHT_BASE_URL` if you changed the default port. Set `FH_SYNTHETIC_E2E=1` and export the loopback `DATABASE_URL` to include the tests that create and remove synthetic accounts and listings. Use the [web CI workflow](.github/workflows/web-checks.yml) as the reference setup.

See the [December 2026 readiness review](docs/readiness-2026-12-14/README.md) for the original findings and the [release guide](native/README.md) for rollout requirements.

## License

Proprietary software developed for Family Health.
