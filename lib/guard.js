/*
 * Paid supplier call guard (R, 14 Dec 2026: "no one may spend money while testing in our system").
 * Every One Auto lookup passes assertPaidCallAllowed() right before the request (lib/paid.js). It refuses unless ALL hold:
 *  1. production: NODE_ENV=production, none of CI, GITHUB_ACTIONS, VITEST, JEST_WORKER_ID, NODE_TEST_CONTEXT set,
 *     PAID_CALLS_DISABLED is not "1";
 *  2. a cs_live_ Checkout Session of this site that a fresh Stripe retrieve says is livemode, complete and paid
 *     (Stripe not reachable -> refuse);
 *  3. a stored, paid, not refunded order for that session with a report still owed (reports made < reports bought), and
 *     a try left: at most TRIES_PER_CREDIT requests for each report bought, in all. The try is a unique row in orders.db
 *     on the box volume, taken BEFORE the request, so a retry, a crash or two requests at once never take the same one.
 *     Only a real report uses the credit (store.saveReport): a dropped line does not cost the buyer the check, and a line
 *     that keeps dropping stops after three (25 Dec 2026).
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

/* Set once by lib/shop.js init: server.js's Stripe GET, and how many reports a plan buys. */
var ctx = { stripeReq: null, unitsFor: null };
function configure(o){ ctx.stripeReq = o.stripeReq; ctx.unitsFor = o.unitsFor; }

function refused(why, code){ var e = new Error('paid call refused: ' + why); e.code = 'PAID_CALL_REFUSED'; e.reason = code || 'refused'; return e; }

var TRIES_PER_CREDIT = 3;
var WHY = { no_order: 'no paid order stored for this session', refunded: 'the payment was refunded', used_up: 'every report this session bought is made', tries_used: 'every try this session bought is used' };

/* -> Promise of { supplier, sessionId, unit }, or rejects with code PAID_CALL_REFUSED and the reason. unit = which try. */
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
      var got = store.claimTry(sid, Number(ctx.unitsFor(s)) || 0, TRIES_PER_CREDIT, o.supplier || 'history');
      if (got.why) throw refused(WHY[got.why], got.why);
      return { supplier: o.supplier, sessionId: sid, unit: got.unit };
    });
}

module.exports = { TRIES_PER_CREDIT: TRIES_PER_CREDIT, assertPaidCallAllowed: assertPaidCallAllowed, configure: configure, notProduction: notProduction };
