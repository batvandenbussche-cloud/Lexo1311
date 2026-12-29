// Réunir deux états de la même fiche, venus de deux appareils ou d'une sauvegarde : rien de ce qui a été appris ne se perd.
const NUM = /^\d+$/, NOW = 2;
const flat = (x) => JSON.stringify(x, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
const AGENDA = ['due', 'h', 'k', 'kd', 's'], dayOf = (n) => new Date(n?.[0] || 0).getTime();
// les endroits difficiles d'un passage : wu dit quand ils ont changé. Qui n'en a jamais noté ne sait rien, et ne les efface pas chez l'autre
const spotsAt = (g) => g.wu || (g.w ? g.u || 0 : -1);
// le plus récent des deux ; à égalité, toujours le même, quel que soit l'appareil qui compare
const latest = (a, b, when) => { const x = when(a), y = when(b); return x !== y ? (x > y ? a : b) : flat(a) > flat(b) ? a : b; };

// Des progrès notés par une version plus ancienne de l'application. su : 0, une seule réussite suffisait ; 1, un passage était appris sans jamais être joué sans aide.
// o marque les passages de ce temps-là : la guide, qui connaît le morceau, dira s'ils étaient appris
export function markOld(c) {
  const su = c.su || 0;
  if (su >= NOW) return;
  for (const [k, g] of Object.entries(c)) {
    if (!NUM.test(k) || !g.done) continue;
    if (!su && !g.done.tempo) { g.done = {}; delete g.v; }
    if (g.due === undefined && Object.keys(g.done).length) g.o = 1;
  }
  c.su = NOW;
}

// un passage : toutes les étapes faites d'un côté ou de l'autre ; pour le reste, l'état le plus récent. Un passage appris le reste
function join(a, b) {
  const late = latest(a, b, (g) => g.u || 0), old = late === a ? b : a;
  const g = { ...old, ...late, done: { ...old.done, ...late.done }, t: Math.max(old.t || 0, late.t || 0) }, v = { ...old.v, ...late.v };
  const from = late.due !== undefined || old.due === undefined ? late : old;
  const take = (src, keys) => { for (const k of keys) { if (src[k] === undefined) delete g[k]; else g[k] = src[k]; } };
  if (Object.keys(v).length) g.v = v;
  take(latest(a, b, spotsAt), ['w', 'wu']); take(from, AGENDA); take(from === late ? late : {}, ['l']);
  if (g.due !== undefined) delete g.o;
  return g;
}

// a reçoit, sur place, ce que b a de plus. Rend vrai si a a changé
export function absorb(a, b) {
  const newer = (b.u || 0) > (a.u || 0);
  let got = newer, learned = false;
  if (newer) for (const [k, v] of Object.entries(b)) if (k !== 'stats' && k !== 'pct' && v !== undefined) a[k] = v;
  const s = (a.stats ??= {});
  for (const [k, v] of Object.entries(b.stats || {})) if (k !== 'coach' && (newer || s[k] === undefined)) { s[k] = v; got = true; }
  for (const [level, from] of Object.entries(b.stats?.coach || {})) {
    const all = (s.coach ??= {}), to = all[level], cut = (x) => x.cut || 0;
    if (!to) { all[level] = from; learned = true; continue; }
    if (level === 'avant' || cut(from) < cut(to)) continue; // un ancien découpage : ses passages ne correspondent plus
    if (cut(from) > cut(to)) { for (const k of Object.keys(to)) delete to[k]; Object.assign(to, from); learned = true; continue; }
    markOld(from); markOld(to);
    for (const [k, v] of Object.entries(from)) {
      if (!NUM.test(k)) { if (newer && !['s', 'k', 'n', 'su'].includes(k)) to[k] = v; continue; }
      if (!v.u && !v.wu && !v.w && !Object.keys(v.done || {}).length) continue;
      const g = to[k] ? join(to[k], v) : v;
      if (!to[k] || flat(g) !== flat(to[k])) { to[k] = g; learned = true; }
    }
    const done = [...new Set([...(to.s || []), ...(from.s || [])])].sort((x, y) => x - y);
    if (done.length > (to.s || []).length) { to.s = done; learned = true; }
    if ((from.k || 0) > (to.k || 0)) to.k = from.k;
    if (dayOf(from.n) > dayOf(to.n) || (from.n && dayOf(from.n) === dayOf(to.n) && from.n[1] > to.n[1])) to.n = from.n;
  }
  if (newer || learned) delete a.pct; // à recalculer
  return got || learned;
}
