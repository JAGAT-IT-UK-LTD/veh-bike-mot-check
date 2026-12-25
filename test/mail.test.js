/*
 * A mail really leaves lib/paid.js: a tiny mail server in this process takes it over 127.0.0.1 and the letter it receives
 * is read back. Run after every nodemailer update.
 *
 *   node test/mail.test.js
 */
'use strict';
var net = require('net');
var got = { from: '', to: [], data: '', auth: '' };
var smtp = net.createServer(function(c){
  var inData = false, buf = '';
  c.write('220 catcher ESMTP\r\n');
  c.on('data', function(d){
    buf += d.toString('latin1');
    for (;;) {
      if (inData) {
        var end = buf.indexOf('\r\n.\r\n');
        if (end < 0) return;
        got.data = buf.slice(0, end); buf = buf.slice(end + 5); inData = false; c.write('250 kept\r\n'); continue;
      }
      var nl = buf.indexOf('\r\n');
      if (nl < 0) return;
      var line = buf.slice(0, nl); buf = buf.slice(nl + 2);
      if (/^EHLO/i.test(line)) c.write('250-catcher\r\n250 AUTH PLAIN\r\n');
      else if (/^AUTH/i.test(line)) { got.auth = line.split(' ')[1]; c.write('235 ok\r\n'); }
      else if (/^MAIL FROM/i.test(line)) { got.from = line; c.write('250 ok\r\n'); }
      else if (/^RCPT TO/i.test(line)) { got.to.push(line); c.write('250 ok\r\n'); }
      else if (/^DATA/i.test(line)) { inData = true; c.write('354 go\r\n'); }
      else if (/^QUIT/i.test(line)) { c.end('221 bye\r\n'); }
      else c.write('250 ok\r\n');
    }
  });
  c.on('error', function(){});
});
var failed = 0;
function ok(label, pass, saw){ if (pass) return console.log('  pass  ' + label); failed++; console.log('  FAIL  ' + label + '\n        saw: ' + String(saw).slice(0, 300)); }

smtp.listen(0, '127.0.0.1', async function(){
  Object.assign(process.env, { SMTP_HOST: '127.0.0.1', SMTP_PORT: String(smtp.address().port), SMTP_USER: 'site@example.com', SMTP_PASS: 'x' });
  delete process.env.MAIL_FROM;
  var pdf = Buffer.from('%PDF-1.7 a small stand in');
  var info = await require('../lib/paid').sendMail({ to: 'buyer@example.com', subject: 'Your bike history report: H220COU', text: 'Your report is attached.\n',
    attachments: [{ filename: 'bike-history-report-H220COU.pdf', content: pdf, contentType: 'application/pdf' }] });
  console.log('\nA mail against a local mail server, nodemailer ' + require('nodemailer/package.json').version + '.');
  ok('it signed in and the server accepted the letter', got.auth === 'PLAIN' && /^250/.test(info.response), info.response);
  ok('one sender, one recipient', /<site@example\.com>/.test(got.from) && got.to.length === 1 && /<buyer@example\.com>/.test(got.to[0]), got.from + ' ' + got.to);
  ok('brand as the sender, support as the reply address', /^From: "?Bike MOT Check UK"? <site@example\.com>/m.test(got.data) && /^Reply-To: support@jagatitlimited\.com/m.test(got.data), got.data.slice(0, 300));
  ok('subject, text and footer arrived', /^Subject: Your bike history report: H220COU/m.test(got.data) && /Your report is attached/.test(got.data) && /JAGAT IT UK LTD/.test(got.data.replace(/=\r\n/g, '')));
  ok('the PDF arrived whole', /filename="?bike-history-report-H220COU\.pdf/.test(got.data) && got.data.indexOf(pdf.toString('base64')) !== -1);
  smtp.close();
  console.log('\nmail.test' + (failed ? '  ' + failed + ' failed.' : '  all passed.'));
  process.exit(failed ? 1 : 0);
});
