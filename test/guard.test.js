/*
 * The paid call guard (R, 14 Dec 2026: no one may spend money while testing). No network of any kind:
 * https.request and http.request are replaced before lib/paid.js is loaded, Stripe is a stub, the supplier
 * answer is the recorded fixture. The keys below are placeholders, never sent anywhere.
 *
 *   node test/guard.test.js
 */
'use strict';
var fs = require('fs');
var os = require('os');
var path = require('path');
var EventEmitter = require('events');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'bmc-guard-'));
process.env.HISTORY_API_KEY = 'placeholder';
process.env.HISTORY_ENDPOINT = 'https://example.invalid/check?vrm={REG}';

var sent = [], answer = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'oneauto-autocheck.sample.json'), 'utf8')), failNext = false;
function fakeRequest(opts, cb){
  sent.push(opts.hostname + opts.path);
  var req = new EventEmitter();
  req.setTimeout = function(){}; req.destroy = function(){};
  req.end = function(){ setImmediate(function(){
    if (failNext) { failNext = false; return req.emit('error', new Error('socket hang up')); }
    var res = new EventEmitter(); res.statusCode = 200; cb(res);
    res.emit('data', Buffer.from(JSON.stringify(answer))); res.emit('end');
  }); };
  return req;
}
require('https').request = fakeRequest;
require('http').request = fakeRequest;

var store = require('../lib/store');
var paid = require('../lib/paid');
paid.approval.experian = true; /* in this process only: the guard behind it is what is tested here, test/approval.test.js tests the approval */
var shop = require('../lib/shop');
var sessions = {};
function stripeReq(method, p){
  var m = /^\/v1\/checkout\/sessions\/([^/?]+)$/.exec(p);
  if (method !== 'GET' || !m) return Promise.reject(new Error('unexpected Stripe call ' + p));
  var s = sessions[decodeURIComponent(m[1])];
  return s ? Promise.resolve({ status: 200, json: s }) : Promise.reject(new Error('Stripe down'));
}
shop.init({ stripeReq: stripeReq, lookup: function(){ return Promise.resolve(null); }, esc: String, SITE: 'http://test', STRIPE_KEY: '', STRIPE_TEST_MODE: true });
var guard = require('../lib/guard');

function paidSession(id, plan){ return { id: id, livemode: true, status: 'complete', payment_status: 'paid', metadata: { site: 'bikemotcheck', plan: plan || 'single' } }; }
var FLAGS = ['CI', 'GITHUB_ACTIONS', 'VITEST', 'JEST_WORKER_ID', 'NODE_TEST_CONTEXT', 'PAID_CALLS_DISABLED'];
var saved = {}; FLAGS.concat('NODE_ENV').forEach(function(k){ saved[k] = process.env[k]; });
function asProduction(){ FLAGS.forEach(function(k){ delete process.env[k]; }); process.env.NODE_ENV = 'production'; }
function restore(){ Object.keys(saved).forEach(function(k){ if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }); }

var failed = 0;
function ok(label, pass, saw) {
  if (pass) { console.log('  pass  ' + label); return; }
  failed++; console.log('  FAIL  ' + label + (saw === undefined ? '' : '\n        saw: ' + String(saw).slice(0, 200)));
}
/* the stored order behind a session: the guard refuses without one */
function stored(sid, plan){ var t = store.createOrder({ plan: plan, credits: { single: 1, three: 3 }[plan], reg: 'H220COU', email: null, amount: 399, test: false }); store.setSid(t, sid); store.markPaid(t, null); return t; }
function claims(sid){ return store.open().prepare("SELECT claim FROM paid_claims WHERE claim LIKE ? ORDER BY claim").all(sid + '#%').map(function(r){ return r.claim; }).join(','); }
function look(sid){ return paid.historyLookup('H220COU', sid); }

(async function(){
  console.log('\nRefuses outside production.');
  sessions.cs_live_a1 = paidSession('cs_live_a1');
  var cases = [['NODE_ENV=test', function(){ process.env.NODE_ENV = 'test'; }], ['CI set', function(){ process.env.CI = 'true'; }],
    ['GITHUB_ACTIONS set', function(){ process.env.GITHUB_ACTIONS = 'true'; }], ['NODE_TEST_CONTEXT set', function(){ process.env.NODE_TEST_CONTEXT = 'child'; }],
    ['PAID_CALLS_DISABLED=1', function(){ process.env.PAID_CALLS_DISABLED = '1'; }]];
  for (var i = 0; i < cases.length; i++) {
    asProduction(); cases[i][1]();
    var r = await look('cs_live_a1'); restore();
    ok('refused with ' + cases[i][0], r.status === 'refused', JSON.stringify(r));
  }
  ok('nothing sent to the supplier', sent.length === 0, sent);

  console.log('\nRefuses a missing, test, unpaid, open or foreign session, and an unreachable Stripe.');
  asProduction();
  sessions.cs_live_unpaid = Object.assign(paidSession('cs_live_unpaid'), { payment_status: 'unpaid' });
  sessions.cs_live_open = Object.assign(paidSession('cs_live_open'), { status: 'open', payment_status: 'unpaid' });
  sessions.cs_live_notlive = Object.assign(paidSession('cs_live_notlive'), { livemode: false });
  sessions.cs_live_other = Object.assign(paidSession('cs_live_other'), { metadata: { site: 'motorquote', plan: 'single' } });
  var bad = [undefined, '', 'cs_test_b1', 'x', 'cs_live_unpaid', 'cs_live_open', 'cs_live_notlive', 'cs_live_other', 'cs_live_stripe_down'];
  for (var j = 0; j < bad.length; j++) { var rb = await look(bad[j]); ok('refused: ' + JSON.stringify(bad[j]), rb.status === 'refused', JSON.stringify(rb)); }
  ok('nothing sent to the supplier', sent.length === 0, sent);

  console.log('\nOne report for a paid single, then no more.');
  sessions.cs_live_noorder = paidSession('cs_live_noorder', 'single');
  var none = await look('cs_live_noorder');
  ok('a paid session with no stored order is refused', none.status === 'refused' && sent.length === 0, JSON.stringify(none));
  sessions.cs_live_one = paidSession('cs_live_one', 'single');
  var one = stored('cs_live_one', 'single');
  var first = await look('cs_live_one');
  ok('first lookup answers from the (stubbed) supplier', first.status === 'ok' && sent.length === 1, JSON.stringify(first).slice(0, 120));
  store.saveReport(one, 'H220COU', first.result, null);
  var again = await look('cs_live_one');
  ok('once the report is stored the same session is refused', again.status === 'used_up', JSON.stringify(again));
  ok('still one supplier request', sent.length === 1, sent);
  ok('the try is a row in orders.db', claims('cs_live_one') === 'cs_live_one#1', claims('cs_live_one'));

  console.log('\nA bundle of three: three reports, never a fourth.');
  sessions.cs_live_three = paidSession('cs_live_three', 'three');
  var three = stored('cs_live_three', 'three'), got = [];
  for (var k = 0; k < 4; k++) { var g = await look('cs_live_three'); got.push(g.status); if (g.status === 'ok') store.saveReport(three, 'AB' + k, g.result, null); }
  ok('three lookups, then used up', got.join(',') === 'ok,ok,ok,used_up', got);
  ok('three more supplier requests, four in all', sent.length === 4, sent.length);
  sessions.cs_live_small = paidSession('cs_live_small', 'single'); /* Stripe says one, the row says three: the smaller counts */
  var small = stored('cs_live_small', 'three');
  store.saveReport(small, 'AB1', (await look('cs_live_small')).result, null);
  ok('never more than Stripe says was bought', (await look('cs_live_small')).status === 'used_up' && sent.length === 5, sent.length);

  console.log('\nThe try is taken before the request. A dropped line does not use the report up, and it stops after three.');
  sessions.cs_live_crash = paidSession('cs_live_crash', 'single');
  var crash = stored('cs_live_crash', 'single'), saw = [];
  for (var c = 0; c < 5; c++) { failNext = c < 3; saw.push((await look('cs_live_crash')).status); }
  ok('three errors, then refused, with nothing more sent', saw.join(',') === 'error,error,error,tries_used,tries_used' && sent.length === 8, saw + ' sent ' + sent.length);
  ok('the credit was never used', store.getOrder(crash).used === 0 && store.getOrder(crash).calls === 3);
  sessions.cs_live_both = paidSession('cs_live_both', 'three'); stored('cs_live_both', 'three');
  var both = await Promise.all([look('cs_live_both'), look('cs_live_both')]);
  ok('two at the same moment for one payment: one is sent', both.map(function(x){ return x.status; }).sort().join() === 'ok,refused' && sent.length === 9, sent.length);
  sessions.cs_live_back = paidSession('cs_live_back', 'three');
  store.markRefunded(stored('cs_live_back', 'three'));
  ok('a refunded payment is refused, though Stripe still calls it paid', (await look('cs_live_back')).status === 'refunded' && sent.length === 9, sent.length);
  restore();

  console.log('\nStatic: only lib/paid.js reaches the supplier, and only through the guard.');
  var root = path.join(__dirname, '..'), files = [];
  (function walk(d){ fs.readdirSync(d, { withFileTypes: true }).forEach(function(e){
    if (/^(node_modules|\.git|test|data)$/.test(e.name)) return;
    var f = path.join(d, e.name);
    if (e.isDirectory()) walk(f); else if (/\.(js|sh|yml)$/.test(e.name)) files.push(f);
  }); })(root);
  var HOSTS = /oneautoapi|ukvehicledata|vehicledataglobal|marketcheck|clearwatt/i, SUPPLIER = /HISTORY_(API_KEY|ENDPOINT|KEY_HEADER)/;
  var offenders = files.filter(function(f){
    if (path.relative(root, f) === path.join('lib', 'paid.js')) return false;
    var src = fs.readFileSync(f, 'utf8');
    if (/\.(sh|yml)$/.test(f)) return HOSTS.test(src);
    return HOSTS.test(src) || SUPPLIER.test(src);
  }).map(function(f){ return path.relative(root, f); });
  ok('no other code file names the supplier host or its key and endpoint', offenders.length === 0, offenders);
  var src = fs.readFileSync(path.join(root, 'lib', 'paid.js'), 'utf8');
  ok('lib/paid.js names no supplier host (the endpoint comes from the box env)', !HOSTS.test(src));
  ok('supplierRequest is defined once and called once', (src.match(/supplierRequest\(/g) || []).length === 2);
  var hl = src.slice(src.indexOf('function historyLookup'));
  ok('historyLookup asks the guard before supplierRequest', hl.indexOf('guard.assertPaidCallAllowed(') > 0 && hl.indexOf('guard.assertPaidCallAllowed(') < hl.indexOf('supplierRequest('));
  ok('getJson is reached only from supplierRequest', (src.match(/getJson\(/g) || []).length === 2 && src.indexOf('return getJson(') > src.indexOf('function supplierRequest'));

  console.log('\n' + (failed ? 'guard.test  ' + failed + ' failed.' : 'guard.test  all passed.'));
  process.exit(failed ? 1 : 0);
})().catch(function(e){ console.error(e); process.exit(1); });
