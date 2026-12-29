// Réunir deux états de la même fiche, venus de deux appareils ou d'une sauvegarde : rien de ce qui a été appris ne se perd.
const NUM = /^\d+$/, NOW = 2; // NOW : la façon actuelle de noter les progrès (su)
const flat = (x) => JSON.stringify(x, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
const AGENDA = ['due', 'h', 'k', 'kd', 's'], dayOf = (n) => new Date(n?.[0] || 0).getTime();
// les endroits difficiles d'un passage : wu dit quand ils ont changé. Qui n'en a jamais noté ne sait rien, et ne les efface pas chez l'autre
const spotsAt = (g) => g.wu || (g.w ? g.u || 0 : -1);
// le plus récent des deux ; à égalité, toujours le même, quel que soit l'appareil qui compare
const latest = (a, b, when) => { const x = when(a), y = when(b); return x !== y ? (x > y ? a : b) : flat(a) > flat(b) ? a : b; };
const used = (g) => !!(g && (g.u || g.wu || g.w || Object.keys(g.done || {}).length)), some = (d) => Object.entries(d || {}).some(([k, g]) => NUM.test(k) && used(g));

// un passage : toutes les étapes faites d'un côté ou de l'autre ; pour le reste, l'état le plus récent. Un passage appris le reste
export function join(a, b) {
  const late = latest(a, b, (g) => g.u || 0), old = late === a ? b : a;
  const g = { ...old, ...late, done: { ...old.done, ...late.done }, t: Math.max(old.t || 0, late.t || 0) }, v = { ...old.v, ...late.v };
  const from = late.due !== undefined || old.due === undefined ? late : old;
  const take = (src, keys) => { for (const k of keys) { if (src[k] === undefined) delete g[k]; else g[k] = src[k]; } };
  if (Object.keys(v).length) g.v = v;
  take(latest(a, b, spotsAt), ['w', 'wu']); take(from, AGENDA); take(from === late ? late : {}, ['l']);
  return g;
}
// su 0 : une seule réussite suffisait, même note après note. Les passages en cours sont à consolider
export function firm(d) { if (!d.su) for (const [k, g] of Object.entries(d)) if (NUM.test(k) && g.done && !g.done.tempo) { g.done = {}; delete g.v; } }
// Des passages notés par une version plus ancienne de l'application attendent à part, dans before : la guide, qui connaît le morceau,
// dira lesquels étaient appris. Ils y restent tels quels : si un autre appareil les renvoie, on les reconnaît
function lift(d) {
  if ((d.su || 0) >= NOW) return false;
  const old = {};
  firm(d);
  for (const k of Object.keys(d)) if (NUM.test(k)) { if (used(d[k])) old[k] = d[k]; delete d[k]; }
  if (some(old)) d.before = old;
  d.su = NOW;
  return true;
}
// deux suites de passages : x se complète, sur place. Rend vrai si x y a gagné
function mix(x, y) {
  let got = false;
  for (const [k, v] of Object.entries(y)) if (NUM.test(k) && used(v)) { const g = used(x[k]) ? join(x[k], v) : v; if (flat(g) !== flat(x[k])) { x[k] = g; got = true; } }
  return got;
}

// a reçoit, sur place, ce que b a de plus (b ne sert plus ensuite). Rend vrai si a a changé
export function absorb(a, b) {
  const newer = (b.u || 0) > (a.u || 0), s = (a.stats ??= {}), level = a.opt?.level;
  let got = newer, learned = false;
  if (newer) for (const [k, v] of Object.entries(b)) if (!['stats', 'pct', 'cover', 'coverAt'].includes(k) && v !== undefined) a[k] = v;
  // la pochette : le dernier choix. Une fiche sans pochette ne dit rien : elle était peut-être trop lourde pour l'espace privé
  const at = a.coverAt || 0, bt = b.coverAt || 0;
  if (b.cover !== undefined && b.cover !== a.cover && (a.cover === undefined || bt > at || (bt === at && newer))) { a.cover = b.cover; if (bt) a.coverAt = bt; else delete a.coverAt; got = true; }
  for (const [k, v] of Object.entries(b.stats || {})) if (k !== 'coach' && (newer || s[k] === undefined)) { got ||= flat(s[k]) !== flat(v); s[k] = v; }
  const from = b.stats?.coach || {}, to = (s.coach ??= {}), cut = (x) => x.cut || 0;
  for (const lv of new Set([...Object.keys(to), ...Object.keys(from)])) {
    const x = to[lv], y = from[lv];
    if (lv === 'avant') { if (!x) to[lv] = y; continue; }
    if (!y) continue;
    if (!x) { to[lv] = y; learned = true; continue; }
    if (cut(y) < cut(x)) continue; // un ancien découpage : ses passages ne correspondent plus
    if (cut(y) > cut(x)) { for (const k of Object.keys(x)) delete x[k]; Object.assign(x, y); learned = true; continue; }
    if (flat(x) === flat(y)) continue;
    if (lift(x)) learned = true;
    lift(y);
    if (mix(x, y)) learned = true;
    if (y.before && mix(x.before ??= {}, y.before)) learned = true;
    if (newer) for (const [k, v] of Object.entries(y)) if (!NUM.test(k) && !['s', 'k', 'n', 'su', 'cut', 'before'].includes(k)) x[k] = v;
    const done = [...new Set([...(x.s || []), ...(y.s || [])])].sort((p, q) => p - q);
    if (done.length > (x.s || []).length) { x.s = done; learned = true; }
    if ((y.k || 0) > (x.k || 0)) x.k = y.k;
    if (dayOf(y.n) > dayOf(x.n) || (y.n && dayOf(y.n) === dayOf(x.n) && y.n[1] > x.n[1])) x.n = y.n;
  }
  if (learned || a.opt?.level !== level) delete a.pct; // à recalculer : il dépend de ce que chacun a appris
  return got || learned;
}
