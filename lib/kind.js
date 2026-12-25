/*
 * Is this record a motorcycle? One rule for the page (server.js puts this file in front of client.js) and for the server
 * (lib/shop.js, report/model.js). The DVSA record gives no vehicle class, so it is worked out from the make, the model and
 * the engine size. When it is not clear the answer is no: a car called "this bike" is worse than a bike called "this vehicle".
 */
(function(out){
'use strict';
/* makes that sell only two wheelers in the UK */
var BIKE_ONLY = ['yamaha','kawasaki','ducati','ktm','triumph','harley-davidson','harley davidson',
  'aprilia','piaggio','vespa','lexmoto','sinnis','royal enfield','moto guzzi','husqvarna','benelli',
  'keeway','zontes','mutt','herald','fantic','sym','kymco','mv agusta','indian','norton','bullit',
  'rieju','beta','gas gas','sherco','lambretta','niu','super soco'];
/* makes that sell cars too: the model has to look like a motorcycle, or the engine is too small for one of their cars */
var BIKE_MAYBE = ['honda','suzuki','bmw','peugeot','kawasaki motors'];
var BIKE_MODEL = {
  honda: /^(CBR?|CBF|CRF|VFR|VTR|VTX|VT|ST|GL|XL|XRV|NT|NC|CMX|X)[ -]?\d|^(GOLD ?WING|AFRICA TWIN|VARADERO|PAN EUROPEAN)/,
  suzuki: /^(GSX|GSF|GSR|GS|DL|SV|VZR?|VL|VS|TL|RF|M)[ -]?R?[ -]?\d|^(HAYABUSA|V-?STROM|BANDIT|INTRUDER)/,
  bmw: /^[RKSF] ?\d{3,4}\b|^M ?1000\b/
};
var CAR_MODEL = {
  suzuki: /^(ALTO|CAPPUCCINO|CARRY|SUPER CARRY|WAGON|SWIFT|CELERIO|IGNIS|SPLASH|SJ|LJ|SC100)/,
  bmw: /^(I3|ISETTA|600|700)/,
  honda: /^(N ?\d|S ?\d|BEAT|Z ?600|ACTY)/,
  piaggio: /^(PORTER|APE)/
};
function isBike(v){
  var m = String(v && v.make || '').toLowerCase().trim();
  var model = String(v && v.model || '').toUpperCase().trim();
  var cc = parseInt(String(v && v.engineSize || '').replace(/[^0-9]/g, ''), 10);
  if (CAR_MODEL[m] && CAR_MODEL[m].test(model)) return false;
  /* Triumph sold cars until 1984; its motorcycles of that time were under 800 cc */
  if (m === 'triumph' && cc > 800 && String(v.firstUsedDate || v.manufactureDate || '9').slice(0, 4) < '1985') return false;
  if (BIKE_ONLY.indexOf(m) > -1) return true;
  if (BIKE_MAYBE.indexOf(m) < 0) return false;
  if (BIKE_MODEL[m] && BIKE_MODEL[m].test(model)) return true;
  return cc < 900 && String(v.fuelType || '').toUpperCase().indexOf('PETROL') > -1;
}
/* the word to print: "this bike" only for a motorcycle */
function noun(v){ return isBike(v) ? 'bike' : 'vehicle'; }
/* engine size group of the counted 2025 tests (lib/facts/bikes-2025.json), '' when the record gives no size */
function sizeGroup(v){
  var cc = parseInt(String(v && v.engineSize || '').replace(/[^0-9]/g, ''), 10);
  return !cc ? '' : cc <= 125 ? 's' : cc <= 600 ? 'm' : 'l';
}
out.isBike = isBike; out.noun = noun; out.sizeGroup = sizeGroup;
})(typeof module === 'object' && module.exports ? module.exports : (window.BMC_KIND = {}));
