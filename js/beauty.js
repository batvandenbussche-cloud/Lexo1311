// Jouer beau. Au câble, on connaît la force de chaque frappe, le moment où la touche est lâchée, et la pédale.
// Un seul conseil à la fois, le plus utile, et seulement quand les notes sont déjà là.
import { nameFr } from './song.js';

const mean = (l) => l.reduce((a, x) => a + x, 0) / (l.length || 1);
const spread = (l) => { const m = mean(l); return Math.sqrt(mean(l.map((x) => (x - m) ** 2))); };

// La voix qui chante : à la main droite, la note la plus haute qui sonne. Rend l'ensemble de ses notes
const sung = new WeakMap();
export function melody(song) {
  if (sung.has(song)) return sung.get(song);
  const R = song.notes.filter((n) => n.hand === 'R'), out = new Set();
  R.forEach((n, i) => {
    let top = true;
    for (let k = i - 1; k >= 0 && k > i - 24 && top; k--) if (R[k].midi > n.midi && R[k].beat + R[k].dur > n.beat + 0.05) top = false;
    for (let k = i + 1; k < R.length && R[k].beat - n.beat < 0.04 && top; k++) if (R[k].midi > n.midi) top = false;
    if (top) out.add(n.id);
  });
  sung.set(song, out);
  return out;
}

// takes : les notes justes, avec leur force (vel), leur début et leur fin. Rend { kind, text, m? }, ou null s'il n'y a rien d'utile à dire
export function advise(song, res, last = null) {
  const t = (res?.takes || []).filter((x) => x.n && x.vel != null).sort((a, b) => a.at - b.at);
  if (t.length < 12) return null;
  const top = melody(song), found = [], add = (kind, w, text, m) => found.push({ kind, w, text, ...(m === undefined ? {} : { m }) });
  const lead = t.filter((x) => top.has(x.n.id)), left = t.filter((x) => x.n.hand === 'L'), inner = t.filter((x) => x.n.hand === 'R' && !top.has(x.n.id)), v = (l) => mean(l.map((x) => x.vel));
  const feels = new Set(t.map((x) => x.vel)).size >= 4; // certains claviers donnent toujours la même force
  let ahead = null;
  if (feels) {
    // la mélodie au-dessus de l'accompagnement, sauf quand les deux mains jouent la même chose
    if (lead.length >= 6 && left.length >= 6) {
      const beats = new Map(lead.map((x) => [Math.round(x.n.beat * 12), x.n.midi])), same = left.filter((x) => beats.has(Math.round(x.n.beat * 12)) && (beats.get(Math.round(x.n.beat * 12)) - x.n.midi) % 12 === 0).length / left.length;
      const over = mean(lead.map((x) => x.n.midi)) - mean(left.map((x) => x.n.midi));
      if (same < 0.4 && over > 9) {
        ahead = v(lead) - v(left);
        if (ahead < 3) add('balance', 3 - ahead / 8, ahead < -5 ? 'La main gauche couvre la mélodie. Joue-la beaucoup plus doucement, comme si elle chuchotait.' : 'On entend la main gauche autant que la mélodie. Joue la gauche plus doucement, comme si elle chuchotait.');
      }
    }
    if (inner.length >= 6 && lead.length >= 6 && v(lead) - v(inner) < 1) add('top', 1.8, 'Dans les accords, fais sortir la note du haut : c’est elle qui chante. Penche un peu la main vers le petit doigt.');
    const f = lead.length >= 8 ? lead : t;
    if (spread(f.map((x) => x.vel)) < 3.5) add('flat', 1.6, 'Toutes les notes ont la même force. Laisse la mélodie grandir un peu quand elle monte, et s’adoucir quand elle redescend.');
    const w = swell(song, f);
    if (w) add('nuance', 2.2, w.text, w.m);
    const s = shout(t);
    if (s) add('shout', 1.4 + s.over / 40, s.text, s.m);
  }
  const c = cut(lead.length >= 8 ? lead : left, res.pedals);
  if (c) add('cut', 1.5 + c, 'Tu lâches les touches trop tôt, et la mélodie est hachée. Garde chaque doigt enfoncé jusqu’à la note suivante.');
  const p = blur(song, t, res.pedals);
  if (p !== null) add('pedal', 2.4, 'La pédale reste enfoncée trop longtemps, et les notes se mélangent. Relève-la quand la basse change, puis renfonce-la tout de suite.', p);
  found.sort((x, y) => y.w - x.w);
  if (found.length) return found[0];
  // ce qui manquait la dernière fois est là : ça se dit aussi
  if (last === 'balance' && ahead >= 6) return { kind: 'good', text: 'Cette fois, on entend bien la mélodie au-dessus de la main gauche.' };
  if (last === 'cut') return { kind: 'good', text: 'Cette fois, les notes sont bien liées.' };
  if (last === 'pedal') return { kind: 'good', text: 'Cette fois, la pédale est propre.' };
  return null;
}

// la partition demande plus fort ou plus doux au milieu de l'extrait, et ça ne s'entend pas
function swell(song, l) {
  if (!song.nuanced || l.length < 12) return null;
  let best = null;
  for (let k = 5; k <= l.length - 5; k++) {
    if (l[k].n.m === l[k - 1].n.m) continue; // on ne change qu'au début d'une mesure
    const d = mean(l.slice(k).map((x) => x.n.vel)) - mean(l.slice(0, k).map((x) => x.n.vel));
    if (!best || Math.abs(d) > Math.abs(best.d)) best = { d, k };
  }
  if (!best || Math.abs(best.d) < 11) return null;
  const did = mean(l.slice(best.k).map((x) => x.vel)) - mean(l.slice(0, best.k).map((x) => x.vel)), m = l[best.k].n.m;
  if (did * Math.sign(best.d) > Math.abs(best.d) * 0.3) return null;
  return { m, text: best.d > 0 ? `La musique devient plus forte à partir de la mesure ${m + 1}. Laisse-la grandir.` : `La musique devient plus douce à partir de la mesure ${m + 1}. Allège tes doigts.` };
}
// une note qui sort toute seule, bien plus fort que ses voisines
function shout(t) {
  let best = null, thumbs = 0;
  for (const hand of ['R', 'L']) {
    const l = t.filter((x) => x.n.hand === hand);
    for (let i = 2; i < l.length - 2; i++) {
      const near = [l[i - 2], l[i - 1], l[i + 1], l[i + 2]], over = l[i].vel - mean(near.map((x) => x.vel)), asked = l[i].n.vel - mean(near.map((x) => x.n.vel));
      if (over < 22 || over < asked + 18 || l[i].vel <= Math.max(...near.map((x) => x.vel)) + 12) continue;
      if (l[i].n.f === 1) thumbs++;
      if (!best || over > best.over) best = { over, x: l[i] };
    }
  }
  if (!best) return null;
  const { n } = best.x;
  return { over: best.over, m: n.m, text: thumbs >= 3 ? 'Ton pouce tape plus fort que les autres doigts. Pose-le plus légèrement, sans lancer la main.' : `Mesure ${n.m + 1} : le ${nameFr(n)} sort plus fort que ses voisines.${n.f === 1 ? ' C’est le pouce, il est plus lourd que les autres doigts.' : ''}` };
}
// notes écrites liées, mais lâchées bien avant la suivante. Avec la pédale, ça ne s'entend pas
function cut(l, pedals) {
  let all = 0, short = 0;
  const down = (at) => { let on = false; for (const p of pedals || []) { if (p.at > at) break; on = p.on; } return on; };
  for (let i = 0; i + 1 < l.length; i++) {
    const a = l[i], b = l[i + 1], gap = b.at - a.at;
    if (a.off == null || gap < 0.18 || gap > 2.5 || b.n.beat - a.n.beat < 0.04 || a.n.midi === b.n.midi || a.n.dur < (b.n.beat - a.n.beat) * 0.85) continue;
    if (down(a.off)) continue;
    all++;
    if ((a.off - a.at) / gap < 0.6) short++;
  }
  return all >= 8 && short / all >= 0.5 ? short / all : 0;
}
// une seule pression de pédale pendant que la basse change plusieurs fois. Rend la mesure, ou null
function blur(song, t, pedals) {
  const l = pedals || [], end = t[t.length - 1].at;
  let long = 0, m = null;
  for (let i = 0; i < l.length; i++) {
    if (!l[i].on) continue;
    const off = l[i + 1]?.at ?? end, under = t.filter((x) => x.at >= l[i].at - 0.05 && x.at < off - 0.05), bass = new Map();
    for (const x of under) if (x.n.hand === 'L') { const k = x.n.m; if (!bass.has(k) || x.n.midi < bass.get(k)) bass.set(k, x.n.midi); }
    const b = [...bass.values()].map((x) => x % 12);
    let turns = 0; b.forEach((x, k) => { if (k && x !== b[k - 1]) turns++; });
    if (turns >= 2) { long += off - l[i].at; m ??= under[0].n.m; }
  }
  return m !== null && long > (end - t[0].at) * 0.4 ? m : null;
}

// Pour le dessin : la force de chaque note, dans l'ordre, entre 0 et 1
export function forces(song, res) {
  const t = (res?.takes || []).filter((x) => x.n && x.vel != null), top = melody(song), from = t.length ? t[0].n.beat : 0, to = t.length ? Math.max(...t.map((x) => x.n.beat)) : 1;
  return t.map((x) => ({ x: (x.n.beat - from) / Math.max(0.01, to - from), v: x.vel / 127, hand: x.n.hand, lead: top.has(x.n.id) }));
}
