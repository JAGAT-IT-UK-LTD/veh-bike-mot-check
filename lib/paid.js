/*
 * The paid side's three outside calls: the history supplier (One Auto, Experian data), the Stripe
 * webhook signature, and the report email. Keys are read by name from the environment, never logged.
 */
'use strict';
var https = require('https');
var crypto = require('crypto');
var guard = require('./guard');

/* ---- Experian approval. One Auto wrote on 14 Dec 2026: Experian data may be resold only after Experian has approved the
   site. The approval of 22 Dec 2026 does not include this one. Turned on only by a pull request, after One Auto names this
   site in writing. It is not read from the environment on purpose: SHOP_OPEN=1 and the keys on the box cannot sell
   without it. lib/shop.js payOn() reads it, and historyLookup below refuses on it. ---- */
var approval = { experian: false };

/* ---- One Auto: one lookup costs money (about £2.00 + VAT), so it runs only for a paid credit, and only after
   lib/guard.js allows it (production, a live paid session, a fresh claim). Tests use test/fixtures only. ---- */
var HISTORY_API_KEY = process.env.HISTORY_API_KEY || '';
var HISTORY_ENDPOINT = process.env.HISTORY_ENDPOINT || '';
var HISTORY_KEY_HEADER = process.env.HISTORY_KEY_HEADER || 'x-api-key';

function supplierConfigured(){ return !!(HISTORY_API_KEY && HISTORY_ENDPOINT); }

/* A plate with no vehicle answers 200, success true, every identity field null (ADAPTER.md).
   That is "no vehicle found", never "nothing against it". */
function vehicleIdentified(r){
  return !!(r && (r.dvla_manufacturer_desc || r.dvla_model_desc || r.manufactured_year || r.make || r.model || r.year_of_manufacture));
}

function getJson(urlStr, headers, timeout){
  return new Promise(function(resolve, reject){
    var u = new URL(urlStr);
    /* http only for a local fixture server in a walk; the box endpoint is https */
    var mod = u.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(u.hostname) ? require('http') : https;
    var req = mod.request({ hostname: u.hostname, port: u.port || undefined, path: u.pathname + u.search, method: 'GET', headers: headers }, function(res){
      var chunks = [];
      res.on('data', function(c){ chunks.push(c); });
      res.on('end', function(){
        var text = Buffer.concat(chunks).toString('utf8'), json = null;
        try { json = JSON.parse(text); } catch (e) {}
        resolve({ status: res.statusCode, json: json, text: text.slice(0, 300) });
      });
    });
    req.on('error', reject);
    req.setTimeout(timeout || 25000, function(){ req.destroy(new Error('timeout')); });
    req.end();
  });
}

/**
 * historyLookup(reg, sessionId) -> { status: 'ok'|'not_found'|'disabled'|'error'|'refused'|'used_up'|'tries_used'|'refunded', result?, detail? }
 * 'disabled' means the supplier refuses this account (no credit, service off, bad key): the
 * caller latches selling off so nobody else pays for a report we cannot make.
 * 'refused', 'used_up', 'tries_used' and 'refunded' come from the approval above or the guard: nothing was sent to the supplier.
 */
var busy = {}; /* one request at a time for each payment, so two at once cannot both be the last report it bought */
function historyLookup(reg, sessionId){
  /* First, so the guard does not claim the session: an order paid during the pause can still be served after it. */
  if (!approval.experian) return Promise.resolve({ status: 'refused', detail: 'paid call refused: Experian has not approved this site' });
  if (!supplierConfigured()) return Promise.resolve({ status: 'disabled', detail: 'not configured' });
  if (busy[sessionId]) return Promise.resolve({ status: 'refused', detail: 'paid call refused: a lookup for this order is running' });
  busy[sessionId] = true;
  return guard.assertPaidCallAllowed({ supplier: 'oneauto', stripeSessionId: sessionId }).then(function(){
    return supplierRequest(reg);
  }, function(e){ return { status: /^(used_up|tries_used|refunded)$/.test(e.reason) ? e.reason : 'refused', detail: String(e && e.message || e) }; })
    .finally(function(){ delete busy[sessionId]; });
}
function supplierRequest(reg){
  var headers = { Accept: 'application/json' };
  headers[HISTORY_KEY_HEADER] = HISTORY_API_KEY;
  return getJson(HISTORY_ENDPOINT.replace('{REG}', encodeURIComponent(reg)), headers).then(function(r){
    var msg = String((r.json && (r.json.message || (r.json.result && r.json.result.message))) || r.text || '');
    if (r.status === 401 || r.status === 402 || r.status === 403 || /not been enabled|insufficient|top ?up|credit|balance/i.test(r.status !== 200 ? msg : ''))
      return { status: 'disabled', detail: 'http ' + r.status + ' ' + msg.slice(0, 120) };
    if (r.status === 200 && r.json && r.json.success !== false && r.json.result) {
      return vehicleIdentified(r.json.result) ? { status: 'ok', result: r.json.result } : { status: 'not_found' };
    }
    if (r.status === 404) return { status: 'not_found' };
    return { status: 'error', detail: 'http ' + r.status + ' ' + msg.slice(0, 120) };
  }).catch(function(e){ return { status: 'error', detail: String(e && e.message || e) }; });
}

/* ---- Stripe webhook signature (v1 = HMAC-SHA256 of "t.body"), no SDK. ---- */
function verifyStripeSignature(rawBody, header, secret, toleranceSec){
  if (!secret || !header) return false;
  var parts = {};
  String(header).split(',').forEach(function(kv){
    var i = kv.indexOf('='); if (i < 1) return;
    var k = kv.slice(0, i).trim(), v = kv.slice(i + 1).trim();
    (parts[k] = parts[k] || []).push(v);
  });
  var t = parts.t && parts.t[0];
  if (!t || !/^\d+$/.test(t) || !parts.v1) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > (toleranceSec || 300)) return false;
  var expected = crypto.createHmac('sha256', secret).update(t + '.' + rawBody, 'utf8').digest('hex');
  var e = Buffer.from(expected, 'utf8');
  return parts.v1.some(function(sig){
    var s = Buffer.from(String(sig), 'utf8');
    return s.length === e.length && crypto.timingSafeEqual(s, e);
  });
}

/* ---- Email, through our own mail server (SMTP_*), the same route MotorQuote proved. ---- */
var transport = null;
function mailConfigured(){ return !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS); }
function sendMail(msg){
  if (!mailConfigured()) return Promise.resolve({ skipped: true });
  if (!transport) {
    var nodemailer = require('nodemailer');
    var port = Number(process.env.SMTP_PORT || 465);
    transport = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: port, secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } });
  }
  var from = process.env.MAIL_FROM || ('Bike MOT Check UK <' + process.env.SMTP_USER + '>');
  /* Standard footer on every email (R, 18 Dec 2026), added here so every template gets it once. */
  var withFooter = require('./emailFooter').withFooter;
  var site = process.env.SITE_URL || 'https://bikemotcheckuk.cloud';
  var full = withFooter(msg, { brand: 'Bike MOT Check UK', siteUrl: site, supportEmail: 'support@jagatitlimited.com' });
  return transport.sendMail(Object.assign({ from: from, replyTo: 'support@jagatitlimited.com' }, full));
}

module.exports = { approval: approval, historyLookup: historyLookup, supplierConfigured: supplierConfigured, vehicleIdentified: vehicleIdentified,
  verifyStripeSignature: verifyStripeSignature, sendMail: sendMail, mailConfigured: mailConfigured };
