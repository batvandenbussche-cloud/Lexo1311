// Ce qui revient chez la personne, d'un morceau à l'autre : les grands sauts, les accords, le passage du pouce…
// On compte chaque geste rencontré, et combien de fois il a accroché. Une habitude, c'est un geste qui accroche nettement plus que le reste.
import { groups, trouble } from './prof.js';

const OF = { leap: 'leap', chord: 'chord', under: 'thumb', over: 'thumb', pair: 'pair', black: 'black' };
export const HABITS = {
  leap: { name: 'les grands sauts', un: 'un grand saut', why: 'La main part trop tard, ou les yeux restent sur la partition.', how: 'Regarde la touche d’arrivée avant de partir, puis pose la main sans te presser.' },
  chord: { name: 'les accords', un: 'un accord', why: 'Les doigts se posent un par un.', how: 'Forme l’accord au-dessus des touches, puis laisse tomber tous les doigts ensemble.' },
  pair: { name: 'les notes doubles', un: 'deux notes ensemble', why: 'Un des deux doigts arrive après l’autre.', how: 'Pose les deux doigts d’un seul geste, comme une pince.' },
  thumb: { name: 'le passage du pouce', un: 'un passage du pouce', why: 'Le pouce part au dernier moment.', how: 'Glisse le pouce sous la main dès que le doigt d’avant a joué.' },
  black: { name: 'les touches noires', un: 'une touche noire', why: 'La main reste trop au bord du clavier.', how: 'Avance un peu la main vers le fond, les doigts presque à plat.' },
  both: { name: 'les deux mains ensemble', un: 'une note aux deux mains', why: 'Une main attend l’autre.', how: 'Pose les deux mains sur leurs touches, respire, puis joue d’un seul coup.' },
};
const HAND = { R: 'à la main droite', L: 'à la main gauche' };
export const habitName = (h) => `${HABITS[h.kind].name}${h.hand ? ` ${HAND[h.hand]}` : ''}`;

const FULL = 300; // au-delà, les vieux comptes s'effacent à moitié : on suit la personne d'aujourd'hui
// Ajoute ce qui vient d'être joué. log : une entrée par frappe. tab : { 'leap:L': [vus, ratés], all: [vus, ratés] }
export function learn(tab, song, log) {
  const put = (k, bad) => { const c = (tab[k] ??= [0, 0]); c[0]++; if (bad) c[1]++; if (c[0] >= FULL) { c[0] = Math.round(c[0] / 2); c[1] = Math.round(c[1] / 2); } };
  (log || []).forEach((e, i) => {
    if (!i || e.wait === undefined || !e.notes?.length) return; // la première frappe : on se met en place
    const bad = !!(e.wrong || e.slow || e.aid || e.doubt >= 2), blamed = new Map(e.hands || []), hands = ['R', 'L'].filter((h) => e.notes.some((n) => n.hand === h));
    put('all', bad);
    if (hands.length === 2) put('both', bad && (blamed.size !== 1));
    for (const h of hands) {
      const g = groups(song, h, e.beat - 4, e.beat), c = g[g.length - 1], p = g[g.length - 2];
      if (!c || !p || Math.abs(c.beat - e.beat) > 0.05) continue;
      const hit = bad && (!blamed.size || blamed.has(h)), kinds = new Set(trouble(song, h, p, c).map((x) => OF[x.kind]).filter(Boolean));
      if (kinds.has('leap')) kinds.delete('black');
      for (const k of kinds) put(`${k}:${h}`, hit);
    }
  });
  return tab;
}

// Réunit les comptes de tous les morceaux et rend les habitudes, la plus nette d'abord : { kind, hand, rate, usual, seen }
export function habits(tabs) {
  const sum = new Map();
  for (const t of tabs) for (const [k, c] of Object.entries(t || {})) if (Array.isArray(c)) { const s = sum.get(k) || [0, 0]; s[0] += c[0]; s[1] += c[1]; sum.set(k, s); }
  const [n, b] = sum.get('all') || [0, 0];
  if (n < 60 || b < 6) return [];
  const usual = b / n, out = [];
  for (const [k, [seen, bad]] of sum) {
    if (k === 'all' || seen < 12 || bad < 4) continue;
    const rate = (bad + 3 * usual) / (seen + 3); // quelques essais malheureux ne font pas une habitude
    if (rate < usual * 1.5 || rate - usual < 0.06) continue;
    const [kind, hand] = k.split(':');
    out.push({ kind, hand: hand || null, rate, usual, seen, w: (rate - usual) * Math.sqrt(Math.min(200, seen)) });
  }
  return out.sort((x, y) => y.w - x.w);
}
const IN = ['', '', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix'];
const often = (r) => { const n = Math.round(1 / r); return n <= 1 ? 'presque à chaque fois' : n <= 10 ? `une fois sur ${IN[n]}` : 'rarement'; };
// ce qu'on en dit, en deux ou trois phrases
export function tellHabit(h) {
  const x = HABITS[h.kind], s = `Ce qui revient chez toi : ${habitName(h)}. Tu y bloques ${often(h.rate)}`;
  return `${s}${often(h.usual) !== often(h.rate) ? `, contre ${often(h.usual)} ailleurs` : ''}. ${x.how}`;
}

// --- quel morceau ensuite -----------------------------------------------------------------------------------
// songs : [{ id, d, pct }], d la difficulté de 0 à 100. Rend ceux qui sont juste un peu plus durs que ce que la personne sait déjà jouer
export function nextUp(songs, max = 3) {
  const known = songs.filter((s) => s.pct >= 50 && s.d !== undefined), fresh = songs.filter((s) => !s.pct && s.d !== undefined);
  if (!known.length) return [];
  const at = Math.max(...known.map((s) => s.d));
  const above = fresh.filter((s) => s.d > at).sort((a, b) => a.d - b.d).slice(0, max), same = fresh.filter((s) => s.d <= at).sort((a, b) => b.d - a.d);
  return [...above, ...same].slice(0, max);
}
