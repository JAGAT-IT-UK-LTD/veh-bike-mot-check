/* The standard email footer: present once on text and HTML, never doubled.   node test/footer.test.js */
'use strict';
var F = require('../lib/emailFooter');
var failed = 0;
function ok(name, cond){ console.log((cond ? '  ok   ' : '  FAIL ') + name); if (!cond) failed++; }
var o = { brand: 'Bike MOT Check UK', siteUrl: 'https://bikemotcheckuk.cloud', supportEmail: 'support@jagatitlimited.com' };
var m = F.withFooter({ text: 'Hello', html: '<html><body><p>Hi</p></body></html>' }, o);
ok('text carries company number and ICO', /company number 17474995/.test(m.text) && /ICO registration ZC257468/.test(m.text));
ok('text has the signature separator', /\n-- \n/.test(m.text));
ok('html carries the footer inside the body', /ICO registration ZC257468.*<\/body>/.test(m.html));
ok('no phone number', !/\+?\d[\d ]{9,}/.test(m.text.replace(/17474995/, '')));
var twice = F.withFooter(m, o);
ok('a second pass adds nothing', twice.text === m.text && twice.html === m.html);
ok('no STOP line on transactional mail', !/STOP/.test(m.text));
ok('STOP line on marketing mail', /Reply STOP/.test(F.withFooter({ text: 'x' }, Object.assign({ marketing: true }, o)).text));
console.log(failed ? 'footer.test  ' + failed + ' failed.' : 'footer.test  all passed.');
process.exit(failed ? 1 : 0);
