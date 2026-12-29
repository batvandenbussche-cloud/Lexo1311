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

// --- réunir deux états de la même fiche, venus de deux appareils ou d'une sauvegarde -------------------------
const flat = (x) => JSON.stringify(x, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
const AGENDA = ['due', 'h', 'k', 'kd', 's'], dayOf = (n) => new Date(n?.[0] || 0).getTime();
// un passage : toutes les étapes faites d'un côté ou de l'autre ; pour le reste, l'état le plus récent. Un passage appris le reste
function join(old, late) {
  const g = { ...old, ...late, done: { ...old.done, ...late.done }, t: Math.max(old.t || 0, late.t || 0) }, v = { ...old.v, ...late.v }, from = late.due !== undefined || old.due === undefined ? late : old;
  if (Object.keys(v).length) g.v = v;
  for (const k of ['w', 'l']) if (!(k in late)) delete g[k];
  for (const k of AGENDA) { if (from[k] === undefined) delete g[k]; else g[k] = from[k]; }
  if (from !== late) delete g.l;
  return g;
}
// a reçoit, sur place, ce que b a de plus : rien de ce qui a été appris ne se perd. Rend vrai si a a changé
export function absorb(a, b) {
  const newer = (b.u || 0) > (a.u || 0);
  let got = newer, learned = false;
  if (newer) for (const [k, v] of Object.entries(b)) if (k !== 'stats' && v !== undefined) a[k] = v;
  const s = (a.stats ??= {});
  for (const [k, v] of Object.entries(b.stats || {})) if (k !== 'coach' && (newer || s[k] === undefined)) { s[k] = v; got = true; }
  for (const [level, from] of Object.entries(b.stats?.coach || {})) {
    const all = (s.coach ??= {}), to = all[level], cut = (x) => x.cut || 0;
    if (!to) { all[level] = from; learned = true; continue; }
    if (level === 'avant' || cut(from) < cut(to)) continue; // un ancien découpage : ses passages ne correspondent plus
    if (cut(from) > cut(to)) { for (const k of Object.keys(to)) delete to[k]; Object.assign(to, from); learned = true; continue; }
    for (const [k, v] of Object.entries(from)) {
      if (!/^\d+$/.test(k)) { if (newer && !['s', 'k', 'n', 'su'].includes(k)) to[k] = v; continue; }
      if (!v.u && !Object.keys(v.done || {}).length) continue;
      const g = !to[k] ? v : (v.u || 0) > (to[k].u || 0) ? join(to[k], v) : join(v, to[k]);
      if (!to[k] || flat(g) !== flat(to[k])) { to[k] = g; learned = true; }
    }
    const done = [...new Set([...(to.s || []), ...(from.s || [])])].sort((x, y) => x - y);
    if (done.length > (to.s || []).length) { to.s = done; learned = true; }
    if ((from.k || 0) > (to.k || 0)) to.k = from.k;
    if (dayOf(from.n) > dayOf(to.n) || (from.n && dayOf(from.n) === dayOf(to.n) && from.n[1] > to.n[1])) to.n = from.n;
  }
  if (learned) delete a.pct; // à recalculer
  return got || learned;
}

// Garde toujours le morceau en mémoire ; renvoie false si l'appareil refuse de l'enregistrer.
export async function put(s, { quiet = false } = {}) {
  if (!quiet) s.u = Date.now();
  const l = mem.get(s.id);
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
  return JSON.stringify({ lexo: 1, at: Date.now(), songs, days });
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
        const more = absorb(JSON.parse(text), l), got = absorb(l, r);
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
