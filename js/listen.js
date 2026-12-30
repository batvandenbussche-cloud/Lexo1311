// Ce que l'application fait de ce que l'oreille entend : une frappe par note, et pas de note inventée.
// L'oreille donne, toutes les 20 ms, la chance que chaque touche vienne d'être frappée. Ici on décide.
const LOW = 21, KEYS = 88;
// une touche frappée fait sonner ses harmoniques : ces écarts-là, en demi-tons
const RING = [12, 19, 24, 28, 31, 36];
export const RULES = {
  want: 0.5,      // une note attendue compte à partir de cette certitude
  again: 0.92,    // la même touche juste après : sa résonance ondule, il faut une vraie nouvelle frappe
  calm: 0.3,      // … et cette exigence retombe à cette vitesse, en secondes
  floor: 0.6,     // … sans descendre plus bas tant que la note peut encore sonner
  over: 0.75,     // une harmonique de la touche qu'on vient de frapper
  other: 0.85,    // une note que personne n'attend doit être bien nette
  soon: 0.35,     // une frappe reste valable ce temps-là si la note devient attendue juste après
  lag: 0.075,     // temps habituel entre la frappe et la réponse de l'oreille
  rest: 0.1,      // deux frappes de la même touche ne peuvent pas être plus proches
};

export class Listener {
  constructor(rules = {}) { this.r = { ...RULES, ...rules }; this.reset(); }
  reset() {
    this.open = new Array(KEYS).fill(null); this.at = new Float64Array(KEYS).fill(-9); this.hit = new Float64Array(KEYS).fill(-9);
    this.news = []; this.told = -9; this.fuss = 0; this.last = 0; this.after = null; this.redo = null; this.tries = 0;
  }
  // l'application parlait : rien de ce qui vient d'être entendu ne compte
  forget() { this.news.length = 0; this.redo = null; }

  // la certitude demandée à cette frappe, selon ce qui vient de sonner
  bar(x, mine) {
    const { want, again, calm, floor, over } = this.r, k = x.m - LOW, d = x.t - x.prev;
    let b = d < 3 ? Math.max(want, floor, want + (again - want) * Math.exp(-Math.max(0, d - 0.15) / calm)) : want;
    for (const h of RING) if (k >= h && !mine.has(x.m - h) && Math.abs(x.t - this.hit[k - h]) < 0.35) b = Math.max(b, over);
    return b;
  }

  // on : la chance de frappe des 88 touches. t : l'heure de cette tranche. after : seules les frappes d'après cet instant comptent
  // done : les notes de l'accord demandé déjà reconnues
  // rend les notes attendues qui viennent d'être jouées (at : l'heure de la frappe, late : le retard à l'annoncer), une autre note bien nette
  // s'il y en a une, et again : l'accord vient d'être rejoué en entier, alors qu'il en manquait un morceau
  frame(on, up, t, expected = [], after = -9, done = []) {
    const { want, other, soon, lag, rest } = this.r, low = Math.min(want, other) * 0.5;
    if (after !== this.after) { this.after = after; this.tries = 0; this.redo = null; }
    for (let k = 0; k < KEYS; k++) {
      const p = on[k], e = this.open[k];
      if (e) {
        if (p > e.p) e.p = p;
        if (p > want) { e.n++; if (!e.big) { e.big = true; this.hit[k] = e.t; } }
        // la frappe est finie quand la certitude retombe ; elle peut repartir pour une note répétée
        if (p < e.p * 0.35 || t - e.t > 0.4) this.open[k] = null;
      } else if (p > low && t - this.at[k] > rest) {
        const x = { m: LOW + k, t, at: t - lag, p, n: 0, prev: this.hit[k], big: p > want, used: false };
        if (x.big) { x.n = 1; this.hit[k] = t; }
        this.at[k] = t; this.open[k] = x; this.news.push(x);
      }
    }
    // fuss : des sons pris un instant pour des notes, télé ou conversation
    this.fuss *= Math.exp(-Math.max(0, Math.min(1, t - this.last)) / 9); this.last = t;
    while (this.news.length && t - this.news[0].t > soon) { const x = this.news.shift(); if (!x.used && x.big) this.fuss = Math.min(6, this.fuss + 0.5); }
    const hits = [], set = new Set(expected), mine = new Set([...expected, ...done]);
    let at = t, late = 0, heard = null, again = false;
    for (const x of this.news) if (!x.used && set.has(x.m) && x.at > after - 0.03 && !hits.includes(x.m) && x.p >= this.bar(x, mine)) { x.used = true; hits.push(x.m); at = Math.min(at, x.at); late = Math.max(late, t - x.at - lag); }
    // l'accord rejoué : on regarde un instant ce que l'oreille pense des notes qui manquent encore
    if (done.length && expected.length && !hits.length) {
      if (!this.redo) { const x = this.news.find((e) => !e.used && done.includes(e.m) && e.p >= Math.max(0.8, this.bar(e, mine)) && e.at > after + 0.3); if (x) { x.used = true; this.tries++; this.redo = { t: x.t, seen: new Map() }; } }
      if (this.redo) {
        for (const m of expected) this.redo.seen.set(m, Math.max(this.redo.seen.get(m) || 0, on[m - LOW]));
        if (t - this.redo.t > 0.12) { again = this.tries > 1 || expected.every((m) => this.redo.seen.get(m) > 0.08); this.redo = null; for (const x of this.news) if (done.includes(x.m)) x.used = true; }
      }
    }
    // une autre note, sûre d'elle : la plus nette
    if (!hits.length && t - this.told > 0.18) {
      let best = null;
      for (const x of this.news) if (!x.used && !set.has(x.m) && x.n >= 2 && x.at > after + 0.05 && (!best || x.p > best.p) && x.p >= Math.max(other, this.bar(x, mine))) best = x;
      if (best) { best.used = true; this.told = t; heard = best.m; }
    }
    return { hits, at, late, heard, again };
  }
}

// Un vieux piano est parfois accordé un demi-ton plus bas : la bonne touche sonne alors comme sa voisine, et rien ne passe jamais.
// On le devine quand la même voisine répond trois fois de suite, alors qu'aucune note demandée n'a encore été reconnue.
export class Pitch {
  constructor() { this.reset(); }
  reset() { this.sure = false; this.d = 0; this.n = 0; }
  // une note demandée vient d'être reconnue : ce piano est accordé comme prévu
  right() { this.sure = true; }
  // want : la seule note demandée, got : celle qu'on entend. Rend l'écart en demi-tons quand il ne peut plus être un hasard, sinon 0
  other(want, got) {
    const d = got - want;
    if (this.sure || Math.abs(d) !== 1) { this.n = 0; return 0; }
    this.n = d === this.d ? this.n + 1 : 1; this.d = d;
    if (this.n < 3) return 0;
    this.n = 0; return d;
  }
}
// l'écart entre la note entendue et le Do le plus proche, quand on a demandé un Do
export const fromC = (n) => ((n % 12) + 18) % 12 - 6;
// « un demi-ton plus bas »
export const pitchText = (d) => `${['', 'un demi-ton', 'un ton', 'un ton et demi', 'deux tons', 'deux tons et demi', 'trois tons'][Math.abs(d)]} plus ${d < 0 ? 'bas' : 'haut'}`;
