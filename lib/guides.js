/*
 * Every guide, one list for both containers: guides.js makes the pages from it, lib/doors.js makes llms.txt, llms-full.txt
 * and the guides sitemap from it. A guide lives in guides-data.json, or in lib/articles.js when its figures come from a file.
 *   title    the H1 and the Article headline         seo      the <title>, at most 60 characters
 *   desc     the meta description, 70 to 155         date     first published
 *   updated  the day the text last changed. A new layout or byline is not a change of the text.
 */
'use strict';
var F = require('./facts');

/* A guide may show the shared motorcycle zone table: {{bikeZones}} in its body. */
function fill(body){
  return body.replace('{{bikeZones}}', function(){ return F.bikeZoneTable(); })
    /* a wide table scrolls inside its own box, not the whole page on a phone */
    .replace(/(<div class="scroll">)?(<table[\s\S]*?<\/table>)/g, function(all, boxed, table){ return boxed ? all : '<div class="scroll">' + table + '</div>'; });
}

function plain(html){
  return String(html).replace(/<script[\s\S]*?<\/script>/g, '')
    .replace(/<p class="pick"[\s\S]*?<\/p>/g, '')
    .replace(/<\/t[hd]>\s*<t[hd][^>]*>/g, ' | ').replace(/<\/tr>/g, '\n').replace(/<\/(table|ul|ol|div)>/g, '\n')
    .replace(/<li[^>]*>/g, '\n- ').replace(/<h2[^>]*>/g, '\n\n#### ').replace(/<h3[^>]*>/g, '\n\n##### ').replace(/<(p|div|br)[^>]*>/g, '\n').replace(/<\/(h2|h3|p)>/g, '\n')
    .replace(/<a class=["']cta["'][\s\S]*?<\/a>/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&pound;/g, '£').replace(/&rsquo;|&lsquo;/g, '’').replace(/&ldquo;/g, '“').replace(/&rdquo;/g, '”').replace(/&middot;/g, '·')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, '\'').replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

/* The questions a reader can see at the end of a guide, for its FAQPage block. */
function visibleFaq(body){
  var at = body.search(/<h2 id=["']faq["']/);
  if (at < 0) return [];
  var end = body.indexOf('<h2', at + 4), part = body.slice(at, end < 0 ? undefined : end), out = [], m;
  var re = /<p><strong>([^<]+\?)<\/strong>\s*([\s\S]*?)<\/p>/g;
  while ((m = re.exec(part))) out.push({ q: plain(m[1]), a: plain(m[2]) });
  return out;
}

var LIST = require('./articles').concat(require('../guides-data.json')).map(function(g){
  var body = fill(g.body);
  return { slug: g.slug, title: g.title, seo: g.seo, desc: g.desc, date: g.date, updated: g.updated, mins: g.mins, body: body,
    faq: g.faq ? g.faq.map(function(f){ return { q: plain(f.q), a: plain(f.a) }; }) : visibleFaq(body) };
});
module.exports = { list: LIST, plain: plain };
