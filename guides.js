/*
 * The /guides container: the pages of lib/guides.js, made once and served by nginx (Dockerfile.guides, nginx.guides.conf).
 *   GUIDES_STATIC_OUT=<dir> node guides.js   writes every page as a file and ends
 *   node guides.js                           serves the same pages, for a look on your own machine
 * A new guide is one entry in guides-data.json (or lib/articles.js) and a build. No network, no keys.
 */
'use strict';
var http = require('http');
var doors = require('./lib/doors');
var GUIDES = require('./lib/guides').list;
var day = require('./lib/facts').day;
var SITE = doors.SITE;

function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }

const CSS = [
":root{--bg:#f7f9f8;--card:#fff;--ink:#14201b;--mut:#5d6b64;--line:#e2e9e5;--brand:#0a8f5b;--warn:#d18a00;--bad:#d33}",
"@media(prefers-color-scheme:dark){:root{--bg:#0f1512;--card:#161d19;--ink:#e8efea;--mut:#9db0a5;--line:#26302b}}",
"*{box-sizing:border-box}",
"body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.65 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif}",
".wrap{max-width:760px;margin:0 auto;padding:20px 18px 64px}",
"header.site{border-bottom:1px solid var(--line);background:var(--card)}",
"header.site .wrap{padding:14px 18px;display:flex;justify-content:space-between;align-items:center;gap:12px}",
"a{color:var(--brand)}",
".brand{font-weight:700;text-decoration:none;color:var(--ink)}",
".cta{display:inline-block;background:var(--brand);color:#fff;text-decoration:none;padding:9px 15px;border-radius:9px;font-size:14px;font-weight:600}",
"h1{font-size:31px;line-height:1.22;margin:22px 0 10px}",
"h2{font-size:22px;margin:32px 0 10px;scroll-margin-top:80px}",
"h3{font-size:18px;margin:22px 0 8px}",
".stand{font-size:18px;color:var(--mut);margin:0 0 18px}",
".meta{color:var(--mut);font-size:14px}",
".card,.sv{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px 20px;margin:20px 0}",
".short li{margin:7px 0}",
"table{width:100%;border-collapse:collapse;margin:16px 0;font-size:15px}",
"th,td{text-align:left;padding:9px 10px;border-bottom:1px solid var(--line);vertical-align:top}",
"th{background:rgba(10,143,91,.07);font-weight:600}",
".scroll{overflow-x:auto}",
".sort{font:inherit;color:inherit;background:none;border:0;padding:6px 0;cursor:pointer;text-align:left;text-decoration:underline;text-underline-offset:3px}",
"th[aria-sort=ascending] .sort:after{content:' \\2191'}th[aria-sort=descending] .sort:after{content:' \\2193'}",
".pick select{font:inherit;padding:8px;border:1px solid var(--line);border-radius:9px;background:var(--card);color:var(--ink)}.pick span,.src{color:var(--mut);font-size:14px}",
".check li{margin:9px 0}",
".toc a{display:block;padding:4px 0}",
".tag{display:inline-block;font-size:12px;font-weight:700;letter-spacing:.03em;padding:2px 8px;border-radius:20px;background:rgba(10,143,91,.12);color:var(--brand)}",
".t-bad{background:rgba(221,51,51,.14);color:var(--bad)}",
".t-warn{background:rgba(209,138,0,.16);color:var(--warn)}",
"footer{border-top:1px solid var(--line);margin-top:40px;padding-top:18px;color:var(--mut);font-size:14px}",
".gcard{display:block;text-decoration:none;color:inherit;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px 18px;margin:12px 0}",
".gcard:hover{border-color:var(--brand)}",
".gcard h3{margin:0 0 5px;font-size:18px;color:var(--ink)}",
".gcard p{margin:0;color:var(--mut);font-size:15px}",
".consent{position:fixed;left:14px;right:14px;bottom:14px;z-index:120;max-width:640px;margin:0 auto;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px 18px;box-shadow:0 18px 50px rgba(15,23,42,.22);display:flex;gap:14px;align-items:center;flex-wrap:wrap}",
".consent p{margin:0;flex:1 1 280px;font-size:14px;color:var(--mut);line-height:1.5}",
".consent div{display:flex;gap:8px;flex:0 0 auto}",
".consent button{cursor:pointer;font:inherit;font-size:14px;font-weight:700;border-radius:10px;padding:9px 16px;border:0}",
".consent .yes{background:var(--brand);color:#fff}",
".consent .no{background:transparent;color:var(--brand);border:1.5px solid var(--line)}",
/* R, 25 Dec 2026: everything in the middle, on phone and computer. */
"body,th,td,.sort{text-align:center}",
"ul,ol{padding-left:0;list-style-position:inside}li{margin:6px 0}",
".consent,.consent div{justify-content:center}"
].join('');


const AUTHOR = "Written by the Bike MOT Check UK team, who built the free MOT history checker on this site. We are not mechanics, so everything here is sourced from DVSA and GOV.UK rather than from opinion.";
const DISCLAIM = "This guide is general information about the MOT test in England, Scotland and Wales. It is not legal advice and it is not a substitute for a qualified mechanic looking at your vehicle.";
const NOTFOUND = '<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Guide not found | Bike MOT Check UK</title><meta name="robots" content="noindex, follow"><style>body{font:16px/1.6 -apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica,Arial,sans-serif;margin:0;padding:48px 20px;color:#14201b;background:#f7f9f8;text-align:center}.w{max-width:640px;margin:0 auto}a{color:#0a8f5b}</style></head><body><div class="w"><h1>Guide not found</h1><p>That guide does not exist. It may have been renamed or removed.</p><p><a href="/guides">See all MOT guides</a> or <a href="/">check a vehicle MOT history for free</a>.</p></div></body></html>';

function ld(o){ return "<script type='application/ld+json'>" + JSON.stringify(o).replace(/</g, '\\u003c') + "<" + "/script>"; }
function head(title, desc, canon, extra){
 return [
 "<!doctype html><html lang='en-GB'><head><meta charset='utf-8'>",
 "<meta name='viewport' content='width=device-width,initial-scale=1'>",
 "<link rel='icon' href='/icon.svg' type='image/svg+xml'>",
 "<title>" + esc(title) + "</title>",
 "<meta name='description' content='" + esc(desc) + "'>",
 "<link rel='canonical' href='" + canon + "'>",
 "<meta name='robots' content='index,follow,max-image-preview:large,max-snippet:-1'>",
 "<meta property='og:type' content='article'>",
 "<meta property='og:site_name' content='Bike MOT Check UK'>",
 "<meta property='og:title' content='" + esc(title) + "'>",
 "<meta property='og:description' content='" + esc(desc) + "'>",
 "<meta property='og:url' content='" + canon + "'>",
 "<meta property='og:image' content='" + SITE + "/og.png'>",
 "<meta property='og:image:width' content='1200'>",
 "<meta property='og:image:height' content='630'>",
 "<meta name='twitter:card' content='summary_large_image'>",
 "<meta name='twitter:title' content='" + esc(title) + "'>",
 "<meta name='twitter:description' content='" + esc(desc) + "'>",
 "<meta name='twitter:image' content='" + SITE + "/og.png'>",
 "<style>" + CSS + "</style>",
 (extra || ""),
 "</head><body>",
 "<header class='site'><div class='wrap'><a class='brand' href='/'>Bike MOT Check UK</a><a class='cta' href='/'>Free MOT check</a></div></header>",
 "<div class='wrap'>"
 ].join('');
}
function foot(changed){
 return [
 "<footer><p>", DISCLAIM, "</p>",
 "<p>Built from the official UK MOT records and GOV.UK guidance. Every source is named on <a href='/data-sources'>Where our data comes from</a>." + (changed ? " This page was last changed on " + day(changed) + "." : "") + "</p>",
 "<p><a href='/guides'>All guides</a> &middot; <a href='/'>MOT history checker</a> &middot; <a href='/privacy'>Privacy policy</a> &middot; <a href='/terms'>Terms</a></p>",
 "<p>Something wrong or out of date? Email <a href='mailto:support@jagatitlimited.com'>support@jagatitlimited.com</a> and a person will read it.</p>",
 "<p>Bike MOT Check UK is a trading name of JAGAT IT UK LTD.</p></footer>",
'<script>' + [
'(function(){',
'var K="bmc_consent_v1",G="G-VX0H5Z7VVV";',
'function load(){if(window.__gaOn)return;window.__gaOn=1;',
'var s=document.createElement("script");s.async=1;',
's.src="https://www.googletagmanager.com/gtag/js?id="+G;document.head.appendChild(s);',
'window.dataLayer=window.dataLayer||[];window.gtag=function(){window.dataLayer.push(arguments)};',
'window.gtag("js",new Date());window.gtag("config",G,{anonymize_ip:true});}',
'function set(v){try{localStorage.setItem(K,v)}catch(e){}',
'var b=document.querySelector(".consent");if(b&&b.parentNode)b.parentNode.removeChild(b);',
'if(v==="yes")load();}',
'var c=null;try{c=localStorage.getItem(K)}catch(e){}',
'if(c==="yes"){load();}else if(c!=="no"){',
'var d=document.createElement("div");d.className="consent";',
'd.innerHTML="<p>We use Google Analytics to see which guides people actually read. No advertising cookies.</p><div><button type=\\"button\\" class=\\"no\\">No thanks</button><button type=\\"button\\" class=\\"yes\\">Allow</button></div>";',
'document.body.appendChild(d);',
'd.querySelector(".yes").addEventListener("click",function(){set("yes")});',
'd.querySelector(".no").addEventListener("click",function(){set("no")});',
'}})();'
].join('') + '<' + '/script>',
"</div></body></html>"
 ].join('');
}
function card(g){ return "<a class='gcard' href='/guides/" + g.slug + "'><h3>" + esc(g.title) + "</h3><p>" + esc(g.desc) + "</p></a>"; }
function articleJsonLd(g){
 var url = SITE + "/guides/" + g.slug, brand = {"@type":"Organization","name":doors.BRAND,"url":SITE};
 return ld({
  "@context":"https://schema.org","@type":"Article",
  "headline": g.title, "description": g.desc, "image": SITE + "/og.png",
  "datePublished": g.date, "dateModified": g.updated,
  "author": brand, "publisher": brand, "mainEntityOfPage": url, "inLanguage":"en-GB"
 }) + ld({
  "@context":"https://schema.org","@type":"BreadcrumbList",
  "itemListElement":[
   {"@type":"ListItem","position":1,"name":"Home","item":SITE + "/"},
   {"@type":"ListItem","position":2,"name":"Guides","item":SITE + "/guides"},
   {"@type":"ListItem","position":3,"name":g.title,"item":url}
  ]
 }) + (g.faq.length ? ld({
  "@context":"https://schema.org","@type":"FAQPage","mainEntity":g.faq.map(function(f){ return {"@type":"Question","name":f.q,"acceptedAnswer":{"@type":"Answer","text":f.a}}; })
 }) : '');
}
function guidePage(g){
 return [
  head(g.seo, g.desc, SITE + "/guides/" + g.slug, articleJsonLd(g)),
  "<p class='meta'><a href='/'>Home</a> &rsaquo; <a href='/guides'>Guides</a></p>",
  "<h1>" + esc(g.title) + "</h1>",
  "<p class='meta'>By the Bike MOT Check UK team &middot; Published " + day(g.date) + (g.updated !== g.date ? " &middot; Last changed " + day(g.updated) : "") + " &middot; " + g.mins + " min read</p>",
  g.body,
  "<div class='card'><strong>Check a vehicle now</strong><p class='meta'>Free, no sign up. Full MOT history, mileage chart and an automatic buyer report from DVSA data.</p><p><a class='cta' href='/'>Run a free MOT check</a></p></div>",
  "<div class='card'><strong>More guides</strong>" + GUIDES.filter(function(x){ return x !== g; }).map(card).join('') + "</div>",
  "<div class='card'><p class='meta'>" + AUTHOR + "</p></div>",
  foot(g.updated)
 ].join('');
}
function indexPage(){
 return head("MOT Guides for UK Riders, Drivers and Buyers",
  "Plain English guides to the UK MOT: which motorbikes fail most, what fails, what the defect categories mean, the fines, and how to spot a clocked vehicle.",
  SITE + "/guides", "") +
 "<p class='meta'><a href='/'>Home</a> &rsaquo; Guides</p>" +
 "<h1>MOT guides</h1>" +
 "<p class='stand'>Short, sourced guides to the things people get wrong about the MOT. The figures come from GOV.UK, DVSA or the source named beside them, and every guide says plainly when the answer is that it does not matter.</p>" +
 GUIDES.map(card).join('') +
 "<div class='card'><strong>Looking up a specific vehicle?</strong><p class='meta'>The free checker reads the DVSA MOT history for any registration in England, Scotland or Wales, draws the mileage trail, and flags anything that looks off.</p><p><a class='cta' href='/'>Run a free MOT check</a></p></div>" + foot();
}

/* Address -> file and type. The file names are what nginx.guides.conf looks for. */
var HTML = 'text/html; charset=utf-8', TEXT = 'text/plain; charset=utf-8';
var FREE = { pay: false };
var ROUTES = {
 '/guides': ['guides.html', HTML, indexPage],
 '/guides/sitemap.xml': ['guides/sitemap.xml', 'application/xml; charset=utf-8', doors.guidesSitemap],
 '/robots.txt': ['robots.txt', TEXT, doors.robots],
 '/llms.txt': ['llms.txt', TEXT, function(){ return doors.llms(FREE); }],
 '/llms-full.txt': ['llms-full.txt', TEXT, function(){ return doors.llmsFull(FREE); }]
};
GUIDES.forEach(function(g){ ROUTES['/guides/' + g.slug] = ['guides/' + g.slug + '.html', HTML, function(){ return guidePage(g); }]; });

function send(res, code, type, body){ res.writeHead(code, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff' }); res.end(body); }
function handle(req, res){
 var host = String(req.headers.host || '').toLowerCase();
 if(host.indexOf('www.') === 0){ res.writeHead(301, { 'Location': 'https://' + host.slice(4) + String(req.url || '/') }); return res.end(); }
 var p = String(req.url || '/').split('?')[0];
 if(p.length > 1 && p.slice(-1) === '/'){ res.writeHead(301, { 'Location': '/' + p.replace(/^\/+|\/+$/g, '') }); return res.end(); }
 if(p === '/guides/healthz') return send(res, 200, 'application/json', JSON.stringify({ ok: true, guides: GUIDES.length }));
 if(Object.prototype.hasOwnProperty.call(ROUTES, p)) return send(res, 200, ROUTES[p][1], ROUTES[p][2]());
 if(p.indexOf('/guides/') === 0) return send(res, 404, HTML, NOTFOUND);
 res.writeHead(302, { 'Location': '/guides' });
 res.end();
}
function buildStatic(out){
 var fs = require('fs'), path = require('path');
 fs.mkdirSync(path.join(out, 'guides'), { recursive: true });
 Object.keys(ROUTES).forEach(function(p){ fs.writeFileSync(path.join(out, ROUTES[p][0]), ROUTES[p][2]()); });
 fs.writeFileSync(path.join(out, 'guides', '404.html'), NOTFOUND);
 console.log('static guides written to ' + out + ': ' + GUIDES.length + ' guides');
}

if(require.main === module){
 if(process.env.GUIDES_STATIC_OUT) buildStatic(process.env.GUIDES_STATIC_OUT);
 else http.createServer(handle).listen(process.env.PORT || 8080, function(){ console.log('guides on ' + (process.env.PORT || 8080)); });
}
module.exports = { handle: handle };
