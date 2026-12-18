# Pack prices, draft for R's approval (18 Dec 2026)

R asked for 1, 3, 10 and 25 check prices. Today 1, 3 and 5 are live (docs/PRICING.md, `lib/shop.js` PLANS). 10 and 25 do not exist. Nothing below marked DRAFT is live; no Stripe price was created. R says yes by name first.

Cost per check £2.40: One Auto £2.00 plus 20% VAT that we cannot reclaim (not VAT registered), from docs/PRICING.md. Stripe 20p + 1.5% once per payment.

| Pack | Price | Per check | Supplier cost | Stripe fee | Left for us | Margin | Status |
|---|---|---|---|---|---|---|---|
| 1 | £3.99 | £3.99 | £2.40 | £0.26 | £1.33 | 33% | live |
| 3 | £9.99 | £3.33 | £7.20 | £0.35 | £2.44 | 24% | live |
| 5 | £14.99 | £3.00 | £12.00 | £0.42 | £2.57 | 17% | live |
| 10 | £29.99 | £3.00 | £24.00 | £0.65 | £5.34 | 18% | DRAFT |
| 25 | £67.99 | £2.72 | £60.00 | £1.22 | £6.77 | 10% | DRAFT |

Margins thin out with size because the supplier cost per check is fixed. R may prefer to stop at 5. The 10 pack at £29.99 is the same per check as the 5 pack, so it only saves the buyer a second payment.
