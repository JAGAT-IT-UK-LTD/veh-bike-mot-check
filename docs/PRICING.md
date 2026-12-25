# Pricing and margin, bike history report

**Not on sale since 25 Dec 2026**, until Experian approves this site (BRIEF.md). These are the prices for when it is.

R, 12 Dec 2026: "R ALSO BUNDLE SEARCH O SELL DIO PRICE PROFIT RHEKE SET KORE DIO AMAR YES ACHE".
Manager confirmed the prices the same day: £3.99 one report, £9.99 for 3, £14.99 for 5.

## Cost of one report
- One Auto API, Experian AutoCheck v3: £2.00 a lookup (PrePay price sheet, One Auto email 7 Sep 2026) plus 20% VAT = **£2.40**. JAGAT IT UK LTD is not VAT registered, so the VAT is a cost and our prices carry no VAT.
- DVSA MOT history: free.
- Stripe UK cards: 1.5% + 20p. Worst case (non UK card): 3.25% + 20p.

## Margin per sale
| Plan | Price | Lookups | Stripe UK | Profit UK card | Stripe worst | Profit worst |
|---|---|---|---|---|---|---|
| 1 report | £3.99 | 1 | £0.26 | **£1.33** | £0.33 | **£1.26** |
| 3 reports | £9.99 | 3 | £0.35 | **£2.44** | £0.52 | **£2.27** |
| 5 reports | £14.99 | 5 | £0.42 | **£2.57** | £0.69 | **£2.30** |

Pack profits assume every credit is used. Unused credits cost nothing, so a pack never makes less than the table.

## Guards in code (lib/shop.js)
- The supplier is called only for a paid credit, once per (order, registration). A second click on the same plate reads the stored report.
- A lookup that finds no vehicle, or an error, does not use the credit. The supplier is still called at most as many times as the plan bought (1, 3 or 5): `lib/guard.js` claims `<sessionId>#<k>` before each call (R, 14 Dec 2026).
- If One Auto refuses the account (401, 402, 403, no credit, service not enabled), the shop latches closed (`supplier_off` in the store) and the pay box says the report is coming soon. The free MOT check carries on.
- `SHOP_OPEN=1` in the box env opens the shop only when `approval.experian` in `lib/paid.js` is true as well (25 Dec 2026, false now). Set by the Manager once the box keys are in place. Never prove it with a real lookup (R, 14 Dec 2026: no paid call while testing).
- No test, smoke or deploy step calls the supplier. Tests use recorded files in `test/fixtures/`.

## Hook lines (SALES-HOOKS), and where each fact comes from
Above every pay box, 5 lines:
1. Outstanding finance or a write-off can cost you the whole price of the bike. (Finance stays with the bike; a write-off cuts its value. General fact, no number claimed.)
2. 10 history checks the MOT record cannot show, in one report. (Count of paid sections in `report/model.js`.)
3. We have already read N MOT tests for this bike. (N is the real count from the DVSA record for that plate; on /history-check without a result the line says checks run live.)
4. A bike MOT costs up to £29.65 and checks none of this. This report is £3.99. (£29.65 is the legal maximum motorcycle MOT fee, gov.uk.)
5. Sellers do not have to tell you. Check before you pay the deposit.

Home first screen: one pill under the title, "A clean MOT does not show finance or a write-off." No price on the home page.
No guarantee or refund words in any sales text (tested in `test/paid.test.js`).
