/*
 * The figures the pages, the guides and the result share. Each file in lib/facts carries its source and the day it was
 * read; a page takes the number from here, never types it again (test/doors.test.js and test/articles.test.js compare).
 */
'use strict';
var fs = require('fs');
var path = require('path');
var bikes = require('./facts/bikes-2025.json');
var zones = require('./facts/zones.json');
var official = require('./facts/official.json');

function comma(n){ return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
var MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
function day(iso){ var p = iso.split('-'); return Number(p[2]) + ' ' + MONTHS[Number(p[1]) - 1] + ' ' + p[0]; }

/* What the result page needs, put in front of client.js with lib/kind.js. */
function forBrowser(){
  var g = {};
  Object.keys(bikes.groups).forEach(function(k){ var x = bikes.groups[k]; g[k] = { label: x.label, rate: x.rate, miles: x.miles }; });
  return fs.readFileSync(path.join(__dirname, 'kind.js'), 'utf8') +
    'window.BMC_FACTS=' + JSON.stringify({ groups: g, allBikes: official.dvsa.bikes.firstFail, cars: official.dvsa.cars.firstFail, carMiles: official.carMiles.miles, zones: zones }) + ';\n';
}
/* Motorcycles and every zone, the same table on /ulez and in the clean air zone guide. */
function bikeZoneTable(){
  return '<table class="zones"><thead><tr><th>Zone</th><th>Does a motorcycle pay?</th><th>Who and when</th></tr></thead><tbody>' + zones.bikes.map(function(z){
    return '<tr><td><a href="' + z.url + '" rel="noopener" target="_blank">' + z.zone + '</a></td><td><strong>' + (z.pays ? 'Yes, ' + z.charge.replace('£', '&pound;') : z.charge) + '</strong></td><td>' + z.who + (z.hours ? '. ' + z.hours : '') + '.</td></tr>';
  }).join('') + '</tbody></table><p class="src">Read on the official page of each zone on ' + day(zones.read) + '. Zones are set locally and can change, so open the link before a journey that depends on it.</p>';
}
module.exports = { bikes: bikes, zones: zones, official: official, comma: comma, day: day, forBrowser: forBrowser, bikeZoneTable: bikeZoneTable };
