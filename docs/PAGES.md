# PAGES, bikemotcheckuk.cloud

Every page, and where each button or link ends. Walk each path at 375 and 1280 before saying live.
Header on every page: logo (to /), ULEZ (/ulez), Guides (/guides), Compare (/compare), Reminders (/reminders), Full check (/history-check).
Footer on every page: Where our data comes from (/data-sources), Privacy policy (/privacy), Terms (/terms); "Bike MOT Check UK is a trading name of JAGAT IT UK LTD." Home footer only: one small line "data provided by Experian" while the shop is open.

| Name | Path | Buttons and links, and where they end |
|---|---|---|
| Home | / | Plate box + "Check MOT history" to /check/REG (free result in place). Hook pill (no link). Price line under the trust badges (£3.99, from shop.PLANS) with "See what it checks" to /history-check. Card "Get the full bike history report, £3.99" to /history-check, with the pack prices under it. Home JSON-LD carries the report Product with one Offer per plan, same prices (shop open only). Links to /motorbike-mot-check, /motorcycle-mot-history, guides. FAQ. |
| Free result | /check/REG | Order on the page (17 Dec 2026): 1) free answer card (bike, MOT expiry, calendar reminder to /calendar/REG.ics, 5 stat tiles, two per row on phones); 2) locked block #unlock straight under it: quick read with the "10 more checks" count, 2 small blurred pages side by side (/api/preview/REG/1.jpg, 2.jpg), locked Download, Share, Email (shake the pay button, show "Unlocks the moment you pay."), 5 hooks, pay box; 3) Buyer report card (flags, mileage chart, ULEZ, Share, Print, Compare to /compare?a=REG, "Finance & write-off check" to #unlock); 4) full MOT history card. Pay box "Unlock my report" posts to /api/checkout, which 303s to Stripe Checkout (cs_live_). Shop closed: pay box says "coming soon". |
| Split preview | /preview/split/REG | R, 18 Dec 2026, noindex. Free MOT result left (Expand opens the full history in a large dialog), full report panel right: plain list of the ten checks, three prices, the real pay box (to /api/checkout then Stripe). Flip `SPLIT_RESULT` in lib/flags.js to use it on /check/REG. |
| Full report pay page | /history-check | Registration field + plans + email + Terms tick + "Unlock my report" to /api/checkout then Stripe. "Run the free check" to /. Terms link to /terms#cancel. FAQ. |
| Stripe Checkout | checkout.stripe.com | Pay to /order/TOKEN. Back arrow to /check/REG#unlock. |
| Order (paid report) | /order/TOKEN | Clear report pages, "Download PDF" to /order/TOKEN/REG.pdf, Share (native share or copy link), Email form posts /order/TOKEN/email. Packs: the remaining credits form posts /order/TOKEN/run. Not yet paid: waits, rechecks Stripe. |
| Motorbike MOT check | /motorbike-mot-check | Plate box to /check/REG, links to / and guides. |
| Motorcycle MOT history | /motorcycle-mot-history | Plate box to /check/REG, links to / and guides. |
| ULEZ checker | /ulez | Plate box, result in place. |
| Compare | /compare | Two plate boxes, result in place. |
| Scorecard | /scorecard | Plate box, result in place. |
| Trade | /trade | Information, link to /. |
| Reminders | /reminders | Calendar file per plate at /calendar/REG. |
| Recalls | /recalls | Plate box, result in place. |
| Guides | /guides/... | Static guides container (motguides). Links back to /. |
| Terms | /terms | Sale terms, data sources (#data-sources), cancellation (#cancel), link to /refunds. Company number and address here. |
| Cancellation and refunds | /refunds | Legal text only. Links to /terms. In the sitemap since 17 Dec 2026. |
| Privacy | /privacy | Paid section (email, Stripe, supplier, 12 months). Company number and address here. |
| Where our data comes from | /data-sources | Link to /history-check and /terms#data-sources. |
| llms.txt | /llms.txt | For AI answer engines: paid report and packs first. |
| Health | /healthz | JSON: commit, shop state, counts. No secrets. |
| Old link | /report | 302 to /history-check. |
| Not found | anything else | 404 page with links to /, /ulez, /compare, /guides. |
