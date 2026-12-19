// Import card/bank transactions from a CSV file downloaded from the card's website.
// Everything is parsed on the phone; nothing is uploaded.
const Importer = (() => {
  function parseCSV(text) {
    const rows = []; let row = [], field = '', q = false;
    text = text.replace(/^\uFEFF/, '');
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
        else field += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(field); field = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(field); field = '';
        if (row.some(f => f.trim() !== '')) rows.push(row);
        row = [];
      } else field += c;
    }
    row.push(field); if (row.some(f => f.trim() !== '')) rows.push(row);
    return rows;
  }

  const find = (headers, ...pats) => {
    for (const p of pats) { const i = headers.findIndex(h => p.test(h)); if (i >= 0) return i; }
    return -1;
  };

  function parseDate(s) {
    s = (s || '').trim();
    let m;
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return toISO(new Date(+m[1], m[2] - 1, +m[3]));
    if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/))) { let y = +m[3]; if (y < 100) y += 2000; return toISO(new Date(y, m[1] - 1, +m[2])); }
    const d = new Date(s); return isNaN(d) ? null : toISO(d);
  }
  const money = s => { if (s == null || String(s).trim() === '') return null; const neg = /^\(.*\)$/.test(String(s).trim()) || /-/.test(s); const n = parseFloat(String(s).replace(/[^0-9.]/g, '')); return isNaN(n) ? null : (neg ? -n : n); };

  // "SQ *BLUE BOTTLE COFFEE 8005551234 CA" -> "Blue Bottle Coffee"
  function cleanMerchant(s) {
    let t = (s || '').replace(/^(sq|tst|sp|py|pp|paypal|dd|ddbr|in|pos|ach|debit|purchase|checkcard)\s*\*\s*/i, '')
      .replace(/\b(www\.)?([a-z0-9-]+)\.(com|net|org)\S*/i, '$2')
      .replace(/\b\d{3}[-. ]\d{3}[-. ]\d{4}\b/g, ' ').replace(/#\s*\d+/g, ' ').replace(/\b\d{4,}\b/g, ' ').replace(/\b[A-Z]{2}\s*$/,'')
      .replace(/\s+,/g, ',').replace(/\s{2,}/g, ' ').trim();
    t = t.replace(/\s+\d+$/, '').trim();
    return t.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()).slice(0, 40) || s;
  }

  const PAYMENT = /(payment|autopay|auto pay|thank you|online pmt|pymt|transfer|credit balance|interest charge|annual fee reversal)/i;

  // Returns { rows: [{date, merchant, raw, amount, category, dup, skip, reason}], format }
  async function analyze(text, rules) {
    const table = parseCSV(text);
    // header = first row that has a date-ish and amount-ish column
    const hIdx = table.findIndex(r => r.some(c => /date/i.test(c)) && r.some(c => /amount|debit|charge/i.test(c)));
    if (hIdx < 0) throw new Error('Could not find Date and Amount columns in this file');
    const H = table[hIdx].map(h => h.trim().toLowerCase());
    const iDate = find(H, /^transaction date$/, /^trans\.? date$/, /^date$/, /date/);
    const iDesc = find(H, /^description$/, /^merchant/, /^payee/, /^name$/, /description|merchant|payee|details|memo/);
    const iAmt = find(H, /^amount$/, /amount/);
    const iDebit = find(H, /^debit/, /charge/, /withdrawal/);
    const iCredit = find(H, /^credit/, /deposit/, /payment/);
    const iCat = find(H, /^category$/);
    if (iDate < 0 || iDesc < 0 || (iAmt < 0 && iDebit < 0)) throw new Error('Could not find Date, Description and Amount columns');

    const data = table.slice(hIdx + 1).map(r => ({
      date: parseDate(r[iDate]), raw: (r[iDesc] || '').trim(),
      amt: iAmt >= 0 ? money(r[iAmt]) : null,
      debit: iDebit >= 0 && iDebit !== iAmt ? money(r[iDebit]) : null,
      credit: iCredit >= 0 && iCredit !== iAmt ? money(r[iCredit]) : null,
      bankCat: iCat >= 0 ? (r[iCat] || '') : '',
    })).filter(r => r.date && r.raw);

    // Which sign is a purchase? Chase/Discover export purchases as negative, Amex/Capital One as positive.
    let purchaseSign = 1;
    if (iAmt >= 0 && (iDebit < 0 || iDebit === iAmt)) {
      const pos = data.filter(r => r.amt > 0).length, neg = data.filter(r => r.amt < 0).length;
      purchaseSign = neg > pos ? -1 : 1;
    }

    const existing = await DB.all('entries');
    const rows = data.map(r => {
      let amount, skip = false, reason = '';
      if (r.debit != null || r.credit != null) {
        if (r.debit) amount = Math.abs(r.debit); else { amount = Math.abs(r.credit || 0); skip = true; reason = 'Payment/credit'; }
      } else {
        amount = (r.amt || 0) * purchaseSign;
        if (amount <= 0) { amount = Math.abs(amount); skip = true; reason = 'Payment/refund'; }
      }
      if (!skip && PAYMENT.test(r.raw)) { skip = true; reason = 'Payment'; }
      const merchant = cleanMerchant(r.raw);
      const category = categorize(merchant, rules) || categorize(r.raw, rules) || bankCategory(r.bankCat) || 'other';
      const dup = existing.find(e => Math.abs(e.amount - amount) < 0.005 &&
        Math.abs(parseISO(e.date) - parseISO(r.date)) <= 4 * 86400000);
      if (!skip && dup) { skip = true; reason = 'Already entered (' + (dup.merchant || 'same amount') + ')'; }
      return { date: r.date, raw: r.raw, merchant, amount: Math.round(amount * 100) / 100, category, skip, reason };
    });
    return rows.sort((a, b) => b.date.localeCompare(a.date));
  }

  // Map the bank's own category column when present.
  function bankCategory(c) {
    c = (c || '').toLowerCase();
    if (!c) return null;
    const map = [[/groc|supermarket/, 'groceries'], [/restaurant|dining|food & drink|fast food|bar/, 'dining'],
      [/gas|fuel|auto|travel|transport|parking|taxi/, 'transport'], [/entertain|recreation/, 'fun'],
      [/util|phone|internet|cable/, 'utilities'], [/health|medical|pharm/, 'health'], [/insur/, 'insurance'],
      [/subscript|streaming/, 'subscriptions'], [/shop|merchandise|retail|home/, 'shopping']];
    const hit = map.find(([re]) => re.test(c));
    return hit ? hit[1] : null;
  }

  // ---------- Screenshots of the card app's activity list (read with on-device OCR) ----------
  const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  function lineDate(l) {
    const now = new Date(); let m, d = null;
    if ((m = l.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?/i))) {
      d = new Date(m[3] ? +m[3] : now.getFullYear(), MON[m[1].toLowerCase()], +m[2]);
      if (!m[3] && d > now) d.setFullYear(d.getFullYear() - 1);
    } else if ((m = l.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/))) {
      let y = m[3] ? +m[3] : now.getFullYear(); if (y < 100) y += 2000;
      d = new Date(y, m[1] - 1, +m[2]);
      if (!m[3] && d > now) d.setFullYear(d.getFullYear() - 1);
    } else if (/\btoday\b/i.test(l)) d = now;
    else if (/\byesterday\b/i.test(l)) d = new Date(now.getTime() - 86400000);
    return d && !isNaN(d) && d.getMonth() >= 0 ? toISO(d) : null;
  }
  const AMT_RE = /([+-]|\u2212)?\s*\$\s?(\d{1,3}(?:,\d{3})*|\d+)\.(\d{2})/;

  function parseScreenshotText(text) {
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
    const items = [];
    lines.forEach((l, i) => {
      const m = l.match(AMT_RE);
      if (!m) return;
      if (/(balance|available|credit limit|minimum|statement|rewards|cash ?back earned|due)/i.test(l)) return;
      let raw = l.replace(m[0], '').replace(/[|•·]+/g, ' ').trim();
      const ctx = [l, lines[i + 1] || '', lines[i - 1] || ''];
      if ((raw.match(/[a-z]/gi) || []).length < 3 || lineDate(raw) === lineDate(l) && lineDate(raw) && raw.replace(/[^a-z]/gi, '').length < 6) {
        raw = (lines[i - 1] && !AMT_RE.test(lines[i - 1])) ? lines[i - 1] : raw;
      }
      raw = raw.replace(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(,?\s+\d{4})?/i, '').replace(/\b(pending|purchase|posted)\b/ig, '').replace(/\s{2,}/g, ' ').trim()
        .replace(/^(?:[^A-Za-z0-9]+|[A-Za-z0-9]\s+)+/, ''); // logo/avatar noise like "O Kroger"
      const date = ctx.map(lineDate).find(Boolean) || todayISO();
      const credit = m[1] === '+' || /(payment|refund|credit|returned)/i.test(ctx.slice(0, 2).join(' '));
      items.push({ date, raw, amount: parseFloat(m[2].replace(/,/g, '') + '.' + m[3]), credit });
    });
    return items;
  }

  async function analyzeScreenshots(texts, rules) {
    const seen = new Set();
    const items = texts.flatMap(parseScreenshotText).filter(it => {
      const k = it.date + '|' + it.amount + '|' + it.raw.toLowerCase(); // overlapping screenshots
      if (seen.has(k)) return false; seen.add(k); return true;
    });
    return finish(items, rules, 'Check date & amount');
  }

  // items: [{date, raw, amount, credit}] -> review rows (categorized, payments and duplicates unticked)
  async function finish(items, rules, defaultReason = '') {
    const existing = await DB.all('entries');
    const seen = new Set();
    return items.filter(it => {
      const k = it.date + '|' + it.amount + '|' + it.raw.toLowerCase();
      if (seen.has(k)) return false; seen.add(k); return true;
    }).map(it => {
      let skip = false, reason = '';
      if (it.credit || PAYMENT.test(it.raw)) { skip = true; reason = 'Payment/refund'; }
      const merchant = cleanMerchant(it.raw) || 'Unknown';
      const learned = categorizeLearned(merchant, rules);
      const category = learned || (posDining(it.raw) ? 'dining' : null) || categorize(merchant, rules) || categorize(it.raw, rules) || 'other';
      const dup = existing.find(e => Math.abs(e.amount - it.amount) < 0.005 && Math.abs(parseISO(e.date) - parseISO(it.date)) <= 4 * 86400000);
      if (!skip && dup) { skip = true; reason = 'Already entered (' + (dup.merchant || 'same amount') + ')'; }
      return { date: it.date, raw: it.raw, merchant, amount: it.amount, category, skip, reason: reason || defaultReason };
    }).sort((a, b) => b.date.localeCompare(a.date));
  }

  return { analyze, analyzeScreenshots, finish, parseScreenshotText, parseCSV, cleanMerchant };
})();
