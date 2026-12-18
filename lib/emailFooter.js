/* Standard email footer for every outgoing email (JAGAT IT UK LTD, R, 18 Dec 2026).
   One helper, applied in paid.sendMail (the single send function). Idempotent: a message that already carries the
   standard company line is left alone, so there is never a double footer. */
var MARKER = 'ICO registration ZC257468';
var LEGAL = 'is a trading name of JAGAT IT UK LTD. Registered in England and Wales, company number 17474995. Registered office: 164 High Street, London Colney, St Albans, Hertfordshire, AL2 1QF. ICO registration ZC257468.';

function esc(s){ return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function domainOf(u){ return String(u).replace(/^https?:\/\//, '').replace(/\/.*$/, ''); }

/* o: { brand, siteUrl, supportEmail?, marketing? } */
function footerText(o){
  return ['-- ',
    o.brand + ' \u00b7 ' + o.siteUrl,
    o.brand + ' ' + LEGAL,
    'Questions? Just reply to this email' + (o.supportEmail ? ', or write to ' + o.supportEmail : '') + '.']
    .concat(o.marketing ? ["Reply STOP and we won't email again."] : []).join('\n');
}
function footerHtml(o){
  return '<div style="margin-top:24px;padding-top:12px;border-top:1px solid #e5e7eb;font-size:12px;line-height:1.5;color:#6b7280">' +
    '<strong>' + esc(o.brand) + '</strong> \u00b7 <a href="' + esc(o.siteUrl) + '" style="color:#6b7280">' + esc(domainOf(o.siteUrl)) + '</a><br>' +
    esc(o.brand) + ' ' + LEGAL + '<br>' +
    'Questions? Just reply to this email' + (o.supportEmail ? ', or write to ' + esc(o.supportEmail) : '') + '.' +
    (o.marketing ? "<br>Reply STOP and we won't email again." : '') + '</div>';
}
/* msg: a nodemailer-style message ({ text?, html?, ... }). Returns a copy with the footer added. */
function withFooter(msg, o){
  var out = Object.assign({}, msg);
  if (typeof out.text === 'string' && out.text.indexOf(MARKER) === -1) out.text = out.text.replace(/\s+$/, '') + '\n\n' + footerText(o) + '\n';
  if (typeof out.html === 'string' && out.html.indexOf(MARKER) === -1) {
    var f = footerHtml(o);
    out.html = /<\/body>/i.test(out.html) ? out.html.replace(/<\/body>/i, f + '</body>') : out.html + f;
  }
  return out;
}
module.exports = { footerText: footerText, footerHtml: footerHtml, withFooter: withFooter, MARKER: MARKER };
