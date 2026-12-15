/*
 * Paid supplier call guard (R, 14 Dec 2026: "no one may spend money while testing in our system").
 * Every One Auto lookup passes assertPaidCallAllowed() right before the request (lib/paid.js). It refuses unless ALL hold:
 *  1. production: NODE_ENV=production, none of CI, GITHUB_ACTIONS, VITEST, JEST_WORKER_ID, NODE_TEST_CONTEXT set,
 *     PAID_CALLS_DISABLED is not "1";
 *  2. a cs_live_ Checkout Session of this site that a fresh Stripe retrieve says is livemode, complete and paid
 *     (Stripe not reachable -> refuse);
 *  3. a first time claim of "<sessionId>#<k>", k from 1 to N, N = the lookups the paid plan bought (metadata plan:
 *     1, 3 or 5), never more. The claim is a unique row in orders.db on the box volume, taken BEFORE the request,
 *     so a retry or a crash can never pay twice and a bundle never makes more than N supplier calls.
 * The 12 Dec 2026 hand "proof lookup" is exactly what this stops: no test, walk or deploy check reaches One Auto.
 */
'use strict';
var store = require('./store');

var TEST_FLAGS = ['CI', 'GITHUB_ACTIONS', 'VITEST', 'JEST_WORKER_ID', 'NODE_TEST_CONTEXT'];
function notProduction(env){
  env = env || process.env;
  if (env.NODE_ENV !== 'production') return 'NODE_ENV is not production';
  for (var i = 0; i < TEST_FLAGS.length; i++) if (env[TEST_FLAGS[i]] !== undefined) return TEST_FLAGS[i] + ' is set';
  if (env.PAID_CALLS_DISABLED === '1') return 'PAID_CALLS_DISABLED=1';
  return '';
}

/* Set once by lib/shop.js init: server.js's Stripe GET, and how many lookups a plan buys. */
var ctx = { stripeReq: null, unitsFor: null };
function configure(o){ ctx.stripeReq = o.stripeReq; ctx.unitsFor = o.unitsFor; }

function refused(why, code){ var e = new Error('paid call refused: ' + why); e.code = 'PAID_CALL_REFUSED'; e.reason = code || 'refused'; return e; }

/* -> Promise of { supplier, sessionId, unit }, or rejects with code PAID_CALL_REFUSED. unit omitted = the next free k. */
function assertPaidCallAllowed(o){
  var why = notProduction();
  if (why) return Promise.reject(refused(why));
  var sid = String(o && o.stripeSessionId || '');
  if (!/^cs_live_[A-Za-z0-9]+$/.test(sid)) return Promise.reject(refused('not a cs_live_ session'));
  if (!ctx.stripeReq || !ctx.unitsFor) return Promise.reject(refused('Stripe not reachable'));
  return Promise.resolve().then(function(){ return ctx.stripeReq('GET', '/v1/checkout/sessions/' + encodeURIComponent(sid), null); })
    .catch(function(){ return null; })
    .then(function(r){
      if (!r || r.status !== 200 || !r.json) throw refused('Stripe not reachable');
      var s = r.json;
      if (s.id !== sid || s.livemode !== true || s.status !== 'complete' || s.payment_status !== 'paid' || !s.metadata || s.metadata.site !== 'bikemotcheck')
        throw refused('session not live, complete and paid');
      var n = Number(ctx.unitsFor(s)) || 0;
      var units = o.unit === undefined ? Array.from({ length: n }, function(_, i){ return i + 1; }) : [o.unit];
      for (var i = 0; i < units.length; i++) {
        var k = units[i];
        if (!Number.isInteger(k) || k < 1 || k > n) throw refused('unit beyond what was bought', 'used_up');
        if (store.claimPaidCall(sid + '#' + k, o.supplier || 'oneauto')) return { supplier: o.supplier, sessionId: sid, unit: k };
      }
      throw refused(o.unit === undefined ? 'every lookup this session bought is used' : 'session already used', 'used_up');
    });
}

module.exports = { assertPaidCallAllowed: assertPaidCallAllowed, configure: configure, notProduction: notProduction };
