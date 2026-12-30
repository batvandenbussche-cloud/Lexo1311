// La séance : un quart d'heure, en quatre temps. Elle dit quoi faire ensuite, et quand s'arrêter.
// On ne change d'exercice que lorsqu'une étape se termine : jamais au milieu d'une phrase.
import { STEPS } from './coach.js';
import { habitName } from './profile.js';

export const PARTS = [
  { k: 'warm', name: 'Échauffement', min: 2, tip: 'On s’échauffe.' },
  { k: 'new', name: 'Du nouveau', min: 8, tip: 'On avance dans le morceau.' },
  { k: 'mix', name: 'On mélange', min: 3, tip: 'On mélange : tu rejoues ce que tu connais, dans le désordre.' },
  { k: 'fun', name: 'Pour le plaisir', min: 2, tip: 'Pour finir, joue pour le plaisir. Je ne note rien.' },
];
const FUN = 3, MOST = 6; // au plus six passages rejoués dans une séance
const FEW = 15;          // secondes : moins que ça, on ne commence plus rien dans cette partie
const COLD = 90;         // on ne commence pas un passage tout neuf avec moins que ça
const s = (n) => (n > 1 ? 's' : '');

export class Session {
  // songs : les morceaux commencés, { id, coach }, celui du jour en premier. habit : ce qui accroche d'un morceau à l'autre, ou null
  constructor(songs, habit = null, { now = Date.now(), random = Math.random, saved = null } = {}) {
    this.songs = songs; this.habit = habit; this.random = random;
    Object.assign(this, { id: songs[0].id, day: new Date(now).toDateString(), k: 0, t: [0, 0, 0, 0], limit: PARTS.map((p) => p.min * 60), done: [], scores: [], tired: false, over: false }, saved || {});
    this.shown = -1; this.queue = null;
  }
  // ce qu'il faut garder pour reprendre plus tard dans la journée
  save() { const { id, day, k, t, limit, done, scores, tired, over } = this; return { id, day, k, t: t.map(Math.round), limit, done, scores, tired, over }; }

  get part() { return PARTS[Math.min(this.k, FUN)]; }
  get total() { return this.t.reduce((a, x) => a + x, 0); }
  get left() { return Math.max(0, (this.limit[this.k] ?? 0) - (this.t[this.k] ?? 0)); }
  tick(sec) { if (!this.over && this.k < PARTS.length) this.t[this.k] += sec; }
  // une étape qui n'en finit pas : on la laisse là, elle reprendra demain
  get late() { return this.k < FUN && this.t[this.k] > this.limit[this.k] * 1.5 + 30; }
  // la même étape allait bien, et trois fois de suite plus rien ne va : c'est de la fatigue, pas une difficulté
  get weary() { const last = this.scores.slice(-3), key = last[0]?.[0]; return !this.tired && this.k < FUN && this.total >= 360 && last.length === 3 && last.every(([k, v]) => k === key && v < 60) && this.scores.slice(0, -3).some(([k, v]) => k === key && v >= 80); }

  did(part, kind) { return this.done.some((d) => d.part === part && (!kind || d.kind === kind)); }
  // l'aide de l'écran s'efface-t-elle ? Sinon, une révision est un passage qu'on rejoue, rien de plus
  get fades() { return this.songs[0].coach?.fades !== false; }
  // ce qui vient d'être fait. held : rejoué, il tient. back : il reviendra demain
  mark(it, { learned = false, held = false, back = !!it.review && !held } = {}) { this.done.push({ part: it.part, kind: it.kind, id: it.id, ...(it.p ? { i: it.p.i } : {}), ...(it.step ? { step: it.step } : {}), ...(learned ? { learned } : {}), ...(held ? { held } : {}), ...(back || (it.review && !held) ? { back: true } : {}), ...(it.review ? { review: true } : {}) }); }
  // la note d'un essai, et de quelle étape
  score(v, key) { this.scores.push([key, v]); }

  // la suite : { part, first : première chose de cette partie, kind, id, … }, ou null quand c'est fini
  next(now = Date.now()) {
    if (this.weary) { this.tired = true; this.k = FUN; }
    while (this.k < PARTS.length) {
      const part = PARTS[this.k].k, it = this.left > FEW ? this[part](now) : null;
      if (it) { const first = this.shown !== this.k; this.shown = this.k; return { ...it, part, first }; }
      this.pass();
    }
    this.over = true;
    return null;
  }
  // le temps qui reste profite à la partie suivante ; le plaisir, lui, reste court
  pass() { if (this.k < 2) this.limit[this.k + 1] += Math.min(this.left, 180); this.k++; }

  warm(now) {
    const { id, coach } = this.songs[0], w = !this.did('warm', 'spot') && coach.warm(now);
    if (w) return { kind: 'spot', id, p: w.p, spot: w.spot };
    if (this.habit && !this.did('warm', 'gym') && this.left > 40) return { kind: 'gym', habit: this.habit };
    const p = !this.did('warm') && coach.easy(now);
    return p ? { kind: 'step', id, p, step: 'tempo', again: true } : null;
  }
  new(now) {
    const { id, coach } = this.songs[0], n = coach.ahead(now);
    if (n.whole) return this.did('new', 'whole') ? null : { kind: 'whole', id };
    if (n.enough) { this.full = true; return null; }
    if (!n.section && this.did('new') && this.left < COLD && !coach.begun(n.p)) return null;
    return { kind: n.section ? 'section' : 'step', id, ...n };
  }
  mix(now) {
    this.queue ??= this.due(now);
    const q = this.queue.shift();
    if (q) return q;
    if (this.done.filter((d) => d.part === 'mix').length > 1) return null;
    // rien à réviser : on ressort quelque chose qu'on n'a pas touché aujourd'hui
    const l = this.songs.flatMap(({ id, coach }) => coach.toLearn().filter((p) => coach.complete(p) && !this.done.some((d) => d.id === id && d.i === p.i)).map((p) => ({ kind: 'step', id, p, step: 'alone', again: true })));
    return l.length ? l[Math.floor(this.random() * l.length) % l.length] : null;
  }
  fun() {
    if (this.did('fun')) return null;
    let best = null;
    for (const { id, coach } of this.songs) { const r = coach.run(); if (r && (!best || r.sec > best.sec)) best = { ...r, id }; }
    return best ? { kind: 'play', ...best } : { kind: 'listen', id: this.songs[0].id };
  }
  // les passages à rejouer aujourd'hui, de tous les morceaux, dans le désordre : jamais deux du même morceau à la suite si on peut l'éviter
  due(now) {
    const all = this.songs.flatMap(({ id, coach }) => coach.reviews(now).map((p) => ({ kind: 'step', id, p, step: 'alone', review: true, at: coach.due(p) }))).sort((a, b) => a.at - b.at).slice(0, MOST);
    for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(this.random() * (i + 1)) % (i + 1); [all[i], all[j]] = [all[j], all[i]]; }
    const out = [];
    while (all.length) { const last = out[out.length - 1], count = (x) => all.filter((y) => y.id === x.id).length, l = all.filter((x) => !last || x.id !== last.id), pick = (l.length ? l : all).reduce((a, x) => (count(x) > count(a) ? x : a)); all.splice(all.indexOf(pick), 1); out.push(pick); }
    return out;
  }

  // le programme, annoncé avant de commencer : { k, name, min, text }
  outline(now = Date.now()) {
    const dry = new Session(this.songs, this.habit, { now, random: () => 0, saved: { ...this.save(), t: [...this.t], limit: [...this.limit], done: [...this.done] } }), out = [];
    for (let k = this.k; k < PARTS.length; k++) {
      dry.k = k;
      const it = dry[PARTS[k].k](now), min = Math.max(1, Math.round((dry.limit[k] - dry.t[k]) / 60));
      if (it) out.push({ k: PARTS[k].k, i: k, name: PARTS[k].name, min, text: this.tell(it, now), it });
      else if (k < 2) dry.limit[k + 1] += Math.min(dry.left, 180);
    }
    return out;
  }
  tell(it, now) {
    if (it.kind === 'spot') return `La mesure ${it.spot.m + 1}, qui accrochait la dernière fois`;
    if (it.kind === 'gym') return `Un petit exercice : ${habitName(it.habit)}`;
    if (it.kind === 'whole') return 'Le morceau en entier';
    if (it.kind === 'section') return `Passages ${it.section.a + 1} à ${it.section.b + 1}, à la suite`;
    if (it.kind === 'play') return it.a === it.b ? `Passage ${it.a + 1}, sans rien compter` : `Passages ${it.a + 1} à ${it.b + 1} à la suite, sans rien compter`;
    if (it.kind === 'listen') return 'Écouter où tu vas arriver';
    if (it.review) { const l = this.due(now), many = new Set(l.map((x) => x.id)).size; return `${l.length} passage${s(l.length)}${many > 1 ? ` de ${many} morceaux` : ''}${this.fades ? ', avec moins d’aide' : ' à rejouer'}`; }
    if (it.part === 'mix' || it.step === 'alone' && it.again) return 'Un passage que tu connais, tiré au sort';
    return it.again ? `Le passage ${it.p.i + 1}, que tu connais` : `Passage ${it.p.i + 1} : ${STEPS[it.step].name.toLowerCase()}`;
  }
  // ce qui a été fait, en phrases courtes
  summary() {
    const learned = this.done.filter((d) => d.learned).length, seen = this.done.filter((d) => (d.review || d.part === 'mix') && (d.held || d.back)), held = seen.filter((d) => d.held).length, left = seen.length - held, solo = this.fades ? ' sans aide' : '', out = [];
    if (learned) out.push(learned > 1 ? `${learned} passages appris.` : 'Un passage appris.');
    if (held) out.push(left ? `${held} passage${s(held)} sur ${seen.length} rejoué${s(held)}${solo}.` : held > 1 ? `${held} passages rejoués${solo}.` : `Un passage rejoué${solo}.`);
    if (left) out.push(`${held ? (left > 1 ? 'Les autres reviendront' : 'L’autre reviendra') : left > 1 ? `${left} passages reviendront` : 'Un passage reviendra'} demain.`);
    if (!learned && this.did('new')) out.push('Le passage en cours avance, tu le reprendras demain.');
    if (!out.length) out.push('Tu as joué, c’est ce qui compte.');
    return out.join(' ');
  }
}
