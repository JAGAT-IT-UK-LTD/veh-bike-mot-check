/*
 * Orders and paid reports, in Node's own SQLite (node:sqlite), one file on the box volume.
 *
 * Why a file and not memory: a buyer pays once and may come back for months (the pay box
 * says "Unlimited access"), a bundle keeps its unused checks, and One Auto's terms ask us to
 * keep each report for 12 months for audit. A container restart must lose none of that.
 *
 * DATA_DIR is /app/data in the image, bind mounted from /root/bikemotcheck/data on the box.
 */
'use strict';
var fs = require('fs');
var path = require('path');
var crypto = require('crypto');

var db = null;
function open(){
  if (db) return db;
  var dir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
  fs.mkdirSync(dir, { recursive: true });
  /* required lazily so a plain `require('./server.js')` in a test does not open a file */
  var sqlite = require('node:sqlite');
  db = new sqlite.DatabaseSync(path.join(dir, 'orders.db'));
  db.exec([
    'PRAGMA journal_mode = WAL;',
    'CREATE TABLE IF NOT EXISTS orders (',
    '  token TEXT PRIMARY KEY, sid TEXT, plan TEXT NOT NULL, credits INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0,',
    '  calls INTEGER NOT NULL DEFAULT 0, reg TEXT NOT NULL, email TEXT, amount INTEGER NOT NULL, status TEXT NOT NULL DEFAULT \'pending\',',
    '  test INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL, paid_at TEXT, emailed_at TEXT);',
    'CREATE INDEX IF NOT EXISTS orders_sid ON orders(sid);',
    'CREATE TABLE IF NOT EXISTS reports (',
    '  id INTEGER PRIMARY KEY AUTOINCREMENT, token TEXT NOT NULL, reg TEXT NOT NULL, supplier TEXT NOT NULL, dvsa TEXT,',
    '  created TEXT NOT NULL, UNIQUE(token, reg));',
    'CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);',
    /* lib/guard.js: one row per try at the supplier, "<sessionId>#<k>", written before the request (never deleted) */
    'CREATE TABLE IF NOT EXISTS paid_claims (claim TEXT PRIMARY KEY, supplier TEXT NOT NULL, created TEXT NOT NULL);',
    /* how each try ended, so a plate that has no vehicle is not asked again and a failed line gets a pause */
    'CREATE TABLE IF NOT EXISTS lookups (id INTEGER PRIMARY KEY AUTOINCREMENT, token TEXT NOT NULL, reg TEXT NOT NULL, result TEXT NOT NULL, created TEXT NOT NULL);'
  ].join('\n'));
  /* Added 25 Dec 2026: a new column only, the rows that are there stay as they are. */
  if (!db.prepare("SELECT 1 FROM pragma_table_info('orders') WHERE name = 'refunded_at'").get()) db.exec('ALTER TABLE orders ADD COLUMN refunded_at TEXT');
  return db;
}

function now(){ return new Date().toISOString(); }
function newToken(){ return crypto.randomBytes(16).toString('hex'); }

function createOrder(o){
  var token = newToken();
  open().prepare('INSERT INTO orders (token, plan, credits, reg, email, amount, test, created) VALUES (?,?,?,?,?,?,?,?)')
    .run(token, o.plan, o.credits, o.reg, o.email || null, o.amount, o.test ? 1 : 0, now());
  return token;
}
function setSid(token, sid){ open().prepare('UPDATE orders SET sid = ? WHERE token = ?').run(sid, token); }
function getOrder(token){
  if (!/^[0-9a-f]{32}$/.test(String(token || ''))) return null;
  return open().prepare('SELECT * FROM orders WHERE token = ?').get(token) || null;
}
/* Idempotent: the webhook and the buyer's own return to the site can both arrive, in any order. It never touches the
   credits, so a payment refunded before or after it stays without any. */
function markPaid(token, email){
  var r = open().prepare("UPDATE orders SET status = 'paid', paid_at = COALESCE(paid_at, ?), email = COALESCE(email, ?) WHERE token = ?")
    .run(now(), email || null, token);
  return r.changes > 0;
}
/* The money went back: nothing is left to run on this order. Its reports stay readable. */
function markRefunded(token){ open().prepare('UPDATE orders SET credits = 0, refunded_at = COALESCE(refunded_at, ?) WHERE token = ?').run(now(), token); }
function markEmailed(token){ open().prepare('UPDATE orders SET emailed_at = ? WHERE token = ?').run(now(), token); }

/* A report row and the used credit move together, so a credit is never spent without a report. */
function saveReport(token, reg, supplierJson, dvsaJson){
  var d = open();
  d.exec('BEGIN');
  try {
    var ins = d.prepare('INSERT OR IGNORE INTO reports (token, reg, supplier, dvsa, created) VALUES (?,?,?,?,?)')
      .run(token, reg, JSON.stringify(supplierJson), dvsaJson ? JSON.stringify(dvsaJson) : null, now());
    if (ins.changes > 0) d.prepare('UPDATE orders SET used = used + 1 WHERE token = ?').run(token);
    d.exec('COMMIT');
  } catch (e) { d.exec('ROLLBACK'); throw e; }
}
function getReports(token){
  return open().prepare('SELECT reg, supplier, dvsa, created FROM reports WHERE token = ? ORDER BY id').all(token).map(function(r){
    return { reg: r.reg, supplier: JSON.parse(r.supplier), dvsa: r.dvsa ? JSON.parse(r.dvsa) : null, created: r.created };
  });
}
function getReport(token, reg){
  var r = open().prepare('SELECT reg, supplier, dvsa, created FROM reports WHERE token = ? AND reg = ?').get(token, reg);
  return r ? { reg: r.reg, supplier: JSON.parse(r.supplier), dvsa: r.dvsa ? JSON.parse(r.dvsa) : null, created: r.created } : null;
}
/* One try at the supplier, counted before the request is sent, in one transaction, so a restart or a second request can
   never take the same one. A try is not a credit: only saveReport uses a credit.
   -> { unit: k } or { why: 'no_order' | 'refunded' | 'used_up' | 'tries_used' } */
function claimTry(sid, bought, triesPerCredit, supplier){
  var d = open();
  d.exec('BEGIN IMMEDIATE');
  try {
    var o = d.prepare('SELECT * FROM orders WHERE sid = ?').get(sid), why = '';
    var n = d.prepare("SELECT COUNT(*) n FROM paid_claims WHERE substr(claim, 1, ?) = ?").get(sid.length + 1, sid + '#').n;
    var credits = o ? Math.min(o.credits, bought) : 0;
    if (!o || o.status !== 'paid') why = 'no_order';
    else if (o.refunded_at || o.credits < 1) why = 'refunded';
    else if (o.used >= credits) why = 'used_up';
    else if (n >= credits * triesPerCredit) why = 'tries_used';
    if (!why) {
      d.prepare('INSERT INTO paid_claims (claim, supplier, created) VALUES (?,?,?)').run(sid + '#' + (n + 1), supplier, now());
      d.prepare('UPDATE orders SET calls = calls + 1 WHERE token = ?').run(o.token);
    }
    d.exec('COMMIT');
    return why ? { why: why } : { unit: n + 1 };
  } catch (e) { d.exec('ROLLBACK'); throw e; }
}
function saveLookup(token, reg, result){ open().prepare('INSERT INTO lookups (token, reg, result, created) VALUES (?,?,?,?)').run(token, reg, result, now()); }
/* The last try of the order, whatever the plate. */
function lastLookup(token){ return open().prepare('SELECT * FROM lookups WHERE token = ? ORDER BY id DESC LIMIT 1').get(token) || null; }
function countLookups(token, reg, result){ return open().prepare('SELECT COUNT(*) n FROM lookups WHERE token = ? AND reg = ? AND result = ?').get(token, reg, result).n; }
function getMeta(k){ var r = open().prepare('SELECT v FROM meta WHERE k = ?').get(k); return r ? r.v : null; }
function setMeta(k, v){ open().prepare('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').run(k, v); }
/* Counts for /healthz and the report to R: paid orders and supplier lookups, own test orders apart. */
function counts(){
  var d = open();
  var paid = d.prepare("SELECT COUNT(*) n, COALESCE(SUM(amount),0) pence FROM orders WHERE status = 'paid' AND test = 0 AND refunded_at IS NULL").get();
  var calls = d.prepare('SELECT COALESCE(SUM(calls),0) n FROM orders').get();
  var reports = d.prepare('SELECT COUNT(*) n FROM reports').get();
  return { paidOrders: paid.n, paidPence: paid.pence, supplierCalls: calls.n, reports: reports.n };
}

module.exports = {
  open: open, createOrder: createOrder, setSid: setSid, getOrder: getOrder, markPaid: markPaid, markRefunded: markRefunded,
  markEmailed: markEmailed, saveReport: saveReport, getReports: getReports, getReport: getReport,
  getMeta: getMeta, setMeta: setMeta, counts: counts, claimTry: claimTry, saveLookup: saveLookup, lastLookup: lastLookup, countLookups: countLookups
};
