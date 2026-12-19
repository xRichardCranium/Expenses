// Backups: full JSON export/import, CSV export, and Dropbox (direct from the phone, no server).
const Backup = (() => {
  const DATA_STORES = ['entries', 'categories', 'recurring', 'rules'];

  async function snapshot() {
    const out = { app: 'expenses', version: 1, exportedAt: new Date().toISOString() };
    for (const s of DATA_STORES) out[s] = await DB.all(s);
    out.income = await DB.getMeta('income', []);
    return out;
  }

  async function restore(data) {
    if (!data || data.app !== 'expenses' || !Array.isArray(data.entries)) throw new Error('That file is not an Expenses backup');
    for (const s of DATA_STORES) {
      await DB.clear(s);
      if (Array.isArray(data[s])) await DB.putMany(s, data[s]);
    }
    if (Array.isArray(data.income)) await DB.setMeta('income', data.income);
  }

  function csv(entries, cats) {
    const name = id => (cats.find(c => c.id === id) || {}).name || id;
    const esc = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const rows = [['Date', 'Merchant', 'Category', 'Amount', 'Note', 'Source']];
    entries.slice().sort((a, b) => a.date.localeCompare(b.date))
      .forEach(e => rows.push([e.date, e.merchant, name(e.category), e.amount.toFixed(2), e.note, e.source]));
    return rows.map(r => r.map(esc).join(',')).join('\n');
  }

  // iPhone: opens the Share sheet so you can "Save to Files" → Dropbox. Elsewhere: downloads.
  async function shareFile(filename, text, mime) {
    const file = new File([text], filename, { type: mime });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: filename }); return 'shared'; }
      catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file); a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return 'downloaded';
  }

  // ---------- Dropbox (OAuth PKCE, code copy/paste, no redirect needed) ----------
  const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  async function dropboxAuthUrl(appKey) {
    const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
    const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    await DB.setMeta('dbx_pending', { appKey, verifier });
    const p = new URLSearchParams({ client_id: appKey, response_type: 'code', code_challenge: challenge,
      code_challenge_method: 'S256', token_access_type: 'offline' });
    return 'https://www.dropbox.com/oauth2/authorize?' + p;
  }

  async function dropboxFinish(code) {
    const pending = await DB.getMeta('dbx_pending');
    if (!pending) throw new Error('Start by tapping "Open Dropbox to approve"');
    const r = await fetch('https://api.dropboxapi.com/oauth2/token', {
      method: 'POST',
      body: new URLSearchParams({ code: code.trim(), grant_type: 'authorization_code', code_verifier: pending.verifier, client_id: pending.appKey }),
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error_description || 'Dropbox did not accept that code');
    await DB.setMeta('dbx', { appKey: pending.appKey, refresh: j.refresh_token, access: j.access_token, expires: Date.now() + (j.expires_in - 60) * 1000 });
    await DB.setMeta('dbx_pending', null);
  }

  async function dropboxToken() {
    const dbx = await DB.getMeta('dbx');
    if (!dbx) return null;
    if (dbx.access && dbx.expires > Date.now()) return dbx.access;
    const r = await fetch('https://api.dropboxapi.com/oauth2/token', {
      method: 'POST',
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: dbx.refresh, client_id: dbx.appKey }),
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error_description || 'Dropbox sign-in expired. Connect again in Settings.');
    dbx.access = j.access_token; dbx.expires = Date.now() + (j.expires_in - 60) * 1000;
    await DB.setMeta('dbx', dbx);
    return dbx.access;
  }

  async function dropboxUpload(path, text, token) {
    const r = await fetch('https://content.dropboxapi.com/2/files/upload', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/octet-stream',
        'Dropbox-API-Arg': JSON.stringify({ path, mode: 'overwrite', mute: true }) },
      body: new Blob([text]),
    });
    if (!r.ok) throw new Error(await dropboxError(r, 'upload'));
  }

  // Writes /expenses-latest.json and a dated copy /history/expenses-YYYY-MM-DD.json in the app's Dropbox folder.
  async function dropboxBackup() {
    const token = await dropboxToken();
    if (!token) return false;
    const text = JSON.stringify(await snapshot());
    await dropboxUpload('/expenses-latest.json', text, token);
    await dropboxUpload('/history/expenses-' + todayISO() + '.json', text, token);
    await DB.setMeta('lastBackup', Date.now());
    await DB.setMeta('dirty', false);
    return true;
  }

  async function dropboxRestore() {
    const token = await dropboxToken();
    if (!token) throw new Error('Dropbox is not connected');
    const r = await fetch('https://content.dropboxapi.com/2/files/download', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Dropbox-API-Arg': JSON.stringify({ path: '/expenses-latest.json' }) },
    });
    if (!r.ok) throw new Error(r.status === 409 ? 'No backup found in Dropbox yet' : await dropboxError(r, 'restore'));
    await restore(await r.json());
  }

  // Turn Dropbox's error reply into a plain explanation.
  async function dropboxError(r, what) {
    const t = await r.text().catch(() => '');
    if (/scope/i.test(t)) return 'Dropbox permissions are missing. In the Dropbox app console, tick files.metadata.read, files.content.write and files.content.read, tap Submit, then Disconnect and connect again here.';
    if (r.status === 401) return 'Dropbox sign-in expired. Disconnect and connect again in Settings.';
    return `Dropbox ${what} failed (${r.status})${t ? ': ' + t.slice(0, 200) : ''}`;
  }

  async function dropboxDisconnect() { await DB.setMeta('dbx', null); }
  async function dropboxConnected() { return !!(await DB.getMeta('dbx')); }

  // Called after every change: backs up to Dropbox a few seconds later, if connected.
  let timer;
  function changed() {
    DB.setMeta('dirty', true);
    clearTimeout(timer);
    timer = setTimeout(() => { if (navigator.onLine) dropboxBackup().catch(e => console.warn(e)); }, 4000);
  }

  return { snapshot, restore, csv, shareFile, dropboxAuthUrl, dropboxFinish, dropboxBackup, dropboxRestore,
    dropboxDisconnect, dropboxConnected, dropboxToken, changed };
})();
