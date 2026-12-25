/*
 * The site in this process with nothing outside it: https.request is replaced before anything loads, so every Stripe or
 * supplier call is counted and answered here, and every mail is caught in `mails`. The keys only look real, they are made
 * up below. Used by test/faults.test.js, test/doors.test.js and test/articles.test.js.
 *
 *   var H = require('./harness')();        the box as it is: live looking keys, SHOP_OPEN=1, no approval
 */
'use strict';
var fs = require('fs');
var os = require('os');
var path = require('path');
var http = require('http');
var crypto = require('crypto');
var EventEmitter = require('events');

module.exports = function(name){
  ['CI', 'GITHUB_ACTIONS', 'VITEST', 'JEST_WORKER_ID', 'NODE_TEST_CONTEXT', 'PAID_CALLS_DISABLED', 'SMTP_HOST'].forEach(function(k){ delete process.env[k]; });
  process.env.NODE_ENV = 'production';
  process.env.SHOP_OPEN = '1';
  process.env.STRIPE_SECRET_KEY = 'sk_' + 'live_' + 'x'.repeat(24);
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_' + 'x'.repeat(24);
  process.env.HISTORY_API_KEY = 'x'.repeat(40);
  process.env.HISTORY_ENDPOINT = 'https://supplier.invalid/check?vrm={REG}';
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'bmc-test-'));
  process.env.DEV_DVSA_FIXTURE = path.join(__dirname, 'fixtures', 'dvsa-bike.sample.json');

  var H = { sent: [], bodies: [], sessions: {}, mails: [], logs: [], failed: 0, supplier: [], mailFails: false, supplierDelay: 0 };
  var fixture = fs.readFileSync(path.join(__dirname, 'fixtures', 'oneauto-autocheck.sample.json'), 'utf8');
  var empty = fs.readFileSync(path.join(__dirname, 'fixtures', 'oneauto-empty-plate.sample.json'), 'utf8');
  /* H.supplier is a list of the next answers: 'drop' (socket dies), 'empty' (no such plate), 402 (refused); default a report. */
  require('https').request = function(o, cb){
    H.sent.push(o.method + ' ' + o.hostname + o.path);
    var req = new EventEmitter();
    req.setTimeout = function(){}; req.destroy = function(){};
    req.end = function(body){
      H.bodies.push(String(body || ''));
      var next = o.hostname === 'supplier.invalid' ? H.supplier.shift() : null;
      setTimeout(function(){
        if (next === 'drop') return req.emit('error', new Error('socket hang up'));
        var m = /^\/v1\/checkout\/sessions\/(\w+)$/.exec(o.path);
        var text = o.hostname === 'supplier.invalid' ? (next === 'empty' ? empty : next ? '{"success":false}' : fixture)
          : JSON.stringify(m ? H.sessions[m[1]] : { id: 'cs_live_new', url: 'https://checkout.stripe.com/c/pay/cs_live_new' });
        var res = new EventEmitter(); res.statusCode = typeof next === 'number' ? next : 200; cb(res);
        res.emit('data', Buffer.from(text)); res.emit('end');
      }, o.hostname === 'supplier.invalid' ? H.supplierDelay : 0);
    };
    return req;
  };

  H.app = require('../server.js');
  H.paid = require('../lib/paid');
  H.shop = require('../lib/shop');
  H.store = require('../lib/store');
  H.paid.sendMail = function(m){
    H.mails.push(m);
    return new Promise(function(done, no){ setTimeout(function(){ if (H.mailFails) no(new Error('550 <' + m.to + '> unknown')); else done({ messageId: 'x' }); }, 20); });
  };

  var print = console.log;
  console.log = function(s){ H.logs.push(String(s)); };
  H.print = print;
  H.ok = function(label, pass, saw){
    if (pass) { print('  pass  ' + label); return; }
    H.failed++; print('  FAIL  ' + label + (saw === undefined ? '' : '\n        saw: ' + String(saw).slice(0, 300)));
  };
  H.done = function(){ print('\n' + name + (H.failed ? '  ' + H.failed + ' failed.' : '  all passed.')); process.exit(H.failed ? 1 : 0); };
  H.listen = function(){ return new Promise(function(done){ H.app.server.listen(0, '127.0.0.1', done); }); };
  H.wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
  H.ask = function(method, p, body, headers){
    return new Promise(function(resolve, reject){
      var r = http.request({ host: '127.0.0.1', port: H.app.server.address().port, method: method, path: p, headers: headers || {} }, function(res){
        var c = [];
        res.on('data', function(d){ c.push(d); });
        res.on('end', function(){ resolve({ status: res.statusCode, to: res.headers.location || '', type: res.headers['content-type'] || '', text: Buffer.concat(c).toString('utf8') }); });
      });
      r.on('error', reject);
      r.end(body || '');
    });
  };
  H.get = function(p){ return H.ask('GET', p); };
  H.supplierCalls = function(){ return H.sent.filter(function(s){ return /supplier\.invalid/.test(s); }).length; };
  H.buy = function(plan){ return H.ask('POST', '/api/checkout', 'reg=H220COU&plan=' + (plan || 'single') + '&email=buyer%40example.com&consent=yes', { 'Content-Type': 'application/x-www-form-urlencoded' }); };
  var CREDITS = { single: 1, three: 3, five: 5 };
  /* A stored order whose Stripe page is paid; Stripe has not told the site yet. */
  H.order = function(sid, plan, reg){
    plan = plan || 'single';
    var token = H.store.createOrder({ plan: plan, credits: CREDITS[plan], reg: reg || 'H220COU', email: 'buyer@example.com', amount: 399, test: false });
    H.store.setSid(token, sid);
    H.sessions[sid] = { id: sid, livemode: true, status: 'complete', payment_status: 'paid', metadata: { site: 'bikemotcheck', plan: plan, token: token } };
    return token;
  };
  H.hook = function(type, object, pause){
    var body = JSON.stringify({ type: type, data: { object: object } }), t = Math.floor(Date.now() / 1000);
    var sig = crypto.createHmac('sha256', process.env.STRIPE_WEBHOOK_SECRET).update(t + '.' + body).digest('hex');
    return H.ask('POST', '/api/stripe/webhook', body, { 'Stripe-Signature': 't=' + t + ',v1=' + sig }).then(function(r){ return H.wait(pause === undefined ? 200 : pause).then(function(){ return r; }); });
  };
  H.pay = function(sid, pause){ return H.hook('checkout.session.completed', H.sessions[sid], pause); };
  H.ref = function(token){ return 'BMC-' + token.slice(0, 8).toUpperCase(); };
  return H;
};
