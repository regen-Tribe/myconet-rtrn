/**
 * Protopia Portal · Wise payments reader (stays, step 7). A Google Apps Script that runs every hour inside a
 * payments-only Gmail account, which receives only Wise's "you received" emails (forwarded by a filter in the
 * community's inbox). For each new one it reads the amount, the currency, who sent it and the reference, sends just
 * those facts to the portal, and labels the email so it's read once. Nothing else in the mailbox is touched or sent.
 *
 * The portal keeps each email once, finds the stay by its reference (STAY-4821) and shows "Wise received $500" on
 * the stay; an admin still taps Checked. Money that names no stay waits on Admin › Stays › Today.
 *
 * Setup: see README.md beside this file. Script properties (Project Settings › Script properties):
 *   ENDPOINT  https://<portal>/api/stays/payments/incoming
 *   SECRET    the STAYS_PAYMENTS_SECRET the portal has (in Bitwarden)
 *   PREFIX    the stays' reference prefix, default STAY (set it to your community's prefix)
 *   QUERY     optional: which emails to read (Gmail search), default below
 * Then run testParse() once (reads, logs, sends nothing), then installTrigger().
 */

var DEFAULT_QUERY = '(from:wise.com OR from:transferwise.com OR subject:wise) newer_than:30d -label:stays-done -label:stays-not-a-payment -label:stays-problem';
var DONE = 'stays-done';                 // sent to the portal (matched, waiting for a stay, or already there)
var NOT_PAYMENT = 'stays-not-a-payment'; // a Wise email that isn't money coming in (a statement, a security note)
var PROBLEM = 'stays-problem';           // the portal couldn't read it: look at it by hand
var PER_RUN = 25;                        // the portal takes 25 at a time

/** Every hour (installTrigger). Safe to run twice at once: the second waits or gives up */
function run() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  try {
    var props = PropertiesService.getScriptProperties();
    var endpoint = props.getProperty('ENDPOINT');
    var secret = props.getProperty('SECRET');
    if (!endpoint || !secret) throw new Error('Set ENDPOINT and SECRET in the script properties first.');
    var prefix = props.getProperty('PREFIX') || 'STAY';
    var threads = GmailApp.search(props.getProperty('QUERY') || DEFAULT_QUERY, 0, PER_RUN);
    if (!threads.length) return;

    var payments = [], threadOf = {}, skipped = [];
    threads.forEach(function (thread) {
      var any = false;
      thread.getMessages().forEach(function (m) {
        var facts = readMessage_(m, prefix);
        if (!facts) return;
        any = true;
        payments.push(facts);
        threadOf[facts.messageId] = thread;
      });
      if (!any) skipped.push(thread);
    });
    skipped.forEach(function (t) { t.addLabel(label_(NOT_PAYMENT)); });
    if (!payments.length) return;

    var res = UrlFetchApp.fetch(endpoint, {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { 'x-stays-key': secret },
      payload: JSON.stringify({ payments: payments.slice(0, PER_RUN) }),
    });
    if (res.getResponseCode() !== 200) {
      // The portal is down or the secret is wrong: leave everything for the next run
      console.error('Portal answered ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 300));
      return;
    }
    var results = JSON.parse(res.getContentText()).results || [];
    var problem = {}, done = {};
    results.forEach(function (r) {
      var t = r.messageId && threadOf[r.messageId];
      if (!t) return;
      if (r.result === 'matched' || r.result === 'unmatched' || r.result === 'duplicate') done[t.getId()] = t;
      else if (r.result === 'invalid') problem[t.getId()] = t;
      // 'error': left as it is, tried again next run
    });
    Object.keys(done).forEach(function (id) { done[id].addLabel(label_(DONE)); done[id].markRead(); });
    Object.keys(problem).forEach(function (id) { if (!done[id]) problem[id].addLabel(label_(PROBLEM)); });
  } finally {
    lock.releaseLock();
  }
}

/** Reads the newest matching emails and logs what it would send. Sends nothing, labels nothing */
function testParse() {
  var props = PropertiesService.getScriptProperties();
  var prefix = props.getProperty('PREFIX') || 'STAY';
  GmailApp.search(props.getProperty('QUERY') || DEFAULT_QUERY, 0, 5).forEach(function (thread) {
    thread.getMessages().forEach(function (m) {
      console.log(m.getSubject() + '\n  → ' + JSON.stringify(readMessage_(m, prefix)));
    });
  });
}

/** Every hour, once (running it again replaces the old trigger) */
function installTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'run') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('run').timeBased().everyHours(1).create();
}

/** The facts of one email, or null when it isn't money coming in */
function readMessage_(m, prefix) {
  var subject = m.getSubject() || '';
  var body = (m.getPlainBody() || '').replace(/\r/g, '');
  var text = subject + '\n' + body;
  // Money coming in: "You received 500 USD", "Jane Doe sent you 500 USD", "Money has arrived", "has sent you"
  if (!/(you('ve| have)? received|sent you|has arrived|money (is )?in|received .{0,40} from)/i.test(text)) return null;
  if (/(you sent|we've sent|your transfer to|payment to .+ is complete|statement)/i.test(subject)) return null;
  var money = amount_(subject) || amount_(body);
  return {
    messageId: m.getId(),
    receivedAt: m.getDate().toISOString(),
    amount: money ? money.amount : null,
    currency: money ? money.currency : null,
    sender: sender_(subject, body),
    reference: reference_(body, prefix) || reference_(subject, prefix),
    subject: subject.slice(0, 300),
  };
}

var SYMBOLS = { '$': 'USD', 'US$': 'USD', '€': 'EUR', '£': 'GBP', '₡': 'CRC' };

/** "500.00 USD", "USD 500", "$1,234.56", "1.234,56 EUR" */
function amount_(t) {
  var m = t.match(/([\d][\d.,\s]*\d|\d)\s?(USD|EUR|GBP|CRC|CAD|AUD|CHF|MXN)\b/) ||
          t.match(/\b(USD|EUR|GBP|CRC|CAD|AUD|CHF|MXN)\s?([\d][\d.,\s]*\d|\d)/);
  if (m) {
    var isCodeFirst = /^[A-Z]{3}$/.test(m[1]);
    return { amount: number_(isCodeFirst ? m[2] : m[1]), currency: isCodeFirst ? m[1] : m[2] };
  }
  var s = t.match(/(US\$|\$|€|£|₡)\s?([\d][\d.,]*\d|\d)/);
  return s ? { amount: number_(s[2]), currency: SYMBOLS[s[1]] } : null;
}

/** "1,234.56" and "1.234,56" are both 1234.56; "1,234" is 1234 */
function number_(s) {
  s = String(s).replace(/\s/g, '');
  var lastDot = s.lastIndexOf('.'), lastComma = s.lastIndexOf(',');
  var dec = lastDot < 0 && lastComma < 0 ? null : lastDot > lastComma ? '.' : ',';
  if (dec && s.length - s.lastIndexOf(dec) - 1 !== 2) dec = null; // "1,234": a thousands mark, not cents
  var whole = dec ? s.slice(0, s.lastIndexOf(dec)) : s;
  var cents = dec ? s.slice(s.lastIndexOf(dec) + 1) : '';
  var n = Number(whole.replace(/[.,]/g, '') + (cents ? '.' + cents : ''));
  return isFinite(n) ? n : null;
}

/** "Jane Doe sent you 500 USD", "…from Jane Doe" */
function sender_(subject, body) {
  var m = subject.match(/^(.{2,80}?) (has )?sent you/i) || body.match(/\bfrom ([A-Z][\w'.-]+(?: [A-Z][\w'.-]+){0,4})/) ||
          body.match(/^(.{2,80}?) (has )?sent you/im);
  return m ? m[1].trim().slice(0, 200) : null;
}

/** The payer's reference: a "Reference: …" line, else the stay's reference anywhere (STAY-4821) */
function reference_(t, prefix) {
  // "Reference: STAY-4821", or "Payment reference" with the text on the next line
  var line = t.match(/(?:payment )?reference(?: or note)?[ \t]*(?::|-|\n)[ \t]*\n?[ \t]*([^\n]{1,120})/i);
  if (line && /[A-Za-z0-9]{2}/.test(line[1])) return line[1].trim();
  var p = String(prefix).replace(/[^A-Za-z0-9]/g, '');
  var any = t.match(new RegExp('\\b' + p + '[\\s_-]?\\d{4,6}\\b', 'i'));
  return any ? any[0] : null;
}

function label_(name) {
  return GmailApp.getUserLabelByName(name) || GmailApp.createLabel(name);
}
