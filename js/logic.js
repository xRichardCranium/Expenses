// Business logic: defaults, dates, auto-categorization, recurring expenses.

const DEFAULT_CATEGORIES = [
  { id: 'mortgage', name: 'Mortgage / Rent', budget: 0, color: '#0f766e' },
  { id: 'utilities', name: 'Utilities', budget: 0, color: '#2563eb' },
  { id: 'groceries', name: 'Groceries', budget: 0, color: '#16a34a' },
  { id: 'dining', name: 'Dining Out', budget: 0, color: '#ea580c' },
  { id: 'fun', name: 'Fun', budget: 0, color: '#db2777' },
  { id: 'transport', name: 'Gas & Transport', budget: 0, color: '#7c3aed' },
  { id: 'shopping', name: 'Shopping', budget: 0, color: '#ca8a04' },
  { id: 'subscriptions', name: 'Subscriptions', budget: 0, color: '#0891b2' },
  { id: 'health', name: 'Health', budget: 0, color: '#dc2626' },
  { id: 'insurance', name: 'Insurance', budget: 0, color: '#475569' },
  { id: 'other', name: 'Other', budget: 0, color: '#78716c' },
];

// Built-in keyword rules. Learned rules (from your own entries) take priority.
const DEFAULT_RULES = [
  ['mortgage|home loan|loan servicing|rocket mortgage|rent payment', 'mortgage'],
  ['electric|energy|power|water|sewer|gas company|natural gas|utility|comcast|xfinity|spectrum|verizon|at&t|t-mobile|internet|trash|waste', 'utilities'],
  ['kroger|safeway|whole foods|trader joe|aldi|publix|wegmans|heb|h-e-b|albertsons|food lion|giant|stop & shop|sprouts|costco|sam\'s club|market|grocery', 'groceries'],
  ['starbucks|mcdonald|chipotle|subway|wendy|burger|pizza|taco|cafe|coffee|restaurant|grill|bar & |doordash|uber eats|grubhub|dunkin|panera|chick-fil-a|diner|bistro|kitchen', 'dining'],
  ['amc|cinema|theater|theatre|ticketmaster|stubhub|steam|playstation|xbox|nintendo|bowling|golf|museum|concert|brewery', 'fun'],
  ['shell|chevron|exxon|mobil|bp |sunoco|marathon|valero|speedway|wawa|sheetz|circle k|uber|lyft|parking|toll|transit|fuel|gas station', 'transport'],
  ['amazon|target|walmart|best buy|home depot|lowe\'s|lowes|ikea|tj maxx|marshalls|old navy|macy', 'shopping'],
  ['netflix|spotify|hulu|disney\+|hbo|max\.com|apple\.com|icloud|youtube|audible|patreon|prime video|paramount', 'subscriptions'],
  ['cvs|walgreens|rite aid|pharmacy|clinic|dental|dentist|doctor|hospital|optometr|medical', 'health'],
  ['geico|state farm|allstate|progressive|insurance|liberty mutual|usaa', 'insurance'],
].map(([pattern, category], i) => ({ id: 'default-' + i, pattern, category, learned: false }));

// ---------- dates & money ----------
const pad = n => String(n).padStart(2, '0');
const toISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayISO = () => toISO(new Date());
const parseISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const monthKey = iso => iso.slice(0, 7);
const monthLabel = key => { const [y, m] = key.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }); };
const shiftMonth = (key, delta) => { const [y, m] = key.split('-').map(Number); const d = new Date(y, m - 1 + delta, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const daysInMonth = (y, m0) => new Date(y, m0 + 1, 0).getDate();
const fmtMoney = n => (n || 0).toLocaleString(undefined, { style: 'currency', currency: 'USD' });
const fmtDay = iso => parseISO(iso).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

// ---------- auto-categorization ----------
const normalizeMerchant = s => (s || '').toLowerCase().replace(/[#*]\s*\d+/g, ' ').replace(/\d{3,}/g, ' ').replace(/[^a-z0-9&'.+\- ]/g, ' ').replace(/\s+/g, ' ').trim();

function categorize(merchant, rules) {
  const m = normalizeMerchant(merchant);
  if (!m) return null;
  // learned rules first (exact phrase contained), longest pattern wins
  const learned = rules.filter(r => r.learned && m.includes(r.pattern)).sort((a, b) => b.pattern.length - a.pattern.length);
  if (learned.length) return learned[0].category;
  for (const r of rules.filter(r => !r.learned)) {
    try { if (new RegExp(r.pattern, 'i').test(' ' + m + ' ')) return r.category; } catch { /* bad user pattern */ }
  }
  return null;
}

// Remember merchant → category when the user saves an entry.
async function learnRule(merchant, category) {
  const key = normalizeMerchant(merchant).split(' ').slice(0, 3).join(' ');
  if (key.length < 3 || !category) return;
  const id = 'learned-' + key;
  await DB.put('rules', { id, pattern: key, category, learned: true });
}

// ---------- recurring ----------
function nextOccurrence(r, fromISO) {
  const d = parseISO(fromISO);
  if (r.frequency === 'weekly') { d.setDate(d.getDate() + 7); return toISO(d); }
  if (r.frequency === 'biweekly') { d.setDate(d.getDate() + 14); return toISO(d); }
  const months = r.frequency === 'yearly' ? 12 : r.frequency === 'quarterly' ? 3 : 1;
  const day = Number(r.startDate.slice(8, 10));
  const target = new Date(d.getFullYear(), d.getMonth() + months, 1);
  target.setDate(Math.min(day, daysInMonth(target.getFullYear(), target.getMonth())));
  return toISO(target);
}

// Create entries for any recurring expense whose due date has arrived.
async function runRecurring() {
  const list = await DB.all('recurring');
  const today = todayISO();
  let created = 0;
  for (const r of list) {
    if (r.paused) continue;
    let next = r.nextDate || r.startDate;
    const newEntries = [];
    let guard = 0;
    while (next <= today && (!r.endDate || next <= r.endDate) && guard++ < 400) {
      newEntries.push({ id: uid(), date: next, amount: r.amount, merchant: r.name, category: r.category,
        note: r.note || '', source: 'recurring', recurringId: r.id, created: Date.now() });
      next = nextOccurrence(r, next);
    }
    if (newEntries.length) {
      await DB.putMany('entries', newEntries);
      r.nextDate = next;
      await DB.put('recurring', r);
      created += newEntries.length;
    }
  }
  return created;
}

async function ensureDefaults() {
  const cats = await DB.all('categories');
  if (!cats.length) await DB.putMany('categories', DEFAULT_CATEGORIES.map((c, i) => ({ ...c, order: i })));
  const rules = await DB.all('rules');
  if (!rules.some(r => !r.learned)) await DB.putMany('rules', DEFAULT_RULES);
}
