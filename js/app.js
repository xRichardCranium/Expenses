// UI. Plain JavaScript, no build step: edit and reload.
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const view = $('#view');

const S = { tab: 'home', month: monthKey(todayISO()), cats: [], rules: [], editEntry: null, editRecurring: null, draft: null };

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), Math.min(15000, 2000 + msg.length * 60));
}
const isSaving = id => !!(S.cats.find(c => c.id === id) || {}).saving;
const catById = id => S.cats.find(c => c.id === id) || { id, name: 'Uncategorized', color: '#999', budget: 0 };
async function reloadCache() {
  S.cats = (await DB.all('categories')).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
  S.rules = await DB.all('rules');
}
function setTop(title, actionHTML = '') { $('#title').textContent = title; $('#topbar-action').innerHTML = actionHTML; }

function go(tab, opts = {}) {
  S.tab = tab; S.sorting = false; S.trends = false;
  if (tab !== 'add') { S.editEntry = null; S.draft = null; }
  if (opts.entry !== undefined) S.editEntry = opts.entry;
  if (opts.draft !== undefined) S.draft = opts.draft;
  $$('.tabbar button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  window.scrollTo(0, 0);
  render();
}
$$('.tabbar button').forEach(b => b.addEventListener('click', () => go(b.dataset.tab)));

async function render() {
  const fn = { home: renderHome, entries: renderEntries, add: renderAdd, recurring: renderRecurring, settings: renderSettings }[S.tab];
  await fn();
}

function monthNav() {
  return `<div class="monthnav"><button data-m="-1" aria-label="Previous month">‹</button>
    <strong>${esc(monthLabel(S.month))}</strong><button data-m="1" aria-label="Next month">›</button></div>`;
}
function bindMonthNav() {
  $$('.monthnav button', view).forEach(b => b.addEventListener('click', () => { S.month = shiftMonth(S.month, +b.dataset.m); render(); }));
}

// ---------------- Overview ----------------
async function renderHome() {
  if (S.sorting) return renderSort();
  if (S.trends) return renderTrends();
  setTop('Overview', '<button class="btn inline secondary" id="open-trends">Trends</button>');
  $('#open-trends').addEventListener('click', () => { S.trends = true; window.scrollTo(0, 0); render(); });
  const entries = (await DB.all('entries')).filter(e => monthKey(e.date) === S.month);
  const spentBy = {};
  entries.forEach(e => { spentBy[e.category] = (spentBy[e.category] || 0) + e.amount; });
  const total = entries.filter(e => !isSaving(e.category)).reduce((s, e) => s + e.amount, 0);
  const saved = entries.filter(e => isSaving(e.category)).reduce((s, e) => s + e.amount, 0);
  const budget = S.cats.filter(c => !c.saving).reduce((s, c) => s + (+c.budget || 0), 0);
  const saveGoal = S.cats.filter(c => c.saving).reduce((s, c) => s + (+c.budget || 0), 0);
  const [y, m] = S.month.split('-').map(Number);
  const isCurrent = S.month === monthKey(todayISO());
  const daysLeft = isCurrent ? daysInMonth(y, m - 1) - new Date().getDate() + 1 : 0;

  const rows = S.cats.map(c => ({ c, spent: spentBy[c.id] || 0 }))
    .concat(Object.keys(spentBy).filter(id => !S.cats.some(c => c.id === id)).map(id => ({ c: catById(id), spent: spentBy[id] })))
    .filter(r => r.spent > 0 || r.c.budget > 0)
    .sort((a, b) => b.spent - a.spent);
  const spendRows = rows.filter(r => !r.c.saving), saveRows = rows.filter(r => r.c.saving);

  const incomeTotal = (await DB.getMeta('income', [])).reduce((a, i) => a + (+i.amount || 0), 0);
  const ns = S.newStatements || [];
  const otherCount = (await DB.all('entries')).filter(e => e.category === 'other' || !S.cats.some(c => c.id === e.category)).length;
  const sortBanner = otherCount ? `<div class="banner" style="background:var(--card);color:var(--text);border-color:var(--line)">
    ${otherCount} entr${otherCount === 1 ? 'y is' : 'ies are'} in Other. <button class="btn inline" id="sort-other" style="margin-left:6px">Sort them</button></div>` : '';
  const banner = sortBanner + (ns.length ? `<div class="banner" style="background:var(--accent-soft);color:var(--text);border-color:var(--accent)">
    ${ns.length === 1 ? `New statement in Dropbox: <b>${esc(ns[0].name)}</b>` : `${ns.length} new statements in Dropbox`}
    <button class="btn inline" id="stmt-review" style="margin-left:6px">Review</button></div>` : '') + await backupBanner();
  const recur = (await DB.all('recurring')).filter(r => !r.paused && r.nextDate && monthKey(r.nextDate) === S.month);

  view.innerHTML = `${banner}${monthNav()}
  <div class="card">
    <div class="muted small">Spent this month</div>
    <div class="big">${fmtMoney(total)}</div>
    ${budget ? `<div class="bar"><i class="${barClass(total, budget)}" style="width:${Math.min(100, total / budget * 100)}%"></i></div>
      <div class="row between small" style="margin-top:6px"><span class="muted">Budget ${fmtMoney(budget)}</span>
      <span class="${total > budget ? 'over-t' : 'ok-t'}">${total > budget ? fmtMoney(total - budget) + ' over' : fmtMoney(budget - total) + ' left'}</span></div>
      ${isCurrent && budget > total ? `<div class="muted small" style="margin-top:4px">About ${fmtMoney((budget - total) / daysLeft)} a day for the ${daysLeft} days left</div>` : ''}`
      : `<div class="muted small" style="margin-top:6px">Set monthly budgets in Settings to track against them.</div>`}
  </div>
  ${saved || saveGoal ? `<div class="card" style="border-color:var(--save)">
    <div class="muted small">Saved & invested this month</div>
    <div class="big" style="color:var(--save)">${fmtMoney(saved)}</div>
    ${saveGoal ? `<div class="bar"><i style="background:var(--save);width:${Math.min(100, saved / saveGoal * 100)}%"></i></div>
      <div class="row between small" style="margin-top:6px"><span class="muted">Goal ${fmtMoney(saveGoal)}</span>
      <span>${saved >= saveGoal ? 'Goal reached' : fmtMoney(saveGoal - saved) + ' to go'}</span></div>` : ''}
    ${saveRows.map(({ c, spent }) => `<div class="cat-row" data-cat="${esc(c.id)}"><div class="row between"><span class="row"><span class="dot" style="background:${esc(c.color)}"></span>${esc(c.name)}</span>
      <span><strong>${fmtMoney(spent)}</strong>${c.budget ? `<span class="muted small"> / ${fmtMoney(c.budget)}</span>` : ''}</span></div></div>`).join('')}
  </div>` : ''}
  ${incomeTotal ? `<div class="card"><div class="row between"><span class="muted small">Income (monthly, take-home)</span><strong>${fmtMoney(incomeTotal)}</strong></div>
    <div class="row between small" style="margin-top:6px"><span class="muted">− Spent</span><span>${fmtMoney(total)}</span></div>
    <div class="row between small" style="margin-top:2px"><span class="muted">− Saved & invested</span><span>${fmtMoney(saved)}</span></div>
    <div class="row between small" style="margin-top:4px"><span class="muted">Left this month</span>
      <strong class="${incomeTotal - total - saved < 0 ? 'over-t' : 'ok-t'}">${fmtMoney(incomeTotal - total - saved)}</strong></div>
    ${budget || saveGoal ? `<div class="row between small" style="margin-top:4px"><span class="muted">Planned left over (income − budget − savings goal)</span><span>${fmtMoney(incomeTotal - budget - saveGoal)}</span></div>` : ''}
  </div>` : ''}
  <div class="card"><h2>Spending by category</h2>
    ${spendRows.length ? spendRows.map(({ c, spent }) => `
      <div class="cat-row" data-cat="${esc(c.id)}">
        <div class="row between"><span class="row"><span class="dot" style="background:${esc(c.color)}"></span>${esc(c.name)}</span>
        <span><strong>${fmtMoney(spent)}</strong>${c.budget ? `<span class="muted small"> / ${fmtMoney(c.budget)}</span>` : ''}</span></div>
        ${c.budget ? `<div class="bar"><i class="${barClass(spent, c.budget)}" style="width:${Math.min(100, spent / c.budget * 100)}%"></i></div>` : ''}
      </div>`).join('') : '<div class="empty">No spending yet this month.<br>Tap ＋ to add one.</div>'}
  </div>
  ${recur.length ? `<div class="card"><h2>Still due this month</h2>${recur.sort((a, b) => a.nextDate.localeCompare(b.nextDate)).map(r => `
    <div class="list-item"><div class="grow">${esc(r.name)}<div class="muted small">${fmtDay(r.nextDate)}</div></div><div class="amt">${fmtMoney(r.amount)}</div></div>`).join('')}</div>` : ''}`;
  bindMonthNav();
  $$('.cat-row', view).forEach(r => r.addEventListener('click', () => { S.filterCat = r.dataset.cat; go('entries'); }));
  bindBanner();
  const so = $('#sort-other');
  if (so) so.addEventListener('click', () => { S.sorting = true; render(); });
  const sr = $('#stmt-review');
  if (sr) sr.addEventListener('click', () => reviewStatement(S.newStatements[0], sr));
}

// ---------------- Sort "Other": each store once, one tap files all its entries and remembers it ----------------
async function renderSort() {
  setTop('Sort Other', '<button class="btn inline secondary" id="sort-done">Done</button>');
  const entries = (await DB.all('entries')).filter(e => e.category === 'other' || !S.cats.some(c => c.id === e.category));
  const groups = {};
  entries.forEach(e => {
    const k = compactName(e.merchant) || 'unknown';
    (groups[k] = groups[k] || { name: e.merchant || 'Unknown', items: [], total: 0 }).items.push(e);
    groups[k].total += e.amount;
  });
  const list = Object.entries(groups).sort((a, b) => b[1].total - a[1].total);
  const choices = S.cats.filter(c => c.id !== 'other');
  view.innerHTML = list.length ? `<div class="muted small" style="margin:4px 2px 10px">Tap a category for each store. All its entries move, and the app remembers it for future statements.</div>
    ${list.map(([k, g]) => `<div class="card" data-k="${esc(k)}">
      <div class="row between"><strong>${esc(g.name)}</strong><span class="amt">${fmtMoney(g.total)}</span></div>
      <div class="muted small">${g.items.length} entr${g.items.length === 1 ? 'y' : 'ies'} · latest ${fmtDay(g.items.map(i => i.date).sort().pop())}</div>
      <div class="chips" style="margin-top:10px">${choices.map(c => `<button class="chip" data-cat="${esc(c.id)}">${esc(c.name)}</button>`).join('')}</div>
      <input placeholder="Rename store (optional)" data-rename="${esc(k)}" value="" style="margin-top:8px;padding:8px 10px;font-size:15px">
    </div>`).join('')}`
    : '<div class="empty">Nothing left in Other. Nice.</div>';
  $('#sort-done').addEventListener('click', () => { S.sorting = false; render(); });
  $$('.card[data-k]', view).forEach(card => {
    const g = groups[card.dataset.k];
    $$('.chip', card).forEach(chip => chip.addEventListener('click', async () => {
      const cat = chip.dataset.cat;
      const rename = $('[data-rename]', card).value.trim();
      g.items.forEach(e => { e.category = cat; e.catSource = 'user'; if (rename) e.merchant = rename; });
      await DB.putMany('entries', g.items);
      await learnRule(g.name, cat);
      if (rename) await learnRule(rename, cat);
      await reloadCache(); Backup.changed();
      // other stores this new rule now explains get filed too
      const more = await resortEntries(S.rules);
      toast(`${rename || g.name} → ${catById(cat).name}${more ? ` (+${more} more sorted)` : ''}`);
      card.style.transition = 'opacity .2s'; card.style.opacity = '0';
      setTimeout(renderSort, 200);
    }));
  });
}

// ---------------- Setup code review ----------------
function renderSetup() {
  const d = S.setup;
  setTop('Review setup', '<button class="btn inline secondary" id="setup-cancel">Cancel</button>');
  const catName = id => (S.cats.find(c => c.id === id) || (d.categories || []).find(c => c.id === id) || { name: id }).name;
  view.innerHTML = `
    ${(d.income || []).length ? `<div class="card"><h2>Income</h2>${d.income.map(i => `<div class="list-item"><div class="grow">${esc(i.name)}</div><div class="amt">${fmtMoney(i.amount)}</div></div>`).join('')}</div>` : ''}
    ${(d.budgets || []).length ? `<div class="card"><h2>Monthly budgets</h2>${d.budgets.map(b => `<div class="list-item"><div class="grow">${esc(catName(b.category))}${b.note ? `<div class="muted small">${esc(b.note)}</div>` : ''}</div><div class="amt">${fmtMoney(b.amount)}</div></div>`).join('')}</div>` : ''}
    ${(d.recurring || []).length ? `<div class="card"><h2>Recurring bills</h2><div class="muted small">Added on their due day each month, starting ${fmtDay(d.recurring[0].startDate)}. You can change any due day in Recurring.</div>
      ${d.recurring.map(r => `<div class="list-item"><div class="grow">${esc(r.name)}<div class="muted small">${esc(catName(r.category))} · day ${+r.startDate.slice(8)}</div></div><div class="amt">${fmtMoney(r.amount)}</div></div>`).join('')}</div>` : ''}
    <button class="btn" id="setup-apply">Add all of this</button>`;
  $('#setup-cancel').addEventListener('click', () => { S.setup = null; renderSettings(); });
  $('#setup-apply').addEventListener('click', async ev => {
    ev.target.disabled = true;
    const r = await Setup.apply(d);
    S.setup = null; await reloadCache(); Backup.changed();
    toast(`Added ${r.recurring} recurring bill${r.recurring === 1 ? '' : 's'}, ${r.budgets} budgets${r.income ? ' and your income' : ''}`);
    go('home');
  });
}

// ---------------- Monthly trends ----------------
async function renderTrends() {
  setTop('Monthly trends', '<button class="btn inline secondary" id="trends-done">Done</button>');
  const months = +pref('trendMonths', '6');
  const kind = pref('trendKind', 'bar');
  let sel = []; try { sel = JSON.parse(pref('trendCats', '[]')).filter(id => S.cats.some(c => c.id === id)); } catch { /* ignore */ }
  const end = monthKey(todayISO());
  const keys = Array.from({ length: months }, (_, i) => shiftMonth(end, i - months + 1));
  const entries = (await DB.all('entries')).filter(e => keys.includes(monthKey(e.date)) && (sel.length ? sel.includes(e.category) : !isSaving(e.category)));
  const totals = keys.map(k => entries.filter(e => monthKey(e.date) === k).reduce((s, e) => s + e.amount, 0));
  const budget = sel.length ? S.cats.filter(c => sel.includes(c.id)).reduce((s, c) => s + (+c.budget || 0), 0) : S.cats.filter(c => !c.saving).reduce((s, c) => s + (+c.budget || 0), 0);
  const avg = totals.reduce((a, b) => a + b, 0) / (totals.filter(t => t > 0).length || 1);
  const label = sel.length === 0 ? 'All spending (not savings)' : sel.length === 1 ? catById(sel[0]).name : `${sel.length} categories`;
  const short = k => new Date(+k.slice(0, 4), +k.slice(5) - 1, 1).toLocaleDateString(undefined, { month: 'short' });
  const seg = (id, opts, cur) => `<div class="seg" id="${id}">${opts.map(([v, l]) => `<button data-v="${v}" class="${String(v) === String(cur) ? 'on' : ''}">${l}</button>`).join('')}</div>`;

  view.innerHTML = `<div class="row between" style="gap:8px;flex-wrap:wrap;margin-bottom:10px">
      ${seg('t-kind', [['bar', 'Bars'], ['line', 'Line']], kind)}${seg('t-months', [[3, '3 mo'], [6, '6 mo'], [12, '12 mo']], months)}</div>
    <div class="chips" id="t-cats" style="margin-bottom:12px"><button class="chip ${sel.length ? '' : 'sel'}" data-id="">All spending</button>
      ${S.cats.map(c => `<button class="chip ${sel.includes(c.id) ? 'sel' : ''}" data-id="${esc(c.id)}"><span class="dot" style="background:${esc(c.color)};margin-right:6px"></span>${esc(c.name)}</button>`).join('')}</div>
    <div class="card"><div class="muted small">${esc(label)} · monthly average</div><div class="big">${fmtMoney(avg)}</div>
      <div class="small" id="t-read" style="min-height:20px;margin-top:4px"></div>
      <div id="t-chart" style="margin-top:6px"></div></div>
    <div class="card" style="padding:0 14px">${keys.slice().reverse().map((k, ri) => {
      const i = keys.length - 1 - ri, t = totals[i], prev = i > 0 ? totals[i - 1] : null;
      const ch = prev ? (t - prev) / prev * 100 : null;
      return `<div class="list-item"><div class="grow">${esc(monthLabel(k))}</div>
        ${ch == null || !isFinite(ch) ? '' : `<span class="small ${ch > 0 ? 'over-t' : 'ok-t'}" style="margin-right:10px">${ch > 0 ? '▲' : '▼'} ${Math.abs(ch).toFixed(0)}%</span>`}
        <div class="amt">${fmtMoney(t)}</div></div>`;
    }).join('')}</div>`;

  const read = $('#t-read');
  const showRead = i => { read.innerHTML = `<strong>${esc(monthLabel(keys[i]))}:</strong> ${fmtMoney(totals[i])}${budget ? ` <span class="muted">of ${fmtMoney(budget)} budget</span>` : ''}`; };
  showRead(keys.length - 1);
  drawTrend($('#t-chart'), keys.map(short), totals, { kind, budget, avg, onPick: showRead });

  $('#trends-done').addEventListener('click', () => { S.trends = false; render(); });
  $$('#t-kind button').forEach(b => b.addEventListener('click', () => { setPref('trendKind', b.dataset.v); renderTrends(); }));
  $$('#t-months button').forEach(b => b.addEventListener('click', () => { setPref('trendMonths', b.dataset.v); renderTrends(); }));
  $$('#t-cats .chip').forEach(b => b.addEventListener('click', () => {
    const id = b.dataset.id;
    const next = !id ? [] : sel.includes(id) ? sel.filter(x => x !== id) : sel.concat(id);
    setPref('trendCats', JSON.stringify(next)); renderTrends();
  }));
}

// Simple SVG chart: one series, bars or line, with average (and budget) reference lines. Tap a month to read it.
function drawTrend(el, labels, values, { kind, budget, avg, onPick }) {
  const css = getComputedStyle(document.documentElement);
  const accent = css.getPropertyValue('--accent').trim(), line = css.getPropertyValue('--line').trim(),
    muted = css.getPropertyValue('--muted').trim(), card = css.getPropertyValue('--card').trim(), over = css.getPropertyValue('--over').trim();
  const W = Math.max(260, el.clientWidth), H = 210, L = 46, R = 8, T = 10, B = 24;
  const max = Math.max(...values, budget || 0, 1) * 1.1;
  const step = niceStep(max / 4);
  const top = Math.ceil(max / step) * step;
  const x0 = i => L + (W - L - R) * (i + 0.5) / labels.length;
  const y = v => T + (H - T - B) * (1 - v / top);
  const bw = Math.max(6, Math.min(36, (W - L - R) / labels.length - 8));
  const money0 = v => v >= 1000 ? '$' + (v / 1000).toFixed(v % 1000 ? 1 : 0) + 'k' : '$' + Math.round(v);
  let g = '';
  for (let v = 0; v <= top + 1e-6; v += step) g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${line}" stroke-width="1"/>
    <text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="${muted}">${money0(v)}</text>`;
  const every = labels.length > 8 && W < 520 ? 2 : 1;
  labels.forEach((l, i) => { if ((labels.length - 1 - i) % every === 0) g += `<text x="${x0(i)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="${muted}">${esc(l)}</text>`; });
  if (kind === 'bar') {
    values.forEach((v, i) => {
      if (v <= 0) return;
      const h = Math.max(2, y(0) - y(v)), x = x0(i) - bw / 2, yt = y(0) - h, r = Math.min(4, h, bw / 2);
      g += `<path d="M${x},${y(0)} V${yt + r} Q${x},${yt} ${x + r},${yt} H${x + bw - r} Q${x + bw},${yt} ${x + bw},${yt + r} V${y(0)} Z" fill="${accent}" data-i="${i}" class="mk"/>`;
    });
  } else {
    g += `<polyline points="${values.map((v, i) => x0(i) + ',' + y(v)).join(' ')}" fill="none" stroke="${accent}" stroke-width="2" stroke-linejoin="round"/>`;
    values.forEach((v, i) => { g += `<circle cx="${x0(i)}" cy="${y(v)}" r="4.5" fill="${accent}" stroke="${card}" stroke-width="2" data-i="${i}" class="mk"/>`; });
  }
  const ref = (v, color, text) => v > 0 ? `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${color}" stroke-width="1.5" stroke-dasharray="5 4"/>
    <text x="${W - R}" y="${y(v) - 4}" text-anchor="end" font-size="11" fill="${muted}" stroke="${card}" stroke-width="3" paint-order="stroke">${text}</text>` : '';
  g += ref(avg, muted, 'avg');
  if (budget) g += ref(budget, over, 'budget');
  // big invisible tap targets, one per month
  const colW = (W - L - R) / labels.length;
  labels.forEach((_, i) => { g += `<rect x="${L + colW * i}" y="${T}" width="${colW}" height="${H - T - B}" fill="transparent" data-i="${i}" class="hit"/>`; });
  el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Monthly totals chart" style="display:block;touch-action:pan-y">${g}</svg>`;
  const mark = i => { $$('.mk', el).forEach(m => m.setAttribute('opacity', +m.dataset.i === i ? '1' : '0.45')); onPick(i); };
  $$('.hit', el).forEach(h => { h.addEventListener('click', () => mark(+h.dataset.i)); h.addEventListener('mouseenter', () => mark(+h.dataset.i)); });
}
function niceStep(raw) {
  const p = Math.pow(10, Math.floor(Math.log10(raw || 1)));
  return [1, 2, 2.5, 5, 10].map(m => m * p).find(s => s >= raw) || 10 * p;
}

async function checkStatements(quiet) {
  if (!navigator.onLine || !(await Backup.dropboxConnected())) return;
  try { S.newStatements = await Statements.findNew(); }
  catch (e) { if (!quiet) console.warn(e); if (/scope|missing_scope/i.test(e.message)) toast('Dropbox needs the files.metadata.read permission. Add it, then reconnect.'); }
}

async function reviewStatement(file, btn) {
  if (btn) { btn.disabled = true; btn.textContent = 'Reading…'; }
  try {
    S.importRows = await Statements.analyzeFile(file, S.rules);
    S.importEditable = true; S.importName = file.name; S.importFile = file;
    go('settings');
  } catch (e) {
    toast(e.message);
    if (btn) { btn.disabled = false; btn.textContent = 'Review'; }
  }
}
const barClass = (v, b) => v > b ? 'over' : v > b * 0.85 ? 'warn' : '';

async function backupBanner() {
  const last = await DB.getMeta('lastBackup', 0);
  const dirty = await DB.getMeta('dirty', false);
  const any = (await DB.all('entries')).length;
  if (!any || !dirty || Date.now() - last < 7 * 86400000) return '';
  const connected = await Backup.dropboxConnected();
  return `<div class="banner">${last ? 'Last backup was over a week ago.' : 'Your data hasn\'t been backed up yet.'}
    <button class="btn inline secondary" id="banner-backup" style="margin-left:6px">${connected ? 'Back up to Dropbox' : 'Set up backup'}</button></div>`;
}
function bindBanner() {
  const b = $('#banner-backup'); if (!b) return;
  b.addEventListener('click', async () => {
    if (!(await Backup.dropboxConnected())) return go('settings');
    try { await Backup.dropboxBackup(); toast('Backed up to Dropbox'); render(); } catch (e) { toast(e.message); }
  });
}

// ---------------- Entries ----------------
const SORTS = [['date-desc', 'Newest first'], ['date-asc', 'Oldest first'], ['amt-desc', 'Largest amount'], ['amt-asc', 'Smallest amount'],
  ['store', 'Store A–Z'], ['category', 'Category']];
const pref = (k, d) => { try { return localStorage.getItem('pref.' + k) || d; } catch { return d; } };
const setPref = (k, v) => { try { localStorage.setItem('pref.' + k, v); } catch { /* private mode */ } };

function sortEntries(list, by) {
  const byDate = (a, b) => b.date.localeCompare(a.date) || (b.created || 0) - (a.created || 0);
  const f = {
    'date-desc': byDate,
    'date-asc': (a, b) => -byDate(a, b),
    'amt-desc': (a, b) => b.amount - a.amount || byDate(a, b),
    'amt-asc': (a, b) => a.amount - b.amount || byDate(a, b),
    store: (a, b) => (a.merchant || '').localeCompare(b.merchant || '', undefined, { sensitivity: 'base' }) || byDate(a, b),
    category: (a, b) => catById(a.category).name.localeCompare(catById(b.category).name) || byDate(a, b),
  }[by] || byDate;
  return list.slice().sort(f);
}

function entryRow(e, showDate) {
  return `<div class="list-item" data-id="${esc(e.id)}">
    <span class="dot" style="background:${esc(catById(e.category).color)}"></span>
    <div class="grow"><div>${esc(e.merchant || catById(e.category).name)}${e.source === 'recurring' ? '<span class="tag">recurring</span>' : e.source === 'receipt' ? '<span class="tag">receipt</span>' : e.source === 'statement' ? '<span class="tag">card</span>' : ''}${isSaving(e.category) ? '<span class="tag" style="background:var(--save-soft);color:var(--save)">saving</span>' : ''}</div>
      <div class="muted small">${showDate ? fmtDay(e.date) + ' · ' : ''}${esc(catById(e.category).name)}${e.note ? ' · ' + esc(e.note) : ''}</div></div>
    <div class="amt">${fmtMoney(e.amount)}</div></div>`;
}

async function renderEntries() {
  setTop('Entries');
  const sortBy = pref('entrySort', 'date-desc');
  const all = (await DB.all('entries')).filter(e => monthKey(e.date) === S.month);
  const q = (S.search || '').toLowerCase();
  const list = sortEntries(all.filter(e => (!S.filterCat || e.category === S.filterCat) &&
    (!q || (e.merchant + ' ' + e.note + ' ' + catById(e.category).name).toLowerCase().includes(q))), sortBy);
  const total = list.reduce((s, e) => s + e.amount, 0);

  let body;
  if (!list.length) body = '<div class="empty">Nothing here.</div>';
  else if (sortBy.startsWith('date') || sortBy === 'category') {
    // grouped: by day for date sorts, by category (with subtotal) for category sort
    const groups = [];
    list.forEach(e => {
      const k = sortBy === 'category' ? e.category : e.date;
      let g = groups[groups.length - 1];
      if (!g || g.k !== k) groups.push(g = { k, items: [] });
      g.items.push(e);
    });
    body = groups.map(g => `<div class="day-h">${sortBy === 'category'
      ? esc(catById(g.k).name) + ' · ' + fmtMoney(g.items.reduce((s, e) => s + e.amount, 0)) : fmtDay(g.k)}</div>
      <div class="card" style="padding:0 14px">${g.items.map(e => entryRow(e, sortBy === 'category')).join('')}</div>`).join('');
  } else body = `<div class="card" style="padding:0 14px;margin-top:8px">${list.map(e => entryRow(e, true)).join('')}</div>`;

  view.innerHTML = `${monthNav()}
    <div class="row" style="margin-bottom:8px"><input id="search" placeholder="Search" value="${esc(S.search || '')}">
      <select id="fcat" style="max-width:45%" aria-label="Category"><option value="">All categories</option>${S.cats.map(c => `<option value="${esc(c.id)}" ${S.filterCat === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
    <div class="row between" style="margin-bottom:4px"><span class="muted small">${list.length} entries · ${fmtMoney(total)}</span>
      <select id="sortby" aria-label="Sort by" style="width:auto;padding:6px 8px;font-size:14px">${SORTS.map(([v, l]) => `<option value="${v}" ${v === sortBy ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    ${body}`;
  bindMonthNav();
  const s = $('#search');
  s.addEventListener('input', () => { S.search = s.value; clearTimeout(s._t); s._t = setTimeout(async () => { await renderEntries(); const n = $('#search'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); });
  $('#fcat').addEventListener('change', e => { S.filterCat = e.target.value || null; renderEntries(); });
  $('#sortby').addEventListener('change', e => { setPref('entrySort', e.target.value); renderEntries(); });
  $$('.list-item[data-id]', view).forEach(li => li.addEventListener('click', async () => {
    S.entriesScroll = window.scrollY; // come back to the same spot after editing
    go('add', { entry: await DB.get('entries', li.dataset.id) });
  }));
  if (S.restoreScroll != null) { const y = S.restoreScroll; S.restoreScroll = null; requestAnimationFrame(() => window.scrollTo(0, y)); }
}

// Return to the entries list where you left it.
function backToEntries() { S.restoreScroll = S.entriesScroll || 0; go('entries'); }

// ---------------- Add / edit ----------------
async function renderAdd() {
  const e = S.editEntry;
  const d = S.draft || {};
  setTop(e ? 'Edit expense' : 'Add expense', e ? '<button class="btn inline secondary" id="edit-back">Back</button>' : '');
  const cur = e || { date: d.date || todayISO(), amount: d.total ?? '', merchant: d.merchant || '', category: d.category || '', note: '' };
  view.innerHTML = `
    ${e ? '' : `<div class="card"><div class="scan-box" id="scanbox">
      <div><strong>Scan a receipt</strong></div><div class="muted small">Take a photo and the amount, date and store are filled in for you. Reading happens on your phone.</div>
      <div class="grid2" style="margin-top:10px">
        <button class="btn inline" id="btn-camera">Take photo</button><button class="btn inline secondary" id="btn-library">Choose photo</button></div>
      <input type="file" accept="image/*" capture="environment" id="cam" hidden><input type="file" accept="image/*" id="lib" hidden>
      <div class="progress" id="ocrprog" hidden><i></i></div><div class="muted small" id="ocrstatus"></div>
      ${d.thumb ? `<img src="${d.thumb}" alt="Receipt">` : ''}
      ${d.text ? `<details><summary>Text read from receipt</summary><pre class="ocr">${esc(d.text)}</pre></details>` : ''}
    </div></div>`}
    <div class="card">
      <label for="amount">Amount</label>
      <input id="amount" type="text" inputmode="decimal" placeholder="0.00" value="${cur.amount !== '' ? esc(Number(cur.amount).toFixed(2)) : ''}">
      <label for="merchant">Where / what</label>
      <input id="merchant" list="merchants" autocomplete="off" placeholder="e.g. Kroger, Electric bill" value="${esc(cur.merchant)}">
      <datalist id="merchants"></datalist>
      <label>Category <span id="autocat" class="tag" hidden>auto</span></label>
      <div class="chips" id="cats">${S.cats.map(c => `<button class="chip ${cur.category === c.id ? 'sel' : ''}" data-id="${esc(c.id)}">${esc(c.name)}</button>`).join('')}</div>
      <div class="grid2"><div><label for="date">Date</label><input id="date" type="date" value="${esc(cur.date)}"></div>
        <div><label for="note">Note</label><input id="note" value="${esc(cur.note)}" placeholder="Optional"></div></div>
      ${e ? '' : `<label class="row" style="margin-top:14px;color:var(--text)"><input type="checkbox" id="isrec"> Repeats (fixed expense)</label>
        <div id="recopts" hidden><label for="freq">How often</label>${freqSelect('monthly')}</div>`}
      ${e && e.receipt ? `<details><summary>Receipt photo</summary><img class="thumb" src="${e.receipt}" alt="Receipt"></details>` : ''}
      <button class="btn" id="save">${e ? 'Save changes' : 'Save expense'}</button>
      ${e ? '<button class="btn danger" id="del">Delete</button>' : ''}
    </div>`;

  if (e) $('#edit-back').addEventListener('click', backToEntries);
  let category = cur.category, userPicked = !!(e && e.catSource === 'user');
  const setCat = (id, auto) => {
    category = id;
    $$('#cats .chip').forEach(c => c.classList.toggle('sel', c.dataset.id === id));
    $('#autocat').hidden = !auto;
  };
  $$('#cats .chip').forEach(c => c.addEventListener('click', () => { userPicked = true; setCat(c.dataset.id, false); }));
  const merchantIn = $('#merchant');
  const auto = () => { if (userPicked) return; const c = categorize(merchantIn.value, S.rules); if (c) setCat(c, true); };
  merchantIn.addEventListener('input', auto);
  if (!category && cur.merchant) auto();
  if (d.category && !e) $('#autocat').hidden = false;

  // merchant suggestions from history
  const names = [...new Set((await DB.all('entries')).map(x => x.merchant).filter(Boolean))].sort();
  $('#merchants').innerHTML = names.map(n => `<option value="${esc(n)}">`).join('');

  if (!e) {
    $('#isrec').addEventListener('change', ev => { $('#recopts').hidden = !ev.target.checked; });
    $('#btn-camera').addEventListener('click', () => $('#cam').click());
    $('#btn-library').addEventListener('click', () => $('#lib').click());
    ['#cam', '#lib'].forEach(sel => $(sel).addEventListener('change', ev => ev.target.files[0] && doScan(ev.target.files[0])));
  }

  $('#save').addEventListener('click', async () => {
    const amount = parseFloat($('#amount').value.replace(/[$,\s]/g, ''));
    if (!(amount > 0)) return toast('Enter an amount');
    if (!category) return toast('Pick a category');
    const merchant = merchantIn.value.trim();
    const date = $('#date').value || todayISO();
    const note = $('#note').value.trim();
    if (!e && $('#isrec').checked) {
      // Creates the recurring item; its first entry is generated for the start date.
      await DB.put('recurring', { id: uid(), name: merchant || catById(category).name, amount, category, note,
        frequency: $('#freq').value, startDate: date, nextDate: date });
      await runRecurring();
    } else {
      const entry = { ...(e || { id: uid(), created: Date.now(), source: S.draft ? 'receipt' : 'manual' }), amount, merchant, category, date, note,
        catSource: userPicked ? 'user' : 'auto' };
      if (!e && S.draft && S.draft.thumb) entry.receipt = S.draft.thumb;
      await DB.put('entries', entry);
    }
    let also = 0;
    if (merchant && userPicked) {
      await learnRule(merchant, category);
      if (e && e.category !== category) { // fix the same store's other entries too
        const key = compactName(merchant);
        const same = (await DB.all('entries')).filter(x => x.id !== e.id && x.catSource !== 'user' && x.category !== category && compactName(x.merchant) === key);
        same.forEach(x => { x.category = category; x.catSource = 'auto'; });
        if (same.length) await DB.putMany('entries', same);
        also = same.length;
      }
    }
    await reloadCache();
    Backup.changed();
    toast(also ? `Saved. Also moved ${also} other ${merchant} entr${also === 1 ? 'y' : 'ies'}.` : e ? 'Saved' : 'Expense added');
    S.month = monthKey(date);
    if (e) { S.month = monthKey(e.date) === monthKey(date) ? S.month : monthKey(date); backToEntries(); } else go('home');
  });
  if (e) $('#del').addEventListener('click', async () => {
    await DB.del('entries', e.id); Backup.changed(); toast('Deleted'); backToEntries();
  });
}

async function doScan(file) {
  const prog = $('#ocrprog'), status = $('#ocrstatus');
  prog.hidden = false; status.textContent = 'Loading reader (first time takes a moment)…';
  $$('#scanbox button').forEach(b => (b.disabled = true));
  try {
    const r = await Receipt.scan(file, p => { status.textContent = 'Reading receipt…'; prog.firstElementChild.style.width = Math.round(p * 100) + '%'; });
    const category = categorize(r.merchant, S.rules);
    S.draft = { ...r, category };
    renderAdd();
    toast(r.total ? 'Check the details, then save' : 'Could not find a total. Enter it below.');
  } catch (err) {
    console.error(err);
    status.textContent = 'Could not read that photo: ' + err.message;
    $$('#scanbox button').forEach(b => (b.disabled = false));
  }
}

const FREQS = [['weekly', 'Weekly'], ['biweekly', 'Every 2 weeks'], ['monthly', 'Monthly'], ['quarterly', 'Every 3 months'], ['yearly', 'Yearly']];
const freqSelect = sel => `<select id="freq">${FREQS.map(([v, l]) => `<option value="${v}" ${v === sel ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
const freqLabel = v => (FREQS.find(f => f[0] === v) || [, v])[1];
const monthlyEquivalent = r => r.amount * ({ weekly: 52 / 12, biweekly: 26 / 12, monthly: 1, quarterly: 1 / 3, yearly: 1 / 12 }[r.frequency] || 1);

// ---------------- Recurring ----------------
async function renderRecurring() {
  if (S.editRecurring) return renderRecurringForm(S.editRecurring);
  setTop('Recurring', '<button class="btn inline" id="newrec">＋ New</button>');
  const list = (await DB.all('recurring')).sort((a, b) => (a.nextDate || '').localeCompare(b.nextDate || ''));
  const monthly = list.filter(r => !r.paused).reduce((s, r) => s + monthlyEquivalent(r), 0);
  const cur = monthKey(todayISO());
  const backfillOptions = Array.from({ length: 12 }, (_, i) => shiftMonth(cur, i - 11));
  const stmt = (await DB.all('entries')).filter(e => e.source === 'statement').map(e => e.date).sort()[0];
  const backfillDefault = stmt ? monthKey(stmt) : shiftMonth(cur, -1);
  view.innerHTML = `<div class="card"><div class="muted small">Fixed costs, about per month</div><div class="big">${fmtMoney(monthly)}</div>
    <div class="muted small" style="margin-top:4px">These are added to your entries automatically on their due date.</div></div>
    ${list.length ? `<div class="card"><h2>Add bills for past months</h2>
      <div class="muted small">Fills in your monthly bills for earlier months, up to each bill's next due date. Bills already in your entries (same amount within 4 days, e.g. from a card statement) are skipped.</div>
      <div class="row" style="margin-top:8px"><label for="bf-from" style="margin:0;white-space:nowrap">Starting</label>
        <select id="bf-from">${backfillOptions.map(m => `<option value="${m}" ${m === backfillDefault ? 'selected' : ''}>${esc(monthLabel(m))}</option>`).join('')}</select></div>
      <button class="btn secondary" id="bf-go">Add past bills</button></div>` : ''}
    <div class="card" style="padding:0 14px">${list.length ? list.map(r => `
      <div class="list-item" data-id="${esc(r.id)}"><span class="dot" style="background:${esc(catById(r.category).color)}"></span>
        <div class="grow"><div>${esc(r.name)}${r.paused ? '<span class="tag">paused</span>' : ''}</div>
        <div class="muted small">${freqLabel(r.frequency)} · next ${r.nextDate ? fmtDay(r.nextDate) : '—'}</div></div>
        <div class="amt">${fmtMoney(r.amount)}</div></div>`).join('')
      : '<div class="empty">No recurring expenses yet.<br>Add your mortgage, utilities and subscriptions here.</div>'}</div>`;
  const bf = $('#bf-go');
  if (bf) bf.addEventListener('click', async () => {
    bf.disabled = true;
    const r = await backfillRecurring($('#bf-from').value);
    if (r.added) Backup.changed();
    toast(r.added ? `Added ${r.added} past bill${r.added === 1 ? '' : 's'}${r.skipped ? `, skipped ${r.skipped} already there` : ''}` : 'Nothing to add: those months are already covered');
    bf.disabled = false;
  });
  $('#newrec').addEventListener('click', () => { S.editRecurring = { id: null }; render(); });
  $$('.list-item', view).forEach(li => li.addEventListener('click', async () => { S.editRecurring = await DB.get('recurring', li.dataset.id); render(); }));
}

function renderRecurringForm(r) {
  const isNew = !r.id;
  setTop(isNew ? 'New recurring' : 'Edit recurring', '<button class="btn inline secondary" id="back">Back</button>');
  view.innerHTML = `<div class="card">
    <label for="rname">Name</label><input id="rname" value="${esc(r.name || '')}" placeholder="e.g. Mortgage">
    <label for="ramount">Amount</label><input id="ramount" inputmode="decimal" value="${r.amount != null ? r.amount.toFixed(2) : ''}" placeholder="0.00">
    <label for="rcat">Category</label><select id="rcat">${S.cats.map(c => `<option value="${esc(c.id)}" ${r.category === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
    <label for="freq">How often</label>${freqSelect(r.frequency || 'monthly')}
    <div class="grid2"><div><label for="rnext">${isNew ? 'First due date' : 'Next due date'}</label><input type="date" id="rnext" value="${esc(r.nextDate || todayISO())}"></div>
      <div><label for="rend">End date (optional)</label><input type="date" id="rend" value="${esc(r.endDate || '')}"></div></div>
    <p class="muted small">Tip: for bills that change each month (like electric), use a typical amount and edit the entry when the real bill arrives.</p>
    ${isNew ? '' : `<label class="row" style="color:var(--text)"><input type="checkbox" id="rpaused" ${r.paused ? 'checked' : ''}> Paused</label>`}
    <button class="btn" id="rsave">Save</button>
    ${isNew ? '' : '<button class="btn danger" id="rdel">Delete (keeps past entries)</button>'}</div>`;
  $('#back').addEventListener('click', () => { S.editRecurring = null; render(); });
  $('#rsave').addEventListener('click', async () => {
    const amount = parseFloat($('#ramount').value.replace(/[$,\s]/g, ''));
    const name = $('#rname').value.trim();
    if (!name || !(amount > 0)) return toast('Enter a name and amount');
    const next = $('#rnext').value || todayISO();
    const rec = { ...r, id: r.id || uid(), name, amount, category: $('#rcat').value, frequency: $('#freq').value,
      nextDate: next, endDate: $('#rend').value || null, paused: isNew ? false : $('#rpaused').checked };
    // the day-of-month anchor follows the next due date
    rec.startDate = (r.startDate && r.startDate.slice(8) === next.slice(8)) ? r.startDate : next;
    await DB.put('recurring', rec);
    const n = await runRecurring();
    Backup.changed();
    toast(n ? `Saved · added ${n} past-due entr${n === 1 ? 'y' : 'ies'}` : 'Saved');
    S.editRecurring = null; render();
  });
  if (!isNew) $('#rdel').addEventListener('click', async () => { await DB.del('recurring', r.id); Backup.changed(); S.editRecurring = null; toast('Deleted'); render(); });
}

// ---------------- Settings ----------------
async function renderSettings() {
  if (S.importRows) return renderImport();
  if (S.setup) return renderSetup();
  setTop('Settings');
  const connected = await Backup.dropboxConnected();
  const pending = await DB.getMeta('dbx_pending');
  const last = await DB.getMeta('lastBackup', 0);
  const persisted = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : false;
  const learned = S.rules.filter(r => r.learned).sort((a, b) => a.pattern.localeCompare(b.pattern));
  const custom = S.rules.filter(r => !r.learned);
  const income = await DB.getMeta('income', []);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;

  view.innerHTML = `
  ${standalone ? '' : `<div class="banner">To install on iPhone: in Safari tap Share, then <b>Add to Home Screen</b>. It then opens like an app and works offline.</div>`}
  <div class="card"><h2>Monthly budgets</h2>
    ${S.cats.map(c => `<div class="row cat-row"><input type="color" value="${esc(c.color)}" data-color="${esc(c.id)}" style="width:38px;height:34px;padding:2px">
      <input value="${esc(c.name)}" data-name="${esc(c.id)}" class="grow">
      <input inputmode="decimal" value="${c.budget ? c.budget : ''}" placeholder="$0" data-budget="${esc(c.id)}" style="width:90px">
      <button class="btn inline danger" data-delcat="${esc(c.id)}" aria-label="Delete ${esc(c.name)}">✕</button></div>
      <label class="row small" style="margin:-4px 0 6px 48px;color:var(--muted)"><input type="checkbox" data-saving="${esc(c.id)}" ${c.saving ? 'checked' : ''}> Counts as savings, not spending</label>`).join('')}
    <div class="row" style="margin-top:10px"><input id="newcat" placeholder="New category" class="grow"><button class="btn inline" id="addcat">Add</button></div>
    <div class="muted small" style="margin-top:8px">Spending budget: ${fmtMoney(S.cats.filter(c => !c.saving).reduce((s, c) => s + (+c.budget || 0), 0))} / month ·
      Savings goal: ${fmtMoney(S.cats.filter(c => c.saving).reduce((s, c) => s + (+c.budget || 0), 0))} / month</div>
  </div>

  <div class="card"><h2>Monthly income</h2>
    <div class="muted small">Take-home pay per month. Used to show what's left over.</div>
    ${income.map((i, n) => `<div class="row cat-row"><input value="${esc(i.name)}" data-iname="${n}" class="grow">
      <input inputmode="decimal" value="${(+i.amount).toFixed(2)}" data-iamt="${n}" style="width:110px">
      <button class="btn inline danger" data-idel="${n}" aria-label="Remove">✕</button></div>`).join('')}
    <button class="btn secondary" id="inc-add">Add income</button>
  </div>

  <div class="card"><h2>Load a setup code</h2>
    <div class="muted small">Paste a setup code to add budgets, recurring bills and income in one go. Nothing you already have is erased.</div>
    <textarea id="setupcode" rows="3" placeholder="EXP1:…" autocapitalize="off" autocomplete="off" style="margin-top:8px;font-size:13px"></textarea>
    <button class="btn secondary" id="setup-load">Review setup</button>
  </div>

  <div class="card"><h2>Import card statement</h2>
    <div class="muted small"><b>From screenshots:</b> in your card's app, open recent activity and take screenshots (scroll and take more as needed). Pick them all here.<br>
      <b>From a CSV file:</b> if the card's website offers a transactions download.<br>You review everything before it's added. Nothing is uploaded.</div>
    <div class="grid2"><button class="btn" id="imp-shots">Choose screenshots</button><button class="btn secondary" id="imp-csv">Choose CSV file</button></div>
    <input type="file" id="shotfiles" accept="image/*" multiple hidden><input type="file" id="csvfile" accept=".csv,text/csv,text/plain" hidden>
    <div class="muted small" id="shotstatus"></div>
  </div>

  <div class="card"><h2>Dropbox backup</h2>
    ${connected ? `<div class="small">Connected. Changes back up automatically to <b>Dropbox › Apps › (your app name)</b>. Save card statement PDFs in its <b>credit card statements</b> folder and they're picked up when you open the app.<br>
        <span class="muted">Last backup: ${last ? new Date(last).toLocaleString() : 'never'}</span></div>
      <div class="grid2"><button class="btn" id="dbx-now">Back up now</button><button class="btn secondary" id="dbx-restore">Restore from Dropbox</button></div>
      <button class="btn secondary" id="dbx-check">Check for new statements</button>
      <button class="btn danger" id="dbx-off">Disconnect</button>`
    : `<div class="small">One-time setup (about 5 minutes):
      <ol class="small" style="padding-left:18px">
        <li>On dropbox.com/developers/apps tap <b>Create app</b>. Choose <b>Scoped access</b> and <b>App folder</b>, and name it (e.g. "Ian Expenses").</li>
        <li>On the <b>Permissions</b> tab tick <b>files.metadata.read</b>, <b>files.content.write</b> and <b>files.content.read</b>, then Submit.</li>
        <li>On the <b>Settings</b> tab copy the <b>App key</b> and paste it below.</li></ol></div>
      <label for="appkey">App key</label><input id="appkey" autocapitalize="off" autocomplete="off" value="${esc(pending ? pending.appKey : '')}">
      <button class="btn" id="dbx-auth">Open Dropbox to approve</button>
      <label for="dbxcode">Paste the code Dropbox shows you</label><input id="dbxcode" autocapitalize="off" autocomplete="off">
      <button class="btn secondary" id="dbx-finish">Connect</button>`}
  </div>

  <div class="card"><h2>Backup files</h2>
    <div class="muted small">Save a copy anywhere. On iPhone, choose <b>Save to Files</b> then your Dropbox folder.</div>
    <button class="btn secondary" id="exp-json">Save full backup (.json)</button>
    <button class="btn secondary" id="exp-csv">Export spreadsheet (.csv)</button>
    <button class="btn secondary" id="imp-json">Restore from a backup file</button><input type="file" id="impfile" accept=".json,application/json" hidden>
    <div class="muted small" style="margin-top:8px">Storage: ${persisted ? 'protected from automatic clearing' : 'may be cleared by iOS if unused for weeks; keep backups on'}.</div>
  </div>

  <div class="card"><h2>Auto-categorize rules</h2>
    <div class="muted small">When you save an expense, the app remembers which category you chose for that store.</div>
    ${learned.length ? learned.map(r => `<div class="list-item"><div class="grow">"${esc(r.pattern)}"<div class="muted small">→ ${esc(catById(r.category).name)}</div></div>
      <button class="btn inline danger" data-delrule="${esc(r.id)}">✕</button></div>`).join('') : '<div class="muted small" style="margin-top:8px">None learned yet.</div>'}
    <details><summary>Add a keyword rule</summary>
      <label for="rkw">If the store name contains</label><input id="rkw" placeholder="e.g. duke energy">
      <label for="rcat2">Use category</label><select id="rcat2">${S.cats.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select>
      <button class="btn secondary" id="addrule">Add rule</button></details>
    <div class="muted small" style="margin-top:10px">Built-in list: ${BRAND_INDEX.length} stores and brands, plus hint words like "furniture" or "salon".</div>
    <button class="btn secondary" id="resort">Re-sort past entries</button>
    <div class="muted small">Re-checks entries you haven't categorized yourself.</div>
  </div>
  <div class="muted small" style="text-align:center;margin:20px 0">All data is stored only on this device.<br>Expenses v${APP_VERSION}</div>`;

  // budgets & categories
  const saveCat = async (id, patch) => { const c = S.cats.find(x => x.id === id); Object.assign(c, patch); await DB.put('categories', c); Backup.changed(); };
  $$('[data-budget]').forEach(i => i.addEventListener('change', async () => { await saveCat(i.dataset.budget, { budget: parseFloat(i.value.replace(/[$,\s]/g, '')) || 0 }); renderSettings(); }));
  $$('[data-saving]').forEach(i => i.addEventListener('change', async () => { await saveCat(i.dataset.saving, { saving: i.checked }); renderSettings(); }));
  $$('[data-name]').forEach(i => i.addEventListener('change', () => i.value.trim() && saveCat(i.dataset.name, { name: i.value.trim() })));
  $$('[data-color]').forEach(i => i.addEventListener('change', () => saveCat(i.dataset.color, { color: i.value })));
  $$('[data-delcat]').forEach(b => b.addEventListener('click', async () => {
    const id = b.dataset.delcat;
    if (id === 'other') return toast('"Other" is kept for moved entries');
    const used = (await DB.all('entries')).filter(e => e.category === id);
    if (!confirm(`Delete "${catById(id).name}"?${used.length ? ` Its ${used.length} entries move to Other.` : ''}`)) return;
    used.forEach(e => (e.category = 'other')); await DB.putMany('entries', used);
    const recs = (await DB.all('recurring')).filter(r => r.category === id); recs.forEach(r => (r.category = 'other')); await DB.putMany('recurring', recs);
    for (const r of S.rules.filter(r => r.category === id && r.learned)) await DB.del('rules', r.id);
    await DB.del('categories', id); await reloadCache(); Backup.changed(); renderSettings();
  }));
  $('#addcat').addEventListener('click', async () => {
    const name = $('#newcat').value.trim(); if (!name) return;
    await DB.put('categories', { id: uid(), name, budget: 0, color: '#' + Math.floor(Math.random() * 0xaaaaaa).toString(16).padStart(6, '0'), order: S.cats.length });
    await reloadCache(); Backup.changed(); renderSettings();
  });

  // rules
  $$('[data-delrule]').forEach(b => b.addEventListener('click', async () => { await DB.del('rules', b.dataset.delrule); await reloadCache(); Backup.changed(); renderSettings(); }));
  $('#addrule').addEventListener('click', async () => {
    const kw = normalizeMerchant($('#rkw').value); if (kw.length < 2) return toast('Enter a keyword');
    await DB.put('rules', { id: 'learned-' + kw, pattern: kw, category: $('#rcat2').value, learned: true });
    await reloadCache(); Backup.changed(); toast('Rule added'); renderSettings();
  });

  $('#resort').addEventListener('click', async () => {
    const n = await resortEntries(S.rules); if (n) Backup.changed();
    toast(n ? `Re-sorted ${n} entr${n === 1 ? 'y' : 'ies'}` : 'Everything is already sorted');
  });

  // file backups
  $('#exp-json').addEventListener('click', async () => {
    const r = await Backup.shareFile(`expenses-backup-${todayISO()}.json`, JSON.stringify(await Backup.snapshot()), 'application/json');
    if (r !== 'cancelled') { await DB.setMeta('lastBackup', Date.now()); await DB.setMeta('dirty', false); }
  });
  $('#exp-csv').addEventListener('click', async () => Backup.shareFile(`expenses-${todayISO()}.csv`, Backup.csv(await DB.all('entries'), S.cats), 'text/csv'));
  $('#imp-json').addEventListener('click', () => $('#impfile').click());
  $('#impfile').addEventListener('change', async ev => {
    const f = ev.target.files[0]; if (!f) return;
    if (!confirm('Replace all data on this phone with this backup?')) return;
    try { await Backup.restore(JSON.parse(await f.text())); await reloadCache(); toast('Backup restored'); go('home'); }
    catch (e) { toast(e.message); }
  });

  // income
  const saveIncome = async () => { await DB.setMeta('income', income); Backup.changed(); };
  $$('[data-iname]').forEach(i => i.addEventListener('change', () => { income[i.dataset.iname].name = i.value.trim() || 'Income'; saveIncome(); }));
  $$('[data-iamt]').forEach(i => i.addEventListener('change', () => { income[i.dataset.iamt].amount = parseFloat(i.value.replace(/[$,\s]/g, '')) || 0; saveIncome(); }));
  $$('[data-idel]').forEach(b => b.addEventListener('click', async () => { income.splice(+b.dataset.idel, 1); await saveIncome(); renderSettings(); }));
  $('#inc-add').addEventListener('click', async () => { income.push({ id: uid(), name: 'Income', amount: 0 }); await saveIncome(); renderSettings(); });

  // setup code
  $('#setup-load').addEventListener('click', () => {
    try { S.setup = Setup.decode($('#setupcode').value); renderSettings(); } catch (e) { toast(e.message); }
  });

  // statement import
  $('#imp-csv').addEventListener('click', () => $('#csvfile').click());
  $('#csvfile').addEventListener('change', async ev => {
    const f = ev.target.files[0]; if (!f) return;
    try { S.importRows = await Importer.analyze(await f.text(), S.rules); S.importEditable = false; S.importName = f.name; renderSettings(); }
    catch (e) { toast(e.message); }
  });

  $('#imp-shots').addEventListener('click', () => $('#shotfiles').click());
  $('#shotfiles').addEventListener('change', async ev => {
    const files = [...ev.target.files]; if (!files.length) return;
    const st = $('#shotstatus'); const texts = [];
    $$('#imp-shots, #imp-csv').forEach(b => (b.disabled = true));
    try {
      for (let i = 0; i < files.length; i++) {
        st.textContent = `Reading screenshot ${i + 1} of ${files.length}…`;
        texts.push(await Receipt.readText(files[i]));
      }
      const rows = await Importer.analyzeScreenshots(texts, S.rules);
      if (!rows.length) { st.textContent = 'No transactions found. Make sure amounts like $12.34 are visible.'; $$('#imp-shots, #imp-csv').forEach(b => (b.disabled = false)); return; }
      S.importRows = rows; S.importEditable = true; S.importName = files.length + ' screenshot' + (files.length > 1 ? 's' : ''); renderSettings();
    } catch (e) { st.textContent = 'Could not read screenshots: ' + e.message; $$('#imp-shots, #imp-csv').forEach(b => (b.disabled = false)); }
  });

  // dropbox
  if (connected) {
    $('#dbx-now').addEventListener('click', async ev => {
      ev.target.disabled = true;
      try { await Backup.dropboxBackup(); toast('Backed up to Dropbox'); renderSettings(); } catch (e) { toast(e.message); ev.target.disabled = false; }
    });
    $('#dbx-restore').addEventListener('click', async () => {
      if (!confirm('Replace all data on this phone with the latest Dropbox backup?')) return;
      try { await Backup.dropboxRestore(); await reloadCache(); toast('Restored from Dropbox'); go('home'); } catch (e) { toast(e.message); }
    });
    $('#dbx-off').addEventListener('click', async () => { await Backup.dropboxDisconnect(); renderSettings(); });
    $('#dbx-check').addEventListener('click', async ev => {
      ev.target.disabled = true;
      await checkStatements(true);
      if (S.newStatements && S.newStatements.length) go('home'); else { toast('No new statements'); ev.target.disabled = false; }
    });
  } else {
    $('#dbx-auth').addEventListener('click', async () => {
      const key = $('#appkey').value.trim(); if (!key) return toast('Paste your App key first');
      window.open(await Backup.dropboxAuthUrl(key), '_blank');
    });
    $('#dbx-finish').addEventListener('click', async ev => {
      const code = $('#dbxcode').value.trim(); if (!code) return toast('Paste the code from Dropbox');
      ev.target.disabled = true;
      try { await Backup.dropboxFinish(code); await Backup.dropboxBackup(); await Statements.ensureFolder(await Backup.dropboxToken()); toast('Dropbox connected and backed up'); renderSettings(); }
      catch (e) { toast(e.message); ev.target.disabled = false; if (await Backup.dropboxConnected()) setTimeout(renderSettings, 400); }
    });
  }
}

// ---------------- Statement import preview ----------------
function renderImport() {
  const rows = S.importRows;
  setTop('Review import', '<button class="btn inline secondary" id="imp-cancel">Cancel</button>');
  const draw = () => {
    const sel = rows.filter(r => !r.skip);
    view.innerHTML = `<div class="card"><div class="small muted">${esc(S.importName || '')}</div>
      <div class="big">${sel.length} of ${rows.length}</div><div class="muted small">will be added · ${fmtMoney(sel.reduce((s, r) => s + r.amount, 0))}.
      Payments, refunds and likely duplicates start unticked. Tick or untick anything, and fix categories here.</div>
      <button class="btn" id="imp-go" ${sel.length ? '' : 'disabled'}>Add ${sel.length} expenses</button>
      ${S.importFile ? '<button class="btn secondary" id="imp-skip">Skip this statement</button>' : ''}</div>
      <div class="card" style="padding:0 14px">${rows.map((r, i) => `
        <div class="list-item" style="align-items:flex-start;${r.skip ? 'opacity:.55' : ''}">
          <input type="checkbox" data-i="${i}" ${r.skip ? '' : 'checked'} style="margin-top:4px;width:22px;height:22px">
          <div class="grow">${S.importEditable ? `<input data-f="merchant" data-r="${i}" value="${esc(r.merchant)}" style="padding:6px 8px;font-size:15px">
            <div class="grid2" style="margin-top:6px"><input type="date" data-f="date" data-r="${i}" value="${esc(r.date)}" style="padding:6px 8px;font-size:14px">
              <input inputmode="decimal" data-f="amount" data-r="${i}" value="${r.amount.toFixed(2)}" style="padding:6px 8px;font-size:14px"></div>
            ${r.reason ? `<div class="muted small">${esc(r.reason)}</div>` : ''}`
          : `<div class="row between"><span>${esc(r.merchant)}</span><span class="amt">${fmtMoney(r.amount)}</span></div>
            <div class="muted small">${fmtDay(r.date)}${r.reason ? ' · ' + esc(r.reason) : ''}</div>`}
            <select data-c="${i}" style="margin-top:6px;padding:6px 8px;font-size:14px">${S.cats.map(c => `<option value="${esc(c.id)}" ${c.id === r.category ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
          </div></div>`).join('')}</div>`;
    $$('[data-i]', view).forEach(cb => cb.addEventListener('change', () => { rows[cb.dataset.i].skip = !cb.checked; draw(); }));
    $$('[data-f]', view).forEach(inp => inp.addEventListener('change', () => {
      const r = rows[inp.dataset.r], f = inp.dataset.f;
      if (f === 'amount') { const n = parseFloat(inp.value.replace(/[$,\s]/g, '')); if (n > 0) r.amount = n; }
      else if (f === 'date') { if (inp.value) r.date = inp.value; }
      else { r.merchant = inp.value.trim() || r.merchant; if (!r.userCat) { const c = categorize(r.merchant, S.rules); if (c) { r.category = c; draw(); } } }
      if (f === 'amount') draw();
    }));
    $$('[data-c]', view).forEach(s => s.addEventListener('change', () => { rows[s.dataset.c].category = s.value; rows[s.dataset.c].userCat = true; }));
    const sk = $('#imp-skip');
    if (sk) sk.addEventListener('click', async () => { await finishStatement(); S.importRows = null; toast('Statement skipped'); go('home'); });
    $('#imp-go').addEventListener('click', async () => {
      const sel = rows.filter(r => !r.skip);
      await DB.putMany('entries', sel.map(r => ({ id: uid(), created: Date.now(), source: 'statement', date: r.date, amount: r.amount,
        merchant: r.merchant, raw: r.raw, category: r.category, note: '', catSource: r.userCat ? 'user' : 'auto' })));
      for (const r of sel.filter(r => r.userCat)) await learnRule(r.merchant, r.category);
      await reloadCache(); Backup.changed();
      await finishStatement();
      S.importRows = null; toast(`Added ${sel.length} expenses`);
      if (sel.length) S.month = monthKey(sel[0].date);
      go('home');
    });
  };
  draw();
  $('#imp-cancel').addEventListener('click', () => { S.importRows = null; S.importFile = null; renderSettings(); });
}

async function finishStatement() {
  if (!S.importFile) return;
  await Statements.markDone(S.importFile);
  S.newStatements = (S.newStatements || []).filter(f => f.id !== S.importFile.id);
  S.importFile = null;
}

// ---------------- boot ----------------
const APP_VERSION = '1.7.0';
(async function boot() {
  await ensureDefaults();
  await reloadCache();
  if (await DB.getMeta('needsResort', false)) {
    const r = await resortEntries(S.rules);
    await DB.setMeta('needsResort', false);
    if (r) { Backup.changed(); setTimeout(() => toast(`Re-sorted ${r} past entr${r === 1 ? 'y' : 'ies'} with the new store list`), 800); }
  }
  const n = await runRecurring();
  if (n) { Backup.changed(); setTimeout(() => toast(`Added ${n} recurring expense${n === 1 ? '' : 's'}`), 300); }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  render();
  // Daily safety backup when the app is opened.
  const last = await DB.getMeta('lastBackup', 0);
  if (navigator.onLine && Date.now() - last > 86400000 && await DB.getMeta('dirty', false)) Backup.dropboxBackup().catch(() => {});
  checkStatements().then(() => { if (S.newStatements && S.newStatements.length && S.tab === 'home') render(); });
  if ('serviceWorker' in navigator) {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').then(reg => reg.update()).catch(() => {});
    // A new version was installed: reload once so it shows right away (not on the next open).
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloaded || S.tab === 'add' || S.importRows || S.setup) return;
      reloaded = true; location.reload();
    });
  }
  // Re-check recurring items when the app comes back to the foreground on a new day.
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible') return;
    const n = await runRecurring(); if (n) Backup.changed();
    const before = (S.newStatements || []).length;
    await checkStatements(true);
    if (n || (S.newStatements || []).length !== before) { if (!S.importRows) render(); }
  });
})();
