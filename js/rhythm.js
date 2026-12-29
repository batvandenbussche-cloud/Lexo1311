// Le rythme joué, comparé à celui de la partition, à la vitesse de la personne.
// Ce n'est jamais une faute : on montre ce qui a été joué à côté de ce qui est écrit, et on fait entendre les deux.
import { nameFr } from './song.js';

const LONG = 1.4, SHORT = 0.7, STOP = 2.4;  // écart, en proportion, avant d'en parler
const SLACK = 0.09;                          // et en secondes : en dessous, l'oreille ne l'entend pas
const sum = (l, k) => l.reduce((a, g) => a + g[k], 0);

// l'allure d'un extrait : combien de fois plus lent que le morceau. Un arrêt pour chercher une note ne compte pas
function paceOf(l) {
  let p = sum(l, 'got') / sum(l, 'want');
  for (let k = 0; k < 4; k++) {
    const keep = l.filter((g) => !(g.got > g.want * p * 1.8 && g.got - g.want * p > 0.5));
    if (keep.length < 3 || keep.length === l.length) break;
    l = keep; p = sum(l, 'got') / sum(l, 'want');
  }
  return p;
}
// la note qu'on nomme : la mélodie si elle est là, sinon la basse
const lead = (e) => { const r = e.notes.filter((n) => n.hand === 'R'), l = r.length ? r : e.notes; return l.reduce((a, n) => ((r.length ? n.midi > a.midi : n.midi < a.midi) ? n : a)); };

// log : une entrée par frappe, rendue par le moteur. Rend null s'il n'y a pas assez de notes sûres.
// { score : part des durées justes, gaps : les durées une à une, focus : l'endroit à montrer, ou null, drift : accélère ou ralentit }
export function compare(song, log) {
  const gaps = [];
  for (let i = 1; i < (log || []).length; i++) {
    const a = log[i - 1], b = log[i];
    if (a.at == null || b.at == null || !a.notes?.length || !b.notes?.length) continue;
    const want = song.toSec(b.beat) - song.toSec(a.beat), got = b.at - a.at;
    if (want < 0.03 || got <= 0) continue;
    gaps.push({ i, a, b, want, got, m: a.notes[0].m, sure: !b.wrong && !b.aid && !(b.doubt >= 2) });
  }
  const sure = gaps.filter((g) => g.sure);
  if (sure.length < 6) return null;
  sure.forEach((g, k) => { g.pace = paceOf(sure.slice(Math.max(0, k - 5), k + 6)); });
  for (const g of sure) {
    const due = g.want * g.pace, d = g.got - due;
    g.dev = g.got / due;
    g.kind = g.dev > STOP && d > 0.5 ? 'stop' : g.dev > LONG && d > SLACK ? 'long' : g.dev < SHORT && -d > SLACK ? 'short' : 'ok';
  }
  const third = Math.floor(sure.length / 3), start = paceOf(sure.slice(0, third)), end = paceOf(sure.slice(-third)), turn = end / start;
  return {
    gaps, pace: paceOf(sure), score: Math.round(100 * sure.filter((g) => g.kind === 'ok').length / sure.length),
    focus: worst(gaps), drift: sure.length < 12 ? null : turn < 0.72 ? 'fast' : turn > 1.4 ? 'slow' : null,
  };
}

// L'erreur de rythme la plus nette. Celle qui revient plusieurs fois l'emporte : c'est une habitude, pas un accident
function worst(gaps) {
  // une durée toute seule, entre deux notes cherchées, ne se compare à rien
  const known = (g, i) => g?.sure && g.i === i && g.kind !== 'stop';
  const found = [], off = (g) => g?.sure && (g.kind === 'long' || g.kind === 'short');
  gaps.forEach((g, k) => {
    const h = gaps[k + 1], next = h && h.sure && g.sure && h.i === g.i + 1 && g.kind !== 'stop' && h.kind !== 'stop' ? h : null;
    if (next && (off(g) || off(next))) {
      const w = g.want / next.want, p = g.got / next.got, v = Math.abs(Math.log(p / w));
      if (w >= 1.45 && p < w * 0.66) found.push({ type: 'flat1', key: `a${w.toFixed(1)}`, v, k, w, p });
      else if (w <= 0.69 && p > w / 0.66) found.push({ type: 'flat2', key: `b${w.toFixed(1)}`, v, k, w, p });
      else if (w > 0.85 && w < 1.18 && (p > 1.7 || p < 0.59)) found.push({ type: 'uneven', key: `u${p > 1}`, v, k, w, p });
    }
    if (off(g) && (known(gaps[k - 1], g.i - 1) || known(h, g.i + 1))) found.push({ type: g.kind, key: g.kind, v: Math.abs(Math.log(g.dev)) * 0.8, k });
  });
  if (!found.length) return null;
  const total = new Map();
  for (const f of found) total.set(f.key, (total.get(f.key) || 0) + f.v);
  const [key] = [...total].sort((x, y) => y[1] - x[1])[0], same = found.filter((f) => f.key === key), top = same.reduce((x, y) => (y.v > x.v ? y : x));
  const g = gaps[top.k];
  return { ...top, m: g.m, times: same.length, text: tell(top, g, gaps[top.k + 1]) };
}

const TIMES = [[1.5, 'une fois et demie plus longtemps que'], [2, 'deux fois plus longtemps que'], [3, 'trois fois plus longtemps que'], [4, 'quatre fois plus longtemps que']];
const times = (w) => TIMES.find(([v]) => Math.abs(v / w - 1) < 0.08)?.[1] || (w > 4 ? 'bien plus longtemps que' : 'plus longtemps que');
function tell(f, g, h) {
  const a = nameFr(lead(g.a)), b = nameFr(lead(g.b)), one = a === b ? `le premier ${a}` : `le ${a}`, two = a === b ? 'le second' : `le ${b}`, at = `Mesure ${g.m + 1} : `;
  const how = f.p > 0.75 && f.p < 1.35 ? 'Tu les joues presque pareil.' : 'La différence ne s’entend pas assez.';
  if (f.type === 'flat1') return `${at}${one} dure ${times(f.w)} ${two}${a === b ? '' : ' qui suit'}. ${how}`;
  if (f.type === 'flat2') return `${at}${two} dure ${times(1 / f.w)} ${one}${a === b ? '' : ' juste avant'}. ${how}`;
  if (f.type === 'uneven') return `${at}${one} et ${two} durent autant l’un que l’autre. ${f.p > 1 ? `Tu t’attardes sur ${one}.` : `Tu passes trop vite sur ${one}.`}`;
  void h;
  return f.type === 'short' ? `${at}tiens ${one} plus longtemps avant de jouer la suite.` : `${at}la note qui suit ${one} arrive trop tard.`;
}

// L'extrait à montrer : quelques durées autour de l'erreur. Largeurs dans la même unité, ramenées à l'allure de la personne
const AROUND = 3;
export function extract(cmp) {
  const f = cmp?.focus;
  if (!f) return null;
  let a = f.k, z = f.k + (f.type === 'long' || f.type === 'short' ? 0 : 1);
  // on s'arrête là où la personne a cherché une note : ce temps-là n'est pas du rythme
  const ok = (g, i) => g?.sure && g.i === i && g.kind !== 'stop';
  for (let k = 0; k < AROUND; k++) { if (ok(cmp.gaps[a - 1], cmp.gaps[a].i - 1)) a--; if (ok(cmp.gaps[z + 1], cmp.gaps[z].i + 1)) z++; }
  const l = cmp.gaps.slice(a, z + 1), pace = sum(l, 'got') / sum(l, 'want');
  return { list: l, pace, cells: l.map((g) => ({ name: nameFr(lead(g.a)), hand: lead(g.a).hand, want: g.want * pace, got: g.got, bad: g.kind === 'long' || g.kind === 'short' })) };
}
// Ce qu'il faut faire entendre : { at, midi, dur, vel }. mine : comme la personne l'a joué ; sinon, comme c'est écrit, à la même allure
export function sound(x, mine) {
  const l = x.list, on = [...l.map((g) => g.a), l[l.length - 1].b], out = [];
  let t = 0, end = 0;
  on.forEach((e, k) => {
    for (const n of e.notes) { const dur = Math.max(0.12, (n.end - n.t) * x.pace); out.push({ at: t, midi: n.midi, dur, vel: n.vel || 80 }); end = Math.max(end, t + Math.min(dur, 1.2)); }
    if (l[k]) t += mine ? l[k].got : l[k].want * x.pace;
  });
  // très lent : on resserre les deux versions de la même façon
  const q = Math.min(1, 9 / t);
  return { notes: out.map((n) => ({ ...n, at: n.at * q, dur: n.dur * q })), length: end * q };
}
