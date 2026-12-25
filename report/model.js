/*
 * One report shape for the bike history report. The free result on the page, the blurred
 * preview, the paid PDF and the email all render from this, so a section can never say one
 * thing on screen and another on paper.
 *
 * Two halves:
 *   - the MOT half, from the free DVSA MOT record (always filled, before and after payment);
 *   - the history half, from the paid supplier lookup (One Auto, Experian data). Before payment
 *     nobody has looked it up, so those sections are LOCKED and say so. Nothing in a locked
 *     section is invented: no fake status, no fake count.
 *
 * Every section is CLEAR, CHECK, ACT, INFO or LOCKED, and always carries a one line answer.
 */
'use strict';

var MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
function ymd(d){
  if (!d) return '';
  var t = Date.parse(d);
  if (!t) return String(d).slice(0, 10);
  var x = new Date(t);
  return x.getUTCDate() + ' ' + MONTHS[x.getUTCMonth()] + ' ' + x.getUTCFullYear();
}
function n(v){ var x = parseInt(String(v == null ? '' : v).replace(/[^0-9]/g, ''), 10); return isNaN(x) ? null : x; }
function cm(v){ return String(v).replace(/(.)(?=(...)+$)/g, '$1,'); }
function plural(k, word){ return k + ' ' + word + (k === 1 ? '' : 's'); }

/* The paid checks, in the order a buyer cares about them. The free view never shows these. */
var PAID = [
  { id: 'finance', title: 'Outstanding finance' },
  { id: 'writeoff', title: 'Insurance write-off' },
  { id: 'stolen', title: 'Stolen marker' },
  { id: 'scrapped', title: 'Scrapped marker' },
  { id: 'highrisk', title: 'High-risk marker' },
  { id: 'impexp', title: 'Imported or exported' },
  { id: 'plates', title: 'Plate changes' },
  { id: 'keepers', title: 'Previous keepers' },
  { id: 'colour', title: 'Colour changes' },
  { id: 'logbook', title: 'Logbook (V5C) issue dates' }
];

/* ---- The MOT half: our own arithmetic on the DVSA record, with the working shown. ---- */
function analyseMot(v){
  var tests = (v && v.motTests || []).slice().sort(function(a, b){ return Date.parse(a.completedDate) - Date.parse(b.completedDate); });
  var passes = 0, fails = 0, dangerous = 0, readings = [], drops = [], adv = {};
  tests.forEach(function(t){
    var pass = String(t.testResult || '').toUpperCase().indexOf('PASS') === 0;
    if (pass) passes++; else fails++;
    (t.defects || []).forEach(function(d){
      if (d.dangerous) dangerous++;
      var ty = String(d.type || '').toUpperCase();
      if (ty === 'ADVISORY' || ty === 'MINOR') {
        var key = String(d.text || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim().slice(0, 48);
        if (key) adv[key] = (adv[key] || 0) + 1;
      }
    });
    var m = n(t.odometerValue);
    if (m != null && String(t.odometerResultType || 'READ').toUpperCase() === 'READ') {
      var miles = String(t.odometerUnit || '').toLowerCase().indexOf('km') === 0 ? Math.round(m * 0.621371) : m;
      if (readings.length && miles < readings[readings.length - 1].miles) drops.push({ from: readings[readings.length - 1], to: { miles: miles, date: t.completedDate } });
      readings.push({ miles: miles, date: t.completedDate });
    }
  });
  var repeats = Object.keys(adv).filter(function(k){ return adv[k] >= 2; }).length;
  var expiry = null;
  tests.forEach(function(t){ if (t.expiryDate && (!expiry || Date.parse(t.expiryDate) > Date.parse(expiry))) expiry = t.expiryDate; });
  var recent = tests.slice(-2).some(function(t){ return (t.defects || []).some(function(d){ return d.dangerous; }); });
  return { tests: tests, total: tests.length, passes: passes, fails: fails, dangerous: dangerous, recentDangerous: recent,
           readings: readings, drops: drops, repeats: repeats, expiry: expiry,
           expired: expiry ? Date.parse(expiry) < Date.now() : null,
           recall: v ? String(v.hasOutstandingRecall || 'Unknown') : 'Unknown' };
}

var DVSA_SRC = { name: 'Official UK MOT records', checkedOn: '' };
var HIST_SRC = { name: 'Licensed vehicle history data. Data provided by Experian.', checkedOn: '' };

function motSections(a, v, day, word){
  var src = { name: DVSA_SRC.name, checkedOn: day };
  var out = [];
  out.push(a.expiry
    ? { id: 'mot', title: 'MOT status', status: a.expired ? 'ACT' : 'CLEAR',
        headline: a.expired ? 'MOT expired on ' + ymd(a.expiry) + '.' : 'MOT valid until ' + ymd(a.expiry) + '.',
        lines: [a.expired ? 'It may only be ' + (word === 'bike' ? 'ridden' : 'driven') + ' to a booked MOT test. Ask the seller why it lapsed.' : 'Check the date on the seller\'s certificate matches.'], source: src }
    : { id: 'mot', title: 'MOT status', status: 'INFO', headline: 'No MOT test on record.',
        lines: ['The first MOT is due three years after first registration. Newer ' + word + 's, imports and ' + word + 's from Northern Ireland have no record here.'], source: src });
  out.push({ id: 'tests', title: 'MOT test record', status: a.recentDangerous ? 'ACT' : (a.fails > a.passes ? 'CHECK' : (a.total ? 'CLEAR' : 'INFO')),
    headline: a.total ? plural(a.total, 'test') + ': ' + a.passes + ' passed, ' + a.fails + ' failed' + (a.dangerous ? ', ' + plural(a.dangerous, 'dangerous defect') : '') + '.' : 'No tests recorded.',
    lines: a.tests.slice().reverse().map(function(t){
      var pass = String(t.testResult || '').toUpperCase().indexOf('PASS') === 0;
      var m = n(t.odometerValue);
      var d = (t.defects || []).map(function(x){ return String(x.type || '').replace(/_/g, ' ').toLowerCase() + (x.dangerous ? ' (dangerous)' : '') + ': ' + String(x.text || ''); });
      return ymd(t.completedDate) + ': ' + (pass ? 'PASS' : 'FAIL') + (m != null ? ', ' + cm(m) + ' ' + String(t.odometerUnit || 'mi').toLowerCase() : '') + (d.length ? '. ' + d.join('; ') : '');
    }).slice(0, 14), source: src });
  out.push({ id: 'mileage', title: 'Mileage from MOT tests', status: a.drops.length ? 'ACT' : (a.readings.length ? 'CLEAR' : 'INFO'),
    headline: a.drops.length ? 'Mileage went down ' + plural(a.drops.length, 'time') + ' between tests.' : (a.readings.length ? plural(a.readings.length, 'mileage reading') + ', none lower than the one before.' : 'No mileage readings on record.'),
    lines: a.drops.map(function(d){ return cm(d.from.miles) + ' miles on ' + ymd(d.from.date) + ', then ' + cm(d.to.miles) + ' on ' + ymd(d.to.date) + '. A replaced clock needs a receipt.'; }), source: src });
  out.push({ id: 'advisories', title: 'Repeated advisories', status: a.repeats ? 'CHECK' : 'CLEAR',
    headline: a.repeats ? plural(a.repeats, 'advisory') + ' came back at more than one test.' : 'No advisory repeated across tests.',
    lines: a.repeats ? ['A fault noted twice is a job nobody has done. Price it into your offer.'] : [], source: src });
  var rc = a.recall.toLowerCase();
  out.push({ id: 'recall', title: 'Outstanding recall flag', status: rc === 'yes' ? 'CHECK' : (rc === 'no' ? 'CLEAR' : 'INFO'),
    headline: rc === 'yes' ? 'An outstanding safety recall is flagged.' : (rc === 'no' ? 'No outstanding recall flagged.' : 'The maker has not supplied recall data for this ' + word + '.'),
    lines: rc === 'yes' ? ['Recall work is free at a franchised dealer, whatever the age of the ' + word + '.'] : [], source: src });
  return out;
}

/* ---- The history half, from the paid lookup (AutoCheck shape, snake_case). ---- */
function paidSections(r, day, word){
  var src = { name: HIST_SRC.name, checkedOn: day };
  function sec(id, status, headline, lines){ var p = PAID.filter(function(x){ return x.id === id; })[0]; return { id: id, title: p.title, status: status, headline: headline, lines: lines || [], source: src, paid: true }; }
  var out = [];
  var fin = r.finance_data_items || [];
  out.push(fin.length ? sec('finance', 'ACT', plural(fin.length, 'finance agreement') + ' recorded.', fin.map(function(f){
    return [f.agreement_type, f.finance_company].filter(Boolean).join(' with ') + (f.agreement_date ? ', started ' + ymd(f.agreement_date) : '') + (f.agreement_term_months ? ' over ' + f.agreement_term_months + ' months' : '') + (f.contact_number ? '. Lender contact ' + f.contact_number : '');
  }).concat(['The lender may still own this ' + word + '. Do not pay until the seller shows, in writing from the lender, that it is settled.']))
    : sec('finance', 'CLEAR', 'No outstanding finance recorded.'));
  var cond = r.condition_data_items || [];
  out.push(cond.length ? sec('writeoff', 'ACT', 'Recorded as an insurance write-off.', cond.map(function(c){
    return 'Category ' + (c.loss_type || 'not given') + (c.date_of_loss ? ', loss dated ' + ymd(c.date_of_loss) : '') + (c.insurer_name ? ', insurer ' + c.insurer_name : '');
  }).concat(['Category S and N ' + word + 's can be repaired and sold, but are worth less and the repair quality is the whole question.']))
    : sec('writeoff', 'CLEAR', 'No insurance write-off recorded.'));
  var st = r.stolen_vehicle_data_items || [];
  out.push(st.length ? sec('stolen', 'ACT', 'Recorded as stolen.', st.map(function(s){ return (s.date_reported ? 'Reported ' + ymd(s.date_reported) : 'Theft marker recorded') + (s.police_force ? ', ' + s.police_force : '') + '. Do not buy. Contact the police.'; }))
    : sec('stolen', 'CLEAR', 'Not recorded as stolen.'));
  out.push(r.is_scrapped ? sec('scrapped', 'ACT', 'Recorded as scrapped' + (r.scrapped_date ? ' on ' + ymd(r.scrapped_date) : '') + '.', [r.certificate_of_destruction_issued ? 'A certificate of destruction was issued, so it must never return to the road.' : 'The bike was notified to DVLA as destroyed.'])
    : sec('scrapped', 'CLEAR', 'No scrapped marker.'));
  var risk = r.high_risk_data_items || [];
  out.push(risk.length ? sec('highrisk', 'CHECK', 'A third party has registered an interest.', risk.map(function(x){ return [x.reason, x.company_name].filter(Boolean).join(', ') + (x.date_of_interest ? ', ' + ymd(x.date_of_interest) : ''); }).concat(['This can mean a dispute, a logbook loan or a security marker. Ask the seller.']))
    : sec('highrisk', 'CLEAR', 'No high-risk marker.'));
  var imp = !!r.is_imported, exp = !!(r.is_exported || r.was_exported);
  out.push((imp || exp) ? sec('impexp', 'CHECK', (imp ? 'Imported' + (r.imported_date ? ' ' + ymd(r.imported_date) : '') : 'Export marker recorded') + '.', ['Imports can differ in specification and their history is harder to trace.'])
    : sec('impexp', 'CLEAR', 'Not imported, no export marker.'));
  var ch = r.cherished_data_items || [];
  out.push(r.cherished_data_qty ? sec('plates', 'CHECK', plural(r.cherished_data_qty, 'plate change') + ' recorded.', ch.map(function(c){ return (c.previous_vehicle_registration_mark ? 'Was ' + c.previous_vehicle_registration_mark : 'Plate transfer') + (c.date_of_transfer ? ' until ' + ymd(c.date_of_transfer) : ''); }))
    : sec('plates', 'CLEAR', 'No plate changes recorded.'));
  var kd = (r.keeper_data_items || [])[0] || {};
  var keepers = kd.number_previous_keepers != null ? kd.number_previous_keepers : r.keeper_changes_qty;
  out.push(keepers != null ? sec('keepers', 'INFO', plural(Number(keepers), 'previous keeper') + '.', kd.date_of_last_keeper_change ? ['Last keeper change ' + ymd(kd.date_of_last_keeper_change) + '. The name on the V5C should be the seller.'] : ['The name on the V5C should be the seller.'])
    : sec('keepers', 'INFO', 'Keeper count not supplied.'));
  out.push(r.colour_changes_qty ? sec('colour', 'CHECK', plural(r.colour_changes_qty, 'colour change') + ' recorded' + (r.original_colour ? ', originally ' + r.original_colour : '') + '.', ['A respray can hide repairs. Ask why.'])
    : sec('colour', 'CLEAR', 'No colour changes recorded.'));
  var v5 = (r.v5c_data_items || []).map(function(x){ return ymd(x.date_v5c_issued); }).filter(Boolean);
  out.push(v5.length ? sec('logbook', 'INFO', plural(v5.length, 'logbook') + ' issued, the last on ' + v5[v5.length - 1] + '.', ['The seller\'s V5C should carry the latest issue date.'])
    : sec('logbook', 'INFO', 'No logbook issue dates supplied.'));
  return out;
}

function lockedSections(){
  return PAID.map(function(p){ return { id: p.id, title: p.title, status: 'LOCKED', headline: 'Checked the moment you unlock this report.', lines: ['This check is run for this registration only after payment.'], source: { name: 'Licensed vehicle history data', checkedOn: '' }, paid: true }; });
}

/* Make, model and the rest, from whichever source has them. The full VIN is never shown. */
function identity(reg, v, r){
  var make = (r && r.dvla_manufacturer_desc) || (v && v.make) || '';
  var model = (r && r.dvla_model_desc) || (v && v.model) || '';
  var rows = [];
  if (v && v.primaryColour || r && r.colour) rows.push(['Colour', (r && r.colour) || v.primaryColour]);
  if (v && v.fuelType || r && r.dvla_fuel_desc) rows.push(['Fuel', (r && r.dvla_fuel_desc) || v.fuelType]);
  if (v && v.engineSize || r && r.engine_capacity_cc) rows.push(['Engine', String((r && r.engine_capacity_cc) || v.engineSize) + 'cc']);
  var first = (r && r.first_registration_date) || (v && (v.registrationDate || v.firstUsedDate));
  if (first) rows.push(['First registered', ymd(first)]);
  var vl5 = r && (r.vin_last_5 || (r.vehicle_identification_number ? String(r.vehicle_identification_number).slice(-5) : ''));
  if (vl5) rows.push(['VIN, last 5', String(vl5)]);
  return { make: String(make).toUpperCase(), model: String(model).toUpperCase(), rows: rows };
}

var STATUS_WORD = { CLEAR: 'Clear', CHECK: 'Check', ACT: 'Act', INFO: 'Info', LOCKED: 'Locked' };

/**
 * buildReport({ reg, dvsa, supplier, generatedAt }) where supplier is the paid lookup's
 * `result` object or null before payment.
 */
function buildReport(o){
  var gen = o.generatedAt || new Date().toISOString();
  var day = ymd(gen);
  var a = analyseMot(o.dvsa || {});
  var r = o.supplier || null;
  var word = require('../lib/kind').noun(o.dvsa); /* 'bike' only for a motorcycle */
  var mot = motSections(a, o.dvsa || {}, day, word);
  var hist = r ? paidSections(r, day, word) : lockedSections();
  var sections = hist.concat(mot);
  var acts = sections.filter(function(s){ return s.status === 'ACT'; }).length;
  var checks = sections.filter(function(s){ return s.status === 'CHECK'; }).length;
  var verdict;
  if (r) {
    verdict = acts ? { level: 'high', headline: plural(acts, 'thing') + ' to deal with before you buy.', detail: 'Read the items marked Act. Each is a question for the seller, and some are reasons to walk away.' }
      : checks ? { level: 'medium', headline: 'Nothing serious recorded, ' + plural(checks, 'item') + ' to ask about.', detail: 'No finance, write-off, theft or scrap marker. Read the items marked Check.' }
      : { level: 'low', headline: 'Nothing recorded against this ' + word + '.', detail: 'No finance, write-off, theft or scrap marker was found on the records at the time of this report.' };
  } else {
    /* The free quick read, hedged on purpose: the free view is a partial read (FREE-RESULT-LOCKED-PDF). */
    var risky = a.drops.length || a.expired || a.recentDangerous || (a.total >= 3 && a.fails > a.passes);
    verdict = risky ? { level: 'medium', headline: 'Our quick read: this ' + word + ' may be on the risky side. We are not certain.', detail: 'The MOT record shows something to ask about. The history checks below are not run yet.' }
      : { level: 'low', headline: 'Our quick read: this ' + word + ' looks likely to be OK. We are not certain.', detail: 'The MOT record looks consistent. The history checks below are not run yet.' };
  }
  return {
    reg: o.reg, generatedAt: gen, day: day, paid: !!r,
    identity: identity(o.reg, o.dvsa, r),
    mot: { total: a.total, readings: a.readings.length },
    verdict: verdict, sections: sections,
    lockedCount: r ? 0 : PAID.length,
    attribution: [
      'MOT history, mileage and recall flag: official UK MOT records (DVSA), Open Government Licence.',
      r ? 'Finance, write-off, stolen, scrapped, high-risk, import and export, plate, keeper, colour and logbook data: data provided by Experian, through One Auto API.' : 'History checks: licensed vehicle data, run after payment.'
    ],
    limits: [
      'This report shows what the records held at the moment it was made. Records can be incomplete or late.',
      'It is not an inspection. Nothing here tells you the condition of the engine, frame, brakes or suspension.',
      'Compare the registration, frame number and colour with the ' + word + ' and the seller\'s V5C logbook.',
      'Northern Ireland MOT tests are not in the MOT records used here.'
    ]
  };
}

module.exports = { buildReport: buildReport, analyseMot: analyseMot, PAID: PAID, STATUS_WORD: STATUS_WORD, ymd: ymd };
