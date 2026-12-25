/*
 * Faults found on the live pages on 25 Dec 2026, each with the check that was red before the fix.
 *   node test/faults.test.js
 * No network: the site runs as its own process with a recorded DVSA answer and no keys. It is a separate process because
 * the first fault ended it: one GET of /check/% and the site was gone until the container came back.
 */
'use strict';
var http = require('http');
var fs = require('fs');
var os = require('os');
var path = require('path');
var net = require('net');
var spawn = require('child_process').spawn;
var ROOT = process.env.SITE_ROOT || path.join(__dirname, '..');

var failed = 0;
function ok(label, pass, saw){
  if (pass) return console.log('  pass  ' + label);
  failed++; console.log('  FAIL  ' + label + (saw === undefined ? '' : '\n        saw: ' + String(saw).slice(0, 260)));
}
var site, port, dead;
function start(){
  return new Promise(function(done){
    var s = net.createServer(); s.listen(0, '127.0.0.1', function(){ port = s.address().port; s.close(function(){
      dead = false;
      site = spawn(process.execPath, ['server.js'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'],
        env: { PATH: process.env.PATH, PORT: String(port), NODE_ENV: 'development', DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'bmc-faults-')), DEV_DVSA_FIXTURE: path.join(__dirname, 'fixtures', 'dvsa-bike.sample.json') } });
      site.on('exit', function(){ dead = true; done(); });
      site.stdout.on('data', done);
    }); });
  });
}
function ask(p){
  return new Promise(function(done){
    var r = http.request({ host: '127.0.0.1', port: port, path: p }, function(res){
      var c = []; res.on('data', function(d){ c.push(d); }); res.on('end', function(){ done({ status: res.statusCode, to: res.headers.location || '', text: Buffer.concat(c).toString('utf8') }); });
    });
    r.on('error', function(e){ done({ status: 0, to: '', text: e.message }); });
    r.end();
  });
}
function words(html){ return html.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&rsquo;/g, '’').replace(/&pound;/g, '£').replace(/\s+/g, ' '); }
function read(f){ try { return fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch(e) { return ''; } }

(async function(){
  await start();
  console.log('\nA broken address never ends the process.');
  for (var bad of ['/check/%', '/check/%E0%A4%A', '/preview/split/%', '/preview/split/%E0%A4%A', '/check/' + '%41'.repeat(1660), '/check/' + 'A'.repeat(5000), '/guides/%', '/api/locked/%', '/order/%', '/calendar/%.ics']) {
    var r = await ask(bad);
    if (!dead) await new Promise(function(d){ setTimeout(d, 60); });
    ok(bad.slice(0, 26) + (bad.length > 26 ? '... (' + bad.length + ' characters)' : '') + ' is answered and the site stays up', !dead && r.status >= 200 && r.status < 500, dead ? 'the process ended' : r.status);
    if (dead) await start();
  }
  var away = await ask('//example.com/');
  ok('an address with two slashes does not lead to another site', away.to.indexOf('//') !== 0, away.to);

  console.log('\nHome fills the box from ?reg= and stays the home page.');
  var home = (await ask('/')).text, filled = (await ask('/?reg=ab12%20cde')).text, evil = (await ask('/?reg=%22%3E%3Cscript%3Ealert(1)%3C/script%3E')).text;
  ok('the box holds the cleaned plate', /id="reg"[^>]*value="AB12CDE"/.test(filled));
  ok('title and canonical are those of the clean home page', filled.match(/<title>.*?<\/title>/)[0] === home.match(/<title>.*?<\/title>/)[0] && /rel="canonical" href="https:\/\/bikemotcheckuk\.cloud\/"/.test(filled), filled.match(/<title>.*?<\/title>/)[0]);
  ok('what is typed is never put in as code', !/<script>alert/i.test(evil) && !/value="">/.test(evil.slice(evil.indexOf('id="reg"'), evil.indexOf('id="reg"') + 300).replace(/value="[A-Z0-9]*">/, '')));

  console.log('\nA car is not called a bike.');
  var car = words((await ask('/api/locked/AB12CDE?kind=vehicle')).text), bike = words((await ask('/api/locked/H220COU?kind=bike')).text);
  ok('the note beside a car says "this vehicle"', /this vehicle/.test(car) && !/\bbikes?\b/i.test(car), car);
  ok('the note beside a motorcycle says "this bike"', /this bike/.test(bike), bike);
  var model = require(path.join(ROOT, 'report/model.js'));
  var text = JSON.stringify(model.buildReport({ reg: 'AB12CDE', dvsa: { make: 'VAUXHALL', model: 'ASTRA', engineSize: '1598', fuelType: 'Petrol', firstUsedDate: '2002-03-01', motTests: [] }, supplier: null }));
  ok('the report of a car does not say "bike"', !/\bbikes?\b/i.test(text.replace(/bikemot/gi, '')), (text.match(/.{40}\bbikes?\b.{20}/i) || [])[0]);

  console.log('\nThe result page compares like with like.');
  var app = (await ask('/app.js')).text;
  ok('the pass rate of all vehicles (78.3) is gone', !/78\.3/.test(app));
  ok('the browser gets the counted motorcycle figures', /"rate":22\.9/.test(app) && /"rate":13\.4/.test(app) && /"rate":10\.1/.test(app));
  ok('7,100 miles a year is named as a car figure and nowhere as "UK average"', !/UK average/.test(app) && /"carMiles":7100/.test(app));

  console.log('\nMotorcycles in the clean air zones.');
  var ulez = words((await ask('/ulez')).text), zones = words(read('guides-data.json') + JSON.stringify(read('lib/facts/zones.json')));
  ok('/ulez answers for a motorbike in the H1 and lists the zones', /Is my motorbike or car/.test(ulez) && /Oxford zero emission zone Yes, £2 a day/.test(ulez) && /Birmingham Clean Air Zone No charge/.test(ulez), ulez.slice(0, 200));
  ok('/ulez says Scotland does not include motorcycles', /do not apply to (them|motorcycles)/.test(ulez));
  ok('Christmas Day is free on every line that names the days', !/every day of the year/.test(ulez));
  ok('the car table has Oxford', /Oxford zero emission zone, 7am to 7pm £2 to £10 a day/.test(ulez));
  ok('the guide says who pays on a motorcycle', /Motorcycles pay in two places only/.test(zones));

  console.log('\nNames, promises and rates in the text.');
  var data = read('guides-data.json') + read('guides.js');
  ok('no guide is signed "Jagat IT Limited"', !/Jagat IT Limited/.test(data), (data.match(/Jagat IT Limited/g) || []).length + ' times');
  ok('no guide and no page says 78.3%', !/78\.3/.test(data) && !/78\.3/.test((await ask('/compare')).text));
  var privacy = words((await ask('/privacy')).text), terms = words((await ask('/terms')).text);
  ok('privacy promises no deletion that nobody does', !/12 months, then deleted|then delete it/.test(privacy + terms + read('server.js')) && /at least 12 months\. Ask us at any time/.test(privacy));
  var refunds = await ask('/refunds');
  ok('/refunds opens while nothing is on sale and says so', refunds.status === 200 && /no paid report is on sale at the moment/.test(refunds.text), refunds.status + ' ' + refunds.to);
  ok('/terms and /privacy lead to it', /href="\/refunds"/.test((await ask('/terms')).text) && /href="\/refunds"/.test((await ask('/privacy')).text));
  var trade = words((await ask('/trade')).text);
  ok('/trade promises nothing that does not exist', !/building|unlimited|bulk upload|form on this page|If a paid product|do not licence/i.test(trade), (trade.match(/.{50}(building|unlimited|bulk upload|form on this page|If a paid product|do not licence).{30}/i) || [])[0]);
  ok('no page invents an emissions test for motorcycles', !/noise and emissions/.test(words((await ask('/motorbike-mot-check')).text)));

  console.log('\nThe menu on a phone.');
  var css = home.slice(home.indexOf('<style>'), home.indexOf('</style>'));
  var phone = (css.match(/@media\(max-width:(?:560|640)px\)\{header\.site[\s\S]*?\}\}/) || [''])[0];
  ok('the links wrap, nothing scrolls out of sight', /\.nav\{[^}]*flex-wrap:wrap/.test(phone) && !/overflow-x:auto/.test(phone), phone);

  site.kill();
  console.log('\nfaults.test  ' + (failed ? failed + ' failed.' : 'all passed.') + '\n');
  process.exit(failed ? 1 : 0);
})();
