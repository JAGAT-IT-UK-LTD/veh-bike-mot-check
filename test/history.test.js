/*
 * The paid bike history report, proved against recorded supplier answers.
 *
 *   node test/history.test.js
 *
 * No network call of any kind. One Auto's AutoCheck costs about two pounds a lookup, so nothing
 * here, and no deploy step, may touch the live endpoint (owner's rule since 10 October 2026). This
 * reads recorded JSON files off disk instead: two supplier answers and one free DVSA MOT record.
 *
 * It exists to stop the one mistake ADAPTER.md calls the worst a vehicle check can make: a plate
 * with no vehicle behind it answers 200 with success true and every identity field empty, and
 * rendered naively that reads as a clean bike with no finance and no write-off.
 */
'use strict';
var fs = require('fs');
var path = require('path');
var paid = require('../lib/paid');
var model = require('../report/model');

var DIR = path.join(__dirname, 'fixtures');
function fixture(name) { return JSON.parse(fs.readFileSync(path.join(DIR, name), 'utf8')); }
var failed = 0;
function ok(label, pass, saw) {
  if (pass) { console.log('  pass  ' + label); return; }
  failed++;
  console.log('  FAIL  ' + label + (saw === undefined ? '' : '\n        saw: ' + String(saw).slice(0, 200)));
}
var dvsa = fixture('dvsa-bike.sample.json');

console.log('\nA plate with no vehicle behind it. This is the one that must never read as clean.');
var empty = fixture('oneauto-empty-plate.sample.json');
ok('the supplier answer carries no vehicle', paid.vehicleIdentified(empty.result) === false);

console.log('\nA real recorded answer, a vehicle with things against it.');
var real = fixture('oneauto-autocheck.sample.json');
ok('the supplier answer carries a vehicle', paid.vehicleIdentified(real.result) === true);
var rep = model.buildReport({ reg: 'H220COU', dvsa: dvsa, supplier: real.result });
function sec(id) { return rep.sections.filter(function(s){ return s.id === id; })[0]; }
ok('outstanding finance is reported as Act', sec('finance').status === 'ACT', sec('finance').headline);
ok('the write-off is reported as Act', sec('writeoff').status === 'ACT');
ok('the import marker is reported', sec('impexp').status === 'CHECK');
ok('it is not drawn as an all-clear', rep.verdict.level === 'high', rep.verdict.headline);
var all = JSON.stringify(rep);
ok('the forbidden supplier words never reach the reader', !/\bHPI\b|AutoCheck|powered by Experian/i.test(all));
ok('the Experian credit is in the paid report', /Data provided by Experian/i.test(all));
ok('the full VIN is never shown', !/vehicle_identification_number/.test(all));

console.log('\nBefore payment: the history half is locked, nothing invented.');
var pre = model.buildReport({ reg: 'H220COU', dvsa: dvsa, supplier: null });
ok('ten history checks are locked', pre.lockedCount === 10 && pre.sections.filter(function(s){ return s.status === 'LOCKED'; }).length === 10);
ok('no locked section claims a result', pre.sections.filter(function(s){ return s.paid; }).every(function(s){ return /unlock/i.test(s.headline); }));
ok('the quick read is hedged', /We are not certain\./.test(pre.verdict.headline), pre.verdict.headline);
ok('the MOT half is real: tests counted from the record', pre.mot.total === (dvsa.motTests || []).length, pre.mot.total);
ok('the supplier name is not in the unpaid report', !/Experian|One Auto/i.test(JSON.stringify(pre)));

console.log('\nThe Stripe webhook signature.');
var crypto = require('crypto');
var secret = 'whsec_test_only_not_a_real_secret';
var body = '{"type":"checkout.session.completed"}';
var t = Math.floor(Date.now() / 1000);
var sig = crypto.createHmac('sha256', secret).update(t + '.' + body).digest('hex');
ok('a correctly signed body passes', paid.verifyStripeSignature(body, 't=' + t + ',v1=' + sig, secret) === true);
ok('a wrong signature fails', paid.verifyStripeSignature(body, 't=' + t + ',v1=' + sig.replace(/^./, sig[0] === 'a' ? 'b' : 'a'), secret) === false);
ok('a changed body fails', paid.verifyStripeSignature(body + ' ', 't=' + t + ',v1=' + sig, secret) === false);
ok('an old timestamp fails', paid.verifyStripeSignature(body, 't=' + (t - 3600) + ',v1=' + crypto.createHmac('sha256', secret).update((t - 3600) + '.' + body).digest('hex'), secret) === false);
ok('no header fails', paid.verifyStripeSignature(body, '', secret) === false);
ok('no secret fails', paid.verifyStripeSignature(body, 't=' + t + ',v1=' + sig, '') === false);

console.log('\n' + (failed ? 'history.test  ' + failed + ' failed.' : 'history.test  all passed.'));
process.exit(failed ? 1 : 0);
