/*
 * The three guides built on our count of DVSA's 2025 test files: the page and the file must say the same.
 *   node test/articles.test.js
 */
'use strict';
var F = require('../lib/facts'), B = F.bikes, G = {};
var guides = require('../lib/guides');
guides.list.forEach(function(g){ G[g.slug] = g; });
var failed = 0;
function ok(label, pass, saw){
  if (pass) return console.log('  pass  ' + label);
  failed++; console.log('  FAIL  ' + label + (saw === undefined ? '' : '\n        saw: ' + String(saw).slice(0, 300)));
}
/* the rows of one table, as text */
function rows(body, id){
  var t = body.slice(body.indexOf('id="' + id + '"')); t = t.slice(t.indexOf('<tbody>'), t.indexOf('</tbody>'));
  return (t.match(/<tr[\s\S]*?<\/tr>/g) || []).map(function(r){ return (r.match(/<td[\s\S]*?<\/td>/g) || []).map(function(c){ return c.split('<br>')[0].replace(/<[^>]+>/g, ''); }); });
}
/* written words: no table, no script */
function count(body){ return body.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<table[\s\S]*?<\/table>/g, ' ').replace(/<select[\s\S]*?<\/select>/g, ' ').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length; }
function tableFaults(got){
  return B.models.filter(function(m, i){ var r = got[i] || []; return r[0] !== m[0] || r[1] !== B.groups[m[1]].label || r[2] !== F.comma(m[2]) || r[3] !== m[4].toFixed(1) + '%'; });
}

console.log('\nThe file itself.');
ok('fail rate = failed / tests for each bike', B.models.every(function(m){ return Math.abs(100 * m[3] / m[2] - m[4]) < 0.051; }));
ok('the size groups give the total and their rates', ['s', 'm', 'l'].every(function(k){ var x = B.groups[k]; return Math.abs(100 * x.fails / x.tests - x.rate) < 0.051; }) && B.groups.s.tests + B.groups.m.tests + B.groups.l.tests <= B.all[0]);
ok('worst bike first', B.models.every(function(m, i){ return !i || B.models[i - 1][4] >= m[4]; }));

console.log('\nFail rate by model.');
var body = G['motorbike-mot-fail-rate-by-model'].body, got = rows(body, 'rates');
ok('all ' + B.models.length + ' rows are the rows of the file', got.length === B.models.length && !tableFaults(got).length, tableFaults(got).slice(0, 3).join(' | '));
ok('the check goes red when one figure is changed', tableFaults(got.map(function(r, i){ return i === 7 ? [r[0], r[1], r[2], '1.0%'] : r; })).length === 1);
ok('the first lines name the highest and the lowest', body.slice(0, 500).indexOf(B.models[0][0] + ' failed') > -1 && body.slice(0, 500).indexOf(B.models[B.models.length - 1][0] + ' failed') > -1);

console.log('\nWhy bikes fail.');
body = G['motorcycle-mot-check-uk'].body; got = rows(body, 'reasons-table');
ok(got.length + ' reasons with the counts of the file, most common first', got.length >= 15 && got.every(function(r, i){ var f = B.reasons.filter(function(x){ return x[0] === r[0]; })[0]; return f && r[1] === F.comma(f[1]) && r[2] === (Math.round(1000 * f[1] / B.all[1]) / 10).toFixed(1) + '%' && (!i || Number(got[i - 1][1].replace(/,/g, '')) >= f[1]); }));
ok('"about one failed test in six" is true for the stop lamp', Math.round(B.all[1] / B.reasons[0][1]) === 6 && B.reasons[0][0] === 'Stop lamp', B.all[1] / B.reasons[0][1]);
ok('the title and the description count the table right', G['motorcycle-mot-check-uk'].desc.indexOf('the ' + got.length + ' most common') > -1);

console.log('\nUsed 125s.');
body = G['used-125-motorbike-checks'].body; got = rows(body, 'small-table');
ok(got.length + ' bikes, all up to 125 cc and as in the file', got.length === B.only125.length && got.every(function(r){ var m = B.models.filter(function(x){ return x[0] === r[0]; })[0]; return m && m[1] === 's' && r[1] === F.comma(m[2]) && r[2] === m[4].toFixed(1) + '%'; }));
ok('the parts table is the file', rows(body, 'faults-table').every(function(r){ return r[1] === B.faults.s.percent[r[0]].toFixed(1) + '%' && r[2] === B.faults.l.percent[r[0]].toFixed(1) + '%'; }));
ok('the next lowest after the first are the ones named', B.models.filter(function(m){ return B.only125.indexOf(m[0]) > -1; }).slice(-3).map(function(m){ return m[0]; }).join() === 'Honda MSX125 Grom,Honda Forza 125,Honda Monkey 125');

console.log('\nAll three.');
require('../lib/articles').forEach(function(a){
  var g = G[a.slug], n = count(g.body), text = g.body.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ');
  ok(a.slug + ': ' + n + ' words, 4 to 6 questions, sources with the day read, a button to the free check', n >= 700 && n <= 1300 && g.faq.length >= 4 && g.faq.length <= 6 && g.body.indexOf('id="sources"') > -1 && g.body.indexOf('read on ' + F.day('2026-12-25')) > -1 && /class="cta" href="\/"/.test(g.body), n + ' words');
  ok(a.slug + ': plain text', !/[\u2013\u2014!]|\bbest\b|leading|trusted by|undefined|NaN/.test(text), (text.match(/.{20}([\u2013\u2014!]|\bbest\b|leading|trusted by|undefined|NaN).{20}/) || [])[0]);
  ok(a.slug + ': the questions in the data are on the page', g.faq.every(function(f){ return guides.plain(g.body).indexOf(f.q) > -1 && guides.plain(g.body).indexOf(f.a) > -1; }));
});
console.log('\narticles.test  ' + (failed ? failed + ' failed.' : 'all passed.') + '\n');
process.exit(failed ? 1 : 0);
