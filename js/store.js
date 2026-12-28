// Bibliothèque locale : les fichiers et les progrès restent sur l'appareil.

let db = null;
const mem = new Map();

const wrap = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

export async function open() {
  try {
    const r = indexedDB.open('lexo-piano', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('songs', { keyPath: 'id' });
    db = await wrap(r);
    navigator.storage?.persist?.().catch(() => {});
  } catch { db = null; }
  return !!db;
}
const st = (mode) => db.transaction('songs', mode).objectStore('songs');
export const all = async () => (db ? wrap(st('readonly').getAll()) : [...mem.values()]);
export const put = async (s) => (db ? wrap(st('readwrite').put(s)) : void mem.set(s.id, s));
export const del = async (id) => (db ? wrap(st('readwrite').delete(id)) : void mem.delete(id));

export const prefs = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('lexo.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('lexo.' + k, JSON.stringify(v)); } catch { /* stockage indisponible */ } },
};
