// Bibliothèque : gardée sur l'appareil, et dans l'espace privé de la personne quand la page en offre un.
import { mergeCourse } from './course.js';
import { absorb } from './merge.js';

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
  const l = mem.get(s.id);
  if (!quiet) s.u = Math.max(Date.now(), (l?.u || 0) + 1); // toujours après ce qu'on avait, même si l'horloge d'un autre appareil avance
  if (!quiet && l && l !== s && !l.deleted && !s.deleted) absorb(s, l);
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
  return JSON.stringify({ lexo: 1, at: Date.now(), songs, days, course: prefs.get('course', null) });
}
// Reprend une sauvegarde : ses progrès s'ajoutent à ceux de l'appareil. Renvoie le nombre de morceaux où elle a apporté quelque chose.
export async function restore(text) {
  const j = JSON.parse(text);
  if (j?.lexo !== 1 || !Array.isArray(j.songs)) throw new Error('ce n’est pas une sauvegarde de Lexo Piano.');
  let n = 0;
  for (const { b64, ...r } of j.songs) {
    if (typeof r?.id !== 'string') continue;
    const l = mem.get(r.id), s = { ...r, stats: r.stats || {}, opt: r.opt || {}, ...(b64 ? { data: fromB64(b64) } : {}) };
    if (l && !l.deleted) { if (!absorb(l, s)) continue; await put(l); } else { await put(s, { quiet: true }); push(s); }
    n++;
  }
  const days = prefs.get('days', {});
  for (const [k, v] of Object.entries(j.days || {})) if (typeof v === 'number') days[k] = Math.max(days[k] || 0, v);
  prefs.set('days', days);
  if (j.course?.done) prefs.set('course', mergeCourse(prefs.get('course', null), j.course));
  return n;
}

// la fiche telle que l'espace privé peut la garder : une pochette trop lourde n'y va pas, une partition trop grosse reste sur l'appareil
function docOf({ data, ...rest }) {
  const doc = JSON.parse(JSON.stringify(rest));
  if (data) doc.b64 = toB64(data);
  if ((doc.b64?.length || 0) + (doc.cover?.length || 0) > 230000) { delete doc.cover; delete doc.coverAt; }
  return doc.b64?.length > 230000 ? null : doc;
}
// une seule écriture à la fois par morceau, regroupée
function push(s) {
  if (!col) return;
  clearTimeout(timers.get(s.id));
  timers.set(s.id, setTimeout(() => {
    const job = (queue.get(s.id) || Promise.resolve()).then(async () => {
      const doc = docOf(mem.get(s.id));
      if (doc) await col.doc(s.id).set(doc);
    }).catch(() => {});
    queue.set(s.id, job);
  }, 800));
}

// Branche l'espace privé et réunit les progrès de tous les appareils.
export async function connect(onChange) {
  if (!window.claude?.use) return;
  const [d, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]).catch(() => []);
  const uid = await user?.id?.();
  if (!d || !uid) return;
  const c = d.collection(`data/users/${uid}`);
  const merge = async (snap) => {
    let changed = false;
    const behind = new Set(); // les fiches que l'espace privé n'a pas encore en entier
    for (const x of snap.docs) {
      const text = JSON.stringify(x.data()), { b64, ...rest } = JSON.parse(text), r = { ...rest, id: x.id, ...(b64 ? { data: fromB64(b64) } : {}) }, l = mem.get(x.id), late = (l?.u || 0) > (r.u || 0);
      if (l && !l.deleted && !r.deleted) {
        const doc = docOf(l), more = doc && absorb(JSON.parse(text), doc), got = absorb(l, r);
        if (more) { behind.add(l.id); l.u = Math.max(l.u || 0, (r.u || 0) + 1); }
        if (got) { await put(l, { quiet: true }); changed = true; }
      } else if (late) behind.add(l.id);
      else if (!l || (l.u || 0) < (r.u || 0)) { await put(r, { quiet: true }); changed = true; }
    }
    if (!snap.metadata.fromCache) {
      col = c;
      const there = new Set(snap.docs.map((x) => x.id));
      for (const l of mem.values()) if (!there.has(l.id) || behind.has(l.id)) push(l);
    }
    if (changed) onChange();
  };
  c.onSnapshot((s) => { merge(s).catch(() => {}); }, () => { col = null; });
}

export const prefs = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('lexo.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('lexo.' + k, JSON.stringify(v)); } catch { /* stockage indisponible */ } },
};
