// Le guide : découpe le morceau en passages, repère les répétitions, choisit la prochaine étape.
// Un passage s'apprend sur plusieurs jours : les notes d'abord, l'écran allumé, puis il revient, de plus en plus tard.
// En option, pour les profs ou pour retenir par cœur : l'aide de l'écran s'efface, un peu plus à chaque révision.
import { beatUnit } from './song.js';
import { firm, join } from './merge.js';

const signature = (song, m) => `${m.num}/${m.den}|` + song.notes.filter((n) => n.m === m.i).map((n) => `${n.hand}${n.midi}@${Math.round((n.beat - m.beat) * 24)}`).sort().join(' ');

export function makePassages(song) {
  const sig = song.measures.map((m) => signature(song, m)), n = sig.length;
  // une quinzaine de secondes par passage : assez pour une vraie phrase, sans dépasser ce qu'on retient d'un coup
  const steps = new Set(song.notes.map((x) => Math.round(x.t * 25))).size / n, sec = song.duration / n;
  const len = [2, 4, 8, 16].reduce((a, l) => (l * steps > 130 ? a : Math.abs(Math.log(l * sec / 15)) < Math.abs(Math.log(a * sec / 15)) ? l : a), 2);
  const min = Math.max(2, len / 2), out = [];
  // une reprise : le plus long bout identique à un passage déjà découpé
  const twinAt = (i) => {
    let best = null;
    for (const p of out) if (p.same === null) for (let o = 0; p.a + o <= p.b; o++) {
      let l = 0; while (i + l < n && p.a + o + l <= p.b && sig[i + l] === sig[p.a + o + l]) l++;
      if (l >= Math.min(min, 4) && l >= min && (!best || l > best.l)) best = { p, off: o, l };
    }
    return best;
  };
  // une phrase se termine quand la mélodie se pose, et une nouvelle commence souvent comme la précédente
  const tune = (i, whole) => { const m = song.measures[i]; return song.notes.filter((x) => x.m === i && x.hand === 'R').map((x) => `${whole ? x.midi : ''}@${Math.round((x.beat - m.beat) * 12)}`).join(' '); };
  const breath = (c) => { // c : première mesure du passage suivant
    const m = song.measures[c - 1], last = song.notes.filter((x) => x.m === c - 1 && x.hand === 'R').pop();
    return last ? Math.min(1, (m.beat + m.len - last.beat) / m.len) : 1;
  };
  const cut = (i) => {
    let best = Math.min(n, i + len), top = -9;
    for (let c = i + min; c <= Math.min(n, i + len + min); c++) {
      const l = c - i, m = song.measures[c], p = song.measures[c - 1];
      const change = m && (m.num !== p.num || m.den !== p.den || m.fifths !== p.fifths), again = m && twinAt(c);
      const v = breath(c) + (m && tune(c, true) && tune(c, true) === tune(i, true) ? 1 : m && tune(c) === tune(i) ? 0.4 : 0) + (l % 4 === 0 ? 0.5 : l % 2 === 0 ? 0.2 : 0) + (change ? 2 : 0) + (again ? 1.5 : 0) + (c === n ? 1 : 0) - Math.abs(l - len) / len * 2;
      if (v > top + 1e-6) { top = v; best = c; }
      if (change) break;
    }
    return n - best < min && !twinAt(best) && n - i <= len * 2 ? n : best; // pas de petit bout orphelin à la fin
  };
  for (let i = 0; i < n;) {
    const twin = twinAt(i), b = (twin ? i + twin.l : cut(i)) - 1;
    out.push({ i: out.length, a: i, b, same: twin ? twin.p.i : null, off: twin ? twin.off : 0 });
    i = b + 1;
  }
  for (const p of out) {
    const has = (h) => song.notes.some((x) => x.hand === h && x.m >= p.a && x.m <= p.b);
    p.R = has('R'); p.L = has('L');
    p.nR = onsets(song, p, 'R'); p.nL = onsets(song, p, 'L');
  }
  // une main identique, note pour note, à celle d'un passage déjà appris
  const line = (i, h) => { const m = song.measures[i]; return `${m.num}/${m.den}|` + song.notes.filter((x) => x.m === i && x.hand === h).map((x) => `${x.midi}@${Math.round((x.beat - m.beat) * 24)}`).sort().join(' '); };
  const lines = { R: sig.map((_, i) => line(i, 'R')), L: sig.map((_, i) => line(i, 'L')) };
  for (const p of out) for (const h of ['R', 'L']) p[`know${h}`] = p.R && p.L && out.some((q) => q.i < p.i && q.same === null && q.b - q.a >= p.b - p.a && lines[h].slice(p.a, p.b + 1).every((x, k) => x === lines[h][q.a + k]));
  for (const p of out) p.few = out.length < 6;
  // difficulté : notes à la seconde, plus un peu pour les accords et les sauts
  for (const p of out) {
    const inP = song.notes.filter((x) => x.m >= p.a && x.m <= p.b), z = song.measures[p.b];
    p.sec = Math.max(0.5, song.toSec(z.beat + z.len) - song.measures[p.a].t);
    p.load = inP.length / p.sec + inP.filter((x) => x.alter).length / p.sec * 0.15;
  }
  const loads = out.map((p) => p.load).sort((a, b) => a - b), at = (q) => loads[Math.floor((loads.length - 1) * q)];
  for (const p of out) p.hard = out.length < 4 || p.load < 3 ? 0 : p.load >= at(0.85) ? 2 : p.load >= at(0.5) ? 1 : 0;
  for (const p of out) {
    if (p.same !== null) continue;
    const a = p.R && p.L && pick(song, p, 'meet'), b = p.R && p.L && pick(song, p, 'light');
    p.meet = a && a.good ? a.n : 0; p.light = b && b.good ? b.n : 0; p.main = b ? b.full : null; p.tap = swing(song, p);
  }
  return out;
}

// --- les deux mains en douceur --------------------------------------------------------------------
// frappes d'un passage, dans l'ordre : ce que joue chaque main au même instant
function strokes(song, p) {
  const on = [];
  for (const n of song.notes) {
    if (n.m < p.a) continue;
    if (n.m > p.b) break;
    let o = on[on.length - 1];
    if (!o || n.beat - o.beat > 0.04) on.push((o = { beat: n.beat, m: n.m, R: [], L: [] }));
    o[n.hand].push(n);
  }
  return on;
}
const near0 = (x) => Math.abs(x - Math.round(x)) < 0.04;
// 'meet' : seulement les notes où les deux mains se retrouvent. 'light' : une main en entier, et l'essentiel de l'autre, sur les temps.
// Rend { ids, n : nombre de frappes, good : ça vaut la peine d'en faire une étape, full : la main jouée en entier }
export function pick(song, p, step) {
  const on = strokes(song, p), ids = new Set(), add = (l) => l.forEach((n) => ids.add(n.id));
  if (step === 'meet') {
    const both = on.filter((o) => o.R.length && o.L.length);
    both.forEach((o) => { add(o.R); add(o.L); });
    return { ids, n: both.length, good: both.length >= 4 && both.length <= on.length * 0.7, full: null };
  }
  // la main gauche se réduit d'abord ; si elle est déjà simple, c'est la droite. Sur chaque temps, sinon un temps sur deux, sinon le début des mesures
  let best = null;
  for (const hand of ['L', 'R']) {
    const mine = on.filter((o) => o[hand].length);
    for (const wide of [1, 2, 0]) {
      const kept = mine.filter((o) => { const m = song.measures[o.m], x = (o.beat - m.beat) / beatUnit(m); return Math.abs(x) < 0.04 || (wide && (wide === 1 || near0(m.len / beatUnit(m) / 2)) && near0(x / wide)); });
      const good = kept.length >= 3 && kept.length <= mine.length * 0.6 && mine.length - kept.length >= 4;
      if (!best || good) best = { hand, kept, good };
      if (good) break;
    }
    if (best.good) break;
  }
  const other = best.hand === 'L' ? 'R' : 'L';
  for (const o of on) add(o[other]);
  for (const o of best.kept) ids.add(o[best.hand].reduce((x, y) => ((best.hand === 'L' ? y.midi < x.midi : y.midi > x.midi) ? y : x)).id);
  return { ids, n: on.filter((o) => o[other].length || best.kept.includes(o)).length, good: best.good, full: other };
}
// Le rythme de la mélodie est-il délicat ? Durées qui changent sans cesse, notes à contretemps, valeurs pointées ou en trois. Rend la main à taper, ou null
const weight = (m, q) => { const u = beatUnit(m), y = q / u, k = u === 1.5 ? 3 : 2; return Math.abs(q) < 0.04 || q > m.len - 0.04 ? 4 : near0(y) ? 3 : near0(y * k) ? 2 : near0(y * k * 2) ? 1 : 0; };
function swing(song, p) {
  const h = p.R ? 'R' : 'L', on = strokes(song, p).filter((o) => o[h].length), gap = on.slice(1).map((o, i) => o.beat - on[i].beat), n = gap.length;
  if (n < 7 || on.length / p.sec > 5) return null; // trop vite pour une seule touche
  let off = 0;
  gap.forEach((d, i) => { const m = song.measures[on[i].m], q = on[i].beat - m.beat, u = beatUnit(m), g = u / (u === 1.5 ? 6 : 4); let top = 0; for (let z = Math.floor(q / g + 1.01) * g; z < q + d - 0.04; z += g) top = Math.max(top, weight(m, z)); if (top > weight(m, q) && d >= g * 1.4) off++; });
  const change = gap.slice(1).filter((d, i) => Math.abs(Math.log(d / gap[i])) > 0.14).length / (n - 1), odd = gap.filter((d) => !(Math.abs(Math.log2(d) - Math.round(Math.log2(d))) < 0.08)).length / n;
  const kinds = new Set(gap.map((d) => Math.round(d * 24))).size;
  return change + 1.6 * off / n + 0.4 * odd >= 0.75 && (kinds >= 3 || off / n >= 0.3) ? h : null;
}
const onsets = (song, p, h) => new Set(song.notes.filter((x) => (h === 'both' || x.hand === h) && x.m >= p.a && x.m <= p.b).map((x) => Math.round(x.t * 25))).size;

export const STEPS = {
  listen: { name: 'Écouter', go: 'Écouter le passage', why: 'Pour l’avoir dans l’oreille avant de jouer.', tip: 'Écoute et suis des yeux. Rien à jouer.' },
  R: { name: 'Main droite, note à note', short: 'Main droite', hand: 'R', go: 'Apprendre la main droite', why: 'Sans vitesse : je t’attends à chaque note.', tip: 'Main droite, notes roses. Prends ton temps, je t’attends.' },
  Rt: { name: 'Main droite, plus fluide', short: 'Droite, fluide', hand: 'R', flow: true, go: 'Main droite, plus fluide', why: 'Les notes avancent à ta vitesse, et je t’attends toujours.', tip: 'Main droite, un peu plus fluide. Je t’attends toujours à chaque note.' },
  L: { name: 'Main gauche, note à note', short: 'Main gauche', hand: 'L', go: 'Apprendre la main gauche', why: 'Sans vitesse : je t’attends à chaque note.', tip: 'Main gauche, notes bleues. Prends ton temps, je t’attends.' },
  Lt: { name: 'Main gauche, plus fluide', short: 'Gauche, fluide', hand: 'L', flow: true, go: 'Main gauche, plus fluide', why: 'Les notes avancent à ta vitesse, et je t’attends toujours.', tip: 'Main gauche, un peu plus fluide. Je t’attends toujours à chaque note.' },
  meet: { name: 'Les rendez-vous des deux mains', short: 'Rendez-vous', go: 'Les rendez-vous des deux mains', why: 'Seulement les notes où les deux mains tombent ensemble.', tip: 'Joue seulement les notes où les deux mains tombent ensemble. Les notes grises attendront.' },
  light: { name: 'Une main, et l’essentiel de l’autre', short: 'L’essentiel', go: 'Une main, et l’essentiel de l’autre', why: 'Une main en entier, et seulement les notes principales de l’autre.', tip: 'Une main en entier, et seulement les notes principales de l’autre. Les notes grises attendront.' },
  both: { name: 'Les deux mains', go: 'Assembler les deux mains', why: 'Sans vitesse : je t’attends à chaque note.', tip: 'Les deux mains ensemble. Je t’attends à chaque note.' },
  tap: { name: 'Taper le rythme', short: 'Le rythme', flow: true, go: 'Taper le rythme', why: 'Sur une seule touche, à ta vitesse, pour sentir les notes longues et les courtes.', tip: 'Tape seulement le rythme, sur une seule touche. Je t’attends à chaque note.' },
  tempo: { name: 'Plus fluide', flow: true, go: 'Jouer plus fluide', why: 'Les notes avancent à ta vitesse, et je t’attends toujours.', tip: 'Maintenant, un peu plus fluide. Je t’attends toujours à chaque note.' },
  link: { name: 'Enchaîner', flow: true, go: 'Enchaîner avec le passage d’avant', why: 'Les deux passages à la suite, et je t’attends toujours.', tip: 'On relie ce passage au précédent. Je t’attends toujours à chaque note.' },
  alone: { name: 'Sans aide', go: 'Jouer sans aide', why: 'Avec la partition seule. Si tu bloques, la note s’allume.', tip: 'Avec la partition seule. Si tu bloques, la note s’allume.' },
  // le même, quand l'aide ne s'efface pas : une simple révision
  again: { name: 'Révision', go: 'Rejouer ce passage', why: 'Tout est affiché, et je t’attends à chaque note.', tip: 'Rejoue ce passage. Je t’attends à chaque note.' },
  section: { name: 'Jouer quatre passages à la suite', flow: true, go: 'Jouer ces passages à la suite', why: 'Un palier avant le morceau entier.' },
};
// ce que l'écran cache, de plus en plus. 1 sert à la deuxième reprise d'une étape, 2 à 4 aux passages joués sans aide
export const VEILS = [
  { name: 'Tout est affiché', tip: '' },
  { name: 'Les touches ne s’allument plus', tip: 'Cette fois, les touches ne s’allument plus.' },
  { name: 'La partition seule', tip: 'Avec la partition seule. Si tu bloques, la note s’allume.' },
  { name: 'Le début de chaque mesure', tip: 'Il ne reste que le début de chaque mesure. Si tu bloques, la note revient.' },
  { name: 'De mémoire', tip: 'De mémoire : plus rien à l’écran. Si tu bloques, la note revient.' },
];
// à quelle allure on apprend : nombre de passages nouveaux par jour, reprises exigées, étapes intermédiaires
export const WAYS = ['Tranquille', 'Normal', 'Rapide'];
const DAILY = [2, 4, 99];
export const GOAL = { Rt: 0.7, Lt: 0.7, tempo: 0.8, link: 0.8, section: 0.7, whole: 1 };
const FROM = { Rt: 0.4, Lt: 0.4, tempo: 0.4, link: 0.6, whole: 0.7, tap: 0.5 };
const SLOW = 0.25; // la vitesse la plus lente
const HELD = 0.65; // part de la vitesse affichée qu'il faut tenir pour accélérer
const PASS = 70; // sept notes sur dix : assez pour quitter un petit bout
const SURE = 85; // et presque toutes, sans les chercher, pour dire qu'un passage entier est su

// Avec quelle aisance vient-on de jouer, quand le morceau attend ? null si on ne sait pas (sans écoute).
// pace : vitesse réelle, comparée à celle du morceau. known : les notes viennent sans les chercher
export function fluency(log, two = false) {
  let l = (log || []).filter((e) => e.wait !== undefined && e.want > 0.02);
  if (!l.length) return null;
  if (l.length >= 8) { const top = l.reduce((a, e) => (e.wait > a.wait ? e : a)); l = l.filter((e) => e !== top); } // une seule distraction ne compte pas
  const want = l.reduce((a, e) => a + e.want, 0), wait = l.reduce((a, e) => a + Math.min(4, e.wait), 0), mean = wait / l.length, pace = want / (want + wait);
  const ease = two ? 1.25 : 1, slow = l.filter((e) => e.slow).length / l.length;
  // sur des notes longues, une seconde ou deux d'attente pèsent moins : aux deux tiers de la vitesse, c'est su
  return { pace, wait: mean, known: ((pace >= 0.66 && mean <= 2 * ease) || (mean <= 0.8 * ease && (pace >= 0.3 / ease || mean <= 0.35 * ease))) && slow <= 0.12 };
}
// la vitesse à laquelle faire avancer les notes : un peu moins que celle que la personne vient de tenir
const startAt = (pace, top) => Math.max(SLOW, Math.min(top, Math.floor(pace * 0.9 * 20 + 0.01) / 20));

// fades : l'aide de l'écran s'efface. Sinon, un passage est appris quand il est joué en entier, un peu plus fluide
export function stepsOf(p, way = 0, fades = true) {
  const s = [], two = p.R && p.L, hard = two && p.hard === 2 && way < 2;
  // une main déjà apprise ailleurs, note pour note, n'est pas à refaire ; la fluidité d'une main seule ne se travaille qu'aux endroits durs
  if (p.R && !p.knowR) { s.push('R'); if (hard) s.push('Rt'); }
  if (p.L && !p.knowL) { s.push('L'); if (hard) s.push('Lt'); }
  if (two) {
    // de une à deux mains, sans marche trop haute : là où elles se retrouvent, puis une main et l'essentiel de l'autre, puis tout
    if (p.meet && (way === 0 || (way === 1 && p.hard === 2))) s.push('meet');
    if (p.light && (way === 0 || (way === 1 && p.hard))) s.push('light');
    s.push('both');
  }
  if (p.tap && way < 2) s.push('tap');
  if (p.R || p.L) s.push('tempo'); else s.push('listen');
  if (p.i > 0 && p.few) s.push('link'); // un long morceau se relie par paliers de quatre passages
  if (fades && (p.R || p.L)) s.push('alone');
  return s;
}

// Trois petits morceaux au plus, puis tout d'un trait.
export function fragments(song, p, hands, only = null) {
  const mine = song.notes.filter((n) => (hands === 'both' || n.hand === hands) && n.m >= p.a && n.m <= p.b && (!only || only.has(n.id))), units = [];
  const count = (a, b) => new Set(mine.filter((n) => n.beat >= a - 0.02 && n.beat < b - 0.02).map((n) => Math.round(n.t * 25))).size;
  for (let i = p.a; i <= p.b; i++) {
    const m = song.measures[i], half = m.beat + (m.num % 3 === 0 && m.num > 3 && (m.num / 3) % 2 ? Math.ceil(m.num / 6) * (12 / m.den) : m.num % 2 && m.num % 3 ? Math.ceil(m.num / 2) * 4 / m.den : m.num === 3 ? 0 : m.len / 2);
    const cut = m.num === 3 ? m.beat + 8 / m.den : half; // à trois temps : deux temps, puis un
    const sec = song.toSec(m.beat + m.len) - m.t, many = count(m.beat, m.beat + m.len);
    if (many > 10 && many / sec > 3.5 && cut > m.beat && cut < m.beat + m.len && count(m.beat, cut) > 2 && count(cut, m.beat + m.len) > 2) units.push([m.beat, cut], [cut, m.beat + m.len]);
    else units.push([m.beat, m.beat + m.len]);
  }
  // un silence ou quelques notes isolées se rattachent au fragment voisin : un petit bout reste un vrai bout de musique
  for (let i = 0; i < units.length;) { if (units.length > 1 && count(...units[i]) < 6) { if (i) { units[i - 1][1] = units[i][1]; units.splice(i, 1); } else { units[1][0] = units[0][0]; units.shift(); } } else i++; }
  // trois fragments au plus : au-delà, on réunit les deux voisins les plus courts
  while (units.length > 3) { let k = 0; for (let i = 1; i < units.length - 1; i++) if (units[i + 1][1] - units[i][0] < units[k + 1][1] - units[k][0] - 0.01) k = i; units[k][1] = units[k + 1][1]; units.splice(k + 1, 1); }
  const n = units.length, end = units[n - 1][1], whole = [units[0][0], end];
  if (n < 2) return { units, plan: [whole] };
  // chaque fragment va jusqu'à la première note du suivant : c'est là que ça accroche
  const upTo = (b) => (b < end - 0.01 ? b + 0.06 : end);
  const plan = [...units.map(([a, b]) => [a, upTo(b)]), whole];
  return { units, plan };
}

const merge = (log) => {
  const on = [];
  for (const e of [...log].sort((a, b) => a.beat - b.beat)) {
    let o = on[on.length - 1];
    if (!o || e.beat - o.beat > 0.04) on.push((o = { beat: e.beat, v: 0, wait: 0, notes: [], hand: { R: 0, L: 0 }, wrong: 0, slow: 0, off: 0 }));
    const v = Math.min(2, e.wrong || 0) + 0.7 * (e.doubt || 0) + (e.slow ? 1.2 : 0) + (e.aid ? 1.2 : 0) + (e.miss ? 1 : 0) + (Math.abs(e.off || 0) > 0.13 ? 0.4 : 0);
    o.v = Math.min(2.5, o.v + v); o.wrong += (e.wrong || 0) + (e.miss || 0); o.slow += e.slow || e.aid ? 1 : 0; o.off += Math.abs(e.off || 0) > 0.13 ? 1 : 0;
    o.wait = Math.max(o.wait, e.wait || 0);
    for (const n of e.notes || []) if (!o.notes.includes(n)) o.notes.push(n);
    for (const [h, k] of e.hands || []) o.hand[h] += k;
  }
  return on;
};

// L'endroit précis où ça accroche, d'après ce qui vient d'être joué. null si rien ne ressort.
export function weakSpot(song, log) {
  const on = merge(log || []), total = on.reduce((a, o) => a + o.v, 0);
  if (total < 1 || on.length < 4) return null;
  let best = null;
  for (let i = 0; i < on.length; i++) {
    if (on[i].v < 0.4) continue;
    let v = 0;
    for (let k = i; k < on.length && k < i + 8 && on[k].beat - on[i].beat <= 2.01; k++) {
      v += on[k].v;
      const q = v - 0.22 * (k - i); // le plus court l'emporte, à gêne égale
      if (on[k].v >= 0.4 && (!best || q > best.q)) best = { q, v, i, k };
    }
  }
  if (!best || (best.v < 1.15 && best.v / total < 0.6)) return null;
  const top = on.slice(best.i, best.k + 1).reduce((a, o) => (o.v > a.v ? o : a)), sum = { R: 0, L: 0, wrong: 0, slow: 0, off: 0 };
  for (const o of on.slice(best.i, best.k + 1)) { sum.R += o.hand.R; sum.L += o.hand.L; sum.wrong += o.wrong; sum.slow += o.slow; sum.off += o.off; }
  // on part une ou deux notes avant, et on va jusqu'à la note d'après
  let a = best.i - 1, z = best.k + 1;
  while (z - a < 4 && (a > 0 || z < on.length - 1)) { if (a > 0) a--; if (z - a < 4 && z < on.length - 1) z++; }
  a = Math.max(0, a); z = Math.min(on.length - 1, z);
  const m = song.measures[song.measureAt(top.beat)], n = sum.R + sum.L;
  const hands = new Set(on.flatMap((o) => o.notes.map((x) => x.hand)));
  const hand = hands.size < 2 ? [...hands][0] : n >= 1 && sum.R >= n * 0.7 ? 'R' : n >= 1 && sum.L >= n * 0.7 ? 'L' : 'both';
  return { a: on[a].beat, b: on[z].beat + 0.06, at: top.beat, wait: top.wait, v: best.v, share: best.v / total, hand, m: m.i, note: (top.notes.find((x) => x.hand === hand) || top.notes[0]), why: sum.wrong > 0 ? 'notes' : sum.slow > 0 ? 'slow' : 'time' };
}

// Séance sur une étape. On essaie le passage entier. Des notes justes mais cherchées une à une ne sont pas sues : on refait, puis par petits bouts,
// jusqu'à ce qu'elles viennent. Des fautes : l'endroit qui accroche, ou de petits fragments, puis le tout. Une fois juste, on le rejoue une fois,
// sans les touches allumées si la personne a choisi que l'aide s'efface. Rien n'est demandé sans fin : après quelques reprises on avance, et on y revient après.
// push(score, spot) dit quoi faire ensuite, sans que la personne ait à toucher l'écran.
const STOP = 1.5; // secondes
const near = (x, y) => Math.abs((x.at ?? x.a) - (y.at ?? y.a)) < 1.01;
export class Drill {
  constructor(song, p, step, { rate, zoom, spot, review, hand, veil = 2, way = 0, fades = true } = {}) {
    this.song = song; this.p = p; this.step = step; this.fades = fades; this.flow = !!STEPS[step]?.flow; // les notes avancent à une vitesse, mais attendent toujours la personne
    this.hands = hand || STEPS[step]?.hand || 'both';
    this.only = p && (step === 'meet' || step === 'light') ? pick(song, p, step).ids : null;
    const { units, plan } = p ? fragments(song, p, this.hands, this.only) : { units: [], plan: [null] };
    this.units = units;
    this.short = !!p && this.hands !== 'both' && new Set(song.notes.filter((n) => n.hand === this.hands && n.m >= p.a && n.m <= p.b).map((n) => Math.round(n.t * 25))).size <= 8;
    this.whole = plan[plan.length - 1]; this.parts = plan.slice(0, -1);
    this.rate = this.flow ? rate ?? FROM[step] : 1; this.start = this.rate;
    // on ne vise pas tout de suite la vitesse finale : elle vient aux révisions
    this.top = GOAL[step] || 1; this.climb = review ? 0.1 : way > 1 ? 0.3 : 0.2;
    this.goal = this.aim();
    // reprises justes à la suite pour dire que c'est su ; si l'aide s'efface, la seconde se fait sans les touches allumées
    this.need = way < 2 && ['R', 'L', 'both'].includes(step) ? 2 : 1; this.wins = 0;
    this.solo = step === 'alone'; this.fade = this.solo ? veil : 0;
    this.stage = 'try'; this.k = -1; this.here = 0; this.tries = 0; this.scores = [];
    this.side = []; this.fixes = []; this.slow = null; this.wait = null; // endroits déjà repris dans cette séance
    if (spot) this.detour(spot);
    else if (zoom && this.parts.length) this.split();
  }
  get task() { return this.side[0] || null; }
  get range() { return this.task ? this.task.range : this.stage === 'parts' ? this.parts[this.k] : this.whole; }
  get hand() { return this.task ? this.task.hand : this.hands; }
  // ce que l'écran cache en ce moment : rien pendant qu'on répare un endroit
  get veil() { return this.task || this.stage === 'parts' ? 0 : this.fade; }
  aim() { return this.flow && this.step !== 'tap' ? Math.max(this.rate, Math.min(this.top, round5(this.rate + this.climb))) : this.rate; }
  // les notes sont justes, même si elles ne viennent pas encore toutes seules
  get right() { return !this.task && !this.flow && !this.solo && this.stage !== 'parts' && this.scores[this.scores.length - 1] >= PASS; }
  split() { this.stage = 'parts'; this.k = 0; this.here = 0; }
  skip() {
    if (this.task) { this.side = []; return; }
    if (this.stage === 'parts') { this.k++; this.here = 0; if (this.k >= this.parts.length) this.stage = 'last'; }
  }

  // quitter le passage pour l'endroit qui accroche : la main fautive seule, puis les deux
  detour(spot) {
    if (!spot || !this.p || this.fixes.length >= 2 || this.fixes.some((f) => near(f, spot))) return false;
    this.fixes.push(spot);
    const hand = this.hands === 'both' ? spot.hand : this.hands, range = [spot.a, spot.b], mk = (kind, h) => ({ kind, range, hand: h, m: spot.m, tries: 0 });
    this.side = [mk('spot', hand)];
    if (this.hands === 'both' && hand !== 'both') this.side.push(mk('join', 'both'));
    // puis avec un peu de ce qu'il y a avant et après
    const pad = this.song.measures[spot.m]?.len || 4, wide = [Math.max(this.whole[0], spot.a - pad), Math.min(this.whole[1], spot.b + pad)];
    if (wide[1] - wide[0] < (this.whole[1] - this.whole[0]) * 0.7) this.side.push({ ...mk('wide', this.hands), range: wide });
    return true;
  }
  // la même hésitation, deux fois de suite au même endroit : c'est lui qu'il faut travailler, pas tout le passage
  stuck(spot) {
    const was = this.slow;
    this.slow = spot?.why === 'slow' ? spot : null;
    return !!(was && this.slow && near(was, spot));
  }
  pushSide(score, ease) {
    const t = this.task;
    t.tries++;
    if (score >= PASS && ease && !ease.known && t.tries < 2) return { do: 'more' };
    if (score >= PASS) { this.side.shift(); return { do: this.task?.kind || 'back' }; }
    if (t.tries >= 3) { this.skip(); return { do: 'leave' }; } // on ne s'acharne pas
    return t.tries === 2 ? { do: 'model' } : { do: 'again' };
  }

  push(score, spot, ease = null) {
    this.tries++; this.scores.push(score);
    const known = !ease || ease.known;
    if (this.task) return this.pushSide(score, ease);
    if (this.step === 'tap') return this.pushTap(score);
    if (this.solo) return this.pushAlone(score, spot);
    if (this.only) return this.pushBridge(score, known);
    const wait = ease?.wait ?? null, better = wait !== null && this.wait !== null && wait < this.wait * 0.8; // elle cherche moins ses notes que la fois d'avant
    this.wait = wait;
    const stuck = this.stuck(spot);
    // ou un arrêt net au milieu d'un passage qui vient bien : on ne passe pas à la suite en le laissant
    const stop = known && !this.flow && spot?.why === 'slow' && spot.wait >= STOP;
    if ((stuck || stop) && score >= PASS && this.stage !== 'parts' && this.detour(spot)) { this.slow = null; this.lose(); return { do: 'spot', spot }; }
    if (this.flow) return this.pushFlow(score, spot, ease);
    this.here++;
    if (this.stage === 'parts') {
      if (score < PASS && this.here < 2) return { do: 'again' };
      if (score >= PASS && !known && this.here < 2) return { do: 'more' }; // le tout reviendra juste après : inutile d'insister ici
      this.skip();
      return { do: this.stage === 'last' ? 'join' : 'next' };
    }
    // une main qui n'a que quelques notes se retient vite : inutile d'y passer cinq fois
    const last = this.stage === 'last', cap = this.short ? 3 : last ? 4 : 5;
    if (score >= SURE && known) {
      // du premier coup et sans une hésitation : c'était déjà su
      if (++this.wins >= this.need || (this.tries === 1 && score >= 95) || this.here >= cap) return { do: 'done', score };
      if (!this.fades) return { do: 'firm' };
      this.fade = 1;
      return { do: 'dim' };
    }
    const blind = this.fade > 0;
    this.lose();
    if (this.here >= cap) return { do: 'done', score, soft: score < 60 };
    // les touches éteintes, ça ne tient plus : on les rallume une fois
    if (blind) return { do: 'relight' };
    if (score >= PASS && !known) {
      // notes justes, mais cherchées : on refait ; si ça reste lent, par petits bouts
      if (!last && this.here >= 2 && ease.wait > 1 && this.parts.length) { this.split(); return { do: 'split' }; }
      return { do: 'more', better, end: this.here + 1 >= cap };
    }
    if (last && score < 60) return { do: 'done', score, soft: true };
    if (score >= 40 && this.detour(spot)) return { do: 'spot', spot };
    if (score >= PASS) return { do: 'almost' };
    if (this.here < 2) return { do: 'again' };
    if (last || !this.parts.length) return this.here < 3 ? { do: 'model' } : { do: 'done', score, soft: score < 60 };
    this.split();
    return { do: 'split' };
  }
  lose() { this.wins = 0; if (!this.solo) this.fade = 0; }
  // une étape entre une main et deux : trois essais au plus, sans s'arrêter sur les détails, puisque tout revient juste après
  pushBridge(score, known) { this.here++; return this.here >= 3 || (score >= PASS && known) ? { do: 'done', score } : { do: score >= PASS ? 'more' : this.here === 2 ? 'model' : 'again' }; }
  // le rythme seul : score dit s'il ressemble à celui de la partition. Trois essais au plus, jamais d'échec
  pushTap(score) { this.here++; return score >= 75 || this.here >= 3 ? { do: 'done', score } : { do: this.here === 1 ? 'beat' : 'model' }; }
  // sans aide : si elle revient trop souvent, on remontre un peu plus de partition. Trois essais au plus : la nuit fera le reste
  pushAlone(score, spot) {
    this.here++;
    if (score >= SURE) return { do: 'done', score, veil: this.fade };
    if (this.here >= 3) return { do: 'done', score, veil: this.fade - 1, soft: true };
    if (score < 60 && this.fade > 2) { this.fade--; return { do: 'show' }; }
    if (!this.fixes.length && this.detour(spot)) return { do: 'spot', spot };
    return { do: 'almost' };
  }
  // les notes avancent : on accélère un peu si la personne suit, sinon on ralentit à sa vitesse. Jamais d'échec ici : les notes sont déjà sues
  pushFlow(score, spot, ease) {
    const held = !ease || ease.pace >= HELD;
    this.here++;
    if (score >= SURE && held) {
      if (this.rate >= this.goal - 0.001 || this.here >= 5) return { do: 'done', score };
      this.rate = Math.min(this.goal, round5(this.rate + 0.1));
      return { do: 'faster' };
    }
    if (score >= 40 && score < SURE && this.detour(spot)) return { do: 'spot', spot };
    if (this.here >= 3) return { do: 'done', score, soft: score < 40 };
    if (held) return { do: score >= PASS ? 'almost' : 'again' };
    this.rate = startAt(ease.pace * this.rate, this.rate);
    this.goal = Math.max(this.rate, Math.min(this.goal, round5(this.rate + 0.15))); // la vitesse finale viendra aux révisions
    return { do: 'slower' };
  }
}
// une fois su de mémoire deux jours différents, un passage revient de plus en plus tard
const GAPS = [7, 14, 30, 60], MAX_REVIEWS = 4;
// quand la partition reste à l'écran, rien n'est dit su par cœur, mais ce qui tient s'espace aussi
const AWAY = [2, 4, 7, 14, 30];
// passages nouveaux appris ce jour-là, dans les données d'un morceau
export const learntIn = (data, now = Date.now()) => (data?.n?.[0] === new Date(now).toDateString() ? data.n[1] : 0);
const morning = (t, days) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days).getTime(); };
const CUT = 2;
const round5 = (v) => Math.round(v * 20) / 20;

export class Coach {
  // way : l'allure choisie, 0 tranquille, 1 normale, 2 rapide
  constructor(song, rec, level, way = 0) {
    this.song = song; this.way = way;
    this.passages = makePassages(song);
    const c = (rec.stats.coach ??= {});
    // cut : façon de découper. Les progrès d'un ancien découpage ne correspondent plus aux nouveaux passages
    if (c[level]?.cut !== CUT) { if (c[level]) (c.avant ??= {})[level] = c[level]; c[level] = { cut: CUT }; }
    this.data = c[level];
    this.modernize(this.data);
    this.recall();
    this.plan = this.order();
    this.rec = rec;
  }
  // su : comment les progrès ont été notés. Avant 2, un passage était appris sans jamais avoir été joué sans aide : il le reste,
  // et la prochaine révision commencera par là
  modernize(d) {
    if ((d.su || 0) > 1) return;
    firm(d);
    for (const p of this.toLearn()) { const g = d[p.i], o = g?.done, one = (h) => !p[h] || p[`know${h}`] || o[h]; if (o && g.due === undefined && one('R') && one('L') && (!(p.R && p.L) || o.both) && (o.tempo || o.listen) && (o.link || !(p.i > 0 && p.few))) g.due = morning(g.u || 0, 3); }
    d.su = 2;
  }
  // des progrès d'une ancienne version, venus d'un autre appareil : mis à jour tout seuls, puis réunis avec ceux d'ici
  recall() {
    const { before } = this.data, old = before && { ...JSON.parse(JSON.stringify(before)), su: 1 };
    if (!old) return;
    this.modernize(old);
    for (const [k, g] of Object.entries(old)) if (/^\d+$/.test(k)) this.data[k] = this.data[k] ? join(this.data[k], g) : g;
  }
  setWay(way) { this.way = way; this.plan = this.order(); }
  // Les endroits durs demandent plus de jours que les autres : on n'attend pas la fin pour les commencer. Un morceau court s'apprend dans l'ordre
  order() {
    const l = this.toLearn(), every = this.way ? 2 : 3;
    if (this.passages.length < 6) return l;
    const hard = l.filter((p) => p.hard === 2).sort((a, b) => b.load - a.load), out = [];
    for (let n = 0, k = 0; out.length < l.length;) {
      const next = n && n % every === 0 && k < n / every ? hard.find((p) => !out.includes(p)) : null;
      if (next) k++; else n++;
      out.push(next || l.find((p) => !out.includes(p)));
    }
    return out;
  }
  root(p) { return p.same === null ? p : this.passages[p.same]; }
  get(p) { return (this.data[this.root(p).i] ??= { done: {}, t: 0, u: 0 }); }
  steps(p) { return stepsOf(this.root(p), this.way, this.fades); }
  isDone(p, s) {
    const g = this.get(p), d = g.done;
    // les étapes intermédiaires sont dépassées dès que la suite est faite : changer d'allure ne fait rien perdre
    return !!d[s] || (['Rt', 'Lt', 'meet', 'light'].includes(s) && !!(d.both || d.tempo)) || (s === 'tap' && !!d.tempo) || (s === 'alone' && g.due !== undefined);
  }
  complete(p) { return !this.plays(p) || this.steps(p).every((s) => this.isDone(p, s)); }
  progress(p) { if (!this.plays(p)) return 1; const s = this.steps(p); return s.filter((x) => this.isDone(p, x)).length / s.length; }
  total() { const l = this.passages.filter((p) => this.plays(p)), long = (p) => p.b - p.a + 1; return l.reduce((a, p) => a + this.progress(p) * long(p), 0) / (l.reduce((a, p) => a + long(p), 0) || 1); }
  // un long silence de la partition n'a rien à apprendre
  plays(p) { return !!(p.R || p.L); }
  toLearn() { return this.passages.filter((p) => p.same === null && this.plays(p)); }
  stepFor(p) { return this.steps(p).find((s) => !this.isDone(p, s)) || 'alone'; }
  // ce que l'écran cachera la prochaine fois qu'on le joue sans aide. Le jour venu, un cran de plus que ce qui a déjà tenu ;
  // avant l'heure, la même aide que la dernière fois : rien ne presse
  // most : ce qu'on peut cacher, au plus, selon la façon de jouer. 0 : l'aide de l'écran reste toujours là
  get most() { return this.cap?.() ?? 4; }
  get fades() { return this.most > 0; }
  veil(p, now = Date.now()) { const h = this.get(p).h, more = this.complete(p) && now < this.due(p) ? 0 : 1; return Math.min(this.most, h === undefined ? 2 : Math.max(1, Math.min(4, h + more))); }
  // su par cœur : joué sans rien à l'écran, deux jours différents
  heart(p) { return (this.get(p).k || 0) > 1; }
  hearts() { return this.toLearn().filter((p) => this.heart(p)).length; }

  // révisions : le lendemain, puis de plus en plus tard. Si l'aide s'efface, un peu plus à chaque fois, et on n'espace qu'une fois su par cœur
  due(p) { const g = this.get(p); return g.due ?? morning(g.u, 3); }
  reviews(now = Date.now()) {
    const seen = this.rec.stats.review, n = seen === new Date(now).toDateString() ? 1 : seen?.day === new Date(now).toDateString() ? seen.n : 0;
    if (n >= MAX_REVIEWS) return [];
    return this.toLearn().filter((p) => this.complete(p) && now >= this.due(p)).sort((a, b) => this.due(a) - this.due(b)).slice(0, MAX_REVIEWS - n);
  }
  // paliers entre deux passages reliés et le morceau entier : quatre passages d'un trait
  sections() {
    const n = this.passages.length, out = [];
    if (n < 6) return out;
    for (let a = 0; a < n; a += 4) out.push({ i: out.length, a, b: Math.min(n - 1, a + 3) });
    const z = out[out.length - 1];
    if (z.b - z.a < 1) { out.pop(); out[out.length - 1].b = n - 1; }
    return out;
  }
  sectionReady(s) { return this.passages.slice(s.a, s.b + 1).every((p) => this.complete(p)); }
  sectionDone(s) { return !!this.data.s?.includes(s.i); }
  finishSection(s) { if (!this.sectionDone(s)) (this.data.s ??= []).push(s.i); }

  // la chose la plus utile à faire maintenant
  next(now = Date.now()) {
    const old = this.reviews(now)[0];
    return old ? { p: old, step: 'alone', review: true } : this.ahead(now);
  }
  // la même chose, sans compter les révisions : ce qui fait avancer dans le morceau
  ahead(now = Date.now()) {
    const s = this.sections().find((x) => !this.sectionDone(x) && this.sectionReady(x));
    if (s) return { p: this.passages[s.b], step: 'section', section: s };
    const n = this.open()[0] || { whole: true };
    return !n.whole && !this.begun(n.p) && this.enough(now) ? { ...n, enough: true } : n;
  }
  // la plus longue suite de passages sus, pour se faire plaisir : trois quarts de minute de musique, donc une à deux minutes de jeu
  run(max = 45) {
    let best = null;
    for (let a = 0, b; a < this.passages.length; a = b + 1) {
      let sec = 0;
      for (b = a; b < this.passages.length && this.complete(this.passages[b]) && (b === a || sec + this.passages[b].sec <= max); b++) sec += this.passages[b].sec;
      if (b > a) { b--; if ((!best || sec > best.sec + 1) && this.passages.slice(a, b + 1).some((p) => this.plays(p))) best = { a, b, sec }; }
    }
    return best;
  }
  // un passage déjà su, pour se chauffer les doigts : celui d'avant la nouveauté du jour, sinon le dernier appris. Pas un qu'il faut réviser aujourd'hui
  easy(now = Date.now()) {
    const l = this.toLearn().filter((p) => this.complete(p) && now < this.due(p)), n = this.ahead(now);
    if (!l.length) return null;
    return (!n.whole && l.find((p) => p.i === n.p.i - 1)) || l.reduce((a, p) => (this.get(p).u > this.get(a).u ? p : a));
  }
  begun(p) { return Object.keys(this.data[this.root(p).i]?.done || {}).length > 0; }
  // assez de nouveau pour aujourd'hui ? Un passage dur compte double
  learnt(now = Date.now()) { return learntIn(this.data, now); }
  enough(now = Date.now()) { return this.learnt(now) + (this.elsewhere?.(now) || 0) >= DAILY[this.way]; }
  // ce qui reste à apprendre, dans l'ordre. Un passage mis de côté revient après le suivant, puis après deux autres
  open() {
    const todo = this.plan.filter((x) => !this.complete(x)), aside = (p) => this.data[p.i]?.l, turn = this.data.k || 0;
    const back = todo.filter((p) => aside(p) && turn - aside(p)[1] >= aside(p)[0]), fresh = todo.filter((p) => !aside(p)), rest = todo.filter((p) => aside(p) && !back.includes(p));
    return [...back, ...fresh, ...rest].map((p) => ({ p, step: this.stepFor(p), ...(aside(p) ? { back: true } : {}) }));
  }
  // ça ne passe vraiment pas : on va au suivant, et on y reviendra. Rend faux s'il n'y a rien d'autre à faire, ou après trois retours :
  // l'étape est alors comptée, et la révision du lendemain prendra le relais
  putAside(p, step, now = Date.now()) {
    const g = this.get(p), others = this.toLearn().some((x) => x !== this.root(p) && !this.complete(x)), n = (g.l?.[0] || 0) + 1;
    if (!others || n > 3 || this.complete(p)) { this.finish(p, step, now, false); return false; }
    this.data.k = (this.data.k || 0) + 1; g.l = [n, this.data.k]; g.u = now;
    return true;
  }

  // enregistre une étape réussie. easy : sans peiner. veil : ce que l'écran cachait, quand le passage est joué sans aide.
  // Rend vrai si le passage tient : joué avec aussi peu d'aide que prévu
  finish(p, step, now = Date.now(), easy = true, veil = null) {
    const g = this.get(p), was = this.complete(p), due = was && now >= this.due(p), day = new Date(now).toDateString();
    g.u = now; g.done[step] = 1;
    if (step === 'tempo') g.t = 2;
    if (!was) {
      if (veil !== null) g.h = Math.max(g.h || 0, veil);
      if (!this.complete(p)) return easy;
      this.data.k = (this.data.k || 0) + 1; delete g.l;
      this.data.n = [day, this.learnt(now) + (this.root(p).hard === 2 ? 2 : 1)];
      g.due = morning(now, 1);
      return easy;
    }
    if (step !== 'alone') return easy;
    const held = easy && veil !== null && veil >= this.veil(p, now);
    if (held) {
      g.h = Math.max(g.h || 0, veil);
      if (!due) return true; // refait trop tôt, et il tient : le calendrier ne bouge pas
      // su par cœur : deux jours différents
      if (veil >= 4 && g.kd !== day) { g.k = (g.k || 0) + 1; g.kd = day; }
    }
    if (!held) { g.h = Math.max(0, Math.min(g.h ?? 1, veil ?? 0)); g.k = 0; delete g.s; } else if (this.most < 4) g.s = (g.s || 0) + 1;
    g.due = morning(now, !held ? 1 : g.k > 1 ? GAPS[Math.min(GAPS.length - 1, g.k - 2)] : this.most < 4 ? AWAY[Math.min(AWAY.length, g.s) - 1] : g.h === 3 ? 2 : 1);
    if (due) { const seen = this.rec.stats.review; this.rec.stats.review = { day, n: (seen?.day === day ? seen.n : 0) + 1 }; }
    return held;
  }
  // après une étape réussie : ce que la façon de jouer permet de sauter ou d'avancer
  learnFrom(p, step, { score, tries, hes, log }, flow) {
    const out = {};
    if (flow || !log?.length) return out;
    // vitesse naturelle de la personne : elle fixe celle à laquelle les notes avanceront ensuite
    const f = fluency(log), own = f?.pace || 0;
    const easy = tries === 1 && score >= 95 && !hes && !log.some((e) => e.doubt);
    const t = step === 'R' ? 'Rt' : step === 'L' ? 'Lt' : 'tempo', g = this.get(p);
    // les deux mains viennent toutes seules : pas besoin de chercher où elles se retrouvent
    if (easy && (step === 'R' || step === 'L')) { g.e = (g.e || 0) | (step === 'R' ? 1 : 2); if (g.e === 3 && this.steps(p).includes('meet') && !this.isDone(p, 'meet')) { this.finish(p, 'meet'); out.skipped = 'meet'; } }
    if (easy && t !== 'tempo' && own >= 0.5 && this.steps(p).includes(t) && !this.isDone(p, t)) { this.finish(p, t); out.skipped = t; }
    else if (f && !this.isDone(p, t) && step !== 'meet' && step !== 'light') (g.v ??= {})[t] = startAt(own, GOAL[t] - 0.2);
    return out;
  }

  // mémoire des endroits difficiles : elle s'efface à mesure que ça passe
  remember(p, spot, range) {
    const g = this.get(p), from = p.a - (p.off || 0), base = this.song.measures[p.a].beat - this.song.measures[this.root(p).a + (p.off || 0)].beat + this.song.measures[this.root(p).a].beat, w = (g.w ??= {}), had = JSON.stringify(w);
    for (const [k, x] of Object.entries(w)) { const b = base + +k; if (b >= range[0] - 0.1 && b < range[1]) { x[0] = Math.round(x[0] * 50) / 100; if (x[0] < 0.5) { delete w[k]; const ok = (this.data.ok ??= []); ok.unshift({ m: p.a + x[3], hand: x[1], wait: x[5] || 0, t: Date.now() }); ok.length = Math.min(ok.length, 12); } } }
    if (spot && spot.v >= 1) {
      const at = Math.round((spot.a - base) * 4) / 4;
      const k = Object.keys(w).find((q) => Math.abs(q - at) < 1.01) ?? at, old = w[k]?.[0] || 0, wait = Math.round((spot.wait || 0) * 10) / 10;
      w[k] = [Math.min(6, Math.round((old + spot.v) * 100) / 100), spot.hand, Math.round((spot.b - spot.a) * 100) / 100, spot.m - from, Date.now(), w[k]?.[5] || wait, wait, Math.round(((spot.at ?? spot.a) - spot.a) * 1000) / 1000];
    }
    if (JSON.stringify(w) !== had) g.wu = Date.now();
    if (!Object.keys(w).length) delete g.w;
  }
  // les endroits qui accrochent le plus, dans tout le morceau
  weak(max = 3) {
    const out = [];
    for (const p of this.toLearn()) for (const [k, [v, hand, len, dm, u, first = 0, last = 0, dt = null]] of Object.entries(this.data[p.i]?.w || {})) {
      const a = this.song.measures[p.a].beat + +k, m = p.a + dm;
      if (v >= 1 && this.song.measures[m] && this.song.notes.filter((n) => n.beat >= a - 0.02 && n.beat < a + len && (hand === 'both' || n.hand === hand)).length > 1) out.push({ p, v, u, first, last, spot: { a: Math.max(0, a), b: a + len, ...(dt === null ? {} : { at: a + dt }), v, hand, m, share: 1 } });
    }
    return out.sort((x, y) => y.v - x.v).slice(0, max);
  }
  // un endroit repéré un autre jour : c'est par lui qu'on commence aujourd'hui
  warm(now = Date.now()) {
    const day = new Date(now).toDateString();
    return this.data.warm === day ? null : this.weak(3).find((x) => new Date(x.u).toDateString() !== day) || null;
  }
  // garde la vitesse atteinte, pour reprendre là la prochaine fois
  reach(p, step, rate) { const g = this.get(p); (g.v ??= {})[step] = Math.max(g.v[step] || 0, round5(rate)); g.u = Date.now(); }
  rate(p, step) {
    const g = this.get(p), v = g.v?.[step] || (step === 'tempo' && g.t === 1 ? 0.6 : 0), top = GOAL[step];
    if (step === 'tap') return Math.max(0.4, Math.min(0.7, round5((g.v?.tempo || 0.4) + 0.1)));
    if (!top) return 1;
    if (step === 'link') { const q = this.passages[p.i - 1]; return Math.min(FROM.link, this.speed(p), q ? this.speed(q) : 1); }
    if (this.isDone(p, step)) return v || top;
    return v ? Math.min(top, round5(v)) : FROM[step];
  }
  // la vitesse déjà tenue sur un passage : on n'enchaîne pas plus vite que ça
  speed(p) { return this.isDone(p, 'tempo') ? Math.min(1, this.get(p).v?.tempo || GOAL.tempo) : GOAL.tempo; }
  pace(a, b, top) { return Math.min(top, ...this.passages.slice(a, b + 1).map((p) => this.speed(p))); }
  // minutes restantes, à la louche : chaque étape demande plusieurs reprises
  minutes(p, step) {
    if (step === 'section') { const s = this.sections().find((x) => this.passages[x.b] === p); return s ? Math.max(1, Math.round(this.passages.slice(s.a, s.b + 1).reduce((t, x) => t + x.sec, 0) / GOAL.section * 2 / 60)) : 1; }
    const q = this.root(p), n = step === 'R' || step === 'Rt' ? p.nR : step === 'L' || step === 'Lt' ? p.nL : step === 'meet' ? q.meet * 1.5 : step === 'light' ? q.light * 1.2 : p.nR + p.nL;
    const s = step === 'listen' ? p.sec : STEPS[step].flow ? (p.sec / 0.5 + 4) * 3 : step === 'alone' ? (p.sec / 0.5 + 4) * 2 : n * 1.1 * (step === 'meet' || step === 'light' ? 2 : 4);
    return Math.max(1, Math.round(s / 60));
  }
  // les trois choses à faire aujourd'hui
  today(now = Date.now()) {
    const n = this.next(now);
    if (n.whole) return [n];
    const out = [n];
    if (n.review) { const more = this.reviews(now)[1]; if (more) out.push({ p: more, step: 'alone', review: true }); }
    if (n.review || n.section) { const o = this.open()[0]; if (o) out.push(o); }
    for (const last = out[out.length - 1], left = last.review || last.section ? [] : this.steps(last.p).filter((s) => !this.isDone(last.p, s) && s !== last.step); left.length && out.length < 3;) out.push({ p: last.p, step: left.shift() });
    return out;
  }
}
