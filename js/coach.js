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
  }
  return out;
}

export const STEPS = {
  listen: { name: 'Écouter', go: 'Écouter le passage', tip: 'Écoute et suis des yeux. Rien à jouer.' },
  R: { name: 'Main droite', go: 'Jouer la main droite', tip: 'Joue les notes rouges, main droite. Prends ton temps, je t’attends.' },
  L: { name: 'Main gauche', go: 'Jouer la main gauche', tip: 'Joue les notes bleues, main gauche. Prends ton temps, je t’attends.' },
  both: { name: 'Deux mains', go: 'Jouer à deux mains', tip: 'Les deux mains ensemble. Je t’attends à chaque note.' },
  tempo: { name: 'En rythme', go: 'Jouer en rythme', tip: 'Suis le tempo, sans t’arrêter. Une mesure de décompte, puis c’est à toi.' },
  link: { name: 'Enchaîner', go: 'Enchaîner avec le passage d’avant', tip: 'On relie ce passage au précédent, en rythme.' },
};
export const TEMPOS = [0.6, 0.8];

export function stepsOf(p) {
  const s = ['listen'];
  if (p.R) s.push('R');
  if (p.L) s.push('L');
  if (p.R && p.L) s.push('both');
  if (p.R || p.L) s.push('tempo');
  if (p.i > 0) s.push('link');
  return s;
}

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
  isDone(p, s) { return !!this.get(p).done[s]; }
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

  // enregistre un essai ; renvoie true si l'étape est réussie
  record(p, step, score, now = Date.now()) {
    const g = this.get(p);
    g.u = now;
    if (step === 'tempo') {
      if (this.complete(p)) this.rec.stats.review = new Date(now).toDateString();
      if (score < 80) return false;
      g.t = Math.min(TEMPOS.length, g.t + 1);
      if (g.t >= TEMPOS.length) g.done.tempo = 1;
      return true;
    }
    const ok = step === 'listen' || score >= (step === 'link' ? 75 : 70);
    if (ok) g.done[step] = 1;
    return ok;
  }
  rate(p, step) { return step === 'tempo' ? TEMPOS[this.get(p).t] ?? 1 : step === 'link' ? 0.8 : 1; }
}
