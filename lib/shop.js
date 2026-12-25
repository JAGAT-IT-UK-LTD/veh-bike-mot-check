/*
 * The paid side of bikemotcheckuk.cloud (R, 12 Dec 2026: MOT free, sell the full report and bundles at a profit).
 *
 *   free MOT result  ->  /api/locked/<REG>       the locked block under the free result: hedged quick read,
 *                                                 the buyer's own report blurred, locked buttons, hook stack, pay box
 *                    ->  /api/preview/<REG>/<n>.jpg   blurred page pictures, drawn on the server
 *   pay box          ->  POST /api/checkout       order row + Stripe Checkout (live, shared GB account)
 *   Stripe           ->  POST /api/stripe/webhook signed; marks the order paid, runs the first lookup, emails it
 *   buyer returns    ->  /order/<token>           clear report pages, PDF, share, email, unused bundle checks
 *
 * Money rules kept here: price only in the pay box; one supplier lookup per paid credit, never for a free
 * visitor; a lookup that finds no vehicle or fails does not use the buyer's credit, and each credit gets
 * at most three tries (lib/guard.js); a refund takes the credits away; a supplier refusal latches new sales off at once.
 */
'use strict';
var store = require('./store');
var paid = require('./paid');
var guard = require('./guard');
var kind = require('./kind');
var model = require('../report/model');

var PLANS = {
  single: { credits: 1, pence: 399, name: '1 report', each: '' },
  three:  { credits: 3, pence: 999, name: '3 reports', each: '£3.33 each' },
  five:   { credits: 5, pence: 1499, name: '5 reports', each: '£3.00 each' }
};
var timing = { retryMs: 60 * 1000 };  /* after a dropped supplier line, the pause before the order page may try again */

var C = null; /* context from server.js: esc, head, footer, send, lookup, stripeReq, clientIp, SITE, STRIPE_KEY, STRIPE_TEST_MODE */
function init(ctx){
  C = ctx;
  guard.configure({ stripeReq: ctx.stripeReq, unitsFor: function(s){ var p = PLANS[s.metadata && s.metadata.plan]; return p ? p.credits : 0; } });
}

function gbp(p){ return '£' + (p / 100).toFixed(2); }
function cleanEmail(s){ s = String(s || '').trim().slice(0, 200); return /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(s) ? s : ''; }

/* ---- Is the shop open? Stripe key, supplier key, no refusal latched, and this site approved for Experian data (lib/paid.js). ---- */
function latched(){ try { return store.getMeta('supplier_off'); } catch (e) { return null; } }
/* SHOP_OPEN=1 is set on the box by the Manager once the box keys are in place. Never prove it with a real supplier
   lookup (R, 14 Dec 2026: no paid call while testing); the first real lookup is a customer's paid order, through lib/guard.js.
   Without it the free MOT check runs and the paid report says it is coming soon. */
function shopOpen(){ return process.env.SHOP_OPEN === '1'; }
function payOn(){ return !!(C && C.STRIPE_KEY && shopOpen() && paid.approval.experian && paid.supplierConfigured() && !latched()); }

/* ---- small per key limiter, separate from the DVSA quota guard ---- */
var buckets = {};
function limit(key, max, windowMs){
  var now = Date.now(), b = buckets[key];
  if (!b && Object.keys(buckets).length > 20000) buckets = {};
  if (!b || now > b.reset) { buckets[key] = { n: 1, reset: now + windowMs }; return true; }
  b.n++; return b.n <= max;
}

function readBody(req, max){
  return new Promise(function(resolve, reject){
    var chunks = [], size = 0;
    req.on('data', function(c){ size += c.length; if (size > max) { reject(new Error('too large')); req.destroy(); return; } chunks.push(c); });
    req.on('end', function(){ resolve(Buffer.concat(chunks).toString('utf8')); });
    req.on('error', reject);
  });
}
function redirect(res, code, loc){ res.writeHead(code, { Location: loc, 'Cache-Control': 'no-store' }); res.end(); }

/* ================= CSS (off white result and pay pages, FREE-RESULT-LOCKED-PDF) ================= */
var CSS = [
'.lk{background:#FAF8F3;color:#14171f;border:1px solid #e7e2d6;border-radius:18px;padding:22px 18px;margin:18px 0;text-align:left}',
'.lk h2,.lk h3{color:#14171f;margin:0 0 10px}.lk .meta{color:#4b5563}.lk a{color:#4338ca}',
'.lk-quick{border-radius:14px;padding:14px 16px;margin:0 0 16px;border-left:5px solid #0f766e;background:#e9f6f2}',
'.lk-quick.risk{border-left-color:#b45309;background:#fdf1e3}',
'.lk-quick b{display:block;font-size:18px;line-height:1.35}.lk-quick p{margin:8px 0 0;font-weight:700;font-size:15.5px}',
'.lk-quick mark{background:#fde68a;color:#14171f;padding:0 4px;border-radius:4px}',
'.lk-writing{font-weight:700;color:#4338ca;margin:6px 0 10px;font-size:14.5px}',
'.lk-writing span{display:inline-block;width:8px;height:8px;border-radius:50%;background:#4338ca;margin-right:8px;animation:lkp 1s ease-in-out 4}',
'@keyframes lkp{50%{opacity:.25}}',
'.lk-pages{display:grid;grid-template-columns:1fr 1fr;gap:10px;max-width:520px;margin:0 auto}.lk-pages img{width:100%;height:auto;display:block;border-radius:8px;border:1px solid #ddd6c8;background:#fff;box-shadow:0 6px 24px rgba(20,23,31,.08)}',
'.lk-pages img.lk-build{clip-path:inset(0 0 100% 0);animation:lkb 1.6s ease-out forwards}',
'.lk-pages img.lk-build+img.lk-build{animation-delay:.4s}',
'@keyframes lkb{to{clip-path:inset(0 0 0 0)}}',
'.lk-fade{opacity:0;animation:lkf .5s ease-out 1.6s forwards}@keyframes lkf{to{opacity:1}}',
'@media(prefers-reduced-motion:reduce){.lk-pages img.lk-build{clip-path:none;animation:none}.lk-fade{opacity:1;animation:none}}',
'.lk-tools{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin:14px 0}',
'.lk-tools button,.lk-tools a{flex:1 1 30%;min-width:96px;border:1px solid #cfc8b8;background:#fff;color:#14171f;border-radius:12px;padding:11px 8px;font-weight:700;font-size:14px;line-height:1.2;font-family:inherit;cursor:pointer;text-align:center;text-decoration:none}',
'.lk-tools .lock::before{content:"";display:inline-block;width:10px;height:12px;margin-right:6px;vertical-align:-1px;',
'background:no-repeat center/contain url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 10 12%27%3E%3Crect y=%275%27 width=%2710%27 height=%277%27 rx=%271.5%27 fill=%27%234b5563%27/%3E%3Cpath d=%27M2.5 5V3.5a2.5 2.5 0 015 0V5%27 stroke=%27%234b5563%27 fill=%27none%27 stroke-width=%271.4%27/%3E%3C/svg%3E")}',
'.hooks{list-style:none;margin:16px 0;padding:14px 14px;border-radius:14px;background:#eef0ff;border-left:5px solid #4338ca}',
'.hooks li{display:flex;gap:10px;align-items:flex-start;padding:7px 0;font-size:15.5px;line-height:1.45;color:#14171f}',
'.hooks li+li{border-top:1px solid #dcdffb}',
'.hooks i{flex:0 0 20px;height:20px;margin-top:1px;border-radius:50%;display:inline-block;background:#0f766e no-repeat center/12px url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 12 12%27%3E%3Cpath d=%27M2 6.5l2.5 2.5L10 3.5%27 stroke=%27white%27 stroke-width=%272%27 fill=%27none%27 stroke-linecap=%27round%27/%3E%3C/svg%3E")}',
'.hooks i.w{background-color:#b45309;background-image:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 12 12%27%3E%3Cpath d=%27M6 2.5v4.5M6 9.2v.3%27 stroke=%27white%27 stroke-width=%272%27 stroke-linecap=%27round%27/%3E%3C/svg%3E")}',
'.hooks b{font-size:1.08em}.hooks .warm{color:#b45309}.hooks .calm{color:#0f766e}.hooks .g{color:#6b7280;font-weight:700}',
'.split{display:block}',
'#unlock{scroll-margin-top:66px}@media(max-width:560px){#unlock{scroll-margin-top:104px}}',
'.sp-panel{background:#fff;border:2px solid #4338ca;border-radius:16px;padding:16px;margin:0 0 16px}',
'.sp-panel h2{margin:0 0 6px;font-size:20px;line-height:1.25;letter-spacing:-.01em;color:#14171f}',
'.sp-sub{margin:0 0 10px;color:#4b5563;font-size:14.5px;line-height:1.4}',
'.sp-what{margin:0 0 6px;font-weight:700;font-size:14px;color:#14171f}',
'.sp-list{list-style:none;margin:0 0 6px;padding:0;display:grid;grid-template-columns:1fr 1fr;gap:4px 12px;font-size:14px;color:#14171f}',
'.sp-list li:before{content:"\\2713";color:#0f766e;font-weight:800;margin-right:6px}',
'.sp-panel .paybox{margin:10px 0 0}',
'.sp-expand{float:right;border:1.5px solid #d6d3e8;background:#fafaff;border-radius:10px;padding:6px 12px;font-weight:700;font-size:13px;cursor:pointer;color:#14171f}',
'dialog.sp-dialog{width:min(1000px,96vw);height:92vh;border:1px solid #d6d3e8;border-radius:16px;padding:0;color:#14171f;background:#fff}',
'dialog.sp-dialog::backdrop{background:rgba(0,0,0,.6)}',
'dialog.sp-dialog .sp-dh{position:sticky;top:0;background:#fff;display:flex;justify-content:space-between;align-items:center;padding:14px 18px;border-bottom:1px solid #e5e7eb}',
'dialog.sp-dialog .sp-db{padding:14px 18px;display:grid;gap:10px}',
'.dgrp{margin:6px 0 0;font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:.04em;color:#b45309}',
'.dgrp.dg{color:#b91c1c}',
'@media(min-width:900px){main.wrap[data-split]{max-width:1200px}main.wrap[data-split] #out.sp-on{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);grid-template-areas:"a r" "h r";grid-template-rows:auto 1fr;column-gap:20px;align-items:start}.sp-a{grid-area:a}.sp-h{grid-area:h}.sp-r{grid-area:r;position:sticky;top:66px}.sp-dialog .sp-db{grid-template-columns:1fr 1fr}}',
'@media(max-width:560px){.sp-list{grid-template-columns:1fr}}',
'.paybox{background:#fff;border:2px solid #4338ca;border-radius:16px;padding:16px;margin:14px 0 6px;text-align:center}',
'.plans{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:0 0 12px}',
'.plans label{display:block;border:1.5px solid #d6d3e8;border-radius:12px;padding:10px 6px;cursor:pointer;background:#fafaff;color:#14171f}',
'.plans input{position:absolute;opacity:0;pointer-events:none}',
'.plans label:has(input:checked){border-color:#4338ca;background:#eef0ff;box-shadow:0 0 0 2px #4338ca inset}',
'.plans .p{display:block;font-size:22px;font-weight:800;letter-spacing:-.02em}.plans .n{display:block;font-weight:700;font-size:13.5px}.plans .e{display:block;font-size:12px;color:#4b5563;min-height:16px}',
'.paybox .ua{font-weight:800;color:#0f766e;margin:4px 0 10px}',
'.paybox input[type=email],.paybox input[type=text]{width:100%;max-width:420px;border:1.5px solid #cfc8b8;border-radius:12px;padding:12px;font-size:16px;font-family:inherit;margin:0 auto 10px;display:block;background:#fff;color:#14171f}',
'.paybox .tick{display:flex;justify-content:center;align-items:center;gap:8px;margin:6px 0 12px;font-size:14px}',
'.paybox .tick input{width:20px;height:20px}',
'.paybox .buy{display:block;width:100%;max-width:420px;margin:0 auto;border:0;border-radius:14px;padding:16px;font-weight:800;font-size:18px;line-height:1.2;font-family:inherit;color:#fff;background:#4338ca;cursor:pointer;box-shadow:0 8px 22px rgba(67,56,202,.32)}',
'.paybox .buy.shake{animation:lks .5s;box-shadow:0 0 0 4px #fde68a,0 8px 22px rgba(67,56,202,.32)}',
'@keyframes lks{20%,60%{transform:translateX(-7px)}40%,80%{transform:translateX(7px)}}',
'.lk-note{display:none;text-align:center;font-weight:800;color:#b45309;margin:8px 0 0}',
'.lk-note.on{display:block}',
'.exp{font-size:11.5px;color:#6b7280;text-align:center;margin:14px 0 0}',
'@media(max-width:560px){.lk{padding:16px 12px}.plans .p{font-size:19px}.hooks{padding:10px 12px}.hooks li{padding:5px 0;font-size:15px}.paybox{padding:14px 12px}}',
'.homehook{display:inline-block;background:#fde68a;color:#14171f;font-weight:800;border-radius:14px;padding:6px 14px;margin:0 0 14px;font-size:15px}'
].join('');

/* ================= the locked block ================= */
/* word: 'bike' only for a motorcycle, otherwise 'vehicle' (lib/kind.js). */
function hookStack(reg, motTotal, word){
  var e = C.esc; word = word || 'bike';
  return '<ul class="hooks">' +
    '<li><i class="w"></i><span>Outstanding finance or a write-off can cost you <b class="warm">the whole price of the ' + word + '</b>.</span></li>' +
    '<li><i></i><span><b class="calm">10 history checks</b> the MOT record cannot show, in one report' + (reg ? ' for ' + e(reg) : '') + '.</span></li>' +
    (motTotal ? '<li><i></i><span>We have already read <b class="calm">' + motTotal + ' MOT test' + (motTotal === 1 ? '' : 's') + '</b> for this ' + word + '. The report adds what they cannot see.</span></li>'
              : '<li><i></i><span>Every check is run <b class="calm">live for this registration</b>, at the moment you unlock it.</span></li>') +
    '<li><i></i><span>' + (word === 'bike' ? 'A bike MOT costs up to <span class="g">£29.65</span>' : 'A car MOT costs up to <span class="g">£54.85</span>') + ' and checks none of this. This report is <b class="calm">£3.99</b>.</span></li>' +
    '<li><i class="w"></i><span>Sellers do not have to tell you. <b class="warm">Check before you pay the deposit.</b></span></li>' +
    '</ul>';
}

/* What stands where the pay box or the panel would be while nothing can be bought (server.js uses the text too): what the
   free record leaves out and what a buyer can do today for nothing. "Coming soon" only once the site is approved. */
function beforeYouPay(word){ return 'The free MOT record does not show outstanding finance, an insurance write-off or theft. Before you pay, ask the seller for the V5C logbook and, if there was ever finance on the ' + word + ', the lender\u2019s settlement letter. Check that the frame and engine numbers on the ' + word + ' match the V5C.'; }
var BEFORE_YOU_PAY = beforeYouPay('bike');
function notOnSale(word){
  return '<section class="sp-panel" id="unlock"><h2>Before you pay for this ' + word + '</h2><p class="sp-sub">' + beforeYouPay(word) + (paid.approval.experian ? ' The full history report is coming soon.' : '') + '</p></section>';
}

function payBox(reg, withRegField, word){
  var e = C.esc; word = word || 'bike';
  if (!payOn()) return notOnSale(word);
  var plans = Object.keys(PLANS).map(function(k, i){
    var p = PLANS[k];
    return '<label><input type="radio" name="plan" value="' + k + '"' + (i === 0 ? ' checked' : '') + '><span class="p">' + gbp(p.pence) + '</span><span class="n">' + p.name + '</span><span class="e">' + (p.each || 'this ' + word) + '</span></label>';
  }).join('');
  return '<form class="paybox" method="post" action="/api/checkout" id="paybox">' +
    (C.STRIPE_TEST_MODE ? '<p style="font-weight:700;color:#b45309">Test mode: no real money moves.</p>' : '') +
    (withRegField
      ? '<input type="text" name="reg" required placeholder="Bike registration, e.g. AB12 CDE" aria-label="Bike registration" autocapitalize="characters" spellcheck="false" value="' + e(reg || '') + '">'
      : '<input type="hidden" name="reg" value="' + e(reg) + '">') +
    '<div class="plans" role="radiogroup" aria-label="How many reports">' + plans + '</div>' +
    '<p class="ua">Unlimited access</p>' +
    '<input type="email" name="email" autocomplete="email" placeholder="Email for your copy of the report" aria-label="Email for your copy of the report">' +
    '<label class="tick"><input type="checkbox" name="consent" value="yes" required> <a href="/terms#cancel" target="_blank" rel="noopener">Terms and conditions</a></label>' +
    '<button class="buy" type="submit">Unlock my report</button>' +
    '<p class="lk-note" id="lk-note">Unlocks the moment you pay.</p>' +
    '</form>';
}

/* The fragment the free result page appends under the free MOT result. */
function lockedFragment(reg, dvsa){
  var e = C.esc;
  var rep = model.buildReport({ reg: reg, dvsa: dvsa, supplier: null });
  var risky = rep.verdict.level !== 'low', word = kind.noun(dvsa);
  return '<section class="lk" id="unlock" aria-label="Your full ' + word + ' report">' +
    '<div class="lk-quick' + (risky ? ' risk' : '') + '"><b>' + e(rep.verdict.headline) + '</b>' +
    '<p>Your full report runs <mark>' + rep.lockedCount + ' more checks</mark> on ' + e(reg) + ' that the free view does not show: finance, write-off, stolen and ' + (rep.lockedCount - 3) + ' more. Read them before you buy.</p></div>' +
    '<h3>Your report for ' + e(reg) + '</h3>' +
    '<p class="lk-writing"><span></span>Writing your report</p>' +
    '<div class="lk-pages"><img class="lk-build" src="/api/preview/' + encodeURIComponent(reg) + '/1.jpg" width="953" height="1347" alt="Page 1 of your report for ' + e(reg) + ', blurred until you unlock it">' +
    '<img class="lk-build" loading="lazy" src="/api/preview/' + encodeURIComponent(reg) + '/2.jpg" width="953" height="1347" alt="Page 2 of your report, blurred until you unlock it"></div>' +
    '<div class="lk-fade">' +
    '<div class="lk-tools"><button type="button" class="lock js-locked">Download PDF</button><button type="button" class="lock js-locked">Share</button><button type="button" class="lock js-locked">Email</button></div>' +
    hookStack(reg, rep.mot.total, word) + payBox(reg, false, word) +
    '</div></section>';
}

/* The right hand side of the split result (R, 18 Dec 2026): plain, never blurred. What the paid report checks, the three
   prices, and the real pay box. Nothing is looked up here: no supplier call, no preview picture. */
function splitPanel(reg, word){
  var e = C.esc; word = word || 'vehicle';
  if (!payOn()) return notOnSale(word);
  var items = model.PAID.map(function(p){ return '<li>' + e(p.title) + '</li>'; }).join('');
  return '<section class="sp-panel" id="unlock" aria-label="Full history report">' +
    '<h2>Check the finance and write-off history before you buy this ' + word + '.</h2>' +
    '<p class="sp-sub">Outstanding finance, theft and write-offs are not shown on the MOT.</p>' +
    '<p class="sp-what">Full history report for ' + e(reg) + ', ' + model.PAID.length + ' checks:</p>' +
    '<ul class="sp-list">' + items + '</ul>' +
    payBox(reg, false, word) +
    '</section>';
}

/* ================= page pictures ================= */
var previewCache = new Map();
function previewPages(reg, dvsa){
  var hit = previewCache.get(reg);
  if (hit && Date.now() - hit.at < 30 * 60 * 1000) return hit.p;
  var p = require('../report/preview').reportPages(model.buildReport({ reg: reg, dvsa: dvsa, supplier: null }), { count: 2, blur: true });
  previewCache.set(reg, { p: p, at: Date.now() });
  p.catch(function(){ previewCache.delete(reg); });
  if (previewCache.size > 40) previewCache.delete(previewCache.keys().next().value);
  return p;
}
var clearCache = new Map();
function clearPages(order, rep){
  var key = order.token + ':' + rep.reg;
  var hit = clearCache.get(key);
  if (hit) return hit;
  var r = model.buildReport({ reg: rep.reg, dvsa: rep.dvsa, supplier: rep.supplier, generatedAt: rep.created });
  var p = require('../report/preview').reportPages(r, { count: 8, blur: false, orderId: orderRef(order), buyerEmail: order.email });
  clearCache.set(key, p);
  p.catch(function(){ clearCache.delete(key); });
  if (clearCache.size > 12) clearCache.delete(clearCache.keys().next().value);
  return p;
}
function orderRef(order){ return 'BMC-' + order.token.slice(0, 8).toUpperCase(); }
function reportPdf(order, rep){
  var r = model.buildReport({ reg: rep.reg, dvsa: rep.dvsa, supplier: rep.supplier, generatedAt: rep.created });
  return require('../report/pdf').renderReportPdf(r, { orderId: orderRef(order), buyerEmail: order.email });
}

/* ================= fulfilment: one paid credit -> one stored report ================= */
/* Tell our own support mailbox about an order a person must look at: one log line and one mail, by order id only. The
   mail says no more than the log, so neither holds a registration, an address or a name. */
var SUPPORT = 'support@jagatitlimited.com';
var told = {};
function tellSupport(what, ref, detail){
  var key = 'told:' + what + ':' + ref;
  if (told[key] || store.getMeta(key)) return;
  told[key] = true;
  console.log(what + ': ' + ref + ', ' + detail);
  paid.sendMail({ to: SUPPORT, subject: what + ' ' + ref, text: what + ': ' + ref + '\n\n' + detail + '\n\nLook it up by this id in the orders and in Stripe before you write to the buyer.\n' })
    .then(function(i){ if (i && !i.skipped) store.setMeta(key, new Date().toISOString()); })
    .catch(function(e){ delete told[key]; console.log('support mail failed for ' + ref + ': ' + mailError(e)); });
}
/* A mail server repeats the address in its answer, so only the code is logged. */
function mailError(e){ return String(e && (e.responseCode || e.code) || 'no code'); }

var inflight = new Map(), queue = new Map();
/* Everything one order asks for runs in turn, so two plates at once cannot both be the last credit. */
function runCheck(token, reg){
  var key = token + ':' + reg;
  if (inflight.has(key)) return inflight.get(key);
  var p = (queue.get(token) || Promise.resolve()).then(function(){ return check(token, reg); })
    .finally(function(){ inflight.delete(key); if (queue.get(token) === tail) queue.delete(token); });
  var tail = p.catch(function(){});
  inflight.set(key, p); queue.set(token, tail);
  return p;
}
async function check(token, reg){
  var order = store.getOrder(token);
  if (!order || order.status !== 'paid') return { status: 'unpaid' };
  if (store.getReport(token, reg)) return { status: 'ok' };
  if (order.refunded_at) return { status: 'refunded' };
  if (order.used >= order.credits) return { status: 'no_credit' };
  /* Paid while the checks are paused, or on a Stripe page opened before that: nothing is sent or counted, the credit stays. */
  if (!paid.approval.experian || latched()) return waits(order, 'delayed', 'credit unused, the history checks are paused on this site');
  if (order.calls >= order.credits * guard.TRIES_PER_CREDIT) return waits(order, 'too_many', 'credit unused, every try failed');
  /* One registration never buys the same answer twice, and never uses more than one credit's tries. An 'ok' with no report
     is an answer that could not be stored: a person looks at it. */
  var had = function(result){ return store.countLookups(token, reg, result); };
  if (had('not_found')) return { status: 'not_found' };
  if (had('ok')) return waits(order, 'too_many', 'credit unused, the supplier answered but the report was not stored');
  if (had('error') >= guard.TRIES_PER_CREDIT) return waits(order, 'too_many', 'credit unused, every try failed');
  var last = store.lastLookup(token);
  if (last && last.result === 'error' && Date.now() - Date.parse(last.created) < timing.retryMs) return { status: 'error' };
  var dvsa = null;
  try { var d = await C.lookup(reg); if (d && !d.error) dvsa = d; } catch (e) {}
  var r = await paid.historyLookup(reg, order.sid);
  console.log('history lookup for order ' + orderRef(order) + ': ' + r.status + (r.detail ? ' (' + r.detail + ')' : ''));
  if (r.status === 'refunded') return { status: 'refunded' };
  if (r.status === 'refused') return { status: 'error' };
  if (r.status === 'used_up' || r.status === 'tries_used') return waits(order, 'too_many', 'credit unused, every try failed');
  store.saveLookup(token, reg, r.status);
  if (r.status === 'disabled') {
    store.setMeta('supplier_off', new Date().toISOString() + ' ' + String(r.detail || '').slice(0, 160));
    return waits(order, 'delayed', 'credit unused, the supplier refused the request and sales are now off');
  }
  if (r.status !== 'ok') {
    if (r.status === 'error' && (had('error') >= guard.TRIES_PER_CREDIT || store.getOrder(token).calls >= order.credits * guard.TRIES_PER_CREDIT)) return waits(order, 'too_many', 'credit unused, every try failed');
    return { status: r.status };
  }
  store.saveReport(token, reg, r.result, dvsa);
  mailReport(token);
  return { status: 'ok' };
}
function waits(order, status, detail){ tellSupport('PAID ORDER WAITING', orderRef(order), detail); return { status: status }; }

/* One mail at a time for each order. The report just made is sent once from here; anybody who arrives while it is on its
   way waits for the same one, and a mail that failed is tried again on the next visit. */
var mailing = new Map();
function mailReport(token){
  var p = (mailing.get(token) || Promise.resolve()).then(function(){ return emailReport(token); })
    /* a report that cannot be drawn must not leave a loose error: that would end the process */
    .catch(function(e){ console.log('report email failed for BMC-' + token.slice(0, 8).toUpperCase() + ': ' + mailError(e)); return false; })
    .finally(function(){ if (mailing.get(token) === p) mailing.delete(token); });
  mailing.set(token, p);
  return p;
}
function mailIfNotSent(token){
  if (mailing.has(token)) return mailing.get(token);
  var o = store.getOrder(token);
  return !o || o.emailed_at || !o.email ? Promise.resolve(false) : mailReport(token);
}

function emailReport(token){
  var order = store.getOrder(token);
  if (!order || !order.email) return Promise.resolve(false);
  var reps = store.getReports(token);
  if (!reps.length) return Promise.resolve(false);
  return Promise.all(reps.map(function(rp){ return reportPdf(order, rp); })).then(function(pdfs){
    var link = C.SITE + '/order/' + token;
    var left = Math.max(0, order.credits - order.used);
    var text = 'Your bike history report' + (reps.length > 1 ? 's are' : ' is') + ' attached: ' + reps.map(function(r){ return r.reg; }).join(', ') + '.\n\n' +
      'Open it any time, on any device: ' + link + '\n' +
      (left > 0 ? 'You have ' + left + ' check' + (left === 1 ? '' : 's') + ' left to use on other bikes from the same link.\n' : '') +
      '\nKeep this link to yourself: anyone with it can read the report.\n';
    return paid.sendMail({ to: order.email, subject: 'Your bike history report: ' + reps.map(function(r){ return r.reg; }).join(', '), text: text,
      attachments: pdfs.map(function(buf, i){ return { filename: 'bike-history-report-' + reps[i].reg + '.pdf', content: buf, contentType: 'application/pdf' }; }) })
      .then(function(info){ if (info && !info.skipped) { store.markEmailed(token); return true; } return false; });
  }).catch(function(e){ console.log('report email failed for ' + orderRef(order) + ': ' + mailError(e)); return false; });
}

function fulfil(token){
  var order = store.getOrder(token);
  if (!order || order.status !== 'paid') return Promise.resolve();
  return runCheck(token, order.reg).then(function(){ return mailIfNotSent(token); });
}

/* ================= checkout ================= */
function checkoutParams(reg, plan, token, email){
  var p = PLANS[plan];
  var params = {
      'mode': 'payment',
      /* The shared GB account's public name is "GB"; buyers must see the brand they chose (Septic PR 16, LeaseGuard). */
      'branding_settings[display_name]': 'Bike MOT Check UK',
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': 'gbp',
      'line_items[0][price_data][unit_amount]': String(p.pence),
      'line_items[0][price_data][product_data][name]': p.credits === 1 ? 'Bike history report: ' + reg : p.credits + ' bike history reports (first: ' + reg + ')',
      'line_items[0][price_data][product_data][description]': 'Finance, write-off, stolen, scrapped and 6 more checks, with the full MOT history. Unlimited access to your report.',
      'client_reference_id': token,
      'metadata[site]': 'bikemotcheck', 'metadata[token]': token, 'metadata[plan]': plan, 'metadata[reg]': reg, 'metadata[consent_immediate]': 'yes',
      'payment_intent_data[metadata][site]': 'bikemotcheck', 'payment_intent_data[metadata][token]': token,
      'payment_intent_data[statement_descriptor_suffix]': 'BIKE MOT CHECK',
      'expires_at': String(Math.floor(Date.now() / 1000) + 3600), /* an hour: a page left open for a day should not take money later */
      'success_url': C.SITE + '/order/' + token,
      'cancel_url': C.SITE + '/check/' + encodeURIComponent(reg) + '#unlock'
    };
  return params;
}

function checkout(req, res){
  return readBody(req, 8 * 1024).then(function(body){
    var f = new URLSearchParams(body);
    var reg = C.cleanReg(f.get('reg'));
    var plan = PLANS[f.get('plan')] ? f.get('plan') : 'single';
    var email = cleanEmail(f.get('email'));
    if (!payOn()) return redirect(res, 303, '/history-check');
    if (reg.length < 2 || f.get('consent') !== 'yes') return redirect(res, 303, (reg ? '/check/' + encodeURIComponent(reg) : '/history-check') + '?checkout=missing#unlock');
    if (!limit('buy:' + C.clientIp(req), 20, 3600 * 1000)) return C.send(res, 429, 'text/plain; charset=utf-8', 'Too many attempts. Please try again later.', 'no-store');
    var p = PLANS[plan];
    var token = store.createOrder({ plan: plan, credits: p.credits, reg: reg, email: email, amount: p.pence, test: C.STRIPE_TEST_MODE });
    var params = checkoutParams(reg, plan, token, email);
    return C.stripeReq('POST', '/v1/checkout/sessions', params).then(function(r){
      if (r.status === 200 && r.json && r.json.url) { store.setSid(token, r.json.id); return redirect(res, 303, r.json.url); }
      console.log('checkout failed: ' + (r.json && r.json.error ? r.json.error.message : r.status));
      redirect(res, 303, '/history-check?checkout=failed');
    });
  }).catch(function(e){ console.log('checkout error: ' + (e && e.message)); redirect(res, 303, '/history-check?checkout=failed'); });
}

/* ================= webhook ================= */
function webhook(req, res){
  return readBody(req, 1024 * 1024).then(function(raw){
    var secret = process.env.STRIPE_WEBHOOK_SECRET || '';
    if (!paid.verifyStripeSignature(raw, req.headers['stripe-signature'], secret)) return C.send(res, 400, 'application/json', '{"error":"bad signature"}', 'no-store');
    var ev = null; try { ev = JSON.parse(raw); } catch (e) {}
    if (!ev || !ev.type) return C.send(res, 400, 'application/json', '{"error":"bad body"}', 'no-store');
    var s = ev.data && ev.data.object || {};
    var ours = s.metadata && s.metadata.site === 'bikemotcheck';
    if ((ev.type === 'checkout.session.completed' || ev.type === 'checkout.session.async_payment_succeeded') && ours && s.payment_status === 'paid') {
      var token = s.metadata.token;
      if (store.getOrder(token)) {
        store.markPaid(token, s.customer_details && cleanEmail(s.customer_details.email));
        fulfil(token).catch(function(e){ console.log('fulfil error: ' + (e && e.message)); });
      } else tellSupport('PAID SESSION WITHOUT AN ORDER', String(s.id).replace(/[^\w]/g, ''), 'Stripe says it is paid, this site has no order for it, so no report was made');
    }
    /* The charge carries the metadata of its payment (checkoutParams puts site and token there). A full refund ends the
       order at once; a part refund could be for one check of a pack, so a person decides. */
    if (ev.type === 'charge.refunded' && ours) {
      var ro = store.getOrder(s.metadata.token);
      if (ro && (s.refunded === true || s.amount_refunded >= s.amount)) { store.markRefunded(ro.token); console.log('refunded: order ' + orderRef(ro) + ', no checks left on it'); }
      else if (ro) tellSupport('PART REFUND', orderRef(ro), 'part of the money went back, the unused checks are still on the order');
    }
    /* other sites on the shared account, and other event types: acknowledged, ignored */
    C.send(res, 200, 'application/json', '{"received":true}', 'no-store');
  }).catch(function(){ C.send(res, 400, 'application/json', '{"error":"bad request"}', 'no-store'); });
}

/* The buyer's return from Stripe can beat the webhook: confirm with Stripe directly. */
function confirmWithStripe(order){
  if (order.status === 'paid' || !order.sid) return Promise.resolve(order);
  return C.stripeReq('GET', '/v1/checkout/sessions/' + encodeURIComponent(order.sid), null).then(function(r){
    if (r.status === 200 && r.json && r.json.payment_status === 'paid' && r.json.metadata && r.json.metadata.token === order.token) {
      store.markPaid(order.token, r.json.customer_details && cleanEmail(r.json.customer_details.email));
    }
    return store.getOrder(order.token);
  }).catch(function(){ return order; });
}

/* ================= order page ================= */
function orderPage(order, note){
  var e = C.esc;
  var reps = store.getReports(order.token);
  var left = Math.max(0, order.credits - order.used);
  var base = '/order/' + order.token;
  var cards = reps.map(function(rp){
    var r = model.buildReport({ reg: rp.reg, dvsa: rp.dvsa, supplier: rp.supplier, generatedAt: rp.created });
    var col = r.verdict.level === 'high' ? '#b91c1c' : r.verdict.level === 'medium' ? '#a15c07' : '#166534';
    var rows = r.sections.map(function(s){
      var sc = s.status === 'ACT' ? '#b91c1c' : s.status === 'CHECK' ? '#a15c07' : s.status === 'CLEAR' ? '#166534' : '#4b5563';
      return '<tr><th style="width:38%">' + e(s.title) + '</th><td><strong style="color:' + sc + '">' + model.STATUS_WORD[s.status] + '</strong> ' + e(s.headline) + '</td></tr>';
    }).join('');
    var u = base + '/' + encodeURIComponent(rp.reg);
    return '<section class="lk"><h2>' + e(rp.reg) + ' ' + e((r.identity.make + ' ' + r.identity.model).trim()) + '</h2>' +
      '<div class="lk-quick" style="border-left-color:' + col + '"><b>' + e(r.verdict.headline) + '</b><p style="font-weight:400">' + e(r.verdict.detail) + '</p></div>' +
      '<div class="lk-tools"><a href="' + u + '.pdf" download>Download PDF</a><button type="button" class="js-share-order" data-url="' + e(C.SITE + base) + '">Share</button>' +
      '<form method="post" action="' + base + '/email" style="flex:1 1 30%;display:flex"><button type="submit" style="flex:1">Email</button></form></div>' +
      '<div class="lk-pages">' + [1, 2, 3, 4].map(function(n){ return '<img loading="' + (n === 1 ? 'eager' : 'lazy') + '" src="' + u + '/page/' + n + '.jpg" width="953" height="1347" alt="Page ' + n + ' of the report for ' + e(rp.reg) + '" onerror="this.remove()">'; }).join('') + '</div>' +
      '<details style="margin-top:12px"><summary style="cursor:pointer;font-weight:700">The findings as text</summary><table><tbody>' + rows + '</tbody></table></details>' +
      '</section>';
  }).join('');
  var more = left > 0 ? '<section class="lk"><h3>' + left + ' check' + (left === 1 ? '' : 's') + ' left on this order</h3>' + (paid.approval.experian && !latched() ?
    '<form method="post" action="' + base + '/run" class="paybox" style="border-color:#0f766e"><input type="text" name="reg" required placeholder="Another registration, e.g. AB12 CDE" aria-label="Another registration" autocapitalize="characters" spellcheck="false">' +
    '<button class="buy" type="submit" style="background:#0f766e">Run the full check</button></form>' : '<p style="margin:0">Checks are paused at the moment. The ones you have not used stay on this order.</p>') + '</section>' : '';
  return C.head('Your bike history report | Bike MOT Check UK', 'Your paid bike history report.', C.SITE + '/history-check', null)
      .replace('<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1">', '<meta name="robots" content="noindex,nofollow">') +
    '<style>body{background:#FAF8F3!important;color:#14171f}.mesh{display:none}main h1{color:#14171f}main .sub,main .meta{color:#4b5563}main table th,main table td{color:#14171f;background:transparent}</style>' +
    '<main class="wrap" style="padding-top:26px;padding-bottom:30px">' +
    '<h1 style="font-size:30px">Your bike history report</h1>' +
    '<p class="sub">Order ' + e(orderRef(order)) + '. Unlimited access: keep this page&rsquo;s address' + (order.email && reps.length ? ', we have also emailed it to ' + e(order.email) : '') + '.</p>' +
    (note ? '<div class="lk-quick risk"><b>' + note + '</b></div>' : '') +
    cards + more +
    '<p class="meta" style="font-size:13px">Anyone with this link can read the report, so keep it to yourself. Something not right? Email <a href="mailto:support@jagatitlimited.com">support@jagatitlimited.com</a> with this page&rsquo;s address and a person will put it right.</p>' +
    '</main>' + C.footer() +
    '<script>document.addEventListener("click",function(e){var b=e.target.closest&&e.target.closest(".js-share-order");if(!b)return;var u=b.getAttribute("data-url");' +
    'if(navigator.share){navigator.share({title:"Bike history report",url:u}).catch(function(){});}else if(navigator.clipboard){navigator.clipboard.writeText(u).then(function(){b.textContent="Link copied";});}else{prompt("Copy this link",u);}});</' + 'script>';
}

function notPaidPage(order){
  return C.head('Payment not completed | Bike MOT Check UK', 'Payment not completed.', C.SITE + '/history-check', null)
      .replace('<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1">', '<meta name="robots" content="noindex,nofollow">') +
    '<main class="wrap" style="padding:40px 20px"><h1 style="font-size:28px">Payment not completed</h1><p>This order has not been paid, so there is no report yet. If you have just paid, refresh in a few seconds.</p>' +
    '<p><a class="btn" style="text-decoration:none;display:inline-block" href="/check/' + encodeURIComponent(order.reg) + '#unlock">Back to ' + C.esc(order.reg) + '</a></p></main>' + C.footer();
}

var NOTES = {
  delayed: 'Your report is delayed. We have your payment, but the history checks are paused on this site and this one has not been run. The check stays on your order. Email <a href="mailto:support@jagatitlimited.com">support@jagatitlimited.com</a> with this page&rsquo;s address and a person will put it right.',
  not_found: 'No vehicle is recorded under that registration, so your check was not used. Check the plate against the V5C logbook and try again.',
  error: 'The history records did not answer just now. Your check was not used. Refresh this page in two minutes.',
  too_many: 'We tried more than once and could not make your report. Your check has not been used and stays on your order. Email <a href="mailto:support@jagatitlimited.com">support@jagatitlimited.com</a> with this page&rsquo;s address and a person will put it right.',
  refunded: 'This payment was refunded, so no more checks can be run on this order. Reports already made stay on this page.',
  no_credit: 'All checks on this order are used.'
};

/* ================= router: returns true when it handled the request ================= */
function handle(req, res, path, params){
  if (path === '/api/checkout') {
    if (req.method === 'POST') { checkout(req, res); return true; }
    redirect(res, 302, '/history-check'); return true;
  }
  if (path === '/api/stripe/webhook') {
    if (req.method !== 'POST') { C.send(res, 405, 'text/plain', 'POST only', 'no-store'); return true; }
    webhook(req, res); return true;
  }
  var m;
  if ((m = /^\/api\/locked\/([A-Za-z0-9]{2,12})$/.exec(path))) {
    var reg = C.cleanReg(m[1]);
    if (!payOn() || (params && params.get('split') === '1')) { C.send(res, 200, 'text/html; charset=utf-8', splitPanel(reg, params && params.get('kind') === 'bike' ? 'bike' : 'vehicle'), 'no-store'); return true; }
    if (!limit('lk:' + C.clientIp(req), 60, 60 * 1000)) { C.send(res, 429, 'text/plain', 'slow down', 'no-store'); return true; }
    C.lookup(reg).then(function(d){
      if (!d || d.error) return C.send(res, 200, 'text/html; charset=utf-8', lockedFragment(reg, {}), 'no-store');
      C.send(res, 200, 'text/html; charset=utf-8', lockedFragment(reg, d), 'no-store');
    }).catch(function(){ C.send(res, 200, 'text/html; charset=utf-8', lockedFragment(reg, {}), 'no-store'); });
    return true;
  }
  if ((m = /^\/api\/preview\/([A-Za-z0-9]{2,12})\/([12])\.jpg$/.exec(path))) {
    if (!payOn()) { C.send(res, 404, 'text/plain', 'not on sale', 'no-store'); return true; }
    var preg = C.cleanReg(m[1]), pn = Number(m[2]);
    if (!limit('pv:' + C.clientIp(req), 30, 60 * 1000)) { C.send(res, 429, 'text/plain', 'slow down', 'no-store'); return true; }
    C.lookup(preg).then(function(d){ return previewPages(preg, d && !d.error ? d : {}); }).then(function(r){
      var buf = r.pages[pn - 1];
      if (!buf) return C.send(res, 404, 'text/plain', 'no page', 'no-store');
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=600', 'X-Content-Type-Options': 'nosniff' });
      res.end(buf);
    }).catch(function(e){ console.log('preview error: ' + (e && e.message)); C.send(res, 500, 'text/plain', 'preview failed', 'no-store'); });
    return true;
  }
  if ((m = /^\/order\/([0-9a-f]{32})(?:\/(run|email)|\/([A-Z0-9]{2,12})\.pdf|\/([A-Z0-9]{2,12})\/page\/([1-8])\.jpg)?$/.exec(path))) {
    var token = m[1];
    var order = store.getOrder(token);
    if (!order) { C.send(res, 404, 'text/plain; charset=utf-8', 'No such order.', 'no-store'); return true; }
    confirmWithStripe(order).then(function(o){
      if (o.status !== 'paid') {
        if (m[2] || m[3] || m[4]) return C.send(res, 402, 'text/plain', 'Not paid.', 'no-store');
        return C.send(res, 402, 'text/html; charset=utf-8', notPaidPage(o), 'no-store');
      }
      if (m[3] || m[4]) {
        var rp = store.getReport(token, m[3] || m[4]);
        if (!rp) return C.send(res, 404, 'text/plain', 'No report for that registration on this order.', 'no-store');
        if (m[3]) return reportPdf(o, rp).then(function(buf){
          res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="bike-history-report-' + rp.reg + '.pdf"', 'Cache-Control': 'private, no-store' });
          res.end(buf);
        });
        return clearPages(o, rp).then(function(r){
          var buf = r.pages[Number(m[5]) - 1];
          if (!buf) return C.send(res, 404, 'text/plain', 'no page', 'no-store');
          res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600' });
          res.end(buf);
        });
      }
      if (m[2] === 'email') {
        if (req.method !== 'POST') return redirect(res, 303, '/order/' + token);
        return readBody(req, 4096).then(function(){
          if (!limit('em:' + token, 5, 3600 * 1000)) return redirect(res, 303, '/order/' + token);
          return mailReport(token).then(function(ok){
            C.send(res, 200, 'text/html; charset=utf-8', orderPage(store.getOrder(token), ok ? 'Sent to ' + C.esc(o.email) + '.' : 'We could not send the email just now. Download the PDF instead, or try again shortly.'), 'no-store');
          });
        });
      }
      if (m[2] === 'run') {
        if (req.method !== 'POST') return redirect(res, 303, '/order/' + token);
        return readBody(req, 4096).then(function(body){
          var rreg = C.cleanReg(new URLSearchParams(body).get('reg'));
          if (rreg.length < 2) return redirect(res, 303, '/order/' + token);
          return runCheck(token, rreg).then(function(r){
            if (r.status === 'ok') { return redirect(res, 303, '/order/' + token); }
            C.send(res, 200, 'text/html; charset=utf-8', orderPage(store.getOrder(token), NOTES[r.status] || NOTES.error), 'no-store');
          });
        });
      }
      /* the page itself: the first check runs here if the webhook has not done it yet */
      var first = store.getReport(token, o.reg) ? Promise.resolve({ status: 'ok' }) : runCheck(token, o.reg);
      return first.then(function(r){
        var o3 = store.getOrder(token);
        if (r.status === 'ok') mailIfNotSent(token);
        C.send(res, 200, 'text/html; charset=utf-8', orderPage(o3, r.status === 'ok' || r.status === 'no_credit' ? '' : (NOTES[r.status] || NOTES.error)), 'no-store');
      });
    }).catch(function(e){
      console.log('order page error ' + token.slice(0, 8) + ': ' + (e && e.message));
      C.send(res, 500, 'text/plain; charset=utf-8', 'Something went wrong showing your report. Refresh in a moment.', 'no-store');
    });
    return true;
  }
  return false;
}

/* Old success links (/report?session_id=cs_...) from before 12 Dec: there were no paid orders, so just go home. */
module.exports = { timing: timing, checkoutParams: checkoutParams, shopOpen: shopOpen, init: init, handle: handle, payOn: payOn, CSS: CSS, hookStack: hookStack, payBox: payBox, BEFORE_YOU_PAY: BEFORE_YOU_PAY, PLANS: PLANS, gbp: gbp, latched: latched, lockedFragment: lockedFragment, splitPanel: splitPanel };
