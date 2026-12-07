// META SHOP CLIP AI — IndexedDB database of captured products with daily sales snapshots.
/* global MSCProducts */
(function (root) {
  const DB = 'msc-products', ST = 'items';
  let dbp = null;
  function db() {
    if (!dbp) dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(ST, { keyPath: 'id' });
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  function req2p(r) { return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
  async function putMany(products, source, day) {
    const X = root.MSCProducts;
    day = day || X.dayKey();
    const d = await db();
    const t = d.transaction(ST, 'readwrite');
    const s = t.objectStore(ST);
    let added = 0, updated = 0;
    for (const p of products || []) {
      if (!p || !p.id) continue;
      const prev = await req2p(s.get(p.id));
      const rec = X.pruneHistory(X.upsertRecord(prev, p, day, source), 90);
      s.put(rec);
      prev ? updated++ : added++;
    }
    await new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); });
    return { added, updated };
  }
  async function all() { const d = await db(); return req2p(d.transaction(ST).objectStore(ST).getAll()); }
  async function get(id) { const d = await db(); return req2p(d.transaction(ST).objectStore(ST).get(String(id))); }
  async function del(id) { const d = await db(); return req2p(d.transaction(ST, 'readwrite').objectStore(ST).delete(String(id))); }
  async function clear() { const d = await db(); return req2p(d.transaction(ST, 'readwrite').objectStore(ST).clear()); }
  root.MSCProductDB = { putMany, all, get, del, clear };
})(self);
