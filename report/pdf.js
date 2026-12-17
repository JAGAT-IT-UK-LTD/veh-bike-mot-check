/*
 * The bike history report PDF. A port of the universal report design (ai-memory REPORT-PDF-DESIGN.md,
 * master veh-licence-check src/report/pdf.ts): letterhead band, issuer block and square stamp, the
 * buyer's subject (here the registration plate) large in a ruled panel, the verdict, a ruled summary
 * of every section on page one, the notice at the foot of page one, then every section in full.
 * Colours swapped for this site's indigo; layout, fonts and measuring rules kept.
 *
 * `sharp` (optional) collects the parts of each page that stay readable in the blurred preview:
 * headings, the plate panel and section names. Everything else is blurred on the server.
 */
'use strict';
var path = require('path');
var PDFDocument = require('pdfkit');
var model = require('./model');

var REG = 'Body', BOLD = 'BodyBold';
var NAVY = '#1e1b4b', BLUE = '#4338ca', BAND = '#eef2ff', LAV = '#c7d2fe', LAV_TEXT = '#dfe3ff';
var INK = '#000000', GREY = '#4b5563', LINE = '#cfd3dc', GREEN = '#166534', AMBER = '#a15c07', RED = '#b91c1c';
var PAGE_W = 595.28, PAGE_H = 841.89, MARGIN = 42, TOP = 58, FOOT_H = 50, W = PAGE_W - MARGIN * 2, PAD = 10;

var COMPANY = { legal: 'JAGAT IT UK LTD', number: '17474995', ico: 'ZC257468', office: '164 High Street, London Colney, St Albans, Hertfordshire, AL2 1QF' };
var BRAND = 'Bike MOT Check UK';
var TITLE = 'Bike History Report';
function companyLine(){ return BRAND + ' is a trading name of ' + COMPANY.legal + ', registered in England and Wales, company number ' + COMPANY.number + '.'; }

var FONT_DIR = path.join(__dirname, '..', 'assets', 'fonts');

var SHARP = null;
function keepSharp(doc, x, y, w, h){
  if (!SHARP || SHARP.doc !== doc) return;
  SHARP.rects.push({ page: doc._pageBuffer.indexOf(doc.page), x: x, y: y, w: w, h: h });
}
function floorY(doc){ return PAGE_H - doc.page.margins.bottom; }
function ensure(doc, h){ if (doc.y + h > floorY(doc)) doc.addPage(); }
function textH(doc, t, font, size, width, lineGap){ return doc.font(font).fontSize(size).heightOfString(t, { width: width, lineGap: lineGap == null ? 2 : lineGap }); }
function para(doc, text, o){
  o = o || {};
  var font = o.font || REG, size = o.size || 9.5, indent = o.indent || 0, lg = o.lineGap == null ? 2 : o.lineGap, width = W - indent;
  var h = textH(doc, text, font, size, width, lg);
  ensure(doc, Math.min(h, size * 2.6 + lg));
  doc.font(font).fontSize(size).fillColor(o.color || INK).text(text, MARGIN + indent, doc.y, { width: width, lineGap: lg });
  doc.y += o.gapAfter == null ? 5 : o.gapAfter;
}
function band(doc, label, right){
  var h = 19, y = doc.y;
  doc.rect(MARGIN, y, W, h).fill(BAND);
  keepSharp(doc, MARGIN, y, W - (right ? 130 : 0), h);
  doc.font(BOLD).fontSize(8.5).fillColor(NAVY).text(label, MARGIN + PAD, y + 5.5, { width: W - PAD * 2 - (right ? 120 : 0), lineBreak: false });
  if (right) doc.font(BOLD).fontSize(8.5).fillColor(right.color).text(right.text, MARGIN + W - PAD - 120, y + 5.5, { width: 120, align: 'right', lineBreak: false });
  doc.x = MARGIN; doc.y = y + h;
}
function hline(doc, y, color, width, x1, x2){
  doc.moveTo(x1 == null ? MARGIN : x1, y).lineTo(x2 == null ? MARGIN + W : x2, y).lineWidth(width || 0.6).strokeColor(color || LINE).stroke();
}
/* The site mark (the gauge of icon.svg) drawn as vectors, so it is sharp at any size. */
function drawMark(doc, x, y, size){
  var k = size / 64;
  doc.save(); doc.translate(x, y).scale(k);
  var g = doc.linearGradient(0, 0, 64, 64); g.stop(0, '#6366f1').stop(0.55, '#8b5cf6').stop(1, '#14b8a6');
  doc.roundedRect(0, 0, 64, 64, 14).fill(g);
  doc.path('M14 39c0-9.4 7.6-17 17-17h2c9.4 0 17 7.6 17 17').lineWidth(5).lineCap('round').strokeOpacity(0.55).strokeColor('#ffffff').stroke();
  doc.strokeOpacity(1);
  doc.moveTo(32, 39).lineTo(44, 27).lineWidth(5).lineCap('round').strokeColor('#ffffff').stroke();
  doc.circle(32, 39, 4.5).fill('#ffffff');
  doc.roundedRect(18, 45, 28, 5, 2.5).fillOpacity(0.85).fill('#ffffff');
  doc.fillOpacity(1);
  doc.restore();
}
/* Square rubber stamp, never a ring seal, crest, stars or a country word (REPORT-PDF-DESIGN item 7). */
function stamp(doc, cx, cy, r, day, tilt){
  var C = BLUE, t = Math.max(6, r * 0.19), bandH = r * 0.42, dayT = t * 0.9, coT = t * 0.72, gap = r * 0.09, pad = r * 0.13, w = r * 2.6;
  var h = t + bandH + dayT + coT + gap * 3 + pad * 2, x = cx - w / 2, y = cy - h / 2, inner = w - pad * 2;
  function line(text, font, size, top, color){
    var sz = size; doc.font(font).fontSize(sz);
    while (sz > 4 && doc.widthOfString(text) > inner - 2) { sz -= 0.25; doc.fontSize(sz); }
    doc.fillColor(color).text(text, x + pad, top + (size - sz) / 2, { width: inner, align: 'center', lineBreak: false });
  }
  doc.save(); doc.rotate((tilt == null ? -12 : tilt) / 2, { origin: [cx, cy] }); doc.opacity(0.92);
  doc.roundedRect(x, y, w, h, 6).lineWidth(2).strokeColor(C).stroke();
  var row = y + pad;
  line(BRAND.toUpperCase(), BOLD, t, row, C); row += t + gap;
  doc.rect(x + pad, row, inner, bandH).fill(C);
  line('RECORDS CHECKED', BOLD, bandH * 0.6, row + bandH * 0.22, '#ffffff'); row += bandH + gap;
  line(day, BOLD, dayT, row, C); row += dayT + gap;
  line('JAGAT IT UK LTD, PRIVATE COMPANY', REG, coT, row, C);
  doc.restore();
}
function levelColor(l){ return l === 'high' ? RED : l === 'medium' ? AMBER : l === 'low' ? GREEN : GREY; }
function statusColor(s){ return s === 'CLEAR' ? GREEN : s === 'CHECK' ? AMBER : s === 'ACT' ? RED : GREY; }
function kvTable(doc, x, y, width, rows, keyW, valueSize){
  var cy = y;
  rows.forEach(function(r){
    var vh = textH(doc, r[1], BOLD, valueSize, width - keyW - 4, 1), kh = textH(doc, r[0], REG, 8, keyW - 6, 1), rh = Math.max(vh, kh) + 8;
    doc.font(REG).fontSize(8).fillColor(GREY).text(r[0], x, cy + 5 + (valueSize - 8) / 2, { width: keyW - 6, lineGap: 1 });
    doc.font(BOLD).fontSize(valueSize).fillColor(INK).text(r[1], x + keyW, cy + 4.5, { width: width - keyW - 4, lineGap: 1 });
    cy += rh; hline(doc, cy, LINE, 0.5, x, x + width);
  });
  return cy;
}

/**
 * renderReportPdf(report, { orderId, buyerEmail, sharp }) -> Promise<Buffer>
 */
function renderReportPdf(report, meta){
  meta = meta || {};
  var doc = new PDFDocument({ size: 'A4', margins: { top: TOP, bottom: MARGIN + FOOT_H, left: MARGIN, right: MARGIN }, bufferPages: true,
    info: { Title: BRAND + ' ' + TITLE + ' ' + report.reg, Author: BRAND } });
  doc.registerFont(REG, path.join(FONT_DIR, 'LiberationSans-Regular.ttf'));
  doc.registerFont(BOLD, path.join(FONT_DIR, 'LiberationSans-Bold.ttf'));
  SHARP = meta.sharp ? { doc: doc, rects: meta.sharp } : null;
  var chunks = [];
  doc.on('data', function(c){ chunks.push(c); });
  var done = new Promise(function(res){ doc.on('end', function(){ res(Buffer.concat(chunks)); }); });
  var produced = new Date(report.generatedAt).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'long', timeStyle: 'short' });
  var orderId = meta.orderId || 'Preview, not yet issued';

  /* Page one notice, measured first and kept at the foot. */
  var notice = report.limits.concat(['This is a private company\'s report on official and licensed records. It is not a government document.']);
  var NS = 6.4, GUT = 18, noteW = (W - GUT) / 2;
  var noteHs = notice.map(function(t){ return textH(doc, t, REG, NS, noteW, 1) + 3; });
  var total = noteHs.reduce(function(a, b){ return a + b; }, 0), split = 0, acc = 0;
  while (split < notice.length && acc + noteHs[split] / 2 <= total / 2) { acc += noteHs[split]; split++; }
  function colH(f, t){ return noteHs.slice(f, t).reduce(function(a, b){ return a + b; }, 0); }
  var noticeH = 15 + Math.max(colH(0, split), colH(split, notice.length));
  doc.page.margins.bottom = MARGIN + FOOT_H + noticeH + 10;

  /* Letterhead */
  var BAND_H = 84;
  doc.rect(0, 0, PAGE_W, BAND_H).fill(NAVY);
  doc.rect(0, BAND_H, PAGE_W, 3).fill(LAV);
  keepSharp(doc, 0, 0, PAGE_W, BAND_H + 3);
  drawMark(doc, MARGIN, 22, 40);
  var bx = MARGIN + 52;
  doc.font(BOLD).fontSize(15).fillColor('#ffffff').text(BRAND, bx, 24, { width: 230, lineBreak: false });
  doc.font(REG).fontSize(8).fillColor(LAV_TEXT).text('bikemotcheckuk.cloud', bx, 44, { width: 230, lineBreak: false });
  doc.font(REG).fontSize(6.8).fillColor(LAV_TEXT).text('Private report on official and licensed records', bx, 56, { width: 230, lineBreak: false });
  var rightW = 250, rx = MARGIN + W - rightW;
  doc.font(BOLD).fontSize(17).fillColor('#ffffff').text(TITLE, rx, 18, { width: rightW, align: 'right', lineBreak: false });
  var ry = 42, pageCell = { x: 0, y: 0 };
  [['Report reference', orderId], ['Issued', produced], ['Page', '']].forEach(function(kv){
    doc.font(REG).fontSize(7).fillColor(LAV_TEXT).text(kv[0], rx + 70, ry + 1, { width: 80, lineBreak: false });
    if (kv[0] === 'Page') pageCell = { x: rx + 80, y: ry };
    else doc.font(BOLD).fontSize(8).fillColor('#ffffff').text(kv[1], rx + 80, ry, { width: rightW - 80, align: 'right', lineBreak: false });
    ry += 11.5;
  });

  /* Issuer and stamp */
  var issY = BAND_H + 16, leftW = 300;
  doc.font(BOLD).fontSize(7.5).fillColor(NAVY).text('Issued by', MARGIN, issY, { width: leftW });
  doc.font(REG).fontSize(7).fillColor(GREY);
  [BRAND + ', a trading name of ' + COMPANY.legal, 'Registered in England and Wales, company number ' + COMPANY.number, 'ICO registration ' + COMPANY.ico, 'Registered office: ' + COMPANY.office]
    .forEach(function(l){ doc.text(l, MARGIN, doc.y + 1, { width: leftW, lineGap: 0.5 }); });
  var day = new Date(report.generatedAt).toLocaleDateString('en-GB', { timeZone: 'Europe/London', day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase();
  var SR = 43, scx = MARGIN + W - SR - 14, scy = BAND_H + 12 + SR;
  stamp(doc, scx, scy, SR, day);
  var headBottom = Math.max(doc.y, scy + SR - 8);
  keepSharp(doc, MARGIN - 4, BAND_H + 3, W + 8, headBottom - BAND_H + 6);
  doc.y = headBottom + 12;

  /* The bike, large: the plate, then make and model. */
  band(doc, 'Vehicle');
  var panelTop = doc.y, colL = W * 0.46, lx = MARGIN + PAD;
  doc.font(REG).fontSize(7.5).fillColor(GREY).text('Registration', lx, panelTop + PAD, { width: colL });
  var py = doc.y + 3;
  doc.font(BOLD).fontSize(22);
  var pw = doc.widthOfString(report.reg) + 28;
  doc.roundedRect(lx, py, pw, 32, 4).fill('#f7d117');
  doc.font(BOLD).fontSize(22).fillColor(INK).text(report.reg, lx, py + 6, { width: pw, align: 'center', lineBreak: false });
  doc.y = py + 38;
  var idn = report.identity;
  doc.font(BOLD).fontSize(12).fillColor(INK).text((idn.make + ' ' + idn.model).trim() || 'Make and model not on record', lx, doc.y, { width: colL - PAD });
  var leftEnd = doc.y + PAD;
  var tx = MARGIN + colL + PAD, tw = W - colL - PAD * 2;
  doc.font(BOLD).fontSize(7.5).fillColor(NAVY).text('Records read for this report', tx, panelTop + PAD, { width: tw });
  var tTop = doc.y + 3;
  hline(doc, tTop, LINE, 0.5, tx, tx + tw);
  var rows = [['MOT tests read', String(report.mot.total)], ['Mileage readings', String(report.mot.readings)],
    ['History checks', report.paid ? model.PAID.length + ' run' : model.PAID.length + ' unlock on payment']].concat(idn.rows.slice(0, 3));
  var rightEnd = kvTable(doc, tx, tTop, tw, rows, 104, 10) + PAD;
  var panelBottom = Math.max(leftEnd, rightEnd);
  doc.rect(MARGIN, panelTop, W, panelBottom - panelTop).lineWidth(0.6).strokeColor(LINE).stroke();
  keepSharp(doc, MARGIN - 2, panelTop - 2, colL + 4, panelBottom - panelTop + 4);
  doc.moveTo(MARGIN + colL, panelTop + PAD).lineTo(MARGIN + colL, panelBottom - PAD).lineWidth(0.5).strokeColor(LINE).stroke();
  doc.y = panelBottom + 10;

  /* The answer */
  var lvl = report.verdict.level;
  var word = report.paid ? (lvl === 'high' ? 'Act first' : lvl === 'medium' ? 'Check' : 'Clear') : 'Quick read';
  band(doc, 'The answer');
  var vTop = doc.y;
  doc.font(BOLD).fontSize(10);
  var sw = doc.widthOfString(word) + 18;
  doc.roundedRect(MARGIN + PAD + 4, vTop + PAD, sw, 20, 3).fill(levelColor(lvl));
  doc.font(BOLD).fontSize(10).fillColor('#ffffff').text(word, MARGIN + PAD + 4, vTop + PAD + 5.5, { width: sw, align: 'center', lineBreak: false });
  var hx = MARGIN + PAD + 4 + sw + 12, hw = MARGIN + W - PAD - hx;
  doc.font(BOLD).fontSize(11).fillColor(INK).text(report.verdict.headline, hx, vTop + PAD + 2, { width: hw, lineGap: 1.5 });
  doc.font(REG).fontSize(9).fillColor(GREY).text(report.verdict.detail, hx, doc.y + 3, { width: hw, lineGap: 1.5 });
  var vEnd = Math.max(doc.y, vTop + PAD + 20) + PAD;
  doc.rect(MARGIN, vTop, W, vEnd - vTop).lineWidth(0.6).strokeColor(LINE).stroke();
  doc.rect(MARGIN, vTop, 4, vEnd - vTop).fill(levelColor(lvl));
  doc.x = MARGIN; doc.y = vEnd + 8;

  /* Summary table */
  var cols = { no: 22, title: 150, status: 70 }, fx = MARGIN + cols.no + cols.title + cols.status, fw = W - cols.no - cols.title - cols.status - 6;
  function tableHead(cont){
    if (cont) { doc.font(BOLD).fontSize(11).fillColor(NAVY).text('Summary of findings, continued', MARGIN, doc.y, { width: W }); doc.y += 5; }
    var y = doc.y;
    doc.rect(MARGIN, y, W, 18).fill(BAND); keepSharp(doc, MARGIN, y, W, 18);
    doc.font(BOLD).fontSize(8).fillColor(NAVY);
    doc.text('No.', MARGIN + 6, y + 5.5, { width: cols.no, lineBreak: false });
    doc.text('Section', MARGIN + cols.no, y + 5.5, { width: cols.title, lineBreak: false });
    doc.text('Status', MARGIN + cols.no + cols.title, y + 5.5, { width: cols.status, lineBreak: false });
    doc.text('Finding', fx, y + 5.5, { width: fw, lineBreak: false });
    doc.y = y + 18;
  }
  ensure(doc, 70);
  keepSharp(doc, MARGIN, doc.y - 2, W, 18);
  doc.font(BOLD).fontSize(11).fillColor(NAVY).text('Summary of findings', MARGIN, doc.y, { width: W });
  doc.y += 5; tableHead(false);
  report.sections.forEach(function(s, i){
    var sword = model.STATUS_WORD[s.status];
    var rh = Math.max(textH(doc, s.title, BOLD, 8, cols.title - 8, 1), textH(doc, s.headline, REG, 8, fw, 1)) + 8;
    if (doc.y + rh > floorY(doc)) { doc.addPage(); tableHead(true); }
    var y = doc.y;
    keepSharp(doc, MARGIN, y, cols.no + cols.title - 4, rh);
    doc.font(REG).fontSize(8).fillColor(GREY).text(String(i + 1), MARGIN + 6, y + 4.5, { width: cols.no - 6 });
    doc.font(BOLD).fontSize(8).fillColor(INK).text(s.title, MARGIN + cols.no, y + 4.5, { width: cols.title - 8, lineGap: 1 });
    doc.font(BOLD).fontSize(7.5).fillColor(statusColor(s.status)).text(sword, MARGIN + cols.no + cols.title, y + 5, { width: cols.status - 8, lineGap: 1 });
    doc.font(REG).fontSize(8).fillColor(INK).text(s.headline, fx, y + 4.5, { width: fw, lineGap: 1 });
    doc.y = y + rh; hline(doc, doc.y, LINE, 0.5);
  });
  doc.x = MARGIN;

  /* Notice at the foot of page one */
  doc.switchToPage(0);
  (function(){
    var keepY = doc.y, ny = PAGE_H - MARGIN - FOOT_H - noticeH;
    hline(doc, ny, NAVY, 0.8);
    doc.page.margins.bottom = 0;
    doc.font(BOLD).fontSize(7.5).fillColor(NAVY).text('Important notice', MARGIN, ny + 5, { width: W, lineBreak: false });
    ny += 15;
    notice.forEach(function(t, k){
      var x = k < split ? MARGIN : MARGIN + noteW + GUT;
      doc.font(REG).fontSize(NS).fillColor(GREY).text(t, x, ny + colH(k < split ? 0 : split, k), { width: noteW, lineGap: 1 });
    });
    doc.page.margins.bottom = MARGIN + FOOT_H + noticeH + 10;
    doc.y = keepY;
  })();
  var rg = doc.bufferedPageRange();
  doc.switchToPage(rg.start + rg.count - 1);

  /* Every section in full */
  doc.y += 16; ensure(doc, 120);
  keepSharp(doc, MARGIN, doc.y - 2, W, 20);
  doc.font(BOLD).fontSize(13).fillColor(NAVY).text('Findings in full', MARGIN, doc.y, { width: W });
  doc.y += 8;
  report.sections.forEach(function(s, i){
    ensure(doc, 19 + textH(doc, s.headline, BOLD, 11, W - PAD * 2, 1.5) + 40);
    band(doc, (i + 1) + '. ' + s.title, { text: model.STATUS_WORD[s.status], color: statusColor(s.status) });
    doc.y += 8;
    para(doc, s.headline, { font: BOLD, size: 11, indent: PAD, gapAfter: 6, lineGap: 1.5 });
    s.lines.forEach(function(l){ para(doc, l, { size: 9, indent: PAD, gapAfter: 4, lineGap: 1.8 }); });
    var src = 'Source: ' + s.source.name + (s.source.checkedOn ? ' Read ' + s.source.checkedOn + '.' : '');
    ensure(doc, textH(doc, src, REG, 7.5, W - PAD * 2, 1) + 16);
    doc.y += 2; hline(doc, doc.y, LINE, 0.5, MARGIN + PAD, MARGIN + W); doc.y += 4;
    para(doc, src, { size: 7.5, color: GREY, indent: PAD, gapAfter: 10, lineGap: 1 });
  });

  function listBlock(title, items, size){
    ensure(doc, 59); band(doc, title); doc.y += 8;
    items.forEach(function(t, i){
      ensure(doc, size * 2.6);
      var y = doc.y;
      doc.font(BOLD).fontSize(size).fillColor(GREY).text((i + 1) + '.', MARGIN + PAD, y, { width: 16, lineBreak: false });
      doc.y = y;
      para(doc, t, { size: size, color: INK, indent: PAD + 16, gapAfter: 4, lineGap: 1.5 });
    });
    doc.y += 10;
  }
  listBlock('What this report cannot tell you', report.limits, 9);
  listBlock('Where the data came from', report.attribution, 8.5);
  ensure(doc, 120);
  (function(){
    var cTop = doc.y + 4, cH = 104, tw2 = W - 140;
    doc.rect(MARGIN, cTop, W, cH).lineWidth(0.8).strokeColor(NAVY).stroke();
    doc.rect(MARGIN, cTop, W, 3).fill(NAVY);
    doc.font(BOLD).fontSize(10).fillColor(NAVY).text('Issued by', MARGIN + 14, cTop + 14, { width: tw2 });
    doc.font(BOLD).fontSize(9).fillColor(INK).text(BRAND + ', a trading name of ' + COMPANY.legal, MARGIN + 14, doc.y + 4, { width: tw2 });
    doc.font(REG).fontSize(8).fillColor(GREY).text('Company number ' + COMPANY.number + '. ICO registration ' + COMPANY.ico + '.', MARGIN + 14, doc.y + 3, { width: tw2 });
    doc.font(REG).fontSize(8).fillColor(GREY).text('Issued ' + produced + '. Report reference ' + orderId + '.', MARGIN + 14, doc.y + 3, { width: tw2 });
    doc.font(REG).fontSize(7.5).fillColor(GREY).text('Every finding above names its source and the day it was read.', MARGIN + 14, doc.y + 6, { width: tw2 });
    stamp(doc, MARGIN + W - 66, cTop + cH / 2 + 1, 40, day, -8);
    doc.x = MARGIN; doc.y = cTop + cH + 10;
  })();

  /* Footer and running head on every page, drawn inside the margin. */
  var range = doc.bufferedPageRange();
  for (var i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.page.margins.bottom = 0;
    var nn = (i - range.start + 1) + ' of ' + range.count;
    if (i === range.start) doc.font(BOLD).fontSize(8).fillColor('#ffffff').text(nn, pageCell.x, pageCell.y, { width: rightW - 80, align: 'right', lineBreak: false });
    if (i > range.start) {
      doc.rect(0, 0, PAGE_W, 38).fill(NAVY); doc.rect(0, 38, PAGE_W, 2).fill(LAV);
      keepSharp(doc, 0, 0, PAGE_W, 40);
      drawMark(doc, MARGIN, 9, 20);
      doc.font(BOLD).fontSize(8.5).fillColor('#ffffff').text(BRAND, MARGIN + 28, 11, { width: W / 2, lineBreak: false });
      doc.font(REG).fontSize(7).fillColor(LAV_TEXT).text(TITLE + ', ' + report.reg, MARGIN + 28, 22, { width: W / 2, lineBreak: false });
      doc.font(REG).fontSize(7).fillColor(LAV_TEXT).text('Report reference ' + orderId, MARGIN + W / 2, 16, { width: W / 2, align: 'right', lineBreak: false });
    }
    var y = PAGE_H - MARGIN - FOOT_H + 12;
    hline(doc, y - 6, LINE, 0.6);
    doc.font(REG).fontSize(7).fillColor(GREY).text(TITLE + ' for ' + report.reg + '. ' + (meta.orderId ? 'Order ' + meta.orderId : 'Preview') + (meta.buyerEmail ? '. Bought by ' + meta.buyerEmail : '') + '.', MARGIN, y, { width: W - 70, lineBreak: false });
    doc.font(BOLD).fontSize(7).fillColor(NAVY).text('Page ' + nn, MARGIN + W - 70, y, { width: 70, align: 'right', lineBreak: false });
    doc.font(REG).fontSize(6.5).fillColor(GREY);
    doc.text('A private company\'s report on official and licensed records. Not a government document.', MARGIN, y + 11, { width: W, lineBreak: false });
    doc.text(companyLine(), MARGIN, y + 21, { width: W, lineGap: 0.5 });
  }
  SHARP = null;
  doc.end();
  return done;
}

module.exports = { renderReportPdf: renderReportPdf, BRAND: BRAND, TITLE: TITLE, COMPANY: COMPANY };
