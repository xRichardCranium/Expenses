// PDF card statements: read text on the phone (pdf.js, bundled) and pull out transaction lines.
// Statements are picked up automatically from Dropbox › Apps › <your app> › credit card statements.
const Statements = (() => {
  const FOLDER = '/credit card statements';
  let pdfjsP;

  function pdfjs() {
    if (!pdfjsP) {
      pdfjsP = import(new URL('vendor/pdfjs/pdf.min.mjs', location.href).href).then(m => {
        m.GlobalWorkerOptions.workerSrc = new URL('vendor/pdfjs/pdf.worker.min.mjs', location.href).href;
        return m;
      });
      pdfjsP.catch(() => { pdfjsP = null; });
    }
    return pdfjsP;
  }

  // Rebuild visual lines: group text pieces by their vertical position, then left to right.
  async function pdfLines(buffer) {
    const lib = await pdfjs();
    const doc = await lib.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false }).promise;
    const lines = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const { items } = await page.getTextContent();
      const rows = [];
      for (const it of items) {
        if (!it.str || !it.str.trim()) continue;
        const x = it.transform[4], y = it.transform[5];
        let row = rows.find(r => Math.abs(r.y - y) < 3);
        if (!row) rows.push(row = { y, parts: [] });
        row.parts.push({ x, s: it.str });
      }
      rows.sort((a, b) => b.y - a.y).forEach(r => lines.push(r.parts.sort((a, b) => a.x - b.x).map(p => p.s).join(' ').replace(/\s+/g, ' ').trim()));
    }
    return lines;
  }

  // Statement closing date: the latest full date (MM/DD/YYYY or "Month D, YYYY") in the text.
  function closingDate(lines) {
    let best = null;
    const consider = d => { if (!isNaN(d) && d <= new Date(Date.now() + 86400000 * 40) && (!best || d > best)) best = d; };
    for (const l of lines) {
      for (const m of l.matchAll(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g)) consider(new Date(+m[3], m[1] - 1, +m[2]));
      for (const m of l.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2}),\s+(\d{4})\b/gi))
        consider(new Date(+m[3], 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m[1].slice(0, 3).toLowerCase()) / 3, +m[2]));
    }
    return best || new Date();
  }

  const TX = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\s+(?:\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\s+)?(.+?)\s+(\(?-?\s?\$?\s?[\d,]+\.\d{2}\)?)\s*(CR)?$/i;

  function parseLines(lines) {
    const close = closingDate(lines);
    const out = [];
    let section = '';
    for (const l of lines) {
      if (/^(payments?|credits?|payments,? credits|payments and (other )?credits)\b/i.test(l)) section = 'credit';
      else if (/^(purchases|transactions|new charges|purchases and (other )?(debits|charges)|fees|interest charged)\b/i.test(l)) section = 'debit';
      const m = l.match(TX);
      if (!m) continue;
      let y = m[3] ? +m[3] : close.getFullYear(); if (y < 100) y += 2000;
      let d = new Date(y, m[1] - 1, +m[2]);
      if (!m[3] && d > new Date(close.getTime() + 86400000)) d = new Date(y - 1, m[1] - 1, +m[2]);
      if (isNaN(d) || +m[1] > 12) continue;
      const amtStr = m[5];
      let amount = parseFloat(amtStr.replace(/[^\d.]/g, ''));
      const credit = /-|\(/.test(amtStr) || !!m[6] || section === 'credit';
      // drop reference numbers (long tokens with digits) from the description
      const raw = m[4].split(' ').filter(t => !(t.length >= 8 && /\d/.test(t) && /^[A-Z0-9]+$/i.test(t))).join(' ').trim();
      if (!raw || /^(total|balance|previous|new balance|minimum)/i.test(raw)) continue;
      out.push({ date: toISO(d), raw, amount, credit });
    }
    return out;
  }

  // ---- Dropbox folder ----
  async function api(path, body, token) {
    const r = await fetch('https://api.dropboxapi.com/2/' + path, {
      method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error_summary || 'Dropbox error ' + r.status); e.summary = j.error_summary || ''; throw e; }
    return j;
  }

  async function ensureFolder(token) {
    try { await api('files/create_folder_v2', { path: FOLDER, autorename: false }, token); }
    catch (e) { if (!/conflict/.test(e.summary)) throw e; }
  }

  // Returns PDFs in the folder that haven't been imported or skipped yet.
  async function findNew() {
    const token = await Backup.dropboxToken();
    if (!token) return [];
    await ensureFolder(token);
    const done = await DB.getMeta('stmtDone', {});
    let res = await api('files/list_folder', { path: FOLDER, recursive: false }, token);
    let entries = res.entries;
    while (res.has_more) { res = await api('files/list_folder/continue', { cursor: res.cursor }, token); entries = entries.concat(res.entries); }
    return entries.filter(e => e['.tag'] === 'file' && /\.pdf$/i.test(e.name) && done[e.id] !== e.content_hash)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async function download(file) {
    const token = await Backup.dropboxToken();
    const r = await fetch('https://content.dropboxapi.com/2/files/download', {
      method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Dropbox-API-Arg': asciiJSON({ path: file.id }) },
    });
    if (!r.ok) throw new Error('Could not download ' + file.name);
    return r.arrayBuffer();
  }
  const asciiJSON = o => JSON.stringify(o).replace(/[\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));

  async function markDone(file) {
    const done = await DB.getMeta('stmtDone', {});
    done[file.id] = file.content_hash;
    await DB.setMeta('stmtDone', done);
  }

  async function analyzeFile(file, rules) {
    const lines = await pdfLines(await download(file));
    const items = parseLines(lines);
    if (!items.length) throw new Error(`No transactions found in "${file.name}". Is it a scanned image rather than a downloaded statement?`);
    return Importer.finish(items, rules, 'Check before adding');
  }

  return { FOLDER, findNew, analyzeFile, markDone, ensureFolder, pdfLines, parseLines };
})();
