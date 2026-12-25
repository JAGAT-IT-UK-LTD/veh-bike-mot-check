(function(){
'use strict';
var $ = function(s){ return document.querySelector(s); };
function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function num(v){ var n = parseInt(String(v==null?'':v).replace(/[^0-9]/g,''),10); return isNaN(n)?null:n; }
function dt(s){ if(!s) return null; var x = new Date(s); return isNaN(x.getTime())?null:x; }
var MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function fmt(s){ var x = dt(s); if(!x) return ''; return x.getDate()+' '+MON[x.getMonth()]+' '+x.getFullYear(); }
function mi(t){ var n = num(t.odometerValue); if(n==null) return null;
  var u = String(t.odometerUnit==null?'':t.odometerUnit).toUpperCase();
  if(u.charAt(0)==='K') n = Math.round(n*0.621371); return n; }
function cm(n){ return String(n).replace(/(.)(?=(...)+$)/g,'$1,'); }
function cleanReg(s){ return String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,12); }
function plate(r){ return '<span class="miniplate"><span class="gb">GB</span><span class="no">'+esc(r)+'</span></span>'; }

/* server.js puts lib/kind.js (is it a motorcycle?) and the figures of lib/facts in front of this file. */
var KIND = window.BMC_KIND, FACTS = window.BMC_FACTS;
var isBike = KIND.isBike;

/* ---------- toast ---------- */
var toastEl = null;
function toast(msg){
  if(!toastEl){ toastEl = document.createElement('div'); toastEl.className='toast'; document.body.appendChild(toastEl); }
  toastEl.textContent = msg; toastEl.classList.add('on');
  clearTimeout(toastEl._t); toastEl._t = setTimeout(function(){ toastEl.classList.remove('on'); }, 2000);
}

/* ---------- recent checks, this browser only ---------- */
var RKEY = 'bmc_recent_v1';
function readRecent(){ try{ return JSON.parse(localStorage.getItem(RKEY)||'[]'); }catch(e){ return []; } }
function pushRecent(reg, name){
  try{
    var list = readRecent().filter(function(x){ return x.reg !== reg; });
    list.unshift({ reg: reg, name: name || '' });
    localStorage.setItem(RKEY, JSON.stringify(list.slice(0,8)));
  }catch(e){}
  paintRecent();

}
function paintRecent(){
  var box = $('#recent'); if(!box) return;
  var list = readRecent();
  if(!list.length){ box.innerHTML=''; return; }
  var h = '<span class="chip lbl">Recent</span>';
  list.forEach(function(x){
    h += '<button type="button" class="chip js-recent" data-reg="'+esc(x.reg)+'" title="'+esc(x.name||x.reg)+'">'+esc(x.reg)+'</button>';
  });
  h += '<button type="button" class="chip js-clear" style="font-weight:600">Clear</button>';
  box.innerHTML = h;
}

/* ---------- analysis ---------- */
function analyse(v){
  var raw = (v.motTests||[]).slice();
  var tests = raw.filter(function(t){ return !!t.completedDate; });
  tests.sort(function(a,b){ return new Date(a.completedDate) - new Date(b.completedDate); });
  var total = tests.length, passed = 0;
  /* A retest is a test within 60 days of a fail: only first attempts can be compared with the official first attempt rate. */
  var firsts = 0, firstFails = 0, lastFail = null;
  tests.forEach(function(t){
    var pass = String(t.testResult||'').toUpperCase().indexOf('PASS')===0, x = dt(t.completedDate);
    if(pass) passed++;
    if(!(lastFail && x && x - lastFail < 60*86400000)){ firsts++; if(!pass) firstFails++; }
    lastFail = pass ? null : (x || lastFail);
  });
  var passRate = total ? Math.round(passed/total*1000)/10 : null;
  var pts = [];
  tests.forEach(function(t){ var m = mi(t), x = dt(t.completedDate); if(m!=null && x && m>0) pts.push({t:x.getTime(), m:m, date:t.completedDate}); });
  var back = [];
  for(var i=1;i<pts.length;i++){ if(pts[i].m < pts[i-1].m - 100){ pts[i].back = true; back.push({a:pts[i-1], b:pts[i]}); } }
  var apm = null;
  if(pts.length>=2){ var yrs = (pts[pts.length-1].t - pts[0].t)/31557600000, dm = pts[pts.length-1].m - pts[0].m;
    if(yrs>0.5 && dm>0) apm = Math.round(dm/yrs); }
  var dang = 0, defs = [];
  tests.forEach(function(t){ (t.defects||[]).forEach(function(x){ if(x.dangerous) dang++; defs.push(String(x.text||'').toLowerCase()); }); });
  var kws = ['tyre','brake','suspension','lamp','light','corros','exhaust','steering','emission','wiper','mirror','shock','leak','play','bulb'];
  var themes = [];
  kws.forEach(function(k){ var n = 0; defs.forEach(function(s){ if(s.indexOf(k)>-1) n++; }); if(n>=3) themes.push({k:k,n:n}); });
  themes.sort(function(a,b){ return b.n - a.n; });
  var gaps = [];
  for(var g=1;g<tests.length;g++){ var a1 = dt(tests[g-1].completedDate), b1 = dt(tests[g].completedDate);
    if(a1&&b1){ var days = Math.round((b1-a1)/86400000); if(days>430) gaps.push({from:tests[g-1].completedDate, to:tests[g].completedDate, days:days}); } }
  var expiry = null;
  raw.forEach(function(t){ if(t.expiryDate){ if(!expiry || t.expiryDate > expiry) expiry = t.expiryDate; } });
  var bike = isBike(v);
  var daysLeft = null;
  if(expiry){ var ex = dt(expiry); if(ex) daysLeft = Math.round((ex - new Date())/86400000); }
  return { tests:tests, total:total, passed:passed, passRate:passRate, pts:pts, back:back, apm:apm,
    dang:dang, themes:themes, gaps:gaps, expiry:expiry, daysLeft:daysLeft, bike:bike, noun:bike?'bike':'vehicle',
    firsts:firsts, firstFails:firstFails, latest: pts.length?pts[pts.length-1].m:null, usual: bike ? usualMiles(v, pts) : null };
}
/* No official figure for miles a year on a motorcycle was found, so a bike is compared with bikes of its own age and engine
   size in the DVSA tests of 2025: a quarter had fewer miles than lo, half fewer than mid, three quarters fewer than hi. */
function usualMiles(v, pts){
  var d = dt(v.firstUsedDate) || dt(v.registrationDate), g = KIND.sizeGroup(v), last = pts[pts.length-1];
  if(!d || !g || !last) return null;
  var age = Math.floor((last.t - d.getTime())/31557600000), q = FACTS.groups[g].miles[age];
  return q ? { age:age, label:FACTS.groups[g].label, lo:q[0]*1000, mid:q[1]*1000, hi:q[2]*1000 } : null;
}
/* First attempt fail rate to compare with: DVSA's test files of 2025 for a bike of that engine size, else DVSA's own table. */
function usualFails(v, a){
  if(!a.bike) return { rate:FACTS.cars, who:'cars and vans up to 3,000 kg' };
  var g = KIND.sizeGroup(v);
  return g ? { rate:FACTS.groups[g].rate, who:'motorcycles ' + FACTS.groups[g].label } : { rate:FACTS.allBikes, who:'motorcycles' };
}

/* ---------- mileage chart ---------- */
function chart(pts){
  if(!pts || pts.length < 2) return '';
  var W = 680, H = 240, P = 52;
  var xs = [], ys = [];
  pts.forEach(function(p){ xs.push(p.t); ys.push(p.m); });
  var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
  if(x1 === x0) return '';
  var y1 = Math.max.apply(null, ys) * 1.1;
  var px = function(t){ return P + (t-x0)/(x1-x0) * (W-P-20); };
  var py = function(m){ return H - 32 - (m/y1) * (H-32-18); };
  var d = '';
  pts.forEach(function(p,i){ d += (i?' L':'M') + px(p.t).toFixed(1) + ' ' + py(p.m).toFixed(1); });
  var area = d + ' L' + px(pts[pts.length-1].t).toFixed(1) + ' ' + (H-32) + ' L' + px(pts[0].t).toFixed(1) + ' ' + (H-32) + ' Z';
  var dots = '';
  pts.forEach(function(p){
    dots += '<circle cx="' + px(p.t).toFixed(1) + '" cy="' + py(p.m).toFixed(1) + '" r="4" fill="' + (p.back?'#e0453f':'#6366f1') + '">'
         +  '<title>' + fmt(p.date) + ': ' + cm(p.m) + ' miles</title></circle>';
  });
  var grid = '';
  for(var k=0;k<=3;k++){
    var vv = y1*k/3, yy = py(vv);
    grid += '<line x1="' + P + '" y1="' + yy.toFixed(1) + '" x2="' + (W-20) + '" y2="' + yy.toFixed(1) + '" stroke="currentColor" stroke-opacity="0.12"/>'
         +  '<text x="4" y="' + (yy+4).toFixed(1) + '" font-size="11" fill="currentColor" fill-opacity="0.55">' + Math.round(vv/1000) + 'k</text>';
  }
  var lab = '<text x="' + P + '" y="' + (H-8) + '" font-size="11" fill="currentColor" fill-opacity="0.55">' + new Date(x0).getFullYear() + '</text>'
          + '<text x="' + (W-52) + '" y="' + (H-8) + '" font-size="11" fill="currentColor" fill-opacity="0.55">' + new Date(x1).getFullYear() + '</text>';
  return '<div class="chart"><h3>Recorded mileage over time</h3>'
       + '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Recorded mileage over time">'
       + '<defs><linearGradient id="ar" x1="0" y1="0" x2="0" y2="1">'
       + '<stop offset="0" stop-color="#6366f1" stop-opacity="0.28"/><stop offset="1" stop-color="#6366f1" stop-opacity="0"/>'
       + '</linearGradient></defs>'
       + grid + lab
       + '<path d="' + area + '" fill="url(#ar)"/>'
       + '<path class="ln" d="' + d + '" fill="none" stroke="#6366f1" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'
       + dots + '</svg>'
       + '<p class="meta">Red points are readings lower than the one before. Hover a point for the exact figure.</p></div>';
}

/* ---------- MOT countdown ring ---------- */
function ring(days){
  var pct = Math.max(0, Math.min(1, days/365));
  var r = 46, c = 2*Math.PI*r, off = c*(1-pct);
  var col = days < 0 ? '#e0453f' : (days < 30 ? '#c98a00' : '#0f9d63');
  return '<div class="ring"><svg width="104" height="104">'
       + '<circle cx="52" cy="52" r="' + r + '" fill="none" stroke="currentColor" stroke-opacity="0.14" stroke-width="9"/>'
       + '<circle cx="52" cy="52" r="' + r + '" fill="none" stroke="' + col + '" stroke-width="9" stroke-linecap="round" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"/>'
       + '</svg><div class="t"><b style="color:' + col + '">' + Math.abs(days) + '</b><span>' + (days<0?'days over':'days left') + '</span></div></div>';
}

/* ---------- buyer report flags ---------- */
/* ---------- ULEZ and Clean Air Zone estimate ---------- */
/* Estimated from fuel type and first registration date on the DVSA record.
   Registration date is indicative of the Euro standard, not proof of it. */
function ulezCheck(v, bike){
  var fuel = String(v.fuelType == null ? '' : v.fuelType).toUpperCase();
  var d = dt(v.firstUsedDate) || dt(v.registrationDate) || dt(v.manufactureDate);
  var res = { known:false, compliant:null, standard:'', exempt:false, note:'' };
  if(!d) return res;
  res.known = true;
  res.date = d;

  if(fuel.indexOf('ELECTRIC') > -1 || fuel.indexOf('HYDROGEN') > -1 || fuel.indexOf('FUEL CELL') > -1){
    if(fuel.indexOf('PETROL') === -1 && fuel.indexOf('DIESEL') === -1 && fuel.indexOf('HYBRID') === -1){
      res.compliant = true; res.exempt = true; res.standard = 'Zero emission';
      res.note = 'Fully electric and hydrogen vehicles produce no tailpipe emissions, so no zone on our list charges them.';
      return res;
    }
  }

  var years = (Date.now() - d.getTime()) / 31557600000;
  if(years >= 40){
    res.compliant = true; res.exempt = true; res.historic = true; res.standard = 'Historic';
    res.note = 'Vehicles built more than 40 years ago are exempt, but only once they are registered in the historic tax class. That sits on the V5C, not on the MOT record, so confirm it before relying on it.';
    return res;
  }

  var threshold, label, plain;
  if(bike){
    threshold = Date.UTC(2007, 6, 1); label = 'Euro 3';
    plain = 'London asks motorcycles and mopeds for Euro 3, which in general means first registered from July 2007.';
  } else if(fuel.indexOf('DIESEL') > -1 || fuel.indexOf('HEAVY OIL') > -1){
    threshold = Date.UTC(2015, 8, 1); label = 'Euro 6';
    plain = 'Diesel cars need to meet Euro 6, which generally means first registered from 1 September 2015. Diesel vans are usually September 2016.';
  } else {
    threshold = Date.UTC(2006, 0, 1); label = 'Euro 4';
    plain = 'Petrol cars need to meet Euro 4, which generally means first registered from January 2006.';
  }
  res.standard = label;
  res.note = plain;
  res.compliant = d.getTime() >= threshold;
  return res;
}

function ulezHtml(v, a){
  var u = ulezCheck(v, a.bike);
  if(!u.known){
    return '<h3>ULEZ and Clean Air Zone</h3><p class="meta">There is no first registration date on the DVSA record for this vehicle, so we cannot estimate its emissions zone status.</p>';
  }
  var ok = u.compliant;
  var cls = ok ? 'ok' : 'bad';
  var word = u.exempt ? 'Exempt' : (ok ? 'Likely compliant' : 'Likely NOT compliant');
  var h = '<h3>ULEZ and Clean Air Zone estimate</h3>';
  h += '<div class="flag"><span class="dot ' + (ok ? 'd-green' : 'd-red') + '"></span><div>'
     + '<strong style="font-size:19px" class="v ' + cls + '">' + word + '</strong>'
     + '<p class="meta">' + esc(u.note) + '</p>'
     + '<p class="meta">This vehicle was first used ' + fmt(u.date) + ' and is recorded as ' + esc(String(v.fuelType || 'unknown fuel').toLowerCase()) + '.</p>'
     + '</div></div>';

  var z = FACTS.zones;
  if(a.bike){
    var pay = z.bikes.filter(function(x){ return x.pays && !u.exempt && (x.id !== 'london' || !ok); });
    if(pay.length){
      h += '<p class="meta">If that is right, this is where the bike pays.</p><table><thead><tr><th>Zone</th><th>Charge for this bike</th></tr></thead><tbody>'
        + pay.map(function(x){ return '<tr><td><strong>' + esc(x.zone) + '</strong></td><td><strong>' + esc(x.charge) + '</strong>. ' + esc(x.hours) + '</td></tr>'; }).join('') + '</tbody></table>';
    }
    if(!u.exempt) h += '<p class="meta">' + (ok ? 'It would not pay the London charge. ' : '') + 'The clean air zones in Birmingham, Bristol, Bath, Bradford, Sheffield, Tyneside and Portsmouth do not charge motorcycles, and the Scottish low emission zones do not apply to them. <a href="/ulez#motorcycles">Every zone, with its official page</a>.</p>';
    if(u.historic) h += '<p class="meta">Oxford has its own zone with its own list of discounts, so check there first if you ride an old bike in. <a href="/ulez#motorcycles">Every zone, with its official page</a>.</p>';
  } else if(!ok){
    h += '<p class="meta">If that is right, here is what a car pays in each zone.</p><table><thead><tr><th>Zone</th><th>Charge for a car below the standard</th></tr></thead><tbody>'
      + z.cars.map(function(x){ return '<tr><td><strong>' + esc(x.zone) + '</strong></td><td>' + esc(x.charge) + '</td></tr>'; }).join('') + '</tbody></table>';
    h += '<p class="meta"><strong>Driving into London five days a week at &pound;12.50 a day is about &pound;3,000 a year.</strong> That is worth knowing before you buy.</p>';
  } else if(!u.exempt){
    h += '<p class="meta">On this estimate it would not pay the London, Birmingham or Bristol charge, and the Scottish low emission zones would let it in. Oxford&rsquo;s zone charges every car that is not zero emission.</p>';
  }

  h += '<p class="meta" style="border-top:1px solid var(--line);padding-top:10px;margin-top:12px">'
     + '<strong>This is an estimate, not the official answer.</strong> We work it out from the fuel type and first registration date in the DVSA record, because the actual Euro standard is not published in that dataset. '
     + 'Registration date is a good guide, but the real standard varies by make, model and engine, and some vehicles met the standard early. '
     + 'Before you rely on it, check the free official checker at '
     + '<a href="' + esc(z.tfl) + '" rel="noopener" target="_blank">TfL</a>, which reads the actual vehicle record.</p>';
  return h;
}

function flagsOf(a, v){
  var f = [];
  if(a.back.length){
    f.push({c:'red', t:'Recorded mileage goes backwards',
      d:'On ' + fmt(a.back[0].b.date) + ' the reading was ' + cm(a.back[0].b.m) + ' miles, lower than ' + cm(a.back[0].a.m) + ' recorded on ' + fmt(a.back[0].a.date) + '. That can be a clerical error, a replaced instrument cluster, or a clocked vehicle. Ask the seller for the explanation in writing.'});
  } else if(a.pts.length >= 2){
    f.push({c:'green', t:'Mileage reads consistently forward',
      d:'Every recorded reading is equal to or higher than the one before it across ' + a.pts.length + ' tests.'});
  }
  if(a.usual){
    var q = a.usual, over = a.latest > q.hi, under = a.latest < q.lo;
    f.push({c: over||under ? 'amber' : 'green', t:cm(a.latest) + ' miles at ' + q.age + ' years old',
      d:'In the 2025 MOT tests of motorcycles ' + q.label + ' at that age, half had under about ' + cm(q.mid) + ' miles and three quarters had under about ' + cm(q.hi) + '. '
        + (over ? 'This one has more than most, so ask about chain, sprockets, head bearings and valve checks.'
        : (under ? 'This one has fewer than most. A bike that stands can need tyres, brake fluid, seals and a battery, so check their age.'
        : 'This one is in the usual range.')) + (a.apm != null ? ' Between its first and last recorded reading it covered about ' + cm(a.apm) + ' miles a year.' : '')});
  } else if(a.apm != null && a.bike){
    f.push({c:'green', t:'About ' + cm(a.apm) + ' miles a year', d:'Worked out from the first and last mileage reading on the record.'});
  } else if(a.apm != null){
    var pc = Math.round(a.apm/FACTS.carMiles*100);
    f.push({c:(pc > 150 || pc < 45) ? 'amber' : 'green', t:'About ' + cm(a.apm) + ' miles a year',
      d:'The average car in England covers about ' + cm(FACTS.carMiles) + ' miles a year (National Travel Survey, 2025). '
        + (pc>150 ? 'High mileage is not automatically bad, but expect more wear on the clutch, suspension and bushes.'
        : (pc<45 ? 'Very low mileage can mean short cold journeys, which are hard on the exhaust, brakes and battery.'
        : 'This one is in the usual range for a car.'))});
  }
  if(a.firsts){
    var u = usualFails(v, a), share = Math.round(a.firstFails/a.firsts*1000)/10;
    f.push({c: share <= u.rate ? 'green' : 'amber', t:'Failed ' + a.firstFails + ' of ' + a.firsts + ' first attempts, ' + share + '%',
      d:'Across Great Britain about ' + u.rate + '% of first attempts fail for ' + u.who + '. ' + (share <= u.rate ? 'This ' + a.noun + ' is at or below that.' : 'This ' + a.noun + ' is above that, so keep some money back for repairs at test time.')});
  }
  if(a.dang > 0){
    f.push({c:'red', t:a.dang + ' dangerous defect' + (a.dang>1?'s':'') + ' recorded',
      d:'A dangerous defect means the vehicle should not have been driven until it was repaired. Ask what was done and whether there is a receipt.'});
  }
  if(a.themes.length){
    var s = a.themes.slice(0,3).map(function(x){ return x.k + ' (' + x.n + ')'; }).join(', ');
    f.push({c:'amber', t:'Recurring theme: ' + s,
      d:'The same area has come up repeatedly across tests. That is usually either an unfixed underlying fault or an owner who only repairs at MOT time.'});
  }
  if(a.gaps.length){
    f.push({c:'amber', t:'Gap of ' + a.gaps[0].days + ' days between tests',
      d:'Between ' + fmt(a.gaps[0].from) + ' and ' + fmt(a.gaps[0].to) + ' there is no MOT record. The vehicle may have been off the road, declared SORN, or driven untested.'});
  }
  if(v.hasOutstandingRecall === 'Yes'){
    f.push({c:'red', t:'Outstanding safety recall',
      d:'DVSA records an unresolved manufacturer recall. A franchised dealer will fix this free of charge, however old the vehicle is. If you are buying, ask the seller to have it done first.'});
  } else if(v.hasOutstandingRecall === 'No'){
    f.push({c:'green', t:'No outstanding recall recorded',
      d:'DVSA holds no outstanding manufacturer recall against this registration. Not every manufacturer supplies recall data yet, so treat this as a good sign rather than a guarantee.'});
  }
  return f;
}

/* ---------- stat tiles ---------- */
/* ---------- buyer score: our arithmetic on the same DVSA data, not a DVSA rating ---------- */
function scoreOf(v, a){
  if(!a || !a.total) return null;
  var score = 100;
  if(a.back.length) score -= 40;
  var bigGaps = 0;
  a.gaps.forEach(function(g){ if(g.days > 548) bigGaps++; });
  if(bigGaps) score -= Math.min(20, bigGaps * 10);
  if((a.total - a.passed) / a.total > 0.5) score -= 15;
  if(a.dang) score -= Math.min(20, a.dang * 10);
  var counts = {};
  a.tests.forEach(function(t){ (t.defects||[]).forEach(function(x){
    if(String(x.type||'').toUpperCase().indexOf('ADVISORY') === -1) return;
    var k = String(x.text||'').toLowerCase().replace(/[^a-z ]/g,'').split(' ').slice(0,4).join(' ');
    if(k) counts[k] = (counts[k]||0) + 1;
  }); });
  var rep = 0; for(var k2 in counts){ if(counts[k2] >= 3) rep++; }
  if(rep) score -= 10;
  var first = dt(v.firstUsedDate) || (a.tests[0] ? dt(a.tests[0].completedDate) : null);
  var age = first ? (new Date() - first) / 31557600000 : 0;
  if(a.apm != null && a.apm > 0 && a.apm < 2000 && age >= 3) score -= 5;
  score = Math.max(0, Math.min(100, score));
  var grade = score >= 85 ? 'Looks clean' : score >= 65 ? 'Worth a closer look' : score >= 40 ? 'Ask questions first' : 'Walk carefully';
  return { score: score, grade: grade };
}

function stats(a, sc){
  var h = '<div class="stats">';
  if(sc && sc.score != null){
    var scls = sc.score >= 85 ? 'ok' : sc.score >= 40 ? 'warn' : 'bad';
    h += '<div class="stat"><div class="k">Buyer score</div><div class="v ' + scls + '">' + sc.score + '</div><div class="n">out of 100 &middot; ' + sc.grade + '</div></div>';
  }
  if(a.latest != null) h += '<div class="stat"><div class="k">Latest mileage</div><div class="v">' + cm(a.latest) + '</div><div class="n">' + (a.usual ? 'half of bikes this age: under ' + cm(a.usual.mid) : 'miles at last test') + '</div></div>';
  if(a.apm != null){
    var pc = Math.round(a.apm/FACTS.carMiles*100);
    var cls = !a.bike && (pc>150||pc<45) ? 'warn' : 'ok';
    h += '<div class="stat"><div class="k">Per year</div><div class="v ' + cls + '">' + cm(a.apm) + '</div><div class="n">' + (a.bike ? 'miles, first to last reading' : 'average car in England ' + cm(FACTS.carMiles)) + '</div></div>';
  }
  if(a.passRate != null){
    h += '<div class="stat"><div class="k">Pass rate</div><div class="v ' + (a.passRate >= 75 ? 'ok' : 'warn') + '">' + a.passRate + '%</div><div class="n">' + a.passed + ' of ' + a.total + ' tests</div></div>';
  }
  var dcls = a.dang > 0 ? 'bad' : 'ok';
  h += '<div class="stat"><div class="k">Dangerous</div><div class="v ' + dcls + '">' + a.dang + '</div><div class="n">defects recorded</div></div>';
  return h + '</div>';
}

/* ---------- full report ---------- */
var SPLIT = !!document.querySelector('main[data-split]');
var GRP = [['DANGEROUS','Dangerous'],['MAJOR','Major and fail items'],['FAIL','Major and fail items'],['MINOR','Minor'],['ADVISORY','Advisories']];
function defectsGrouped(defects){
  var order = [], map = {};
  defects.forEach(function(x){
    var t = x.dangerous ? 'Dangerous' : 'Advisories';
    var ty = String(x.type||'').toUpperCase();
    if(!x.dangerous){ GRP.forEach(function(g){ if(g[0] === ty) t = g[1]; }); }
    if(!map[t]){ map[t] = []; order.push(t); }
    map[t].push(x);
  });
  var rank = { 'Dangerous':0, 'Major and fail items':1, 'Minor':2, 'Advisories':3 };
  order.sort(function(a,b){ return rank[a] - rank[b]; });
  return order.map(function(t){
    return '<p class="dgrp' + (rank[t] < 2 ? ' dg' : '') + '">' + esc(t) + ' (' + map[t].length + ')</p><ul class="defects">' + map[t].map(function(x){ return '<li>' + esc(x.text||'') + '</li>'; }).join('') + '</ul>';
  }).join('');
}
function reportHtml(v, a){
  var reg = String(v.registration||'').toUpperCase();
  var name = String(v.make||'') + ' ' + String(v.model||'');
  var h = SPLIT ? '<div class="sp-a">' : '';
  h += '<section class="card">';
  h += '<div class="vhead"><div><h2>' + esc(name.trim()) + '</h2>'
     + '<p class="meta" style="margin:6px 0 0">' + plate(reg)
     + (v.primaryColour ? ' &nbsp;' + esc(v.primaryColour) : '')
     + (v.fuelType ? ' &middot; ' + esc(v.fuelType) : '')
     + (v.engineSize ? ' &middot; ' + esc(v.engineSize) + 'cc' : '')
     + (v.firstUsedDate ? ' &middot; first used ' + fmt(v.firstUsedDate) : '') + '</p></div>';
  if(a.daysLeft != null){
    h += '<div class="cd">' + ring(a.daysLeft) + '<div><div class="k meta" style="font-weight:700;text-transform:uppercase;font-size:12px">MOT expires</div>'
       + '<div style="font-size:19px;font-weight:800;letter-spacing:-.02em">' + fmt(a.expiry) + '</div>'
       + '<a class="btn ghost" style="display:inline-block;margin-top:8px;text-decoration:none" href="/calendar/' + encodeURIComponent(reg) + '.ics?d=' + encodeURIComponent(a.expiry) + '&v=' + encodeURIComponent(name.trim()) + '">Add reminder to calendar</a></div></div>';
  }
  h += '</div>';
  var sc = null; try{ sc = scoreOf(v, a); }catch(e){}
  h += stats(a, sc);
  /* The free answer ends here. loadLocked puts the hook stack and the pay box straight under this card,
     so on a 375 phone the pay button is about two screens down, not eight (17 Dec 2026). */
  h += '</section><section class="card">';
  h += '<h3 style="margin-top:0">Buyer report</h3>';
  flagsOf(a, v).forEach(function(f){
    h += '<div class="flag"><span class="dot d-' + f.c + '"></span><div><strong>' + esc(f.t) + '</strong><p class="meta">' + esc(f.d) + '</p></div></div>';
  });
  h += chart(a.pts);
  h += ulezHtml(v, a);
  h += '<div class="actions noprint">'
     + '<button type="button" class="btn ghost js-share" data-reg="' + esc(reg) + '">Share this check</button>'
     + '<button type="button" class="btn ghost js-print">Print or save as PDF</button>'
     + '<a class="btn ghost" style="text-decoration:none" href="/compare?a=' + encodeURIComponent(reg) + '">Compare with another vehicle</a>'
     + '<a class="btn ghost" style="text-decoration:none" href="#unlock">Finance &amp; write-off</a>'
     + '</div>';
  h += '</section>';
  if(SPLIT) h += '</div><aside class="sp-r" id="sp-r"></aside><div class="sp-h">';
  h += '<section class="card" id="mot-history"><h3 style="margin-top:0">' + (SPLIT ? '<button type="button" class="sp-expand js-expand">Expand</button>' : '') + 'Full MOT history, ' + a.total + ' tests</h3>';
  a.tests.slice().reverse().forEach(function(t){
    var p = String(t.testResult||'').toUpperCase().indexOf('PASS') === 0;
    var m = mi(t);
    h += '<div class="test"><div class="top"><span class="pill ' + (p?'p-pass':'p-fail') + '">' + (p?'PASS':'FAIL') + '</span>'
       + '<strong>' + fmt(t.completedDate) + '</strong>'
       + '<span class="meta" style="margin-left:auto">' + (m!=null ? cm(m)+' miles' : 'no odometer reading') + '</span></div>';
    if(t.expiryDate) h += '<p class="meta" style="margin:5px 0 0">Valid to ' + fmt(t.expiryDate) + '</p>';
    if(SPLIT && t.defects && t.defects.length){
      h += defectsGrouped(t.defects);
    } else if(t.defects && t.defects.length){
      h += '<ul class="defects">';
      t.defects.forEach(function(x){
        h += '<li><span class="tag' + (x.dangerous?' dang':'') + '">' + esc(String(x.type||'').replace(/_/g,' ')) + (x.dangerous?' DANGEROUS':'') + '</span>' + esc(x.text||'') + '</li>';
      });
      h += '</ul>';
    }
    h += '</div>';
  });
  h += '</section>';
  if(SPLIT) h += '</div>';
  /* R, 18 Dec 2026: the pay block goes under the whole report; the small grey disclaimer ends the result. */
  h += '<p class="disc" id="disc">This report is generated by AI from official and licensed sources for your personal information only. It is not an official document. Please check each finding with the original source before you rely on it. Any official use is at your own risk.</p>';
  return h;
}

function notFound(v, reg){
  return '<section class="card"><h2 style="margin-top:0">' + esc((v && v.error) ? v.error : ('No record found for ' + reg)) + '</h2>'
       + '<p class="meta">Check the registration and try again. DVSA holds records for England, Scotland and Wales only. Northern Ireland MOTs are run by the DVA and are not included. Vehicles under three years old have not had a first MOT yet.</p></section>';
}

function skeleton(reg){
  return '<section class="card"><p class="meta">Checking ' + esc(reg) + ' with DVSA</p>'
       + '<div class="sk" style="width:52%;height:26px"></div><div class="sk" style="width:32%"></div>'
       + '<div class="stats"><div class="stat"><div class="sk" style="width:60%"></div><div class="sk" style="height:26px"></div></div>'
       + '<div class="stat"><div class="sk" style="width:60%"></div><div class="sk" style="height:26px"></div></div>'
       + '<div class="stat"><div class="sk" style="width:60%"></div><div class="sk" style="height:26px"></div></div>'
       + '<div class="stat"><div class="sk" style="width:60%"></div><div class="sk" style="height:26px"></div></div></div>'
       + '<div class="sk" style="width:88%"></div><div class="sk" style="width:76%"></div><div class="sk" style="width:81%"></div></section>';
}

function fetchReg(reg){
  return fetch('/api/mot?reg=' + encodeURIComponent(reg)).then(function(r){ return r.json(); });
}

/* ---------- single vehicle flow ---------- */
function render(v, reg){
  var out = $('#out'); if(!out) return;
  if(!v || v.error || !v.registration){ out.innerHTML = notFound(v, reg); return; }
  var a = analyse(v);
  var r = String(v.registration||reg||'').toUpperCase();
  var name = (String(v.make||'') + ' ' + String(v.model||'')).trim();
  document.title = r + ' MOT history, mileage and failures | Bike MOT Check UK';
  out.className = SPLIT ? 'sp-on' : '';
  out.innerHTML = reportHtml(v, a);
  if(SPLIT) loadSplit(r, a.bike); else loadLocked(out, r, a.bike);
  pushRecent(r, name);
  if(!SPLIT){ try{ history.replaceState({}, '', '/check/' + encodeURIComponent(r)); }catch(e){} }
  try{ gaPage(); }catch(e){}
  var y = out.getBoundingClientRect().top + window.scrollY - (document.querySelector('header.site').offsetHeight + 12);
  if(window.scrollY < y - 40) window.scrollTo({ top:y, behavior:'smooth' });
}

/* FREE-RESULT-LOCKED-PDF: straight under the free result, the buyer's own report, blurred on the
   server, with the hook stack and the pay box. While nothing is on sale the server sends a short note instead. */
function loadLocked(out, reg, bike){
  fetch('/api/locked/' + encodeURIComponent(reg) + '?kind=' + (bike ? 'bike' : 'vehicle')).then(function(r){ return r.status === 200 ? r.text() : ''; }).then(function(html){
    /* While nothing is on sale, home and /history-check carry the note themselves: never say it twice. */
    var own = document.getElementById('unlock');
    if(!html || (own && !out.contains(own))) return;
    var box = document.createElement('div');
    box.innerHTML = html;
    /* R, 18 Dec 2026: pay block UNDER the report (free result, MOT history), never above it. */
    var disc = document.getElementById('disc');
    if(disc && disc.parentNode === out) out.insertBefore(box, disc); else out.appendChild(box);
    /* SALES-HOOKS place 2: the locked block itself now sits straight under the free answer card. */
    if(location.hash === '#unlock'){ var u = document.getElementById('unlock'); if(u) u.scrollIntoView({ behavior:'smooth' }); }
  }).catch(function(){});
}

/* Split view (R, 18 Dec 2026): the paid report in plain view beside the MOT result, never blurred. */
function loadSplit(reg, bike){
  fetch('/api/locked/' + encodeURIComponent(reg) + '?split=1&kind=' + (bike ? 'bike' : 'vehicle')).then(function(r){ return r.status === 200 ? r.text() : ''; }).then(function(html){
    var box = document.getElementById('sp-r'); if(box) box.innerHTML = html;
    if(location.hash === '#unlock'){ var u = document.getElementById('unlock'); if(u) u.scrollIntoView({ behavior:'smooth' }); }
  }).catch(function(){});
}
function expandHistory(){
  var src = document.getElementById('mot-history'); if(!src) return;
  var d = document.createElement('dialog'); d.className = 'sp-dialog';
  d.innerHTML = '<div class="sp-dh"><strong>Full MOT history</strong><button type="button" class="btn ghost js-close-dlg">Close</button></div><div class="sp-db"></div>';
  var body = d.querySelector('.sp-db');
  src.querySelectorAll('.test').forEach(function(n){ body.appendChild(n.cloneNode(true)); });
  d.addEventListener('click', function(e){ if(e.target === d || (e.target.closest && e.target.closest('.js-close-dlg'))){ d.close(); } });
  d.addEventListener('close', function(){ d.remove(); });
  document.body.appendChild(d); d.showModal();
}

function run(reg){
  var el = $('#reg');
  reg = cleanReg(reg != null ? reg : (el ? el.value : ''));
  if(reg.length < 2){ toast('Enter a registration'); return; }
  if(el) el.value = reg;
  var out = $('#out'); if(out) out.innerHTML = skeleton(reg);
  var btn = $('#go'); if(btn){ btn.disabled = true; btn.textContent = 'Checking'; }
  fetchReg(reg).then(function(v){ render(v, reg); }).catch(function(){
    if(out) out.innerHTML = '<section class="card"><h2 style="margin-top:0">Could not reach the DVSA service</h2><p class="meta">This is usually temporary. Please try again in a moment.</p></section>';
  }).then(function(){
    if(btn){ btn.disabled = false; btn.textContent = 'Check MOT history'; }
  });
}

/* ---------- compare flow ---------- */
function cmpCol(v, reg){
  if(!v || v.error || !v.registration){
    return '<div class="col card"><h3 style="margin-top:0">' + esc(reg) + '</h3><p class="meta">' + esc((v&&v.error)?v.error:'No record found.') + '</p></div>';
  }
  var a = analyse(v);
  var r = String(v.registration).toUpperCase();
  var name = (String(v.make||'') + ' ' + String(v.model||'')).trim();
  var h = '<div class="col card"><h3 style="margin-top:0">' + esc(name) + '</h3>';
  h += '<p class="meta">' + plate(r) + (v.firstUsedDate ? ' &nbsp;first used ' + fmt(v.firstUsedDate) : '') + '</p>';
  h += '<table>';
  h += '<tr><th>Latest mileage</th><td>' + (a.latest!=null ? cm(a.latest) + ' mi' : 'not recorded') + '</td></tr>';
  h += '<tr><th>Miles per year</th><td>' + (a.apm!=null ? cm(a.apm) : 'not enough data') + '</td></tr>';
  h += '<tr><th>Pass rate</th><td>' + (a.passRate!=null ? a.passRate + '% of ' + a.total + ' tests' : 'no tests') + '</td></tr>';
  h += '<tr><th>Dangerous defects</th><td>' + a.dang + '</td></tr>';
  h += '<tr><th>Mileage rollback</th><td>' + (a.back.length ? 'Yes, ' + a.back.length : 'None found') + '</td></tr>';
  h += '<tr><th>Recurring faults</th><td>' + (a.themes.length ? esc(a.themes.slice(0,3).map(function(x){return x.k;}).join(', ')) : 'None') + '</td></tr>';
  h += '<tr><th>MOT expires</th><td>' + (a.expiry ? fmt(a.expiry) + (a.daysLeft!=null ? ' (' + (a.daysLeft<0 ? Math.abs(a.daysLeft) + ' days over' : a.daysLeft + ' days left') + ')' : '') : 'unknown') + '</td></tr>';
  h += '</table>';
  h += chart(a.pts);
  h += '<p><a href="/check/' + encodeURIComponent(r) + '">Full report for ' + esc(r) + '</a></p>';
  return h + '</div>';
}

function verdict(va, vb, ra, rb){
  if(!va || va.error || !vb || vb.error) return '';
  var a = analyse(va), b = analyse(vb);
  var pa = 0, pb = 0, notes = [];
  if(a.dang !== b.dang){ if(a.dang < b.dang){ pa++; notes.push(ra + ' has fewer dangerous defects'); } else { pb++; notes.push(rb + ' has fewer dangerous defects'); } }
  if(a.passRate != null && b.passRate != null && a.passRate !== b.passRate){
    if(a.passRate > b.passRate){ pa++; notes.push(ra + ' has the better pass rate'); } else { pb++; notes.push(rb + ' has the better pass rate'); } }
  if(a.back.length !== b.back.length){ if(a.back.length < b.back.length){ pa++; notes.push(ra + ' has a cleaner mileage trail'); } else { pb++; notes.push(rb + ' has a cleaner mileage trail'); } }
  if(a.themes.length !== b.themes.length){ if(a.themes.length < b.themes.length){ pa++; notes.push(ra + ' has fewer recurring faults'); } else { pb++; notes.push(rb + ' has fewer recurring faults'); } }
  var lead = pa === pb ? 'These two look closely matched on the MOT record.' : ('On the MOT record alone, ' + (pa>pb?ra:rb) + ' looks like the stronger history.');
  return '<section class="card glass"><h3 style="margin-top:0">What the records say</h3><p><strong>' + esc(lead) + '</strong></p>'
       + (notes.length ? '<ul><li>' + notes.map(esc).join('</li><li>') + '</li></ul>' : '')
       + '<p class="meta">This only compares MOT history. It says nothing about price, condition, service history or outstanding finance, and a better MOT record does not make a vehicle the better buy on its own.</p></section>';
}

function runCompare(ra, rb){
  ra = cleanReg(ra); rb = cleanReg(rb);
  var out = $('#cout'); if(!out) return;
  if(ra.length < 2 || rb.length < 2){ toast('Enter both registrations'); return; }
  out.innerHTML = '<div class="cmp">' + skeleton(ra) + skeleton(rb) + '</div>';
  var btn = $('#cgo'); if(btn){ btn.disabled = true; btn.textContent = 'Comparing'; }
  Promise.all([fetchReg(ra), fetchReg(rb)]).then(function(res){
    out.innerHTML = verdict(res[0], res[1], ra, rb) + '<div class="cmp">' + cmpCol(res[0], ra) + cmpCol(res[1], rb) + '</div>'
      + '<div class="actions noprint"><button type="button" class="btn ghost js-print">Print or save as PDF</button></div>';
    try{ history.replaceState({}, '', '/compare?a=' + encodeURIComponent(ra) + '&b=' + encodeURIComponent(rb)); }catch(e){}
    try{ gaPage(); }catch(e){}
    if(res[0] && res[0].registration) pushRecent(ra, (String(res[0].make||'') + ' ' + String(res[0].model||'')).trim());
    if(res[1] && res[1].registration) pushRecent(rb, (String(res[1].make||'') + ' ' + String(res[1].model||'')).trim());
  }).catch(function(){
    out.innerHTML = '<section class="card"><p>Could not reach the DVSA service. Please try again in a moment.</p></section>';
  }).then(function(){ if(btn){ btn.disabled = false; btn.textContent = 'Compare both'; } });
}

/* ---------- share ---------- */
function shareIt(reg){
  var url = location.origin + '/check/' + encodeURIComponent(reg);
  if(navigator.share){ navigator.share({ title:'MOT history for ' + reg, url:url }).catch(function(){}); return; }
  if(navigator.clipboard){ navigator.clipboard.writeText(url).then(function(){ toast('Link copied'); }).catch(function(){ prompt('Copy this link', url); }); return; }
  prompt('Copy this link', url);
}

/* ---------- wiring ---------- */
document.addEventListener('click', function(e){
  var t = e.target;
  if(!t || !t.closest) return;
  var s = t.closest('.js-share'); if(s){ shareIt(s.getAttribute('data-reg')); return; }
  if(t.closest('.js-print')){ window.print(); return; }
  var rc = t.closest('.js-recent');
  if(rc){
    var reg = rc.getAttribute('data-reg');
    if($('#ra')){ if(!$('#ra').value) $('#ra').value = reg; else $('#rb').value = reg; return; }
    if($('#reg')){ $('#reg').value = reg; run(reg); }
    return;
  }
  if(t.closest('.js-expand')){ expandHistory(); return; }
  if(t.closest('.js-locked')){
    var buy = document.querySelector('#paybox .buy'), note = document.getElementById('lk-note');
    if(buy){ buy.classList.remove('shake'); void buy.offsetWidth; buy.classList.add('shake'); buy.scrollIntoView({ behavior:'smooth', block:'center' }); }
    if(note) note.classList.add('on');
    return;
  }
  if(t.closest('.js-paid-intent')){
    var pn = $('#paid-note'); if(pn) pn.style.display = 'block';
    try{ if(window.__gaOn && window.gtag) window.gtag('event', 'paid_check_intent', {}); }catch(err){}
    toast('Counted, thank you');
    return;
  }
  if(t.closest('.js-consent-yes')){ setConsent('yes'); return; }
  if(t.closest('.js-consent-no')){ setConsent('no'); return; }
  if(t.closest('.js-clear')){ try{ localStorage.removeItem(RKEY); }catch(err){} paintRecent(); toast('Recent checks cleared'); return; }
});

['#reg','#ra','#rb'].forEach(function(sel){
  var el = $(sel); if(!el) return;
  el.addEventListener('input', function(){
    var p = this.selectionStart, before = this.value;
    this.value = this.value.toUpperCase();
    if(before !== this.value){ try{ this.setSelectionRange(p,p); }catch(e){} }
  });
});

var f = $('#f');
if(f) f.addEventListener('submit', function(e){ e.preventDefault(); run(); });
var cf = $('#cf');
if(cf) cf.addEventListener('submit', function(e){ e.preventDefault(); runCompare($('#ra').value, $('#rb').value); });

paintRecent();

/* ---------- analytics, loaded ONLY after the visitor agrees ----------
   UK PECR requires opt in for non essential cookies, so nothing loads until
   Allow is clicked. Declining is remembered too, so we stop asking. */
var GA_ID = 'G-VX0H5Z7VVV';
var CKEY = 'bmc_consent_v1';
/* The consent copy promises that looked-up registrations never reach Google Analytics.
   The URL becomes /check/<REG> after a lookup, so automatic page_views would break that
   promise. Page views are therefore sent manually with the registration stripped. */
function gaPath(){
  var p = location.pathname;
  return p.indexOf('/check/') === 0 ? '/check' : p;
}
function gaPage(){
  if(!window.__gaOn || !window.gtag) return;
  var p = gaPath();
  window.gtag('event', 'page_view', {
    page_location: location.origin + p,
    page_path: p,
    page_title: p === '/check' ? 'Vehicle check | Bike MOT Check UK' : document.title
  });
}
function loadGA(){
  if(window.__gaOn) return;
  window.__gaOn = true;
  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
  document.head.appendChild(s);
  window.dataLayer = window.dataLayer || [];
  window.gtag = function(){ window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', GA_ID, { anonymize_ip: true, send_page_view: false });
  gaPage();
}
function setConsent(v){
  try{ localStorage.setItem(CKEY, v); }catch(e){}
  var bar = document.querySelector('.consent');
  if(bar && bar.parentNode) bar.parentNode.removeChild(bar);
  if(v === 'yes') loadGA();
  toast(v === 'yes' ? 'Thanks, analytics on' : 'No analytics, noted');
}
function consentInit(){
  var c = null;
  try{ c = localStorage.getItem(CKEY); }catch(e){}
  if(c === 'yes'){ loadGA(); return; }
  if(c === 'no') return;
  var bar = document.createElement('div');
  bar.className = 'consent';
  bar.innerHTML = '<p>We use Google Analytics to see which pages people actually find useful. '
    + 'The registrations you look up are never sent to it, and there are no advertising cookies here.</p>'
    + '<div><button type="button" class="btn ghost js-consent-no">No thanks</button>'
    + '<button type="button" class="btn js-consent-yes">Allow</button></div>';
  document.body.appendChild(bar);
}
consentInit();

(function boot(){
  var q = new URLSearchParams(location.search);
  if($('#ra')){
    var qa = q.get('a'), qb = q.get('b');
    if(qa) $('#ra').value = cleanReg(qa);
    if(qb) $('#rb').value = cleanReg(qb);
    if(qa && qb) runCompare(qa, qb);
    return;
  }
  var el = $('#reg'); if(!el) return;
  if(!el.value && location.pathname.indexOf('/check/') === 0){
    var typed = ''; try{ typed = decodeURIComponent(location.pathname.slice(7)); }catch(e){}
    el.value = cleanReg(typed);
  }
  if(!el.value && q.get('reg')) el.value = cleanReg(q.get('reg'));
  /* The home page only fills the box from ?reg= (a link from another site): the visitor presses the button. */
  if(location.pathname === '/') return;
  if(el.value.length > 1) run(el.value);
})();
})();
