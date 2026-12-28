// Le guide : découpe le morceau en passages, repère les répétitions, choisit la prochaine étape.

const signature = (song, m) => `${m.num}/${m.den}|` + song.notes.filter((n) => n.m === m.i).map((n) => `${n.hand}${n.midi}@${Math.round((n.beat - m.beat) * 24)}`).sort().join(' ');

export function makePassages(song) {
  const sig = song.measures.map((m) => signature(song, m)), n = sig.length;
  const steps = new Set(song.notes.map((x) => Math.round(x.t * 25))).size;
  const len = steps / n > 14 ? 2 : 4;
  const out = [];
  const same = (i, p) => { const l = p.b - p.a + 1; if (i + l > n) return false; for (let k = 0; k < l; k++) if (sig[i + k] !== sig[p.a + k]) return false; return true; };
  const known = (i) => out.find((p) => p.same === null && p.b < i && same(i, p));
  for (let i = 0; i < n;) {
    const twin = known(i);
    let b;
    if (twin) b = i + twin.b - twin.a;
    else {
      b = Math.min(n - 1, i + len - 1);
      for (let k = i + 1; k <= b; k++) {
        const m = song.measures[k], p = song.measures[k - 1];
        // on coupe aux changements de mesure ou de tonalité, et avant une reprise déjà connue
        if (m.num !== p.num || m.den !== p.den || m.fifths !== p.fifths || (k - i >= 2 && known(k))) { b = k - 1; break; }
      }
      if (n - 1 - b === 1 && b - i < 4) b = n - 1; // pas de mesure orpheline à la fin
    }
    out.push({ i: out.length, a: i, b, same: twin ? twin.i : null });
    i = b + 1;
  }
  for (const p of out) {
    const has = (h) => song.notes.some((x) => x.hand === h && x.m >= p.a && x.m <= p.b);
    p.R = has('R'); p.L = has('L');
    p.nR = onsets(song, p, 'R'); p.nL = onsets(song, p, 'L');
  }
  // difficulté : notes à la seconde, plus un peu pour les accords et les sauts
  for (const p of out) {
    const inP = song.notes.filter((x) => x.m >= p.a && x.m <= p.b), z = song.measures[p.b];
    p.sec = Math.max(0.5, song.toSec(z.beat + z.len) - song.measures[p.a].t);
    p.load = inP.length / p.sec + inP.filter((x) => x.alter).length / p.sec * 0.15;
  }
  const loads = out.map((p) => p.load).sort((a, b) => a - b), at = (q) => loads[Math.floor((loads.length - 1) * q)];
  for (const p of out) p.hard = out.length < 4 || p.load < 3 ? 0 : p.load >= at(0.85) ? 2 : p.load >= at(0.5) ? 1 : 0;
  return out;
}
const onsets = (song, p, h) => new Set(song.notes.filter((x) => (h === 'both' || x.hand === h) && x.m >= p.a && x.m <= p.b).map((x) => Math.round(x.t * 25))).size;

export const STEPS = {
  listen: { name: 'Écouter', go: 'Écouter le passage', why: 'Pour l’avoir dans l’oreille avant de jouer.', tip: 'Écoute et suis des yeux. Rien à jouer.' },
  R: { name: 'Main droite, note à note', hand: 'R', go: 'Apprendre la main droite', why: 'Sans vitesse : je t’attends à chaque note.', tip: 'Main droite, notes roses. Prends ton temps, je t’attends.' },
  Rt: { name: 'Main droite, en rythme', hand: 'R', timed: true, go: 'Main droite en rythme', why: 'Lentement, avec le métronome.', tip: 'Main droite seule, en rythme. Une mesure de décompte, puis c’est à toi.' },
  L: { name: 'Main gauche, note à note', hand: 'L', go: 'Apprendre la main gauche', why: 'Sans vitesse : je t’attends à chaque note.', tip: 'Main gauche, notes bleues. Prends ton temps, je t’attends.' },
  Lt: { name: 'Main gauche, en rythme', hand: 'L', timed: true, go: 'Main gauche en rythme', why: 'Lentement, avec le métronome.', tip: 'Main gauche seule, en rythme. Une mesure de décompte, puis c’est à toi.' },
  both: { name: 'Les deux mains', go: 'Assembler les deux mains', why: 'Lentement, fragment par fragment.', tip: 'Les deux mains ensemble. Je t’attends à chaque note.' },
  tempo: { name: 'Monter le tempo', timed: true, go: 'Monter le tempo', why: 'Je pars lentement et j’accélère quand c’est propre.', tip: 'Les deux mains en rythme. J’accélère quand c’est propre.' },
  link: { name: 'Enchaîner', timed: true, go: 'Enchaîner avec le passage d’avant', why: 'Pour ne pas t’arrêter entre les deux.', tip: 'On relie ce passage au précédent, en rythme.' },
};
export const GOAL = { Rt: 0.7, Lt: 0.7, tempo: 0.8, link: 0.8, whole: 1 };
const FROM = { Rt: 0.5, Lt: 0.5, tempo: 0.4, link: 0.7, whole: 0.7 };

export function stepsOf(p) {
  const s = ['listen'], two = p.R && p.L;
  // une main très simple n'a pas besoin de son étape en rythme
  if (p.R) { s.push('R'); if (two && (p.nR ?? 99) > 8) s.push('Rt'); }
  if (p.L) { s.push('L'); if (two && (p.nL ?? 99) > 8) s.push('Lt'); }
  if (two) s.push('both');
  if (p.R || p.L) s.push('tempo');
  if (p.i > 0) s.push('link');
  return s;
}

// Petits morceaux à maîtriser un par un, puis à coller : 1, 2, 1+2, 3, 4, 3+4, tout.
export function fragments(song, p, hands) {
  const mine = song.notes.filter((n) => (hands === 'both' || n.hand === hands) && n.m >= p.a && n.m <= p.b), units = [];
  const count = (a, b) => new Set(mine.filter((n) => n.beat >= a - 0.02 && n.beat < b - 0.02).map((n) => Math.round(n.t * 25))).size;
  for (let i = p.a; i <= p.b; i++) {
    const m = song.measures[i], half = m.beat + (m.num % 3 === 0 && m.num > 3 && (m.num / 3) % 2 ? Math.ceil(m.num / 6) * (12 / m.den) : m.num % 2 && m.num % 3 ? Math.ceil(m.num / 2) * 4 / m.den : m.num === 3 ? 0 : m.len / 2);
    const cut = m.num === 3 ? m.beat + 8 / m.den : half; // à trois temps : deux temps, puis un
    const sec = song.toSec(m.beat + m.len) - m.t, many = count(m.beat, m.beat + m.len);
    if (many > 10 && many / sec > 3.5 && cut > m.beat && cut < m.beat + m.len && count(m.beat, cut) > 2 && count(cut, m.beat + m.len) > 2) units.push([m.beat, cut], [cut, m.beat + m.len]);
    else units.push([m.beat, m.beat + m.len]);
  }
  // un silence ou deux notes isolées se rattachent au fragment voisin
  for (let i = 0; i < units.length;) { if (units.length > 1 && count(...units[i]) < 3) { if (i) { units[i - 1][1] = units[i][1]; units.splice(i, 1); } else { units[1][0] = units[0][0]; units.shift(); } } else i++; }
  // six fragments au plus : au-delà, on réunit les deux voisins les plus courts
  while (units.length > 6) { let k = 0; for (let i = 1; i < units.length - 1; i++) if (units[i + 1][1] - units[i][0] < units[k + 1][1] - units[k][0] - 0.01) k = i; units[k][1] = units[k + 1][1]; units.splice(k + 1, 1); }
  const n = units.length, end = units[n - 1][1], whole = [units[0][0], end];
  if (n < 2) return { units, plan: [whole] };
  // chaque fragment va jusqu'à la première note du suivant : c'est là que ça accroche
  const upTo = (b) => (b < end - 0.01 ? b + 0.06 : end), f = (i, k) => [units[i][0], upTo(units[k][1])], plan = [];
  for (let i = 0; i < n; i += 2) { plan.push(f(i, i)); if (i + 1 < n) { plan.push(f(i + 1, i + 1)); if (n > 2) plan.push(f(i, i + 1)); } }
  if (n > 4) plan.push(f(0, 3));
  plan.push(whole);
  return { units, plan };
}

// Séance sur une étape. On essaie le passage entier ; si ça résiste, on le démonte en fragments.
// push(score) dit quoi faire ensuite, sans que la personne ait à toucher l'écran.
export class Drill {
  constructor(song, p, step, { rate, zoom } = {}) {
    this.step = step; this.timed = !!STEPS[step]?.timed || step === 'whole';
    const hands = STEPS[step]?.hand || 'both';
    const { units, plan } = p ? fragments(song, p, hands) : { units: [], plan: [null] };
    this.units = units;
    this.whole = plan[plan.length - 1]; this.parts = plan.slice(0, -1);
    this.goal = GOAL[step] || 1; this.rate = this.timed ? rate ?? FROM[step] : 1; this.start = this.rate;
    this.stage = 'try'; this.k = -1; this.good = 0; this.bad = 0; this.tries = 0; this.scores = [];
    if (zoom && this.parts.length) this.split();
  }
  get range() { return this.stage === 'parts' ? this.parts[this.k] : this.whole; }
  get need() { return this.stage === 'parts' ? 2 : 1; }
  split() { this.stage = 'parts'; this.k = 0; this.good = this.bad = this.here = 0; }
  skip() { if (this.stage === 'parts') { this.k++; this.good = this.bad = this.here = 0; if (this.k >= this.parts.length) { this.stage = 'last'; } } }

  push(score) {
    this.tries++; this.scores.push(score);
    if (this.timed) return this.pushTimed(score);
    const pass = score >= (this.stage === 'parts' ? 85 : this.stage === 'last' ? 75 : 85);
    if (this.stage !== 'parts') {
      if (pass) return { do: 'done', score };
      if (!this.parts.length) { this.bad++; return this.bad % 3 === 0 ? { do: 'model' } : { do: 'again' }; }
      const back = this.stage === 'last';
      this.split();
      return { do: 'split', back };
    }
    this.here++;
    if (pass) {
      this.bad = 0; this.good++;
      if (this.here > 4) this.good = this.need; // après cinq essais, une fois propre suffit : on ne reste pas bloqué
      if (this.good < this.need && score < 100) return { do: 'more', left: this.need - this.good };
      if (this.good < this.need && this.tries < 3) return { do: 'more', left: this.need - this.good };
      this.skip();
      return { do: this.stage === 'last' ? 'join' : 'next' };
    }
    this.good = 0; this.bad++;
    return this.bad % 3 === 0 ? { do: 'model' } : { do: 'again' };
  }
  pushTimed(score) {
    if (score >= 80) {
      this.bad = 0;
      if (this.rate >= this.goal - 0.001) return { do: 'done', score };
      this.rate = Math.min(this.goal, round5(this.rate + (score >= 95 ? 0.15 : 0.1)));
      return { do: 'faster' };
    }
    this.bad++;
    if (this.bad >= 2 && this.rate > 0.3) { this.bad = 0; this.drops = (this.drops || 0) + 1; this.rate = Math.max(0.3, round5(this.rate - 0.1)); return { do: 'slower', stuck: this.drops >= 2 }; }
    return { do: 'again' };
  }
}
const round5 = (v) => Math.round(v * 20) / 20;

export class Coach {
  constructor(song, rec, level) {
    this.passages = makePassages(song);
    const c = (rec.stats.coach ??= {});
    this.data = (c[level] ??= {});
    this.rec = rec;
  }
  root(p) { return p.same === null ? p : this.passages[p.same]; }
  get(p) { return (this.data[this.root(p).i] ??= { done: {}, t: 0, u: 0 }); }
  steps(p) { return stepsOf(this.root(p)); }
  isDone(p, s) {
    const d = this.get(p).done;
    // progrès d'avant les étapes en rythme : avoir réuni les deux mains les compte comme faites
    return !!d[s] || ((s === 'Rt' || s === 'Lt') && !!(d.both || d.tempo));
  }
  complete(p) { return this.steps(p).every((s) => this.isDone(p, s)); }
  progress(p) { const s = this.steps(p); return s.filter((x) => this.isDone(p, x)).length / s.length; }
  total() { const w = this.passages.map((p) => p.b - p.a + 1), sum = w.reduce((a, b) => a + b, 0); return this.passages.reduce((a, p, i) => a + this.progress(p) * w[i], 0) / sum; }
  toLearn() { return this.passages.filter((p) => p.same === null); }
  stepFor(p) { return this.steps(p).find((s) => !this.isDone(p, s)) || 'tempo'; }

  // la chose la plus utile à faire maintenant
  next(now = Date.now()) {
    const day = 864e5, today = new Date(now).toDateString();
    if (this.rec.stats.review !== today) {
      const old = this.toLearn().filter((p) => this.complete(p) && now - this.get(p).u > 3 * day).sort((a, b) => this.get(a).u - this.get(b).u)[0];
      if (old) return { p: old, step: 'tempo', review: true };
    }
    const p = this.toLearn().find((x) => !this.complete(x));
    return p ? { p, step: this.stepFor(p) } : { whole: true };
  }

  // enregistre une étape réussie
  finish(p, step, now = Date.now()) {
    const g = this.get(p);
    if (step === 'tempo' && this.complete(p)) this.rec.stats.review = new Date(now).toDateString();
    g.u = now; g.done[step] = 1;
    if (step === 'tempo') g.t = 2;
  }
  // garde la vitesse atteinte, pour reprendre là la prochaine fois
  reach(p, step, rate) { const g = this.get(p); (g.v ??= {})[step] = Math.max(g.v[step] || 0, round5(rate)); g.u = Date.now(); }
  rate(p, step) {
    const g = this.get(p), v = g.v?.[step] || (step === 'tempo' && g.t === 1 ? 0.6 : 0), top = GOAL[step];
    if (!top) return 1;
    if (this.isDone(p, step)) return Math.max(top, v);
    return v ? Math.min(top, round5(v)) : FROM[step];
  }
  // minutes restantes, à la louche : chaque étape demande plusieurs reprises
  minutes(p, step) {
    const n = step === 'R' || step === 'Rt' ? p.nR : step === 'L' || step === 'Lt' ? p.nL : p.nR + p.nL;
    const s = step === 'listen' ? p.sec : STEPS[step].timed ? (p.sec / 0.6 + 4) * 5 : n * 1.1 * 5;
    return Math.max(1, Math.round(s / 60));
  }
  // les trois choses à faire aujourd'hui
  today(now = Date.now()) {
    const n = this.next(now);
    if (n.whole) return [n];
    const out = [n];
    if (n.review) { const p = this.toLearn().find((x) => !this.complete(x)); if (p) out.push({ p, step: this.stepFor(p) }); }
    for (const last = out[out.length - 1], left = last.review ? [] : this.steps(last.p).filter((s) => !this.isDone(last.p, s) && s !== last.step); left.length && out.length < 3;) out.push({ p: last.p, step: left.shift() });
    return out;
  }
}
