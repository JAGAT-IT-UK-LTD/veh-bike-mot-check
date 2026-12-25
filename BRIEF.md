# BRIEF, Bike MOT Check UK (veh-bike-mot-check)

25 Dec 2026, R's rule: everything stands in the middle on phone and computer (words, chips, cards, rows, buttons, table cells); only a big writing box stays left. New pages follow it (branch style/centre-2026-12-25).

## 25 Dec 2026, second pull request (branch fix/vehicle-geo-2026-12-25)
- Live only after the merge. The guides container ships by itself on the merge (image.yml). The main container ships only when image-web is run by hand on main: until then /llms-full.txt, the open /refunds and /ulez#motorcycles are not there, and new guides link to them. Run image-web right after the merge.
- Paid orders: three supplier tries per credit in all, only a real report uses the credit, one registration never uses more than three tries and never buys the same answer twice (a plate with no vehicle is asked once), one request at a time per order, one mail to the buyer. A full refund ends the order (no more lookups). A part refund leaves the credits and tells support: a person decides. A paid order that waits, and a paid Stripe session with no order, write one log line and send one mail to support@jagatitlimited.com with the order id only. New Checkout Sessions close after 60 minutes.
- **To do in Stripe before the sale is switched on:** the webhook endpoint must listen to `checkout.session.completed`, `checkout.session.async_payment_succeeded` and `charge.refunded`. The last one is new. Not checked in the dashboard.
- Facts live in `lib/facts/` (zones, bikes 2025, official DVSA table), read through `lib/facts.js`. Pages, guides, client.js and llms files take the figures from there, so change a figure in the file and nowhere else.
- One rule says what is a motorcycle: `lib/kind.js`. Every page says "bike" only for a motorcycle.
- Robots, sitemaps, llms.txt and llms-full.txt for both containers come from `lib/doors.js`; the 27 guides from `lib/guides.js` (three written from the facts file in `lib/articles.js`, 24 in `guides-data.json`). When a page changes, change its date there.
- Home reads `?reg=`: fills the box, runs no lookup.
- Not proven: a real refund event, a real waiting order mail on the box (both tested with a signed event and a local mail catcher). Birmingham's £8 for cars comes from an older council release, because its official page refused to open. Repair prices and the car age curve in the older guides were not read again.

## 25 Dec 2026, sale of the paid report paused in code (read first)
- Why: One Auto wrote on 14 Dec 2026 that Experian data may be resold only after Experian has approved the site. The approval of 22 Dec 2026 does not include this one. 0 paid orders when it was paused.
- Switch: `approval.experian` in `lib/paid.js`, false. While it is false the shop is shut and the supplier request refuses before anything is sent, whatever the env says. `SHOP_OPEN=1` and the keys can stay on the box, they no longer open the shop alone. `/healthz` shows `"experianApproved":false`.
- To sell again: after One Auto names this site in writing, a pull request sets it to true and changes the "off as shipped" line in `test/approval.test.js`. The sale pages come back as they were.
- While it is off: no price, no Offer or Product JSON-LD and no promise of a report on any page. Home, the free result and /history-check say what the MOT record leaves out (finance, write-off, theft) and what a buyer can do for free (V5C, settlement letter, frame and engine numbers). /refunds stays open and in the sitemap (since the second pull request of 25 Dec): somebody who paid may need it. The free MOT check works as before.
- Somebody who pays on a Stripe page opened before the deploy: the order is stored as paid, the check stays unused, nothing is sent to the supplier. The order page says the report is delayed and gives the support address. The log says `PAID ORDER WAITING, NO REPORT: order BMC-...`, and `/healthz` shows a paid order with no report. One mail goes to support@jagatitlimited.com with the order id, and a person has to answer the buyer. Once approved, opening the order page makes the report.
- Live only after the merge and an image-web run on main. Not proven: a real late payment (tested with a signed webhook and a fake Stripe).

## What it is
Free MOT history checker for any UK registration (DVSA MOT History API), plus a paid full bike history report (on sale 12 to 25 Dec 2026, paused now, see above): £3.99 one, £9.99 for 3, £14.99 for 5 (docs/PRICING.md, margins there). R, 12 Dec 2026: "DEFINENTLY YES MOT FREE KORE DAW... R ALSO BUNDLE SEARCH O SELL DIO PRICE PROFIT RHEKE SET KORE DIO AMAR YES ACHE".

## Paid report (12 Dec 2026)
- Flow: free result, then the buyer's own report drawn as a real PDF and blurred on the server (only JPEG leaves the box), locked Download/Share/Email, 5 hooks, pay box, Stripe Checkout on the shared GB account (automatic payment methods, metadata site=bikemotcheck), webhook /api/stripe/webhook, then the One Auto (Experian AutoCheck v3) lookup runs for each paid credit, report on /order/TOKEN with PDF and email.
- Code: lib/shop.js (routes, pay box, fulfilment), lib/store.js (node:sqlite orders in /app/data), lib/paid.js (supplier, signature, mail), report/model.js, report/pdf.js (Landlord design), report/preview.js (blur).
- Switch: `SHOP_OPEN=1` in /root/bikemotcheck/.env, set by the Manager once the box keys are in place, and since 25 Dec 2026 also `approval.experian` in `lib/paid.js`. Never prove it with a real lookup: no paid supplier call in any test, walk or deploy check (R, 14 Dec 2026). The first real lookup is a customer's paid order, through the guard in `lib/guard.js`. A refusal from One Auto latches the shop closed; the pay box then says coming soon and the free check carries on.
- Tests: `npm test` (recorded fixtures, no network, no paid call).
- 12 Dec 2026: a worker ran one real One Auto lookup by hand (H220COU, HTTP 200), which cost money. R banned that on 14 Dec 2026; `lib/guard.js` now refuses any supplier call outside production and without a live paid Stripe session. Do not repeat it.
- Experian B2C compliance approval through One Auto was asked for on 10 Dec; the approval of 22 Dec does not include this site (see the top). One Auto balance can only be read in its dashboard (R signs in).

## Where it is live
- https://bikemotcheckuk.cloud, 200 on 31 Oct 2026. `www` 301 to the bare name.
- Main checker live at `73d2565` since 21 Nov 2026 00:47 UTC (pinned source SHA in `/docker/bikemotcheck/docker-compose.yml`; rollback file `docker-compose.yml.before-navfix-20261121-*` beside it). `/healthz` shows `"commit":"dev"` on this path, the image path below will carry the real commit.
- Rule 8 (owner, 20 Nov 2026): prices shown plain, £3.99 and £11.99, no struck "standard" prices (they were never charged). When payment is switched on, the tick shows only a small "Terms and conditions" link; the 14 day clause is in `/terms#cancel` and `/refunds#cancel`. Phones: the header no longer widens the page (was 459px at 375). Proof: `docs/screenshots/rule8/` at 375 and 1280.
- Guides at https://bikemotcheckuk.cloud/guides/ (200), served by a separate static container `motguides`.
- 5 Dec 2026 audit (Manager): home title now starts "Bike MOT Check"; new pages `/motorbike-mot-check` and `/motorcycle-mot-history`, linked from the home page, the footer and the sitemap. The personal name and place are gone from the footer, the Organization schema and the guides (author is now the MOT Check UK team). The company line reads "trading name of JAGAT IT UK LTD, registered in England and Wales, company number 17474995", with the same registered office. The home card no longer says the £3.99 report covers finance, theft and write off while payment is off. `www` 301 and a self canonical on every page were already live. `/healthz` reads `BUILD_COMMIT`, so it shows the real commit only once the main checker runs from the image path (M3); on the hPanel path it says "dev".

## How it deploys
- Live 12 Dec 2026: box on the image path (/root/bikemotcheck, env written by the Manager with ops/box-setup.sh), image ca10b27 deployed by image-web dispatch, webhook we_1UltKaBVCyX961Fp1CSpD9YG enabled on GB (unsigned 400, wrong signature 400, signed 200), SHOP_OPEN=1 (backup .env.before-shopopen-20261212). Walked at 375 and 1280 to live Stripe pages (cs_live_, £3.99; pack £9.99 read back from Stripe), no payment.
- Main checker: image path (from the step above). GitHub `image-web.yml` (tests, build, smoke with no supplier call, push to ghcr.io/jagat-it-uk-ltd/veh-bike-mot-check), dispatch on main ships to the box through deploy-offbox.sh into `/root/bikemotcheck` (docker-compose.web.yml, .env, data/ volume owned by uid 1000). The old hPanel compose in `/docker/bikemotcheck` is the rollback.
- Guides: GitHub `image.yml` on push to `main` (only when guide files change) to `ghcr.io/jagat-it-uk-ltd/veh-bike-mot-check-guides`, `mem_limit: 64m`.

## Money
Off since 25 Dec 2026, until Experian approves this site (see the top). When on: the shared GB Stripe account, with `SHOP_OPEN=1`. Env names on the box: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, HISTORY_API_KEY, HISTORY_ENDPOINT, ICO_NUMBER, SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM, SHOP_OPEN, DVSA_*. `/healthz` shows paid orders, pence taken and supplier calls.

## RAM on the box
RAM age 6 MiB (main checker, box docker stats 29 Oct), pore 10 MiB (21 Nov, minutes after the restart; the container installs curl and fetches its files at start). Guides under 1 MiB. Already plain Node, so the slim recipe has nothing left to cut here.

## Session
Owner: Manager (15 Dec 2026). The old "Bike MOT Check (veh-bike-mot-check)" session no longer exists; the Manager and its subagents build here.

## Next steps
1. Get this site named in One Auto's written Experian approval, then the pull request described at the top.
2. Read the One Auto balance and top up when it runs low (R, dashboard sign in). Not needed while the sale is paused.
3. GEO: llms.txt is live. The Product/Offer JSON-LD on /history-check is gone while the sale is paused. 15 Dec 2026: every Offer also carries shippingDetails (0 GBP, 0 day handling and transit, GB) and hasMerchantReturnPolicy (MerchantReturnNotPermitted, GB) for the 14 Dec Search Console Product and Merchant listing issues; `test/approval.test.js` fails if any of the 3 Offers lose them or a rating/review appears (none are real, so none are added), and the image-web smoke fails if any Offer shows while the sale is paused. R presses "Validate fix" in Search Console (R-TODO); next, comparison articles in the guides pointing at /history-check.
4. The server address is still in this public repo's git history; clearing it needs a history rewrite, which is R's call.

## 17 Dec 2026, sales push (Manager subagent)
- Numbers before: 0 paid orders (/healthz), Google 0 clicks from 337 impressions in 30 days.
- What blocked a sale: on the free result the pay button sat 6499 px down at 375 (about eight phone screens) and 5993 px at 1280. The free card stacked five stat tiles, flags, chart and ULEZ first, and two full-width blurred pages came before the hooks.
- PR 32 (live 9833836): free answer card, then the locked block (quick read, two small blurred pages side by side, locked buttons, 5 hooks, pay box), then flags, chart, ULEZ, full history. Pay button now 2834 px at 375, 2133 px at 1280. Home sub line says who it is for. Price and checkout unchanged.
- PR 33 (live 3571bc2): titles and first lines answer "bike MOT check free", "motorbike MOT history check", "check motorcycle history UK"; FAQ and llms.txt answers; /refunds in the sitemap. IndexNow: 40 sitemap URLs sent, api.indexnow.org 200, Bing 200, Yandex 202.
- Links in: a bike line on the free result and lower home of veh-mot-check (PR 81), veh-car-check (PR 55), web-mileagecheck (PR 54), web-servicehistory (PR 46), all live.
- Crawl of every sitemap URL and every internal link: no 404.
- Not proven: a real buyer paying (no live checkout was opened in this walk, by rule). Header brand: renamed, see 17 Dec rename below.

## 17 Dec 2026, brand rename (R said yes)
- Brand is now "Bike MOT Check UK" everywhere: header, titles, og:site_name, schema.org Organization/WebSite/Brand, footer trading line, Terms, Privacy, Refunds, Data sources, guides, llms.txt, manifest (short name "Bike MOT Check"), receipt email fallback sender, PDF report, Stripe Checkout display name per session. GEO titles kept. Price and checkout logic unchanged.
- The Stripe account itself is the shared GB account (acct_1Uje6rBVCyX961Fp); its account-level name is set by the Manager, not here.

## 18 Dec 2026, price on the home page (R withdrew "price only at the pay step")
- Home shows the real price from shop.PLANS: a highlighted £3.99 line under the trust badges, the card button reads "Get the full bike history report, £3.99", pack prices under it. Shown only while the shop is open.
- Home JSON-LD now carries the same report Product as /history-check (one Offer per plan: 3.99, 9.99, 14.99 GBP, InStock, url /history-check), placed first. The free WebApplication Offer (0) stays, since the MOT check is free. Checkout and prices unchanged.

## Rules
Read `CLAUDE.md`, `AI.md` and `README.md` first. Rules source is JAGAT-IT-UK-LTD/ai-memory `CHARTER.md`.

Last updated: 18 Dec 2026.

## 18 Dec 2026: split result (R), on /preview/split/REG, off on /check/REG
MOT result left, full report panel right (not blurred): `lib/shop.js` `splitPanel`, `client.js` SPLIT, one flag `SPLIT_RESULT` in `lib/flags.js` (false). Packs 3 and 5 are live; 10 and 25 are drafts in docs/PACK-PRICES-DRAFT.md.
