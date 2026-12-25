/*
 * The pause of 25 Dec 2026. Experian data may be sold only on a site Experian has approved, and this site is not on the
 * approval of 22 Dec 2026, so `approval.experian` in lib/paid.js is false. While it is: nothing can be bought, nothing is
 * asked of the supplier whatever the env says, no page offers or prices a report, and somebody who pays on a Stripe page
 * opened before the pause stays stored as paid with the credit unused, and is told so.
 *
 *   node test/approval.test.js
 *
 * No network: https.request is replaced before anything loads, so each Stripe or supplier call is counted and answered
 * here. The pages are read from this process over 127.0.0.1. The keys only look real, they are made up below.
 */
'use strict';
var fs = require('fs');
var os = require('os');
var path = require('path');
var http = require('http');
var crypto = require('crypto');
var EventEmitter = require('events');

/* The box as it is: production, live looking keys, SHOP_OPEN=1. Only the approval is missing. */
['CI', 'GITHUB_ACTIONS', 'VITEST', 'JEST_WORKER_ID', 'NODE_TEST_CONTEXT', 'PAID_CALLS_DISABLED', 'SMTP_HOST'].forEach(function(k){ delete process.env[k]; });
process.env.NODE_ENV = 'production';
process.env.SHOP_OPEN = '1';
process.env.STRIPE_SECRET_KEY = 'sk_' + 'live_' + 'x'.repeat(24);
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_' + 'x'.repeat(24);
process.env.HISTORY_API_KEY = 'x'.repeat(40);
process.env.HISTORY_ENDPOINT = 'https://supplier.invalid/check?vrm={REG}';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'bmc-approval-'));
process.env.DEV_DVSA_FIXTURE = path.join(__dirname, 'fixtures', 'dvsa-bike.sample.json');

var sent = [], sessions = {};
var supplierAnswer = fs.readFileSync(path.join(__dirname, 'fixtures', 'oneauto-autocheck.sample.json'), 'utf8');
require('https').request = function(o, cb){
  sent.push(o.method + ' ' + o.hostname + o.path);
  var req = new EventEmitter();
  req.setTimeout = function(){}; req.destroy = function(){};
  req.end = function(){ setImmediate(function(){
    var m = /^\/v1\/checkout\/sessions\/(\w+)$/.exec(o.path);
    var body = o.hostname === 'supplier.invalid' ? supplierAnswer
      : JSON.stringify(m ? sessions[m[1]] : { id: 'cs_live_new', url: 'https://checkout.stripe.com/c/pay/cs_live_new' });
    var res = new EventEmitter(); res.statusCode = 200; cb(res);
    res.emit('data', Buffer.from(body)); res.emit('end');
  }); };
  return req;
};

var app = require('../server.js');
var paid = require('../lib/paid');
var shop = require('../lib/shop');
var store = require('../lib/store');

var failed = 0, logs = [], print = console.log;
console.log = function(s){ logs.push(String(s)); };
function ok(label, pass, saw) {
  if (pass) { print('  pass  ' + label); return; }
  failed++; print('  FAIL  ' + label + (saw === undefined ? '' : '\n        saw: ' + String(saw).slice(0, 300)));
}
function ask(method, p, body, headers){
  return new Promise(function(resolve, reject){
    var r = http.request({ host: '127.0.0.1', port: app.server.address().port, method: method, path: p, headers: headers || {} }, function(res){
      var c = [];
      res.on('data', function(d){ c.push(d); });
      res.on('end', function(){ resolve({ status: res.statusCode, to: res.headers.location || '', text: Buffer.concat(c).toString('utf8') }); });
    });
    r.on('error', reject);
    r.end(body || '');
  });
}
function count(table){ return store.open().prepare('SELECT COUNT(*) n FROM ' + table).get().n; }
function supplierCalls(){ return sent.filter(function(s){ return /supplier\.invalid/.test(s); }).length; }
function shopState(){ return ask('GET', '/healthz').then(function(r){ return JSON.parse(r.text).shop; }); }
function sitemap(){ return ask('GET', '/sitemap.xml').then(function(r){ return r.text.match(/<loc>[^<]+/g).map(function(l){ return new URL(l.slice(5)).pathname; }); }); }
function buy(){ return ask('POST', '/api/checkout', 'reg=H220COU&plan=single&email=buyer%40example.com&consent=yes', { 'Content-Type': 'application/x-www-form-urlencoded' }); }
function paidSession(id, token){ return { id: id, livemode: true, status: 'complete', payment_status: 'paid', metadata: { site: 'bikemotcheck', plan: 'single', token: token } }; }
/* An order as the site stored it before the pause, its Stripe page already open and now paid. */
function lateOrder(sid){
  var token = store.createOrder({ plan: 'single', credits: 1, reg: 'H220COU', email: 'buyer@example.com', amount: 399, test: false });
  store.setSid(token, sid); sessions[sid] = paidSession(sid, token);
  return token;
}
function stripeSays(sid){
  var body = JSON.stringify({ type: 'checkout.session.completed', data: { object: sessions[sid] } }), t = Math.floor(Date.now() / 1000);
  var sig = crypto.createHmac('sha256', process.env.STRIPE_WEBHOOK_SECRET).update(t + '.' + body).digest('hex');
  return ask('POST', '/api/stripe/webhook', body, { 'Stripe-Signature': 't=' + t + ',v1=' + sig }).then(function(r){
    return new Promise(function(done){ setTimeout(function(){ done(r); }, 100); }); /* the lookup runs after the 200 */
  });
}

var PRICE = /(^|[^0-9])(3|9|14)\.99/, OFFER = /"@type":\s*"(Offer|Product)"/;
var PROMISE = /coming soon|unlock (my|the|your)|get the full|instant pdf|straight after payment|full (bike )?history (report|check)|full check|about the full report/i;
var SOURCE = /Experian|One Auto/i;

(async function(){
  await new Promise(function(done){ app.server.listen(0, '127.0.0.1', done); });

  print('\nLive looking keys and SHOP_OPEN=1, no approval: nothing can be bought.');
  ok('the approval is off as shipped', paid.approval.experian === false);
  paid.approval.experian = false; /* the day it is approved only the line above changes, the shut shop stays tested */
  ok('the env says open, the shop is shut', shop.shopOpen() && paid.supplierConfigured() && shop.payOn() === false);
  var st = await shopState();
  ok('/healthz shows why: open, not approved, no pay', st.open === true && st.experianApproved === false && st.pay === false, JSON.stringify(st));
  var b = await buy();
  ok('POST /api/checkout goes back to /history-check', b.status === 303 && b.to === '/history-check', b.status + ' ' + b.to);
  ok('it never reaches Stripe and stores no order', sent.length === 0 && count('orders') === 0, sent.join(', ') + ' orders ' + count('orders'));

  print('\nThe last line of defence: the supplier request itself.');
  sessions.cs_live_direct = paidSession('cs_live_direct', 'x');
  var r = await paid.historyLookup('H220COU', 'cs_live_direct');
  ok('a paid live session is refused', r.status === 'refused' && !!r.detail, JSON.stringify(r).slice(0, 200));
  ok('before any network call, Stripe included', sent.length === 0, sent.join(', '));
  ok('and before the guard claims it, so the paid lookup is not lost', count('paid_claims') === 0);

  print('\nEvery page while the sale is off.');
  var urls = await sitemap();
  ok('/refunds stays open for anybody who paid earlier, and is in the sitemap', urls.indexOf('/refunds') > -1 && (await ask('GET', '/refunds')).status === 200);
  var pages = urls.concat(['/check/H220COU', '/preview/split/H220COU', '/api/locked/H220COU', '/api/locked/H220COU?split=1', '/llms.txt', '/app.js']);
  for (var i = 0; i < pages.length; i++) {
    var pg = await ask('GET', pages[i]);
    var bad = [PRICE, OFFER, PROMISE, SOURCE].map(function(x){ return x.exec(pg.text); }).filter(Boolean).map(function(m){ return m[0]; });
    ok(pages[i] + ' answers 200: no price, no Offer or Product, no promise, no supplier name', pg.status === 200 && !bad.length, pg.status + ' ' + bad.join(' | '));
  }
  var where = ['/', '/api/locked/H220COU', '/api/locked/H220COU?split=1', '/history-check'];
  for (var j = 0; j < where.length; j++) {
    var h = (await ask('GET', where[j])).text;
    ok(where[j] + ' says what the MOT record leaves out and what to do for free', /write-off/.test(h) && /theft/.test(h) && /V5C/.test(h) && /settlement letter/.test(h) && /frame and engine numbers/.test(h) && !/guarantee|refund|money back/i.test(h.replace(/<style>.*?<\/style>/, '')));
  }
  var places = [];
  for (var q of ['/', '/history-check', '/check/H220COU']) places.push(((await ask('GET', q)).text.match(/id="unlock"/g) || []).length);
  ok('the note stands once: in home and /history-check, and added beside the result on /check', places.join() === '1,1,0', places.join());
  ok('/history-check says plainly that no report is on sale', /do not sell a report on them at the moment/.test((await ask('GET', '/history-check')).text));
  ok('no blurred picture of a report nobody can buy', (await ask('GET', '/api/preview/H220COU/1.jpg')).status === 404);
  var mot = await ask('GET', '/api/mot?reg=H220COU');
  ok('the free MOT check still gives the whole record', mot.status === 200 && JSON.parse(mot.text).motTests.length > 5);

  print('\nSomebody pays on a Stripe page that was open before the pause.');
  var token = lateOrder('cs_live_late');
  logs = [];
  var w = await stripeSays('cs_live_late');
  var o = store.getOrder(token), ref = 'BMC-' + token.slice(0, 8).toUpperCase();
  ok('the signed webhook is accepted and the order is stored as paid', w.status === 200 && o.status === 'paid' && !!o.paid_at, w.status + ' ' + o.status);
  ok('the credit is unused: no lookup counted, no claim, no report', o.used === 0 && o.calls === 0 && count('paid_claims') === 0 && count('reports') === 0, JSON.stringify(o));
  ok('the log names the order that is waiting', logs.some(function(l){ return /^PAID ORDER WAITING/.test(l) && l.indexOf(ref) !== -1; }), logs.join(' / '));
  ok('the log carries no email address', !/@/.test(logs.join('')));
  var page;
  for (var k = 0; k < 4; k++) page = await ask('GET', '/order/' + token);
  ok('the order page says the report is delayed and gives the support address', page.status === 200 && /Your report is delayed/.test(page.text) && /support@jagatitlimited\.com/.test(page.text));
  ok('it does not claim a report was emailed, and offers no check to run', !/also emailed it/.test(page.text) && !/Run the full check/.test(page.text) && /Checks are paused/.test(page.text) && !PRICE.test(page.text));
  var run = await ask('POST', '/order/' + token + '/run', 'reg=AB12CDE');
  ok('trying another registration says the same', /Your report is delayed/.test(run.text));
  ok('opening it again and again uses nothing up', store.getOrder(token).calls === 0 && supplierCalls() === 0);
  var early = lateOrder('cs_live_early');
  var back = await ask('GET', '/order/' + early);
  ok('back from Stripe before the webhook: paid, and told the same', store.getOrder(early).status === 'paid' && /Your report is delayed/.test(back.text), back.status);

  print('\nThe switch alone turns it back on (set in this test only).');
  paid.approval.experian = true;
  sent.length = 0;
  st = await shopState();
  ok('the shop is open and /healthz says approved', shop.payOn() === true && st.pay === true && st.experianApproved === true, JSON.stringify(st));
  var sale = ['/', '/history-check'];
  for (var s = 0; s < sale.length; s++) {
    var sp = (await ask('GET', sale[s])).text;
    /* Search Console, 14 Dec 2026: each Offer needs delivery and return fields, and there are no ratings to show. */
    ok(sale[s] + ' has three priced Offers with delivery and return fields, no rating or review', ['3.99', '9.99', '14.99'].every(function(p){ return sp.indexOf('"price":"' + p + '"') !== -1; }) &&
      (sp.match(/"shippingDetails"/g) || []).length === 3 && (sp.match(/schema\.org\/MerchantReturnNotPermitted"/g) || []).length === 3 && !/"aggregateRating"|"@type":"Review"/.test(sp));
  }
  ok('/refunds answers and is in the sitemap', (await ask('GET', '/refunds')).status === 200 && (await sitemap()).indexOf('/refunds') !== -1);
  var again = await buy();
  ok('POST /api/checkout reaches Stripe, once', again.to === 'https://checkout.stripe.com/c/pay/cs_live_new' && sent.length === 1 && /^POST api\.stripe\.com/.test(sent[0]), sent.join(', '));
  var served = await ask('GET', '/order/' + token);
  ok('the order that waited gets its report, with one lookup', /H220COU/.test(served.text) && !/delayed/.test(served.text) && store.getOrder(token).used === 1 && supplierCalls() === 1, sent.join(', '));

  paid.approval.experian = false;
  var kept = await ask('GET', '/order/' + token);
  ok('and stays readable if the sale is paused again', kept.status === 200 && /H220COU/.test(kept.text) && !/delayed/.test(kept.text), kept.status);

  print('\n' + (failed ? 'approval.test  ' + failed + ' failed.' : 'approval.test  all passed.'));
  process.exit(failed ? 1 : 0);
})().catch(function(e){ console.error(e); process.exit(1); });
