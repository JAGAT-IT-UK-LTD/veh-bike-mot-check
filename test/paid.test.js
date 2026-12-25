/*
 * The locked flow and the order store, with no network: no Stripe call, no supplier call, no DVSA call.
 *
 *   node test/paid.test.js
 *
 * Fake keys make the shop "open" so the pay box renders; nothing here reaches any of them.
 */
'use strict';
var fs = require('fs');
var os = require('os');
var path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'bmc-test-'));
process.env.STRIPE_SECRET_KEY = 'sk_test_fake_for_render_only';
process.env.HISTORY_API_KEY = 'fake';
process.env.SHOP_OPEN = '1';
process.env.HISTORY_ENDPOINT = 'https://example.invalid/check?vrm={REG}';

var app = require('../server.js');
var shop = require('../lib/shop');
var store = require('../lib/store');
var model = require('../report/model');
/* The report is not on sale until Experian approves this site (lib/paid.js). On in this process only, to test the shop. */
require('../lib/paid').approval.experian = true;

var failed = 0;
function ok(label, pass, saw) {
  if (pass) { console.log('  pass  ' + label); return; }
  failed++; console.log('  FAIL  ' + label + (saw === undefined ? '' : '\n        saw: ' + String(saw).slice(0, 200)));
}
var dvsa = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'dvsa-bike.sample.json'), 'utf8'));
var real = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'oneauto-autocheck.sample.json'), 'utf8')).result;

(async function(){
  console.log('\nThe locked block under the free result.');
  var html = shop.lockedFragment('H220COU', dvsa);
  ok('the shop is open with keys present', shop.payOn() === true);
  process.env.SHOP_OPEN = '';
  ok('without SHOP_OPEN the shop stays closed', shop.payOn() === false && /coming soon/.test(shop.payBox('H220COU', false)));
  process.env.SHOP_OPEN = '1';
  ok('it shows the hedged quick read', /We are not certain\./.test(html));
  ok('it counts the locked checks', /10 more checks/.test(html));
  ok('it shows two blurred page pictures, never the PDF', (html.match(/\/api\/preview\/H220COU\/[12]\.jpg/g) || []).length === 2 && !/\.pdf/.test(html));
  ok('Download, Share and Email are locked buttons', (html.match(/js-locked/g) || []).length === 3);
  ok('five hook lines above the pay box', (html.match(/<li>/g) || []).length === 5 && html.indexOf('class="hooks"') < html.indexOf('class="paybox"'));
  ok('the pay box has price, Unlimited access, Terms tick and the button', /£3\.99/.test(html) && /Unlimited access/.test(html) && /name="consent" value="yes" required/.test(html) && /Unlock my report/.test(html));
  ok('the pay box posts, so the email never travels in a URL', /<form class="paybox" method="post"/.test(html));
  ok('no guarantee or refund words in the sales block', !/guarantee|refund|money back/i.test(html));
  ok('no source name before payment', !/Experian|One Auto|DVSA/i.test(html));
  ok('the proof line uses the real MOT test count', html.indexOf('<b class="calm">' + dvsa.motTests.length + ' MOT tests</b>') !== -1);
  var sp = shop.splitPanel('H220COU');
  ok('split panel: plain, no blurred pictures, no pdf', !/\/api\/preview\//.test(sp) && !/\.pdf/.test(sp) && !/lk-build/.test(sp));
  ok('split panel: all ten checks named, three prices, pay box with Terms tick', (sp.match(/<li>/g) || []).length === 10 && /£3\.99/.test(sp) && /£9\.99/.test(sp) && /£14\.99/.test(sp) && /name="consent" value="yes" required/.test(sp));
  ok('split panel: no guarantee or source words', !/guarantee|refund|money back|Experian|One Auto|DVSA/i.test(sp));
  ok('split flag is on (R 18 Dec)', require('../lib/flags').SPLIT_RESULT === true);

  console.log('\nThe Stripe checkout request.');
  var cp = shop.checkoutParams('H220COU', 'three', 'a'.repeat(32), 'buyer@example.com');
  ok('the buyer sees the brand, not the account name GB', cp['branding_settings[display_name]'] === 'Bike MOT Check UK');
  ok('no payment_method_types (the GB account refuses it)', !Object.keys(cp).some(function(k){ return /payment_method_types/.test(k); }));
  ok('the pack charges £9.99 and is tagged for this site', cp['line_items[0][price_data][unit_amount]'] === '999' && cp['metadata[site]'] === 'bikemotcheck');

  console.log('\nThe blurred preview is drawn on the server.');
  var t0 = Date.now();
  var pv = await require('../report/preview').reportPages(model.buildReport({ reg: 'H220COU', dvsa: dvsa, supplier: null }), { count: 2, blur: true });
  ok('two JPEG pages', pv.pages.length === 2 && pv.pages.every(function(b){ return b[0] === 0xff && b[1] === 0xd8; }));
  console.log('        (' + (Date.now() - t0) + ' ms, rss ' + Math.round(process.memoryUsage().rss / 1048576) + ' MiB)');

  console.log('\nThe order store: a credit and its report move together.');
  var token = store.createOrder({ plan: 'three', credits: 3, reg: 'H220COU', email: 'buyer@example.com', amount: 999, test: true });
  ok('a new order is pending', store.getOrder(token).status === 'pending');
  store.markPaid(token, null); store.markPaid(token, 'other@example.com');
  var o = store.getOrder(token);
  ok('marking paid twice is harmless and keeps the first email', o.status === 'paid' && o.email === 'buyer@example.com');
  store.saveReport(token, 'H220COU', real, dvsa); store.saveReport(token, 'H220COU', real, dvsa);
  ok('saving the same report twice uses one credit', store.getOrder(token).used === 1);
  ok('the report reads back', store.getReport(token, 'H220COU').supplier.finance_data_qty === 1);
  ok('a bad token finds nothing', store.getOrder('../../etc') === null);

  console.log('\nThe paid PDF.');
  var pdf = await require('../report/pdf').renderReportPdf(model.buildReport({ reg: 'H220COU', dvsa: dvsa, supplier: real }), { orderId: 'BMC-TEST', buyerEmail: 'buyer@example.com' });
  ok('a PDF comes out', pdf.slice(0, 5).toString() === '%PDF-');

  console.log('\n' + (failed ? 'paid.test  ' + failed + ' failed.' : 'paid.test  all passed.'));
  process.exit(failed ? 1 : 0);
})().catch(function(e){ console.error(e); process.exit(1); });
