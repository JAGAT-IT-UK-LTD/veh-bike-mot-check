# Project passport: veh-bike-mot-check

> Family: **UK Vehicle Checks** · Owner: @ruhulamin0001 · Completeness: **43%** · Generated 2026-10-15
> Auto-filled from repo files only; `TBC` = unknown. **Never put secret values here.** Update after every change.

## Domain & DNS
bikemotcheckuk.cloud (VERIFIED: routed by Traefik on uk-vps 2026-10-15; TLS cert expires 2026-11-19; registrar TBC)

## Hosting/VPS & deploy
uk-vps (Traefik + Docker). Compose project `bikemotcheck`, path `/docker/bikemotcheck (+ motguides container for /guides)`. Containers: see path. Deploy remote: no git checkout in deploy dir (image built from copied source)

## GitHub
https://github.com/JAGAT-IT-UK-LTD/veh-bike-mot-check (public), default branch main

## Brand
Uses design-system: https://github.com/JAGAT-IT-UK-LTD/design-system (logo/colours TBC)

## Website
https://bikemotcheckuk.cloud (HTTP 200 on 2026-10-15)

## Email
Report email by SMTP from mail.jagatitlimited.com; replies to support@jagatitlimited.com.

## Phone/web phone
TBC

## Apps
TBC

## Payment gateway
Not on sale since 2026-12-25: paused in code until Experian approves this site (BRIEF.md). When on sale: Stripe, shared GB account (since 2026-12-12). Bike history report £3.99, 3 for £9.99, 5 for £14.99. Supplier: One Auto API (Experian AutoCheck v3), £2.00 + VAT a lookup. See docs/PRICING.md.

## Paperwork/legal
JAGAT IT UK LTD, company number 17474995, ICO ZC257468. Terms, Privacy, Cancellation pages on the site. Experian B2C approval through One Auto asked 10 Dec 2026; the approval of 22 Dec 2026 does not include this site.

## ENV (names only)
DVSA_CLIENT_ID, DVSA_CLIENT_SECRET, DVSA_API_KEY, DVSA_TOKEN_URL, DVSA_SCOPE, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, HISTORY_API_KEY, HISTORY_ENDPOINT, ICO_NUMBER, SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM, SHOP_OPEN (all in /root/bikemotcheck/.env on uk-vps).

## Credentials
TBC

## Code/stack
TBC

## Database
TBC

## Data store/backups
No app-specific backup. Server-wide: nightly /root/ops/backup-databases.sh (every DB, keep 7) + backup-vps.sh (configs, keep 7) into /root/backups on the same disk. Off-site since 15 Oct 2026: nightly 04:30 age-encrypted archive → bd-vps `/srv/offsite/uk-vps` (14 days, sha256 + restore self-test). Cloudflare R2 third copy live since 16 Oct 2026 (encrypted, 7 days).

## Marketing
TBC

## Sales plan
TBC

## AI/agents
Claude Code, GitHub Copilot; last push 2026-10-15

## Progress
2026-12-25 (Claude Code, Opus 5.6), second pull request: three tries per credit, refunds end an order, support mail for waiting orders; motorcycle zone charges and pass rates from official pages (`lib/facts/`); robots, llms.txt, llms-full.txt and JSON-LD from one place for both containers (`lib/doors.js`, `lib/guides.js`); three guides from DVSA's 2025 test files; nodemailer 10 and pdfjs-dist 6.
2026-12-25 (Claude Code, Opus 5.6): sale of the paid report paused in code (`approval.experian` in `lib/paid.js`), because Experian's approval of 22 Dec 2026 does not include this site. Every page is honest while it is off, a late payer keeps the paid order and the unused check, new `test/approval.test.js`.
Last push 2026-10-15. Description: MOT history checker for bikemotcheckuk.cloud. Node backend (pdfkit, pdfjs-dist, canvas, nodemailer since 2026-12-12). Secrets live in the server environment, never in this repo.
2026-10-30 (Claude Code, Opus 5.5): six docs in `docs/` (PRD, TRD, APPFLOW, DESIGN-BRIEF, SCHEMA, PLAN, SPEC). Main checker gets its own image pipeline: `Dockerfile` (node plus three files, BUILD_COMMIT), `docker-compose.web.yml` (image only, project and container `bikemotcheck`, 256m), `.github/workflows/image-web.yml` (fixture test, build, smoke, ship only on dispatch), `/healthz` now carries the commit. Server address removed from this public passport. The paid report guard against a plate with no vehicle (c8f5909) has been live since 15 Oct (live SHA 6ac3566).
2026-10-29 (Claude Code, Fable 5.1): branch `static-export`, the /guides container (motguides) prepared as a static nginx:alpine image. `GUIDES_STATIC_OUT=<dir> node guides.js` renders the 25 guide pages, sitemap and 404 page to files; `Dockerfile.guides` builds them into nginx; `docker-compose.vps.yml` runs it image only with `mem_limit: 64m` (measured about 4MB against about 17MB for the Node container). Not deployed yet. Trade off: a new guide now needs an image rebuild, the five minute remote poll of guides-data.json is gone in the static build.
2026-12-25 (Claude Code, Opus 5.6): R's rule, everything in the middle on phone and computer; layout only, branch style/centre-2026-12-25.

## Competitors
TBC

## Google traffic/SEO
sitemap present (Search Console property / GA4 id TBC)

## Owner
@ruhulamin0001

## Risks
TBC
