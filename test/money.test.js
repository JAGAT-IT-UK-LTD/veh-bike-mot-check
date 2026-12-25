/*
 * What a buyer keeps and what the site may spend (25 Dec 2026): a dropped supplier line does not use the credit up, one
 * credit gets at most three tries, seven hits at once send one mail, a refund ends the order, and somebody hears about an
 * order that waits. Every case here was red before the change.
 *
 *   node test/money.test.js        no network, see test/harness.js
 */
'use strict';
var H = require('./harness')('money.test');
var ok = H.ok, store = H.store;

(async function(){
  await H.listen();
  H.paid.approval.experian = true; /* in this process only */
  if (H.shop.timing) H.shop.timing.retryMs = 0;

  H.print('\nA dropped supplier line: the credit stays, three tries in all, then the order waits.');
  var a = H.order('cs_live_a');
  H.supplier = ['drop'];
  await H.pay('cs_live_a');
  var o = store.getOrder(a);
  ok('the first try failed and used nothing', H.supplierCalls() === 1 && o.used === 0, H.supplierCalls() + ' ' + JSON.stringify(o));
  var pg = await H.get('/order/' + a);
  ok('opening the order page tries again and shows the report', H.supplierCalls() === 2 && store.getOrder(a).used === 1 && /Download PDF/.test(pg.text), H.supplierCalls() + ' used ' + store.getOrder(a).used);
  await H.get('/order/' + a);
  ok('after the report no further call', H.supplierCalls() === 2);

  var b = H.order('cs_live_b'), before = H.supplierCalls();
  H.supplier = ['drop', 'drop', 'drop', 'drop', 'drop'];
  await H.pay('cs_live_b');
  for (var i = 0; i < 5; i++) pg = await H.get('/order/' + b);
  ok('three failed tries, never a fourth', H.supplierCalls() - before === 3, H.supplierCalls() - before);
  ok('the credit is still there and the page says a person will put it right', store.getOrder(b).used === 0 && /has not been used/.test(pg.text) && /a person will put it right/.test(pg.text));
  await H.wait(60);
  var told = H.mails.filter(function(m){ return m.to === 'support@jagatitlimited.com' && m.subject.indexOf(H.ref(b)) !== -1; });
  ok('support is told once, by order id only', told.length === 1 && !/buyer@example\.com|H220COU/.test(told[0].subject + told[0].text), JSON.stringify(told).slice(0, 200));
  H.supplier = [];

  H.print('\nOne credit is one report, however the requests arrive.');
  var c = H.order('cs_live_c', 'single', 'AA11AAA'); before = H.supplierCalls();
  H.supplierDelay = 30;
  store.markPaid(c, null);
  await Promise.all(['BB22BBB', 'CC33CCC', 'DD44DDD'].map(function(r){ return H.ask('POST', '/order/' + c + '/run', 'reg=' + r); }));
  ok('three registrations at once on one credit: one call, one report', H.supplierCalls() - before === 1 && store.getReports(c).length === 1 && store.getOrder(c).used === 1, (H.supplierCalls() - before) + ' calls, ' + store.getReports(c).length + ' reports');
  var d = H.order('cs_live_d', 'three'); before = H.supplierCalls();
  await H.pay('cs_live_d', 300);
  for (var r of ['BB22BBB', 'CC33CCC', 'DD44DDD', 'EE55EEE']) await H.ask('POST', '/order/' + d + '/run', 'reg=' + r);
  ok('a pack of three makes three reports and not a fourth call', H.supplierCalls() - before === 3 && store.getReports(d).length === 3 && store.getOrder(d).used === 3, (H.supplierCalls() - before) + ' calls');
  var e = H.order('cs_live_e', 'single', 'ZZ99ZZZ'); before = H.supplierCalls();
  H.supplier = ['empty'];
  await H.pay('cs_live_e');
  await H.get('/order/' + e); await H.get('/order/' + e);
  ok('a plate with no vehicle is asked once, not on every page view', H.supplierCalls() - before === 1 && store.getOrder(e).used === 0, H.supplierCalls() - before);
  var fixed = await H.ask('POST', '/order/' + e + '/run', 'reg=H220COU');
  ok('and the credit still buys the right plate', fixed.status === 303 && store.getOrder(e).used === 1, fixed.status);

  H.print('\nThe same registration: the same answer is not asked for again, and one plate cannot use up a pack.');
  async function daily(token, n){ for (var i = 0; i < n; i++) { store.open().prepare("UPDATE lookups SET created = '2026-01-01T00:00:00.000Z' WHERE token = ?").run(token); await H.get('/order/' + token); } }
  var s1 = H.order('cs_live_s1', 'three', 'ZZ99ZZZ'); before = H.supplierCalls();
  H.supplier = ['empty', 'empty', 'empty', 'empty', 'empty', 'empty', 'empty', 'empty', 'empty'];
  await H.pay('cs_live_s1'); await daily(s1, 9);
  ok('a plate with no vehicle is asked once, also when the page is opened on later days', H.supplierCalls() - before === 1, H.supplierCalls() - before);
  var s2 = H.order('cs_live_s2', 'five', 'DR11DRP'); before = H.supplierCalls();
  H.supplier = ['drop', 'drop', 'drop', 'drop', 'drop', 'drop', 'drop', 'drop', 'drop', 'drop', 'drop', 'drop', 'drop', 'drop', 'drop'];
  await H.pay('cs_live_s2'); await daily(s2, 15);
  ok('a plate that never answers gets three tries, not the tries of the whole pack', H.supplierCalls() - before === 3, H.supplierCalls() - before);
  H.supplier = [];
  var other = await H.ask('POST', '/order/' + s2 + '/run', 'reg=H220COU');
  ok('and the other four credits still work', other.status === 303 && store.getOrder(s2).used === 1, other.status);
  var s3 = H.order('cs_live_s3'), save = store.saveReport; before = H.supplierCalls();
  store.saveReport = function(){ throw new Error('disk full'); };
  await H.pay('cs_live_s3'); await daily(s3, 4);
  store.saveReport = save;
  ok('an answer that could not be stored is not bought again', H.supplierCalls() - before === 1, H.supplierCalls() - before);
  await H.get('/order/' + s3); await H.wait(60);
  ok('and support is told about that order', H.mails.some(function(m){ return m.to === 'support@jagatitlimited.com' && m.subject.indexOf(H.ref(s3)) !== -1; }));

  H.print('\nAn answer the report cannot be drawn from does not stop the server.');
  var loose = [], real = H.paid.historyLookup;
  function caught(e){ loose.push(String(e && e.message)); }
  process.on('unhandledRejection', caught);
  H.paid.historyLookup = function(){ return Promise.resolve({ status: 'ok', result: { make: 'X', finance_data_items: [null] } }); };
  var odd = H.order('cs_live_odd'); await H.pay('cs_live_odd'); await H.get('/order/' + odd); await H.wait(60);
  H.paid.historyLookup = real; process.removeListener('unhandledRejection', caught);
  ok('no error is left loose (one would end the process)', loose.length === 0, loose.join(' / '));

  H.print('\nSeven hits at once, one mail.');
  var f = H.order('cs_live_f'); H.mails.length = 0; before = H.supplierCalls();
  await Promise.all([0, 1, 2, 3, 4, 5, 6].map(function(n){ return n < 3 ? H.pay('cs_live_f', 0) : H.get('/order/' + f); }));
  await H.wait(1200);
  ok('one supplier call and one report mail', H.supplierCalls() - before === 1 && H.mails.length === 1, H.mails.length + ' mails, ' + (H.supplierCalls() - before) + ' calls');
  await H.get('/order/' + f); await H.wait(80);
  ok('coming back later sends no second one', H.mails.length === 1, H.mails.length);
  var g = H.order('cs_live_g'); H.mails.length = 0; H.mailFails = true; H.logs.length = 0;
  await H.pay('cs_live_g', 1000);
  ok('a mail that fails is not marked sent, and the log holds no address', store.getOrder(g).emailed_at === null && H.logs.some(function(l){ return /email failed/.test(l); }) && !/@/.test(H.logs.join(' ')), H.logs.join(' / '));
  H.mailFails = false; H.mails.length = 0;
  await H.get('/order/' + g); await H.wait(900);
  ok('the next visit sends it', H.mails.length === 1 && !!store.getOrder(g).emailed_at, H.mails.length);

  H.print('\nRefunds.');
  var h = H.order('cs_live_h', 'three');
  await H.pay('cs_live_h', 300); before = H.supplierCalls();
  function charge(token, extra){ return Object.assign({ id: 'ch_x', object: 'charge', amount: 999, amount_refunded: 999, refunded: true, metadata: { site: 'bikemotcheck', token: token } }, extra || {}); }
  await H.hook('charge.refunded', charge(h));
  ok('a refunded payment has no credits left', store.getOrder(h).credits === 0, store.getOrder(h).credits);
  var ran = await H.ask('POST', '/order/' + h + '/run', 'reg=BB22BBB');
  ok('and never calls the supplier again', H.supplierCalls() === before && /refunded/.test(ran.text), H.supplierCalls() - before);
  await H.pay('cs_live_h');
  ok('a late or repeated paid event does not bring the credits back', store.getOrder(h).credits === 0 && H.supplierCalls() === before);
  ok('the report already made can still be read', /Download PDF/.test((await H.get('/order/' + h)).text));
  var j = H.order('cs_live_j');
  await H.hook('charge.refunded', charge(j)); before = H.supplierCalls();
  await H.pay('cs_live_j'); await H.get('/order/' + j);
  ok('refund first, paid event second: still no call', H.supplierCalls() === before && store.getOrder(j).credits === 0, H.supplierCalls() - before);
  var direct = await H.paid.historyLookup('H220COU', 'cs_live_j');
  ok('the last line of defence refuses it too', direct.status !== 'ok' && H.supplierCalls() === before, direct.status);
  var k = H.order('cs_live_k', 'three'); await H.pay('cs_live_k', 300); H.mails.length = 0;
  await H.hook('charge.refunded', charge(k, { amount_refunded: 333, refunded: false }));
  ok('a part refund leaves the credits and asks a person to look', store.getOrder(k).credits === 3 && H.mails.length === 1 && H.mails[0].to === 'support@jagatitlimited.com', store.getOrder(k).credits + ' ' + H.mails.length);
  await H.hook('charge.refunded', charge(k, { metadata: { site: 'othersite', token: k } }));
  ok('another site\'s refund on the shared account changes nothing', store.getOrder(k).credits === 3);

  H.print('\nSomebody hears about a payment that waits.');
  H.paid.approval.experian = false;
  var l = H.order('cs_live_l'); H.mails.length = 0; H.logs.length = 0;
  await H.pay('cs_live_l'); await H.get('/order/' + l); await H.get('/order/' + l); await H.wait(60);
  var lines = H.logs.filter(function(x){ return /^PAID ORDER WAITING/.test(x); });
  ok('one log line: the order id, no registration, no address', lines.length === 1 && lines[0].indexOf(H.ref(l)) !== -1 && !/H220COU|@/.test(H.logs.join(' ')), H.logs.join(' / '));
  ok('one mail to our own support address, with the order id only', H.mails.length === 1 && H.mails[0].to === 'support@jagatitlimited.com' && H.mails[0].text.indexOf(H.ref(l)) !== -1 && !/H220COU|buyer@/.test(JSON.stringify(H.mails)), JSON.stringify(H.mails).slice(0, 300));
  H.mails.length = 0; H.logs.length = 0;
  var lost = { id: 'cs_live_lost', livemode: true, status: 'complete', payment_status: 'paid', customer_details: { email: 'buyer@example.com' }, metadata: { site: 'bikemotcheck', plan: 'single', token: 'ab'.repeat(16) } };
  await H.hook('checkout.session.completed', lost); await H.hook('checkout.session.completed', lost);
  ok('a paid session with no stored order: one log line, one mail, no buyer data', H.logs.length === 1 && /^PAID SESSION WITHOUT AN ORDER/.test(H.logs[0]) && H.mails.length === 1 && !/buyer@/.test(JSON.stringify(H.mails) + H.logs.join('')), H.logs.join(' / ') + ' mails ' + H.mails.length);
  await H.hook('checkout.session.completed', Object.assign({}, lost, { metadata: { site: 'othersite', token: 'cd'.repeat(16) } }));
  ok('another site\'s session is left alone', H.mails.length === 1 && H.logs.length === 1);

  H.print('\nA Stripe page is open for an hour, not a day.');
  H.paid.approval.experian = true; H.bodies.length = 0;
  await H.buy();
  var exp = Number(new URLSearchParams(H.bodies.join('&')).get('expires_at')), mins = (exp - Date.now() / 1000) / 60;
  ok('expires_at is 60 minutes from now', mins > 58 && mins <= 60.5, mins);
  H.done();
})().catch(function(e){ console.error(e); process.exit(1); });
