// Receipt capture: on-device OCR (Tesseract.js, bundled locally) + text parsing.
// No network or AI service is used; the OCR engine runs inside the browser.
const Receipt = (() => {
  let workerP = null;
  let progressCb = () => {};

  function loadScript(src) {
    return new Promise((res, rej) => {
      if (window.Tesseract) return res();
      const s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load OCR engine'));
      document.head.appendChild(s);
    });
  }

  async function getWorker() {
    if (workerP) return workerP;
    workerP = (async () => {
      await loadScript('vendor/tesseract/tesseract.min.js');
      const base = new URL('vendor/tesseract/', location.href).href;
      return Tesseract.createWorker('eng', 1, {
        workerPath: base + 'worker.min.js',
        corePath: base + 'core/',
        langPath: base + 'lang',
        workerBlobURL: false,
        logger: m => { if (m.status === 'recognizing text') progressCb(m.progress); },
      });
    })();
    workerP.catch(() => { workerP = null; });
    return workerP;
  }

  // Load a photo, downscale, convert to high-contrast grayscale for better OCR.
  async function prepareImage(file) {
    const bmp = await loadBitmap(file);
    const maxW = 1700;
    const scale = Math.min(1, maxW / bmp.width);
    const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.drawImage(bmp, 0, 0, w, h);
    const thumb = makeThumb(c);
    const img = ctx.getImageData(0, 0, w, h); const d = img.data;
    let sum = 0; for (let i = 0; i < d.length; i += 16) sum += d[i];
    const dark = sum / (d.length / 16) < 100; // dark-mode screenshot: invert to dark text on light
    for (let i = 0; i < d.length; i += 4) {
      let g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      if (dark) g = 255 - g;
      g = Math.max(0, Math.min(255, (g - 128) * 1.5 + 140)); // contrast boost
      d[i] = d[i + 1] = d[i + 2] = g;
    }
    ctx.putImageData(img, 0, 0);
    return { canvas: c, thumb };
  }

  function loadBitmap(file) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(img.src); res(img); };
      img.onerror = () => rej(new Error('Could not read that image'));
      img.src = URL.createObjectURL(file);
    });
  }

  function makeThumb(src) {
    const maxW = 700, scale = Math.min(1, maxW / src.width);
    const c = document.createElement('canvas');
    c.width = Math.round(src.width * scale); c.height = Math.round(src.height * scale);
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.6);
  }

  async function scan(file, onProgress) {
    progressCb = onProgress || (() => {});
    const { canvas, thumb } = await prepareImage(file);
    const worker = await getWorker();
    const { data } = await worker.recognize(canvas);
    return { text: data.text, thumb, ...parse(data.text) };
  }

  // ---------- parsing ----------
  const AMT = /(?:\$\s*)?(-?\d{1,3}(?:[,\s]\d{3})*|\d+)\s?[.,]\s?(\d{2})(?!\d)/g;
  const toNum = (a, b) => parseFloat(a.replace(/[,\s]/g, '') + '.' + b);

  function amountsIn(line) {
    const out = []; let m; AMT.lastIndex = 0;
    while ((m = AMT.exec(line))) out.push(toNum(m[1], m[2]));
    return out;
  }

  function parse(text) {
    const lines = text.split(/\n/).map(l => l.trim()).filter(Boolean);
    return { total: findTotal(lines), date: findDate(text), merchant: findMerchant(lines) };
  }

  function findTotal(lines) {
    const strong = /(grand\s*total|amount\s*due|balance\s*due|total\s*due|amount\s*paid|total\s*amount|you\s*paid|total\s*charged)/i;
    const plain = /\btota[l1]\b/i;
    const skip = /(sub\s*-?\s*tota[l1]|tax|savings|saved|discount|items?\s*sold|tip\s*guide|change\s*due|points)/i;
    const pick = re => {
      for (let i = lines.length - 1; i >= 0; i--) {
        if (!re.test(lines[i]) || skip.test(lines[i])) continue;
        let nums = amountsIn(lines[i]);
        if (!nums.length && lines[i + 1]) nums = amountsIn(lines[i + 1]); // amount on next line
        const pos = nums.filter(n => n > 0);
        if (pos.length) return pos[pos.length - 1];
      }
      return null;
    };
    const t = pick(strong) ?? pick(plain);
    if (t != null) return t;
    const all = lines.flatMap(amountsIn).filter(n => n > 0 && n < 100000);
    return all.length ? Math.max(...all) : null;
  }

  const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };

  function findDate(text) {
    const cands = [];
    const now = new Date();
    const add = (y, m, d) => {
      if (y < 100) y += 2000;
      if (m < 1 || m > 12 || d < 1 || d > 31) return;
      const dt = new Date(y, m - 1, d);
      if (dt > new Date(now.getTime() + 86400000) || now - dt > 3 * 365 * 86400000) return;
      cands.push(toISO(dt));
    };
    let m;
    const re1 = /\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/g; // 2026-12-18
    while ((m = re1.exec(text))) add(+m[1], +m[2], +m[3]);
    const re2 = /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/g; // 12/18/2026 or 12-18-26
    while ((m = re2.exec(text))) add(+m[3], +m[1], +m[2]);
    const re3 = /\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+(\d{1,2}),?\s+(\d{2,4})\b/gi; // Dec 18, 2026
    while ((m = re3.exec(text))) add(+m[3], MONTHS[m[1].toLowerCase()], +m[2]);
    const re4 = /\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+(\d{2,4})\b/gi; // 18 Dec 2026
    while ((m = re4.exec(text))) add(+m[3], MONTHS[m[2].toLowerCase()], +m[1]);
    return cands[0] || null;
  }

  function findMerchant(lines) {
    const junk = /(receipt|welcome|thank|store\s*#|tel|phone|www\.|http|cashier|register|transaction|order|^\d)/i;
    const clean = l => l.replace(/[^\w&'.\- ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase().replace(/\b\w/g, c => c.toUpperCase()).slice(0, 40);
    const plausible = l => {
      const letters = (l.match(/[a-z]/gi) || []).length;
      const words = l.toLowerCase().match(/[a-z]{2,}/g) || [];
      return letters >= 3 && letters / l.length > 0.5 && !junk.test(l) && words.length &&
        !words.some(w => /(.)\1\1/.test(w)) && new Set(words).size === words.length;
    };
    const top = lines.slice(0, 8);
    // Prefer a line that matches a known store (from built-in or learned rules).
    const rules = (typeof S !== 'undefined' && S.rules) || [];
    const known = top.find(l => plausible(l) && categorize(l, rules));
    const first = known || top.find(plausible);
    return first ? clean(first) : '';
  }

  async function readText(file, onProgress) {
    progressCb = onProgress || (() => {});
    const { canvas } = await prepareImage(file);
    const worker = await getWorker();
    return (await worker.recognize(canvas)).data.text;
  }

  return { scan, parse, getWorker, readText };
})();
