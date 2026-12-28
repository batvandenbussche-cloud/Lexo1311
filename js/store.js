// Bibliothèque : gardée sur l'appareil, et dans l'espace privé de la personne quand la page en offre un.

let db = null, col = null;
const mem = new Map(), timers = new Map(), queue = new Map();
const wrap = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

export async function open() {
  try {
    const r = indexedDB.open('lexo-piano', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('songs', { keyPath: 'id' });
    db = await Promise.race([wrap(r), new Promise((_, no) => setTimeout(() => no(new Error('délai')), 3000))]);
    for (const s of await wrap(st('readonly').getAll())) mem.set(s.id, s);
    navigator.storage?.persist?.().catch(() => {});
  } catch { db = null; }
}
const st = (mode) => db.transaction('songs', mode).objectStore('songs');

export const all = () => [...mem.values()].filter((s) => !s.deleted);
export const get = (id) => mem.get(id);

// Garde toujours le morceau en mémoire ; renvoie false si l'appareil refuse de l'enregistrer.
export async function put(s, { quiet = false } = {}) {
  if (!quiet) s.u = Date.now();
  mem.set(s.id, s);
  if (!quiet) push(s);
  if (!db) return !!col;
  try { await wrap(st('readwrite').put(s)); return true; } catch { return !!col; }
}
export const del = (id) => put({ id, deleted: true });

const toB64 = (buf) => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;

// Sauvegarde à emporter : partitions, pochettes et progrès dans un seul fichier.
export function backup() {
  const songs = [...mem.values()].filter((s) => !s.deleted).map(({ data, ...r }) => (data ? { ...r, b64: toB64(data) } : r)), days = prefs.get('days', {});
  return JSON.stringify({ lexo: 1, at: Date.now(), songs, days });
}
// Reprend une sauvegarde : pour chaque morceau, la version la plus récente gagne. Renvoie le nombre de morceaux repris.
export async function restore(text) {
  const j = JSON.parse(text);
  if (j?.lexo !== 1 || !Array.isArray(j.songs)) throw new Error('ce n’est pas une sauvegarde de Lexo Piano.');
  let n = 0;
  for (const { b64, ...r } of j.songs) {
    if (typeof r?.id !== 'string') continue;
    const l = mem.get(r.id);
    if (l && !l.deleted && (l.u || 0) >= (r.u || 0)) continue;
    const s = { ...r, stats: r.stats || {}, opt: r.opt || {}, ...(b64 ? { data: fromB64(b64) } : {}) };
    await put(s, { quiet: true }); push(s); n++;
  }
  const days = prefs.get('days', {});
  for (const [k, v] of Object.entries(j.days || {})) if (typeof v === 'number') days[k] = Math.max(days[k] || 0, v);
  prefs.set('days', days);
  return n;
}

// une seule écriture à la fois par morceau, regroupée
function push(s) {
  if (!col) return;
  clearTimeout(timers.get(s.id));
  timers.set(s.id, setTimeout(() => {
    const job = (queue.get(s.id) || Promise.resolve()).then(async () => {
      const { data, ...rest } = mem.get(s.id);
      const doc = JSON.parse(JSON.stringify(rest));
      if (data) doc.b64 = toB64(data);
      if ((doc.b64?.length || 0) + (doc.cover?.length || 0) > 230000) delete doc.cover;
      if (doc.b64?.length > 230000) return; // trop gros : reste sur l'appareil
      await col.doc(s.id).set(doc);
    }).catch(() => {});
    queue.set(s.id, job);
  }, 800));
}

// Branche l'espace privé et fusionne : la version la plus récente gagne.
export async function connect(onChange) {
  if (!window.claude?.use) return;
  const [d, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]).catch(() => []);
  const uid = await user?.id?.();
  if (!d || !uid) return;
  const c = d.collection(`data/users/${uid}`);
  const merge = async (snap) => {
    let changed = false;
    const seen = new Set();
    for (const x of snap.docs) {
      seen.add(x.id);
      const r = x.data(), l = mem.get(x.id);
      if (l && (l.u || 0) >= (r.u || 0)) continue;
      const { b64, ...rest } = JSON.parse(JSON.stringify(r));
      await put({ ...rest, id: x.id, ...(b64 ? { data: fromB64(b64) } : {}) }, { quiet: true });
      changed = true;
    }
    if (!snap.metadata.fromCache) {
      col = c;
      for (const l of mem.values()) { const r = snap.docs.find((x) => x.id === l.id)?.data(); if (!r || (l.u || 0) > (r.u || 0)) push(l); }
    }
    if (changed) onChange();
  };
  c.onSnapshot((s) => { merge(s).catch(() => {}); }, () => { col = null; });
}

export const prefs = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('lexo.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('lexo.' + k, JSON.stringify(v)); } catch { /* stockage indisponible */ } },
};
