// Setup codes: a pasteable bundle of budgets, recurring bills and income ("EXP1:" + base64 JSON).
// Applying one only adds or updates; it never deletes anything.
const Setup = (() => {
  function decode(code) {
    const m = (code || '').trim().match(/^EXP1:([A-Za-z0-9+/=_-]+)$/);
    if (!m) throw new Error('That doesn\u2019t look like a setup code (it should start with EXP1:)');
    const b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    const d = JSON.parse(new TextDecoder().decode(bytes));
    if (!d || typeof d !== 'object') throw new Error('Setup code is damaged');
    return d;
  }

  function encode(d) {
    const bytes = new TextEncoder().encode(JSON.stringify(d));
    return 'EXP1:' + btoa(String.fromCharCode(...bytes));
  }

  async function apply(d) {
    const res = { categories: 0, budgets: 0, recurring: 0, income: 0 };
    const cats = await DB.all('categories');
    for (const c of d.categories || []) {
      if (!cats.some(x => x.id === c.id)) {
        const other = cats.find(x => x.id === 'other');
        await DB.put('categories', { id: c.id, name: c.name, color: c.color || '#64748b', budget: 0, saving: !!c.saving || c.id === 'savings', order: other ? (other.order ?? 99) - 0.5 : cats.length });
        res.categories++;
      }
    }
    const allCats = await DB.all('categories');
    for (const b of d.budgets || []) {
      const c = allCats.find(x => x.id === b.category);
      if (c) { c.budget = +b.amount; await DB.put('categories', c); res.budgets++; }
    }
    const existing = await DB.all('recurring');
    for (const r of d.recurring || []) {
      const same = existing.find(x => x.name.toLowerCase() === r.name.toLowerCase());
      const rec = { ...(same || { id: uid(), paused: false }), name: r.name, amount: +r.amount, category: r.category,
        frequency: r.frequency || 'monthly', note: r.note || '', startDate: r.startDate, nextDate: same ? same.nextDate : r.startDate };
      await DB.put('recurring', rec);
      res.recurring++;
    }
    if ((d.income || []).length) {
      const inc = await DB.getMeta('income', []);
      for (const i of d.income) {
        const same = inc.find(x => x.name.toLowerCase() === i.name.toLowerCase());
        if (same) same.amount = +i.amount; else inc.push({ id: uid(), name: i.name, amount: +i.amount });
      }
      await DB.setMeta('income', inc);
      res.income = d.income.length;
    }
    await runRecurring();
    return res;
  }

  return { decode, encode, apply };
})();
