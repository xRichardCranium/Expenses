// Minimal IndexedDB wrapper. All data stays on this device.
const DB = (() => {
  const NAME = 'expenses-db';
  const VERSION = 1;
  const STORES = ['entries', 'categories', 'recurring', 'rules', 'meta'];
  let dbp;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(NAME, VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const s of STORES) {
          if (!db.objectStoreNames.contains(s)) {
            db.createObjectStore(s, { keyPath: s === 'meta' ? 'key' : 'id' });
          }
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbp;
  }

  async function tx(store, mode, fn) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const t = db.transaction(store, mode);
      const s = t.objectStore(store);
      let result;
      Promise.resolve(fn(s)).then(r => { result = r; });
      t.oncomplete = () => resolve(result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  }
  const wrap = req => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });

  return {
    STORES,
    all: store => tx(store, 'readonly', s => wrap(s.getAll())),
    get: (store, key) => tx(store, 'readonly', s => wrap(s.get(key))),
    put: (store, obj) => tx(store, 'readwrite', s => { s.put(obj); }),
    putMany: (store, arr) => tx(store, 'readwrite', s => { arr.forEach(o => s.put(o)); }),
    del: (store, key) => tx(store, 'readwrite', s => { s.delete(key); }),
    clear: store => tx(store, 'readwrite', s => { s.clear(); }),
    async getMeta(key, fallback = null) {
      const r = await this.get('meta', key);
      return r ? r.value : fallback;
    },
    setMeta(key, value) { return this.put('meta', { key, value }); },
  };
})();

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
