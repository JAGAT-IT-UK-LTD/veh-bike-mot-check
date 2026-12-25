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

  console.log('\nAllows exactly once for a paid single report.');
  sessions.cs_live_one = paidSession('cs_live_one', 'single');
  var first = await look('cs_live_one');
  ok('first lookup answers from the (stubbed) supplier', first.status === 'ok' && sent.length === 1, JSON.stringify(first).slice(0, 120));
  var again = await look('cs_live_one');
  ok('the second use of the same session is refused', again.status === 'used_up', JSON.stringify(again));
  ok('still one supplier request', sent.length === 1, sent);
  ok('the claim is a row in orders.db', store.claimPaidCall('cs_live_one#1', 'oneauto') === false);

  console.log('\nA bundle of three: k = 1..3, never a fourth.');
  sessions.cs_live_three = paidSession('cs_live_three', 'three');
  var got = [];
  for (var k = 0; k < 4; k++) got.push((await look('cs_live_three')).status);
  ok('three lookups, then used up', got.join(',') === 'ok,ok,ok,used_up', got);
  ok('three more supplier requests, four in all', sent.length === 4, sent.length);
  var beyond = await guard.assertPaidCallAllowed({ supplier: 'oneauto', stripeSessionId: 'cs_live_three', unit: 4 }).then(function(){ return 'allowed'; }, function(e){ return e.message; });
  ok('unit 4 on a three pack is refused', /unit beyond/.test(beyond), beyond);
  var reuse = await guard.assertPaidCallAllowed({ supplier: 'oneauto', stripeSessionId: 'cs_live_three', unit: 2 }).then(function(){ return 'allowed'; }, function(e){ return e.message; });
  ok('unit 2 again is refused', /already used/.test(reuse), reuse);

  console.log('\nThe claim is taken before the request, so a failed request cannot be retried for free.');
  sessions.cs_live_crash = paidSession('cs_live_crash', 'single');
  failNext = true;
  var crashed = await look('cs_live_crash');
  var retry = await look('cs_live_crash');
  ok('the failed request is an error, the retry is refused', crashed.status === 'error' && retry.status === 'used_up', crashed.status + ' ' + retry.status);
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
