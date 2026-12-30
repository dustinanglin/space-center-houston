// Photos: shrink on the phone, then wait in a queue that survives a reload until there is signal.
const mem = new Map(); let dbp;
const open = () => dbp ||= new Promise((ok, no) => {
  const r = indexedDB.open('jsc713', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('outbox', { keyPath: 'cid' });
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function store(mode, fn) {
  const db = await open();
  return new Promise((ok, no) => { const t = db.transaction('outbox', mode), q = fn(t.objectStore('outbox')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); });
}
// Memory is the backup when the browser refuses storage.
export const queue = {
  async add(item) { mem.set(item.cid, item); try { await store('readwrite', s => s.put(item)); } catch {} },
  async all() { let a = []; try { a = await store('readonly', s => s.getAll()); } catch {} const seen = new Set(a.map(x => x.cid)); return [...a, ...[...mem.values()].filter(x => !seen.has(x.cid))]; },
  async remove(cid) { mem.delete(cid); try { await store('readwrite', s => s.delete(cid)); } catch {} },
  async clear() { mem.clear(); try { await store('readwrite', s => s.clear()); } catch {} },
};

export const newCid = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');

/** Returns a JPEG data URL small enough to send on a weak connection. Location data in the original is dropped. */
export async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url;
    await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('unreadable')); });
    let out;
    for (const [side, q] of [[1280, 0.72], [960, 0.6], [640, 0.5]]) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      out = c.toDataURL('image/jpeg', q); c.width = c.height = 0;
      if (out.length < 700000) break;
    }
    if (!out.startsWith('data:image/jpeg;base64,/9j/')) throw new Error('unreadable');
    return out;
  } finally { URL.revokeObjectURL(url); }
}

// ---------- showing photos ----------
const shown = new Map(), loading = new Set();
/** The picture's address once it is on this device, or '' while it loads. A failed download is tried again, then `ready` redraws the page. */
export function photoUrl(code, id, ready) {
  const key = `${code}/${id}`;
  if (!shown.has(key) && !loading.has(key)) { loading.add(key); load(key, ready); }
  return shown.get(key) || '';
}
async function load(key, ready) {
  for (let n = 0; n < 12 && !shown.has(key); n++) {
    if (n) await new Promise(r => setTimeout(r, Math.min(15000, 1000 * 2 ** n)));
    const c = new AbortController(), t = setTimeout(() => c.abort(), 45000);
    try { const r = await fetch('api/photo/' + key, { signal: c.signal }); if (r.ok) shown.set(key, URL.createObjectURL(await r.blob())); } catch {}
    clearTimeout(t);
  }
  loading.delete(key); if (shown.has(key)) ready();
}
