/*
 * The buyer's own report as page pictures (FREE-RESULT-LOCKED-PDF, R 10 Dec 2026). Port of
 * veh-licence-check src/report/pagePreview.ts.
 *
 * Unpaid: the real PDF is drawn, each page is turned into a picture here on the server, and
 * everything except the headings, the plate panel and the section names is blurred hard. Only
 * the blurred JPEG leaves the server, so no clear text of the report ever reaches the browser.
 * Paid: the same pages, clear.
 *
 * pdfjs and the canvas load on the first picture, not at server start. Two canvases are reused
 * and one picture is drawn at a time, so memory stays flat (Car check PR 38).
 */
'use strict';
var SCALE = 1.6;
var BLUR_PX = 7;

var libs = null;
function load(){
  if (!libs) libs = (async function(){
    var canvas = require('@napi-rs/canvas');
    var pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    return { pdfjs: pdfjs, canvas: canvas };
  })();
  return libs;
}
var pair = null;
var queue = Promise.resolve();
function oneAtATime(job){ var run = queue.then(job, job); queue = run.catch(function(){}); return run; }

/** reportPages(report, { count, blur, orderId, buyerEmail }) -> Promise<{ pages: Buffer[], total }> */
function reportPages(report, opts){ return oneAtATime(function(){ return draw(report, opts); }); }

async function draw(report, opts){
  var renderReportPdf = require('./pdf').renderReportPdf;
  var sharp = [];
  var pdf = await renderReportPdf(report, { orderId: opts.orderId, buyerEmail: opts.buyerEmail, sharp: sharp });
  var L = await load();
  /* pdfjs 6: the loading task is what gets destroyed, the document itself has no destroy() any more */
  var task = L.pdfjs.getDocument({ data: new Uint8Array(pdf), disableFontFace: true, verbosity: 0 });
  var out = [];
  try {
    var doc = await task.promise;
    var n = Math.min(opts.count, doc.numPages);
    for (var i = 1; i <= n; i++) {
      var page = await doc.getPage(i);
      var vp = page.getViewport({ scale: SCALE });
      var w = Math.ceil(vp.width), h = Math.ceil(vp.height);
      if (!pair || pair.w !== w || pair.h !== h) pair = { clear: L.canvas.createCanvas(w, h), soft: L.canvas.createCanvas(w, h), w: w, h: h };
      var cctx = pair.clear.getContext('2d');
      cctx.setTransform(1, 0, 0, 1, 0, 0); cctx.filter = 'none'; cctx.fillStyle = '#ffffff'; cctx.fillRect(0, 0, w, h);
      await page.render({ canvasContext: cctx, viewport: vp, canvas: pair.clear }).promise;
      if (page.cleanup) page.cleanup();
      if (!opts.blur) { out.push(await pair.clear.encode('jpeg', 82)); continue; }
      var sctx = pair.soft.getContext('2d');
      sctx.setTransform(1, 0, 0, 1, 0, 0); sctx.filter = 'none'; sctx.fillStyle = '#ffffff'; sctx.fillRect(0, 0, w, h);
      sctx.filter = 'blur(' + BLUR_PX + 'px)';
      sctx.drawImage(pair.clear, 0, 0);
      sctx.filter = 'none';
      sharp.forEach(function(r){
        if (r.page !== i - 1) return;
        var x = Math.max(0, Math.floor(r.x * SCALE)), y = Math.max(0, Math.floor(r.y * SCALE));
        var rw = Math.min(w - x, Math.ceil(r.w * SCALE)), rh = Math.min(h - y, Math.ceil(r.h * SCALE));
        if (rw > 0 && rh > 0) sctx.drawImage(pair.clear, x, y, rw, rh, x, y, rw, rh);
      });
      out.push(await pair.soft.encode('jpeg', 78));
    }
    return { pages: out, total: doc.numPages };
  } finally {
    await task.destroy();
  }
}

module.exports = { reportPages: reportPages };
