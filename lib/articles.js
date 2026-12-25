/*
 * Three guides written around our own count of DVSA's 2025 test files (lib/facts/bikes-2025.json). Every figure in them is
 * taken from the facts files when the page is made, never typed, so page and file cannot drift (test/articles.test.js).
 */
'use strict';
var F = require('./facts');
var B = F.bikes, D = F.official.dvsa, C = F.comma;

var READ = F.day(D.read);
var byName = {}; B.models.forEach(function(m){ byName[m[0]] = m; });
function rate(n){ return byName[n][4] + '%'; }
function of(n){ return C(byName[n][3]) + ' of ' + C(byName[n][2]); }
function size(m){ return B.groups[m[1]].label; }
function row(cells){ return '<tr>' + cells.map(function(c){ return '<td>' + c + '</td>'; }).join('') + '</tr>'; }
function table(heads, rows, attrs){ return '<div class="scroll"><table' + (attrs || '') + '><thead><tr>' + heads.map(function(h){ return '<th>' + h + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div>'; }
function share(n){ return Math.round(1000 * n / B.all[1]) / 10; }
function short(items){ return '<div class="card short"><strong>The short version</strong><ul>' + items.map(function(i){ return '<li>' + i + '</li>'; }).join('') + '</ul></div>'; }
function button(text){ return '<p><a class="cta" href="/">' + text + '</a></p>'; }
function faqHtml(faq){ return '<h2 id="faq">Questions riders ask</h2>' + faq.map(function(f){ return '<h3>' + f.q + '</h3><p>' + f.a + '</p>'; }).join(''); }
var COUNT_SOURCE = '<li><a href="' + B.url + '" rel="noopener" target="_blank">DVSA, anonymised MOT tests and results</a>, the 2025 files of 22 June 2026, under the Open Government Licence v3.0. Our own count, made on ' + READ + '.</li>';
var TABLE_SOURCE = '<li><a href="' + D.url + '" rel="noopener" target="_blank">DVSA, MOT testing data for Great Britain</a>, ' + D.year + ', read on ' + READ + '.</li>';
var OTHERS = '<p>Checking a car as well? Our sister sites show a car&rsquo;s <a href="https://motcheck.projectlists.co.uk" rel="noopener">free MOT history with a clocking check</a> and its <a href="https://mileagecheck.projectlists.co.uk" rel="noopener">mileage readings and a clocking flag</a>, and check the <a href="https://evbattery.projectlists.co.uk" rel="noopener">battery and history of a used electric car</a>.</p>';
var HOW = '<p>' + B.how + '</p><p>That gives ' + C(B.all[0]) + ' tests and ' + C(B.all[1]) + ' fails, or ' + B.all[2] + '%. DVSA&rsquo;s own table for ' + D.year + ' has ' + C(D.bikes.tests) + ' motorcycle tests and a first attempt fail rate of ' + D.bikes.firstFail.toFixed(2) + '%. The two cover different twelve months, so they are close but not the same.</p>';

/* ---- 1. by model ---- */
var top = B.models[0], bottom = B.models[B.models.length - 1];
/* The sort works on the page itself, with no request. The table is complete and readable without it. */
var SORT = '<script>(function(){var t=document.getElementById("rates");if(!t)return;var b=t.tBodies[0],s=document.getElementById("size"),n=document.getElementById("shown");' +
  'function count(){var c=0;[].forEach.call(b.rows,function(r){if(!r.hidden)c++;});n.textContent=c+" bikes shown";}' +
  's.parentNode.hidden=false;s.addEventListener("change",function(){[].forEach.call(b.rows,function(r){r.hidden=!!s.value&&r.getAttribute("data-g")!==s.value;});count();});' +
  '[].forEach.call(t.tHead.rows[0].cells,function(h,i){var k=document.createElement("button");k.type="button";k.className="sort";k.textContent=h.textContent;h.textContent="";h.appendChild(k);' +
  'k.addEventListener("click",function(){var up=h.getAttribute("aria-sort")!=="ascending";[].forEach.call(t.tHead.rows[0].cells,function(x){x.removeAttribute("aria-sort");});h.setAttribute("aria-sort",up?"ascending":"descending");' +
  '[].slice.call(b.rows).sort(function(x,y){var p=x.cells[i].getAttribute("data-v"),q=y.cells[i].getAttribute("data-v"),d=i===0?(p<q?-1:p>q?1:0):p-q;return up?d:-d;}).forEach(function(r){b.appendChild(r);});});});count();})();<' + '/script>';
var ORDER = { s: 1, m: 2, l: 3 };
var fullTable = '<p class="pick" hidden><label for="size">Engine size </label><select id="size"><option value="">All sizes</option><option value="s">Up to 125 cc</option><option value="m">126 to 600 cc</option><option value="l">Over 600 cc</option></select> <span id="shown"></span></p>' +
  '<div class="scroll"><table id="rates"><thead><tr><th>Bike</th><th>Engine</th><th>Tests</th><th>Failed first time</th></tr></thead><tbody>' + B.models.map(function(m){
    return '<tr data-g="' + m[1] + '"><td data-v="' + m[0] + '">' + m[0] + '</td><td data-v="' + ORDER[m[1]] + '">' + size(m) + '</td><td data-v="' + m[2] + '">' + C(m[2]) + '</td><td data-v="' + m[4] + '">' + m[4].toFixed(1) + '%</td></tr>';
  }).join('') + '</tbody></table></div>';
function ten(list){ return table(['Bike', 'Tests', 'Failed first time'], list.map(function(m){ return row([m[0], C(m[2]), m[4].toFixed(1) + '%']); })); }
var faqModel = [
  { q:'Which motorbike fails its MOT the most?', a:'In our count of DVSA&rsquo;s 2025 tests it is the ' + top[0] + ', with ' + top[4] + '% of ' + C(top[2]) + ' first attempts failed.' },
  { q:'Which motorbike fails its MOT the least?', a:'The ' + bottom[0] + ': ' + bottom[4] + '% of ' + C(bottom[2]) + ' first attempts failed.' },
  { q:'What is the average MOT fail rate for a motorcycle?', a:D.bikes.firstFail.toFixed(1) + '% of first attempts failed in ' + D.year + '. For cars and vans up to 3,000 kg it was ' + D.cars.firstFail.toFixed(1) + '%.' },
  { q:'Does a high fail rate mean the bike is unreliable?', a:'No. The MOT looks at lights, brakes, tyres, steering and the frame, not at the engine. It also says a lot about how owners look after a model.' },
  { q:'Why is my bike not in the table?', a:'The table holds models we could name safely from the record. Rare bikes, and models written in many different ways, are left out.' }
];
var byModel = {
  slug: 'motorbike-mot-fail-rate-by-model', date: '2026-12-25', updated: '2026-12-25', mins: 6,
  title: 'Motorbike MOT Fail Rate by Model: ' + B.models.length + ' Bikes Compared',
  seo: 'Motorbike MOT Fail Rate by Model: ' + B.models.length + ' Bikes, 2025',
  desc: 'Which motorbikes fail the MOT most? The first attempt fail rate of ' + B.models.length + ' models, counted from DVSA’s 2025 tests. Sort the table by bike, size or rate.',
  faq: faqModel,
  body: '<p class="stand">The ' + top[0] + ' failed its first MOT attempt most often in 2025: ' + top[4] + '% of ' + C(top[2]) + ' tests. The ' + bottom[0] + ' failed least often, ' + bottom[4] + '% of ' + C(bottom[2]) + ' tests. The figure for all motorcycles is ' + B.all[2] + '%.</p>' +
    short(['Small bikes fail far more: <strong>' + B.groups.s.rate + '%</strong> up to 125 cc, <strong>' + B.groups.m.rate + '%</strong> from 126 to 600 cc and <strong>' + B.groups.l.rate + '%</strong> over 600 cc.',
      'So compare a bike with others of its own size, not with every bike.',
      'A fail rate is about a model. The free MOT history is about the bike in front of you.']) +
    button('Check a bike by its plate, free') +
    '<h2 id="size-groups">Fail rate by engine size</h2>' +
    table(['Engine size', 'Tests', 'Failed', 'Failed first time'], ['s', 'm', 'l'].map(function(g){ var x = B.groups[g]; return row([x.label, C(x.tests), C(x.fails), x.rate.toFixed(1) + '%']); })) +
    '<p>The file also shows where the gap is. On the small models we could name, ' + B.faults.s.percent['Lights and reflectors'] + '% of tests failed on lights and reflectors. On the models over 600 cc it was ' + B.faults.l.percent['Lights and reflectors'] + '%. Brakes tell the same story: ' + B.faults.s.percent.Brakes + '% against ' + B.faults.l.percent.Brakes + '%.</p>' +
    '<p>Age matters more on big bikes. At three years old ' + B.groups.l.rateByAge[3].toFixed(1) + '% of bikes over 600 cc failed, and at fifteen ' + B.groups.l.rateByAge[15] + '%. Small bikes start high, at ' + B.groups.s.rateByAge[3] + '%, and stay there: ' + B.groups.s.rateByAge[15] + '% at fifteen.</p>' +
    '<h2 id="highest">The ten that fail most</h2>' + ten(B.models.slice(0, 10)) +
    '<p>All ten are small bikes. Buying one is not a mistake, but look it over well. Our guide to <a href="/guides/used-125-motorbike-checks">buying a used 125</a> says where to look.</p>' +
    '<h2 id="lowest">The ten that fail least</h2>' + ten(B.models.slice(-10).reverse()) +
    '<h2 id="all">All ' + B.models.length + ' bikes</h2><p>Press a column heading to sort. Press it again to turn the order round.</p>' + fullTable +
    '<h2 id="example">How to read a rate: one example</h2>' +
    '<p>Take the Yamaha YBR125. In 2025 it failed ' + of('Yamaha YBR125') + ' first attempts, so ' + rate('Yamaha YBR125') + '. All bikes up to 125 cc failed ' + B.groups.s.rate + '%. The YBR125 is above its group by ' + (byName['Yamaha YBR125'][4] - B.groups.s.rate).toFixed(1) + ' points.</p>' +
    '<p>That means about three in ten need work at test time. It does not mean the one you are looking at will. Type its plate into the <a href="/">free MOT check</a> and count its own fails.</p>' +
    '<h2 id="how">How we counted</h2>' + HOW +
    '<h2 id="limits">What the table cannot tell you</h2><ul>' +
    '<li>Bikes that failed badly are scrapped and drop out of the count, so very old models can look better than they were.</li>' +
    '<li>Some rows hold more than one version of a bike, and a few hold all models of a maker at one engine size.</li>' +
    '<li>The Kawasaki ZX-6R was sold up to 636 cc. We keep it with the 600s. The Ducati Monster was sold from about 600 cc to 1,200 cc and is listed over 600 cc.</li></ul>' +
    faqHtml(faqModel) +
    '<p>See also <a href="/guides/motorcycle-mot-check-uk">why motorcycles fail, with a garage check list</a>, and <a href="/guides/motorcycle-mot-failure-cost-uk">what a fail costs to put right</a>.</p>' + OTHERS +
    '<h2 id="sources">Sources</h2><ul>' + COUNT_SOURCE + TABLE_SOURCE + '</ul>' + SORT
};

/* ---- 2. why bikes fail ---- */
var R = {}; B.reasons.forEach(function(r){ R[r[0]] = r[1]; });
var WHAT = {
  'Stop lamp': 'Brake light does not come on with one of the levers, or stays on',
  'Headlamp aim': 'Beam points too high, too low or to one side',
  'Tyre, wheel or suspension arm in poor condition': 'Tread under 1 mm, a cut or bulge in a tyre, a corroded or cracked wheel, loose spokes',
  'Shock absorbers': 'Fork or rear shock leaks oil, or does not damp',
  'Rear reflectors': 'Missing, broken or not red',
  'Roller brake test': 'Brake is weak, uneven or binds',
  'Drive chain': 'Too loose, too tight or worn, or the sprocket is worn',
  'Headlamp': 'Does not work, or is loose or damaged',
  'Registration plate lamp': 'Does not light the plate',
  'Brake pads': 'Under 1 mm of lining, or oil on them',
  'Individual direction indicators': 'One does not flash, or is loose or the wrong colour',
  'Registration plate': 'Missing, too small, badly spaced or hard to read',
  'Horn': 'Does not work, or cannot be heard',
  'Wheel bearings': 'Play or roughness when the wheel is rocked',
  'Position lamp': 'Front side light or rear light does not work',
  'Headbearings': 'Play, or a notch when the bars turn'
};
var reasons = B.reasons.filter(function(r){ return WHAT[r[0]]; });
var faqWhy = [
  { q:'What do motorcycles fail their MOT on most?', a:'The stop lamp. ' + C(R['Stop lamp']) + ' failed tests in 2025 had at least one stop lamp fault, about ' + share(R['Stop lamp']) + '% of all failed tests.' },
  { q:'What three motorcycle parts are not checked in an MOT?', a:'The engine, the clutch and the gearbox. A bike with a worn clutch or a noisy engine can still pass.' },
  { q:'What is the tread limit for a motorcycle MOT?', a:'Over 50 cc: 1 mm across three quarters of the width, all the way round. Up to 50 cc: the original pattern must still be visible.' },
  { q:'How much is a motorcycle MOT?', a:'At most £29.65, or £37.80 with a sidecar. A garage may charge less.' },
  { q:'When is the first MOT on a new motorcycle?', a:'Three years after it was first registered in Great Britain, then every year.' }
];
var why = {
  slug: 'motorcycle-mot-check-uk', date: '2026-08-30', updated: '2026-12-25', mins: 6,
  title: 'Motorcycle MOT Checklist: Why Bikes Fail and What to Check at Home',
  seo: 'Motorcycle MOT Checklist: Why Bikes Fail, What to Check',
  desc: 'A motorcycle MOT checklist from the real reasons: the 16 most common faults in DVSA’s 2025 tests with their counts, and what you can check in the garage.',
  faq: faqWhy,
  body: '<p class="stand">Motorcycles fail the MOT most often on the stop lamp: ' + C(R['Stop lamp']) + ' failed tests in 2025 had a stop lamp fault, about one failed test in six. Headlamp aim comes next, with ' + C(R['Headlamp aim']) + '. Most of the list can be checked at home.</p>' +
    short(['About <strong>' + B.all[2] + '%</strong> of motorcycles failed their first attempt in 2025: ' + C(B.all[1]) + ' of ' + C(B.all[0]) + '.',
      'Lights and reflectors are half of the ten most common faults. Many are cheap to put right.',
      'Tyres and brakes are fewer, but they are what makes a bike dangerous. Check them first.',
      'The MOT never looks inside the engine, clutch or gearbox.']) +
    button('See what your bike failed on before, free') +
    '<h2 id="reasons">The most common reasons, with their counts</h2>' +
    table(['What failed', 'Failed tests', 'Share of failed tests'], reasons.map(function(r){ return row([r[0] + '<br><span class="src">' + WHAT[r[0]] + '</span>', C(r[1]), share(r[1]).toFixed(1) + '%']); }), ' id="reasons-table"') +
    '<p class="src">Each failed test is counted once for each kind of fault. A bike that failed on two things is in two rows, so the shares add up to more than 100.</p>' +
    '<p>One row needs care. DVSA&rsquo;s file uses the word &ldquo;condition&rdquo; for tyres, wheels and suspension arms together, so we cannot say how many of those ' + C(R['Tyre, wheel or suspension arm in poor condition']) + ' were tyres alone.</p>' +
    '<h2 id="example">One example</h2>' +
    '<p>' + C(R['Stop lamp']) + ' stop lamp fails out of ' + C(B.all[1]) + ' failed tests is ' + share(R['Stop lamp']) + '%. Add the number plate lamp, ' + C(R['Registration plate lamp']) + ', and the rear reflector, ' + C(R['Rear reflectors']) + ', and you have three small parts at the back of the bike that turn up again and again. All three can be checked by one person in a minute.</p>' +
    '<h2 id="checklist">The garage check list</h2><p>Do it a week before the test, so there is time to order a part.</p><ol class="check">' +
    '<li><strong>Tyres.</strong> Look all the way round both. Over 50 cc you need 1 mm of tread across three quarters of the width. Look for cuts, bulges and cords.</li>' +
    '<li><strong>Brake pads.</strong> Shine a torch into each caliper. Under 1 mm of lining fails. Look for fluid on the disc or the hose.</li>' +
    '<li><strong>Brakes on the move.</strong> Roll the bike and pull each brake. It should bite, then let go fully. A brake that binds fails too.</li>' +
    '<li><strong>Stop lamp.</strong> Front lever, then rear pedal. On nearly every bike first used since April 1986 each one must light it alone.</li>' +
    '<li><strong>All other lights.</strong> Headlamp on dip and main, side light, rear light, plate lamp and four indicators.</li>' +
    '<li><strong>Headlamp aim.</strong> Park a few metres from a wall. The dipped beam should fall below the height of the lamp and not point to one side. The tester has the proper tool.</li>' +
    '<li><strong>Rear reflector.</strong> It must be there, red and whole. A tail tidy can come without one.</li>' +
    '<li><strong>Horn.</strong> One press.</li>' +
    '<li><strong>Chain.</strong> Turn the wheel and find the tightest point. Compare the slack with the handbook. Look for hooked sprocket teeth.</li>' +
    '<li><strong>Forks and shock.</strong> Push the front down. Look for oil on the fork legs and the rear shock.</li>' +
    '<li><strong>Head and wheel bearings.</strong> With the front wheel off the ground, turn the bars from side to side and rock the wheel. There should be no notch and no knock.</li>' +
    '<li><strong>Number plate.</strong> Clean, whole, with standard letters and spaces.</li></ol>' +
    '<h2 id="never">Three things the test does not check</h2>' +
    '<p>The engine, the clutch and the gearbox. The tester looks for leaks and listens to the exhaust, and there is no emissions test for a motorcycle. A bike can pass today and need a clutch next week. A pass is about the day of the test and nothing more.</p>' +
    '<h2 id="next">Before you book</h2>' +
    '<p>Put the plate into the <a href="/">free MOT check</a> and read last year&rsquo;s advisories. They show you where to look first. If the bike does fail, our guide to <a href="/guides/motorcycle-mot-failure-cost-uk">motorcycle MOT repair costs</a> has the prices and the retest rules. To see how your model does, open the <a href="/guides/motorbike-mot-fail-rate-by-model">fail rate by model</a>.</p>' +
    '<p>A bike over 40 years old that has not been changed much may not need an MOT at all. See the <a href="/guides/classic-car-mot-exemption-uk">40 year rule</a>.</p>' +
    faqHtml(faqWhy) +
    '<h2 id="how">How we counted</h2>' + HOW +
    '<h2 id="sources">Sources</h2><ul>' + COUNT_SOURCE + TABLE_SOURCE +
    '<li><a href="https://www.gov.uk/guidance/mot-inspection-manual-for-motorcycles" rel="noopener" target="_blank">DVSA, MOT inspection manual: motorcycles</a>, read on ' + READ + ', for what fails.</li>' +
    '<li><a href="https://www.gov.uk/getting-an-mot/mot-test-fees" rel="noopener" target="_blank">GOV.UK, MOT test fees</a>, read on ' + READ + '.</li></ul>'
};

/* ---- 3. buying a used 125 ---- */
var small = B.models.filter(function(m){ return B.only125.indexOf(m[0]) > -1; });
var hi = small[0], lo = small[small.length - 1], six = B.groups.s.miles[6];
var K = Object.keys(B.faults.s.percent).filter(function(k){ return B.faults.l.percent[k] && B.faults.s.percent[k] >= 0.5; });
var faq125 = [
  { q:'Which 125 fails its MOT the least?', a:'Of the ' + small.length + ' in our table it is the ' + lo[0] + ', with ' + lo[4] + '% of first attempts failed in 2025. The Honda Forza 125 (' + rate('Honda Forza 125') + ') and the Honda MSX125 Grom (' + rate('Honda MSX125 Grom') + ') are next.' },
  { q:'Which 125 fails its MOT the most?', a:'The ' + hi[0] + ': ' + hi[4] + '% of ' + C(hi[2]) + ' first attempts.' },
  { q:'How many miles is a lot for a used 125?', a:'At six years old half of the bikes up to 125 cc had about ' + six[1] + ',000 miles or less at the test, and three quarters had about ' + six[2] + ',000 or less. More than that is high for the age.' },
  { q:'Is a scooter a safer buy than a geared 125?', a:'By MOT results, often yes. The Honda PCX125 failed ' + rate('Honda PCX125') + ' and the Vespa 125 ' + rate('Vespa 125') + ', against ' + B.groups.s.rate + '% for all bikes up to 125 cc.' },
  { q:'Can I see a 125&rsquo;s MOT history for free?', a:'Yes. Type its plate on our home page. You see every test, the mileage and each fault. No sign up.' }
];
var used125 = {
  slug: 'used-125-motorbike-checks', date: '2026-12-25', updated: '2026-12-25', mins: 6,
  title: 'Buying a Used 125: Which Ones Fail the MOT and What to Look At',
  seo: 'Used 125 Motorbike: MOT Fail Rates and What to Check',
  desc: 'Buying a used 125 motorbike or scooter? The MOT fail rate of ' + small.length + ' models from DVSA’s 2025 tests, and what to look at before you pay.',
  faq: faq125,
  body: '<p class="stand">About ' + Math.round(B.groups.s.rate) + ' in 100 bikes up to 125 cc failed their first MOT attempt in 2025, against ' + Math.round(B.groups.l.rate) + ' in 100 over 600 cc. Among 125s the ' + lo[0] + ' failed least, ' + lo[4] + '%, and the ' + hi[0] + ' most, ' + hi[4] + '%.</p>' +
    short(['The faults are mostly lights, brakes, and the chain and fittings. You can see nearly all of them on the drive.',
      'A 125 is often somebody&rsquo;s first bike. Look for signs of a fall, whatever the badge says.',
      'Read its MOT history before you travel. It is free.']) +
    button('Check the 125 you are looking at, free') +
    '<h2 id="models">Fail rate of ' + small.length + ' used 125s</h2>' +
    table(['Bike', 'Tests', 'Failed first time'], small.map(function(m){ return row([m[0], C(m[2]), m[4].toFixed(1) + '%']); }), ' id="small-table"') +
    '<p>For Lexmoto, Sinnis, Mutt, Zontes and AJS the row holds all their 125s together, because the record names them in too many ways to split. All other bikes are in the <a href="/guides/motorbike-mot-fail-rate-by-model">full table of ' + B.models.length + ' models</a>.</p>' +
    '<h2 id="faults">What small bikes fail on</h2>' +
    '<p>This is the share of tests that failed on each part, for the small bikes we could name (' + C(B.faults.s.tests) + ' tests) and the ones over 600 cc (' + C(B.faults.l.tests) + ' tests).</p>' +
    table(['Part of the bike', 'Up to 125 cc', 'Over 600 cc'], K.map(function(k){ return row([k, B.faults.s.percent[k].toFixed(1) + '%', B.faults.l.percent[k].toFixed(1) + '%']); }), ' id="faults-table"') +
    '<p>Steering stands out. Small bikes failed on it ' + B.faults.s.percent.Steering.toFixed(1) + '% of the time and big ones ' + B.faults.l.percent.Steering + '%. So check the head bearings on any used 125, even a tidy one.</p>' +
    '<h2 id="look">What to look at before you pay</h2><ol class="check">' +
    '<li><strong>Start it cold.</strong> Ask the seller not to warm it up. Watch for smoke and listen for knocks. The MOT will not have told you about the engine.</li>' +
    '<li><strong>Turn the bars.</strong> Lift the front wheel off the ground if you can. A notch in the middle means worn head bearings.</li>' +
    '<li><strong>Chain and sprockets.</strong> Rust, a tight spot or hooked teeth mean a new set. Most scooters have a belt instead: ask when it was last changed.</li>' +
    '<li><strong>Tyres.</strong> Look at the tread and at the four numbers on the side. They give the week and the year the tyre was made.</li>' +
    '<li><strong>Every light and the horn.</strong> Test the stop lamp with the front lever and then the rear brake.</li>' +
    '<li><strong>Forks.</strong> Push down hard and look for oil on the legs.</li>' +
    '<li><strong>Signs of a fall.</strong> Scraped lever ends, footrests and exhaust. Look along the bars and the wheels to see if they are straight.</li>' +
    '<li><strong>Ignition and steering lock.</strong> A forced lock can mean the bike was stolen once. Compare the frame and engine numbers with the V5C logbook.</li>' +
    '<li><strong>Changes.</strong> A loud can, a small plate or a tail tidy with no reflector can fail the next test. See <a href="/guides/motorcycle-exhaust-modifications-mot-uk">which changes fail</a>.</li></ol>' +
    '<h2 id="miles">Is the mileage high? One example</h2>' +
    '<p>You find a six year old 125 showing 24,000 miles. At that age a quarter of small bikes had under about ' + six[0] + ',000 miles at the test, half under about ' + six[1] + ',000 and three quarters under about ' + six[2] + ',000. So this one has worked harder than most. That is fine if the price and the service bills agree. A low figure can be wrong too: read the trail in the <a href="/">free MOT check</a> and make sure it never goes down.</p>' +
    '<h2 id="record">What the MOT record leaves out</h2>' +
    '<p>It does not show money owed on the bike, an insurance write-off or a theft. Ask for the V5C logbook, and for the lender&rsquo;s settlement letter if there was ever a loan. Our page on <a href="/history-check">what to check before you buy</a> takes you through it.</p>' +
    '<h2 id="how">How we counted</h2>' + HOW +
    '<p>A fail rate says how a model did. It cannot say how one bike will do. Models with few tests move more from year to year, so do not read much into a gap of one or two points.</p>' +
    faqHtml(faq125) + OTHERS +
    '<h2 id="sources">Sources</h2><ul>' + COUNT_SOURCE + TABLE_SOURCE + '</ul>'
};

module.exports = [byModel, why, used125];
