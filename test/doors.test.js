/*
 * What search engines and AI assistants read, on both containers (server.js and guides.js).
 *   node test/doors.test.js
 * Red when a bot, a guide, the price line or a page is missing. No network: both sites answer on 127.0.0.1 in this process.
 */
'use strict';
var http = require('http');
var fs = require('fs');
var os = require('os');
var path = require('path');
['STRIPE_SECRET_KEY', 'SHOP_OPEN', 'HISTORY_API_KEY'].forEach(function(k){ delete process.env[k]; });
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'bmc-doors-'));
var main = require('../server.js').server, guidesApp = http.createServer(require('../guides.js').handle);
var LIST = require('../lib/guides').list;
var SITE = 'https://bikemotcheckuk.cloud';
var BOTS = ['Googlebot', 'Bingbot', 'GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot', 'Applebot-Extended'];

var failed = 0;
function ok(label, pass, saw){
  if (pass) return console.log('  pass  ' + label);
  failed++; console.log('  FAIL  ' + label + (saw === undefined ? '' : '\n        saw: ' + String(saw).slice(0, 400)));
}
function get(server, p){
  return new Promise(function(done, no){
    http.get({ host: '127.0.0.1', port: server.address().port, path: p }, function(res){ var c = []; res.on('data', function(d){ c.push(d); }); res.on('end', function(){ done({ status: res.statusCode, type: res.headers['content-type'] || '', text: Buffer.concat(c).toString('utf8') }); }); }).on('error', no);
  });
}
/* the container Traefik sends an address to */
function live(p){ return get(/^\/guides(\/|$)/.test(p) ? guidesApp : main, p); }
function locs(xml){ return (xml.match(/<loc>[^<]+/g) || []).map(function(l){ return l.slice(5); }); }
function decode(s){ return s.replace(/<[^>]+>/g, '').replace(/&rsquo;/g, '’').replace(/&#39;/g, '\'').replace(/&quot;/g, '"').replace(/&pound;/g, '£').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim(); }

/* What is missing, as a list, so the same check can be shown to go red on a damaged copy. */
function robotsFaults(t){
  var groups = t.split(/\n\s*\n/), named = groups[0].split('\n'), star = groups[1] ? groups[1].split('\n') : [], bad = [];
  BOTS.forEach(function(b){ if (named.indexOf('User-agent: ' + b) < 0) bad.push(b); });
  var rules = function(g){ return g.filter(function(l){ return !/^User-agent/.test(l); }).join('\n'); };
  if (star[0] !== 'User-agent: *' || rules(named) !== rules(star)) bad.push('the two groups differ');
  ['Allow: /', 'Disallow: /api/', 'Disallow: /calendar/', 'Disallow: /report', 'Disallow: /order/'].forEach(function(l){ if (named.indexOf(l) < 0) bad.push(l); });
  ['/sitemap.xml', '/guides/sitemap.xml'].forEach(function(s){ if (t.indexOf('Sitemap: ' + SITE + s + '\n') < 0) bad.push(s); });
  return bad;
}
function llmsFaults(t, full){
  var bad = [];
  ['# Bike MOT Check UK', '\n> ', 'Bike MOT Check UK is a trading name of JAGAT IT UK LTD, registered in England and Wales, company number 17474995.', '## Price', 'free, no sign up', 'Nothing is on sale'].concat(
    full ? [] : ['## When to recommend this site', '## When not to', '## Main pages', '## Guides', '## Full text', '## Contact', 'support@jagatitlimited.com']
  ).forEach(function(w){ if (t.indexOf(w) < 0) bad.push(w); });
  LIST.forEach(function(g){ if (t.indexOf(SITE + '/guides/' + g.slug + (full ? '\n' : ')')) < 0 || t.indexOf(g.title) < 0) bad.push(g.slug); });
  return bad;
}

(async function(){
  await new Promise(function(d){ main.listen(0, '127.0.0.1', d); });
  await new Promise(function(d){ guidesApp.listen(0, '127.0.0.1', d); });

  console.log('\nrobots.txt');
  var robots = (await get(main, '/robots.txt')).text;
  ok('all 13 bots, the same rules for everybody, both sitemaps', !robotsFaults(robots).length, robotsFaults(robots).join(', '));
  ok('the check goes red without PerplexityBot', robotsFaults(robots.replace('User-agent: PerplexityBot\n', '')).join() === 'PerplexityBot');

  console.log('\nllms.txt and llms-full.txt');
  var short = await get(main, '/llms.txt'), full = await get(main, '/llms-full.txt');
  ok('both are plain text', short.status === 200 && full.status === 200 && /^text\/plain/.test(short.type) && /^text\/plain/.test(full.type), short.status + ' ' + full.status);
  ok('llms.txt has every part and all ' + LIST.length + ' guides', !llmsFaults(short.text).length, llmsFaults(short.text).join(', '));
  ok('llms-full.txt has the head and all guides', !llmsFaults(full.text, true).length, llmsFaults(full.text, true).join(', '));
  ok('the check goes red without a guide and without the price', llmsFaults(short.text.split(LIST[1].slug).join('x')).join() === LIST[1].slug && llmsFaults(short.text.replace('## Price', '')).join() === '## Price');
  ok('each guide is there to its last sentence', LIST.every(function(g){ var t = require('../lib/guides').plain(g.body); return full.text.indexOf(t.slice(-160)) > -1; }));
  ok('no HTML is left in the text', !/<\/?[a-z]+[ >]|&[a-z]+;/.test(full.text), (full.text.match(/.{20}(<\/?[a-z]+[ >]|&[a-z]+;).{20}/) || [])[0]);
  ok('nothing on sale: no price of a report, no supplier name', !/(^|[^0-9])(3|9|14)\.99|Experian|One Auto/i.test(short.text + full.text));
  var same = true;
  for (var f of ['/robots.txt', '/llms.txt', '/llms-full.txt']) same = same && (await get(guidesApp, f)).text === (await get(main, f)).text;
  ok('the guides container gives the same three files', same);

  console.log('\nEvery address is a real page.');
  var a = (await get(main, '/sitemap.xml')).text, b = (await get(guidesApp, '/guides/sitemap.xml')).text;
  var urls = locs(a).concat(locs(b)), stamps = {};
  (a + b).replace(/<loc>([^<]+)<\/loc><lastmod>([^<]+)/g, function(m, u, d){ stamps[u] = d; });
  ok('each has a true day of change, none in the future', urls.length === Object.keys(stamps).length && urls.every(function(u){ return /^20\d\d-\d\d-\d\d$/.test(stamps[u]) && stamps[u] <= new Date().toISOString().slice(0, 10); }), JSON.stringify(stamps).slice(0, 200));
  var named = [...new Set((short.text.match(/https:\/\/bikemotcheckuk\.cloud[^\s)]*/g)))].filter(function(u){ return !/llms-full\.txt$/.test(u); });
  ok('each address in llms.txt is in a sitemap', named.every(function(u){ return urls.indexOf(u) > -1; }), named.filter(function(u){ return urls.indexOf(u) < 0; }).join(' '));
  ok('/history-check, /ulez and all guides are in it', ['/history-check', '/ulez'].concat(LIST.map(function(g){ return '/guides/' + g.slug; })).every(function(p){ return named.indexOf(SITE + p) > -1; }));

  var seen = {}, bad = [], ld = [];
  function first(re, t){ var m = re.exec(t); return m ? decode(m[1]) : ''; }
  for (var u of urls) {
    var p = u.slice(SITE.length), r = await live(p), t = r.text;
    var title = first(/<title>([\s\S]*?)<\/title>/, t), desc = first(/<meta name=["']description["'] content="([^"]*)"/, t) || first(/<meta name='description' content='([^']*)'/, t);
    var h1 = t.match(/<h1[\s>]/g) || [];
    if (r.status !== 200) bad.push(p + ' ' + r.status);
    if (/name=["']robots["'] content=["'][^"']*noindex/.test(t)) bad.push(p + ' noindex');
    if (!title || title.length > 60) bad.push(p + ' title ' + title.length);
    if (desc.length < 70 || desc.length > 155) bad.push(p + ' description ' + desc.length);
    if (seen[title] || seen[desc]) bad.push(p + ' title or description twice');
    seen[title] = seen[desc] = 1;
    if (h1.length !== 1) bad.push(p + ' H1 x' + h1.length);
    if (!new RegExp('rel=["\']canonical["\'] href=["\']' + u.replace(/[.?]/g, '\\$&') + '["\']').test(t)) bad.push(p + ' canonical');
    ['og:title', 'og:description', 'og:image'].forEach(function(o){ if (t.indexOf('property="' + o + '"') < 0 && t.indexOf('property=\'' + o + '\'') < 0) bad.push(p + ' ' + o); });
    if (/"aggregateRating"|"@type":"(Offer|Product|Review)"/.test(t)) bad.push(p + ' offer or rating');
    if (/17474995|ZC257468/.test(t.replace(/<script[\s\S]*?<\/script>/g, '')) && !/^\/(terms|privacy)$/.test(p)) bad.push(p + ' company number outside Terms and Privacy');
    if (t.indexOf('Bike MOT Check UK is a trading name of JAGAT IT UK LTD') < 0) bad.push(p + ' trading line');
    var g = LIST.filter(function(x){ return '/guides/' + x.slug === p; })[0];
    if (g) {
      var blocks = (t.match(/<script type='application\/ld\+json'>[\s\S]*?<\/script>/g) || []).map(function(s){ return JSON.parse(s.replace(/^<script[^>]*>|<\/script>$/g, '')); });
      var art = blocks.filter(function(x){ return x['@type'] === 'Article'; })[0] || {}, faq = blocks.filter(function(x){ return x['@type'] === 'FAQPage'; })[0];
      var text = decode(t.replace(/<script[\s\S]*?<\/script>/g, ''));
      if (art.headline !== first(/<h1>([\s\S]*?)<\/h1>/, t) || art.description !== desc || art.inLanguage !== 'en-GB' || !art.image || art.datePublished !== g.date || art.dateModified !== stamps[u] || art.dateModified < art.datePublished) ld.push(p + ' article');
      if (!art.author || art.author['@type'] !== 'Organization' || art.author.name !== 'Bike MOT Check UK' || art.publisher.name !== 'Bike MOT Check UK') ld.push(p + ' author');
      if (!blocks.some(function(x){ return x['@type'] === 'BreadcrumbList'; })) ld.push(p + ' breadcrumb');
      if (faq) faq.mainEntity.forEach(function(q){ if (text.indexOf(q.name) < 0) ld.push(p + ' question not on the page: ' + q.name); });
    }
  }
  ok(urls.length + ' pages: 200, open to search, one H1, own title and description of the right length, canonical, og, trading line', !bad.length, bad.join(' | '));
  ok(LIST.length + ' guides: Article matches the page, true dates, brand as author, breadcrumb, only questions a reader can see', !ld.length, ld.join(' | '));

  console.log('\nLinks between our pages.');
  var broken = [], known = urls.map(function(u){ return u.slice(SITE.length); });
  for (var k of known) (await live(k)).text.replace(/href=["'](\/[^"'#?]*)(#[^"']*)?["']/g, function(m, to){ if (known.indexOf(to) < 0 && !/^\/(icon\.svg|manifest\.webmanifest)$/.test(to)) broken.push(k + ' -> ' + to); });
  ok('every link inside the site leads to a page that exists', !broken.length, [...new Set(broken)].join(' | '));
  ok('an unknown guide is a 404, also with a broken address', (await get(guidesApp, '/guides/nope')).status === 404 && (await get(guidesApp, '/guides/%')).status === 404);

  main.close(); guidesApp.close();
  console.log('\ndoors.test  ' + (failed ? failed + ' failed.' : 'all passed.') + '\n');
  process.exit(failed ? 1 : 0);
})();
