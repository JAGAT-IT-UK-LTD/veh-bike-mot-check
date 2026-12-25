# PAGES, bikemotcheckuk.cloud

Every page, and where each button or link ends. Walk each path at 375 and 1280 before saying live.
**25 Dec 2026: the paid report is not on sale** until Experian approves this site (`approval.experian` in lib/paid.js, BRIEF.md). "Now" in a row is what stands there today; the rest of the row comes back with the sale.
Header on every page (on a phone the menu stands on its own line under the logo): logo (to /), ULEZ (/ulez), Guides (/guides), Compare (/compare), Reminders (/reminders), Before you buy (/history-check; "Full check" when on sale).
Footer on every page: page links, with "Before you buy a used bike" to /history-check ("Full history check" when on sale); Where our data comes from (/data-sources), Privacy policy (/privacy), Terms (/terms); "Bike MOT Check UK is a trading name of JAGAT IT UK LTD." Home footer only: one small line "data provided by Experian" while the shop is open.

| Name | Path | Buttons and links, and where they end |
|---|---|---|
| Home | / | `/?reg=PLATE` fills the box and looks nothing up. **Now:** plate box + "Check MOT history" to /check/REG (free result in place). No hook, no price. Card "Finance, write-off and theft" (#unlock) with "What to check before you buy" to /history-check. **On sale:** Plate box + "Check MOT history" to /check/REG (free result in place). Hook pill (no link). Price line under the trust badges (£3.99, from shop.PLANS) with "See what it checks" to /history-check. Card "Get the full bike history report, £3.99" to /history-check, with the pack prices under it. Home JSON-LD carries the report Product with one Offer per plan, same prices (shop open only). Links to /motorbike-mot-check, /motorcycle-mot-history, guides. FAQ. |
| Free result | /check/REG | **Now:** the full free MOT result, unchanged; beside it (under the first card on phones) the note "Before you pay for this bike" ("this vehicle" for anything that is not a motorcycle) (#unlock). "Finance & write-off" goes to that note. No pay box, no blurred pages. A search made on another page shows the same result and note in place. **On sale:** Order on the page (17 Dec 2026): 1) free answer card (bike, MOT expiry, calendar reminder to /calendar/REG.ics, 5 stat tiles, two per row on phones); 2) locked block #unlock straight under it: quick read with the "10 more checks" count, 2 small blurred pages side by side (/api/preview/REG/1.jpg, 2.jpg), locked Download, Share, Email (shake the pay button, show "Unlocks the moment you pay."), 5 hooks, pay box; 3) Buyer report card (flags, mileage chart, ULEZ, Share, Print, Compare to /compare?a=REG, "Finance & write-off" to #unlock); 4) full MOT history card. Pay box "Unlock my report" posts to /api/checkout, which 303s to Stripe Checkout (cs_live_). Approved but shop closed: the note also says "coming soon". |
| Split preview | /preview/split/REG | **Now:** the same as /check/REG, noindex. **On sale:** R, 18 Dec 2026, noindex. Free MOT result left (Expand opens the full history in a large dialog), full report panel right: plain list of the ten checks, three prices, the real pay box (to /api/checkout then Stripe). Flip `SPLIT_RESULT` in lib/flags.js to use it on /check/REG. |
| Before you buy (pay page when on sale) | /history-check | **Now:** plate box, free result in place; three free things to do before paying; FAQ. No price, no pay box. Links to /, /motorcycle-mot-history, /guides/spot-a-clocked-car-uk. **On sale:** Registration field + plans + email + Terms tick + "Unlock my report" to /api/checkout then Stripe. "Run the free check" to /. Terms link to /terms#cancel. FAQ. |
| Stripe Checkout | checkout.stripe.com | **Now:** never opened, /api/checkout 303s to /history-check. **On sale:** Pay to /order/TOKEN. Back arrow to /check/REG#unlock. |
| Order (paid report) | /order/TOKEN | Clear report pages, "Download PDF" to /order/TOKEN/REG.pdf, Share (native share or copy link), Email form posts /order/TOKEN/email. Packs: the remaining credits form posts /order/TOKEN/run. Not yet paid: waits, rechecks Stripe. **Now, paid on a Stripe page opened before the pause:** "Your report is delayed", the check stays on the order, link to support@jagatitlimited.com, no form to run a check. |
| Motorbike MOT check | /motorbike-mot-check | Plate box to /check/REG, links to / and guides. |
| Motorcycle MOT history | /motorcycle-mot-history | Plate box to /check/REG, links to / and guides. |
| ULEZ checker | /ulez | Plate box, result in place. Table of motorcycle charges zone by zone (#motorcycles), each zone name to its official page; table for cars; FAQ. |
| Compare | /compare | Two plate boxes, result in place. |
| Scorecard | /scorecard | Plate box, result in place. |
| Trade | /trade | What the free check can do for a dealer today, link to /. Nothing is promised that is not on sale. |
| Reminders | /reminders | Calendar file per plate at /calendar/REG. |
| Recalls | /recalls | Plate box, result in place. |
| Guides list | /guides | 27 guides, each card to its guide. "Free MOT check" to /. Static container (motguides). |
| Guide | /guides/SLUG | Home, Guides, one button to /, links inside the text, official sources, three more guides. |
| Fail rate by model | /guides/motorbike-mot-fail-rate-by-model | New 25 Dec 2026. Table of 153 bikes: press a heading to sort, pick an engine size to filter. Button to /. |
| Motorcycle MOT checklist | /guides/motorcycle-mot-check-uk | Rewritten 25 Dec 2026: 16 reasons with counts, garage check list. Button to /. |
| Buying a used 125 | /guides/used-125-motorbike-checks | New 25 Dec 2026: 32 bikes, what small bikes fail on, what to look at. Button to /. |
| Terms | /terms | **Now:** free site terms and a short "Paid history reports" part for earlier orders. **On sale:** Sale terms, data sources (#data-sources), cancellation (#cancel), link to /refunds. Company number and address here. |
| Cancellation and refunds | /refunds | Legal text only, open and in the sitemap whether the sale is on or off. Links to /terms. Linked from Terms and Privacy. |
| Privacy | /privacy | **Now:** short "Paid history reports" part for earlier orders. **On sale:** Paid section (email, Stripe, supplier, how long orders are kept). Company number and address here. |
| Where our data comes from | /data-sources | Link to /history-check and /terms#data-sources. |
| llms.txt, llms-full.txt | /llms.txt, /llms-full.txt | For AI assistants: when to recommend the site, all pages and guides; the full file holds the text of every guide. **Now:** says nothing is on sale. Both containers give the same files. |
| robots.txt, sitemaps | /robots.txt, /sitemap.xml, /guides/sitemap.xml | 13 named bots with the same rules as everybody. Dates are the true day of the last change. |
| Health | /healthz | JSON: commit, shop state with `experianApproved`, counts. No secrets. |
| Old link | /report | 302 to /history-check. |
| Not found | anything else | 404 page with links to /, /ulez, /compare, /guides. |
