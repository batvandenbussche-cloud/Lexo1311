// Moteur : écoute, mode « attends-moi » (learn) et audition (play), la seule où le morceau n'attend pas.
// flow : en attends-moi, les notes avancent à la vitesse choisie, et s'arrêtent sur chacune tant qu'elle n'est pas jouée.
import { buildSteps } from './song.js';

const WINDOW = { midi: 0.24, mic: 0.34, touch: 0.3 };
const LATENCY = { midi: 0.01, mic: 0.08, touch: 0.02 };
const AHEAD = 0.12;
const EARLY = 2;   // en rythme, une note jouée jusqu'à deux secondes trop tôt compte : le morceau la rattrape
const LOST = 3;    // après trois temps manqués de suite, le morceau s'arrête et attend
// une note qui sonne fait vibrer ses harmoniques : au micro, ne pas les prendre pour la note suivante
const ECHO = [0, 12, 19, 24, 28, 31];
const HELP = 3.5;  // sans aide : après tant de secondes de blocage, la note revient à l'écran, elle seule

// un morceau écrit à l'écoute : le son garde les instants du pianiste, l'écran montre la mesure
const asHeard = (l, from) => (l.some((n) => n.at !== undefined) ? l.map((n) => (n.at === undefined ? n : { midi: n.midi, vel: n.vel, amp: n.amp, t: Math.max(from, n.at), ring: n.at + n.ring - n.t })).sort((a, b) => a.t - b.t) : l);

export class Engine {
  constructor(piano, on = {}) {
    this.piano = piano;
    this.on = on;               // rappels : state, judge, step, wrong, end
    this.opt = { mode: 'learn', hands: 'both', rate: 1, loop: null, range: null, accomp: true, metro: false, flow: false, input: 'touch', once: false, only: null, veil: 0, tap: null, duo: false };
    // only : les seules notes à jouer (rendez-vous des mains, notes principales). veil : ce que l'écran cache, de 0 (rien) à 4 (tout).
    // tap : la touche où taper le rythme (au câble et à l'écran, n'importe laquelle convient)
    // duo : l'application joue avec la personne un accompagnement qui n'est pas dans la partition (song.duo)
    this.playing = false;
    this.pos = 0;
    this.state = new Map();     // id de note -> 'hit' | 'miss'
    this.pressed = new Map();   // touche -> {kind, until}
  }

  load(song) { this.pause(); this.song = song; this.opt.loop = this.opt.range = null; this.refresh(); this.seek(0); }

  set(o) {
    const was = this.playing, structural = ['mode', 'hands', 'loop', 'range', 'accomp', 'only', 'duo'].some((k) => k in o && o[k] !== this.opt[k]);
    if (structural && was) this.pause();
    if (!structural && was && this.opt.mode !== 'learn' && 'rate' in o) { this.piano.stopAll(); Object.assign(this.opt, o); this.anchor(this.pos); return; }
    Object.assign(this.opt, o);
    if (structural) { this.refresh(); this.seek(o.loop || o.range ? this.startT : this.pos); }
  }

  get timed() { return this.opt.mode === 'play' || this.opt.mode === 'follow'; }

  refresh() {
    const s = this.song, l = this.opt.loop;
    if (!s) return;
    // une partition ajoutée commence parfois par de longues mesures vides : on part juste avant la première note
    const first = s.notes[0]?.t || 0;
    this.startT = l ? s.measures[l[0]].t : first > 2 ? first - 1 : 0;
    const last = l && s.measures[l[1]], r = this.opt.range; // range : un fragment, en temps du morceau
    this.endT = l ? s.toSec(last.beat + last.len) : s.duration;
    if (r) { this.startT = s.toSec(r[0]); this.endT = Math.min(s.duration, s.toSec(r[1])); }
    const only = this.opt.only, mine = (n) => (this.opt.hands === 'both' || n.hand === this.opt.hands) && (!only || only.has(n.id));
    const inside = (n) => n.t >= this.startT - 0.02 && n.t < this.endT - 0.02;
    this.mine = s.notes.filter((n) => mine(n) && inside(n));
    this.others = s.notes.filter((n) => !mine(n) && inside(n));
    this.sound = this.opt.mode === 'listen' ? asHeard(this.mine, this.startT) : this.opt.accomp && this.opt.mode !== 'follow' ? this.others : [];
    const duo = this.opt.duo && s.duo ? s.duo.filter(inside) : [], waits = this.opt.mode === 'learn';
    this.duo = waits ? duo : [];
    if (duo.length && !waits) this.sound = [...this.sound, ...duo].sort((a, b) => a.t - b.t);
    this.steps = buildSteps(this.mine);
    // le début de chaque mesure, pour chaque main : les derniers repères avant de jouer de mémoire
    this.marks = new Set();
    const seen = new Map();
    for (const n of this.mine) { const k = `${n.hand}${n.m}`, b = seen.get(k) ?? n.beat; seen.set(k, b); if (n.beat - b < 0.04) this.marks.add(n.id); }
  }

  // sans aide, les touches à jouer ne s'allument plus. Restent la toute première (où poser les mains) et celle où l'on bloque
  get lit() { return !this.opt.veil || this.aid || (this.opt.mode === 'learn' && !this.judged.steps); }
  // cette note est-elle écrite à l'écran ? Ce qui est joué réapparaît
  sees(n) { const v = this.opt.veil; return v < 3 || this.state.has(n.id) || (v === 3 && this.marks.has(n.id)) || (this.lit && !!this.steps[this.stepIdx]?.notes.includes(n)); }
  // montrer la note où l'on bloque, sans rien recommencer
  help() { if (!this.playing || this.opt.mode !== 'learn' || this.lit) return false; this.aid = true; this.judged.aided++; this.on.aid?.(); return true; }

  seek(t) {
    this.pos = Math.max(this.startT, Math.min(t, this.endT - 0.01));
    this.state.clear();
    this.reset();
    if (this.playing) this.begin();
  }

  reset() {
    this.stepIdx = this.steps.findIndex((s) => s.t >= this.pos - 0.02);
    if (this.stepIdx < 0) this.stepIdx = this.steps.length;
    this.early = this.soon = null;
    this.openStep();
    this.judged = { hit: 0, miss: 0, wrong: 0, clean: 0, steps: 0, deltas: [], per: new Map(), log: [], hes: 0, halt: 0, aided: 0 };
    this.takes = []; this.pedals = []; this.tread();
    this.waits = []; this.lost = 0; this.held = false; this.lag = 0; this.lastMiss = -1;
  }

  openStep() {
    const s = this.steps[this.stepIdx];
    // ce qui a été joué en avance est déjà fait
    this.need = new Set(s ? s.notes.map((n) => n.midi).filter((m) => !this.early?.has(m)) : []);
    this.early = new Set();
    this.peek = new Set(); this.ahead = false;
    this.stepWrong = 0; this.stepDoubt = 0; this.tried = new Map(); this.aid = false;
    // moment où cette étape a été frappée : sa première note, même jouée un peu en avance
    this.struck = this.soon ?? null; this.soon = this.peekAt = null;
    this.stepAt = this.piano?.time ?? 0;
    // instant de la dernière frappe : ce qui résonne encore d'elle ne compte pas pour la suite
    this.opened = this.heardAt ?? -9;
  }
  // le micro ne doit compter que ce qui sonne après cet instant
  get since() { return this.opt.mode === 'learn' ? Math.max(this.opened, this.peek.size ? this.heardAt : -9) : -9; }

  play() {
    if (this.playing || !this.song) return;
    if (this.pos >= this.endT - 0.05 || (this.opt.mode === 'learn' && !this.steps[this.stepIdx])) this.seek(this.startT);
    this.playing = true;
    this.begin();
    this.on.state?.();
  }

  begin() {
    this.piano.stopAll();
    this.last = this.stepAt = this.piano.time; this.heardAt = this.opened = -9;
    this.recent = new Map(); this.held = false; this.lost = 0; this.lag = 0; this.sure = 0;
    this.fresh = true; // le temps de se mettre en place n'est pas une hésitation
    this.tread();
    let from = this.pos;
    this.from = this.pos;
    if (this.timed) {
      // une mesure de décompte
      const m = this.song.measures[this.song.measureAt(this.song.toBeat(this.pos))];
      const cl = this.song.clicks.filter((c) => c.t >= m.t - 0.01 && c.t < m.t + this.mlen(m) - 0.01);
      const len = this.mlen(m), now = this.piano.time + 0.1;
      cl.forEach((c) => this.tick(c, now + (c.t - m.t) / this.opt.rate));
      from = this.pos - len;
      this.count = cl.length;
      this.anchor(from, now);
    } else this.anchor(from);
  }

  // au ralenti, de petits tops intermédiaires aident à garder la pulsation
  tick(c, when) {
    this.piano.click(when, c.accent ? 1 : 0.55);
    const gap = c.gap / this.opt.rate;
    if (gap > 1.05) for (let i = 1; i < c.split; i++) this.piano.click(when + gap * i / c.split, 0.2);
  }

  mlen(m) { return this.song.toSec(m.beat + m.len) - m.t; }

  anchor(pos, at = this.piano.time) {
    this.a0 = pos; this.t0 = at; this.pos = pos;
    const p = Math.max(pos, this.from);
    this.sIdx = this.sound.findIndex((n) => n.t >= p - 0.005);
    if (this.sIdx < 0) this.sIdx = this.sound.length;
    this.dIdx = this.duo.findIndex((n) => n.t >= p - 0.005);
    if (this.dIdx < 0) this.dIdx = this.duo.length;
    this.cIdx = this.song.clicks.findIndex((c) => c.t >= p - 0.005);
    if (this.cIdx < 0) this.cIdx = this.song.clicks.length;
  }

  pause() {
    if (!this.playing) return;
    this.playing = false;
    this.pos = Math.max(this.pos, this.from ?? 0);
    this.piano.stopAll();
    this.on.state?.();
  }

  get counting() { return this.playing && this.timed && this.pos < this.from - 0.001; }

  expected() {
    if (!this.playing) return [];
    if (this.opt.mode === 'learn') {
      if (this.opt.tap !== null) return this.steps[this.stepIdx] ? [this.opt.tap] : [];
      if (this.opt.input !== 'mic') return [...this.need];
      // au micro, on n'écoute la suite que si la personne semble déjà y être
      const nx = this.sure >= 2 && this.piano.time - this.opened > 0.3 ? this.steps[this.stepIdx + (this.ahead ? 2 : 1)] : null;
      return [...new Set([...this.need, ...(nx ? nx.notes.map((n) => n.midi).filter((m) => !this.peek.has(m) && !this.echo(m, this.need)) : [])])];
    }
    if (this.opt.mode !== 'play') return [];
    const nx = this.upNext().filter((n) => !this.echo(n.midi)).map((n) => n.midi);
    if (this.counting || this.held) return nx;
    const r = this.opt.rate, w = WINDOW.mic, p = this.pos - LATENCY.mic * r, out = new Set();
    for (const n of this.mine) {
      if (n.t > p + w * r) break;
      if (n.t >= this.from - 0.02 && n.t > p - w * r && !this.state.has(n.id)) out.add(n.midi);
    }
    for (const m of nx) out.add(m);
    return [...out];
  }

  // au micro : cette note n'est-elle que l'écho d'une autre, qui vient d'être jouée ou qu'on attend ?
  echo(midi, also = []) {
    const now = this.piano.time;
    for (const [m, t] of this.recent) if (now - t < (m === midi ? 0.25 : 0.5) && ECHO.includes(Math.abs(midi - m))) return true;
    for (const m of also) if (ECHO.includes(Math.abs(midi - m))) return true;
    return false;
  }

  // en rythme : les prochaines notes à jouer, si elles arrivent bientôt
  upNext() {
    const from = this.from - 0.02, first = this.mine.find((n) => n.t >= from && !this.state.has(n.id));
    if (!first || (!this.counting && !this.held && first.t - this.pos > EARLY * this.opt.rate)) return [];
    return this.mine.filter((n) => n.t >= first.t - 0.001 && n.t < first.t + 0.04 && !this.state.has(n.id));
  }

  // le morceau rejoint la personne ; à l'écran, le saut est adouci
  jump(t) {
    const old = this.pos + this.lag;
    this.held = false; this.lost = 0;
    this.from = Math.min(this.from, t);
    this.anchor(t + LATENCY[this.opt.input] * this.opt.rate);
    this.lag = old - this.pos;
  }

  frame() {
    const now = this.piano.time;
    for (const [m, p] of this.pressed) if (p.until && p.until < now) this.pressed.delete(m);
    if (!this.playing) return;
    const r = this.opt.rate, dt = Math.min(0.1, Math.max(0, now - this.last));
    this.last = now;
    this.lag = Math.abs(this.lag) < 0.002 ? 0 : this.lag * Math.exp(-dt * 12);
    if (this.opt.mode === 'learn') return this.frameLearn(dt, now);
    if (this.held) return;

    this.pos = this.a0 + (now - this.t0) * r;
    const at = (t) => this.t0 + (t - this.a0) / r, lim = this.pos + AHEAD * r;
    for (; this.sIdx < this.sound.length && this.sound[this.sIdx].t < lim; this.sIdx++) {
      const n = this.sound[this.sIdx];
      this.piano.note(n.midi, n.vel * (this.opt.soft && this.opt.mode !== 'listen' ? 0.6 : 1), at(n.t), (n.ring - n.t) / r, this.opt.mode === 'listen' ? n.amp : undefined);
    }
    const cl = this.song.clicks;
    for (; this.cIdx < cl.length && cl[this.cIdx].t < Math.min(lim, this.endT - 0.01); this.cIdx++) if (this.opt.metro || this.opt.mode === 'follow') this.tick(cl[this.cIdx], at(cl[this.cIdx].t));

    let tail = 0;
    if (this.opt.mode === 'play') {
      const late = (WINDOW[this.opt.input] + LATENCY[this.opt.input]) * r;
      tail = late;
      for (const n of this.mine) {
        if (n.t > this.pos - late) break;
        if (n.t < this.from - 0.02 || this.state.has(n.id)) continue;
        this.mark(n, 'miss');
        if (n.t > this.lastMiss + 0.04) { this.lost++; this.lastMiss = n.t; }
      }
      // perdu : on attend au lieu de laisser filer le morceau
      const nx = this.lost >= LOST && this.upNext();
      if (nx?.length) { this.held = true; this.pos = nx[0].t; this.piano.stopAll(); this.on.hold?.(); return; }
    }
    if (this.pos >= this.endT + (this.opt.loop && !this.opt.once && this.opt.mode === 'listen' ? 0 : tail)) this.lap();
  }

  frameLearn(dt, now) {
    const s = this.steps[this.stepIdx], prev = this.steps[this.stepIdx - 1], r = this.opt.rate;
    // au micro, un accord est validé même si une de ses notes se fond dans les autres (gros accord, octave)
    const left = this.need.size, played = s && left && left < s.notes.length;
    if (played && this.opt.input === 'mic' && now - this.heardAt > 0.3 && (left <= s.notes.length / 3 || (left <= s.notes.length / 2 && [...this.need].every((m) => s.notes.some((n) => !this.need.has(n.midi) && ECHO.includes(Math.abs(n.midi - m))))))) {
      for (const n of s.notes) this.state.set(n.id, 'hit');
      this.nextStep(s);
      return;
    }
    // sans aide : trop longtemps sans la bonne note, elle se montre. Une note longue se tient, ce n'est pas un blocage
    if (this.opt.veil && s && now - this.stepAt > HELP + (prev ? (s.t - prev.t) / (this.opt.flow ? r : 0.6) : 0)) this.help();
    const target = s ? s.t : this.endT, was = this.pos;
    const behind = prev && this.pos < prev.t;
    const upcoming = (this.sIdx < this.sound.length && this.sound[this.sIdx].t <= target) || (this.dIdx < this.duo.length && this.duo[this.dIdx].t <= target);
    const v = behind ? Math.max(r * 2, (prev.t - this.pos) * 14 + 1) : upcoming || (s && this.opt.flow) ? r : Math.max(r, (target - this.pos) * 24);
    this.pos = Math.min(target, was + v * dt);
    for (; this.sIdx < this.sound.length && this.sound[this.sIdx].t <= this.pos + 0.001; this.sIdx++) {
      const n = this.sound[this.sIdx];
      if (n.t > was - 0.3) this.piano.note(n.midi, n.vel * 0.85, now, (n.ring - n.t) / r);
    }
    // l'accompagnement suit la personne : ce qui tombe avec la note attendue sonne quand elle la joue, jamais avant
    for (const reach = Math.max(this.pos, prev ? prev.t : -1) + 0.001; this.dIdx < this.duo.length; this.dIdx++) {
      const n = this.duo[this.dIdx];
      if (n.t > reach || (s && n.t > s.t - 0.02)) break;
      if (!prev || n.t > prev.t - 0.02) this.piano.note(n.midi, n.vel, now, (n.ring - n.t) / r);
    }
    if (!s && this.pos >= this.endT - 0.02) this.lap();
  }

  mark(n, kind, delta) {
    this.state.set(n.id, kind);
    this.judged[kind]++;
    if (delta !== undefined) this.judged.deltas.push(delta);
    this.judged.log.push({ beat: n.beat, miss: kind === 'miss' ? 1 : 0, off: delta || 0, hands: kind === 'miss' ? [[n.hand, 1]] : [], notes: [n] });
    this.tally(n.m, kind === 'hit');
  }
  tally(m, ok) {
    const p = this.judged.per.get(m) || [0, 0];
    p[ok ? 0 : 1]++;
    this.judged.per.set(m, p);
    this.on.judge?.(m, ok);
  }

  // une note arrive (source : 'midi' | 'mic' | 'touch')
  // late : temps passé à vérifier la note quand la pièce est bruyante
  // vel : force de la frappe, connue seulement au câble
  noteOn(midi, source, late = 0, vel = null) {
    let kind = 'free';
    this.got = null;
    if (this.playing && this.opt.mode === 'learn') kind = this.learnNote(midi, source, late);
    else if (this.playing && this.opt.mode === 'play') kind = this.playNote(midi, source, late);
    if (kind === 'hit') { this.recent?.set(midi, this.piano.time); if (this.got) this.takes.push({ midi, at: this.piano.time - late, vel, off: null, n: this.got }); }
    this.pressed.set(midi, { kind, until: source === 'mic' ? this.piano.time + 0.25 : 0 });
    return kind;
  }
  noteOff(midi) {
    const p = this.pressed.get(midi);
    if (p) p.until = this.piano.time + (p.kind === 'free' ? 0 : 0.12);
    for (let i = (this.takes?.length || 0) - 1; i >= 0; i--) if (this.takes[i].midi === midi) { this.takes[i].off ??= this.piano.time; break; }
  }
  // la pédale : on suit toujours où elle en est, car elle est souvent déjà enfoncée avant la première note
  pedal(on) { this.foot = on; this.tread(); }
  tread() { const l = this.pedals, on = !!this.foot; if (this.playing && l && on !== !!l[l.length - 1]?.on) l.push({ on, at: this.piano.time }); }

  learnNote(midi, source, late = 0) {
    const s = this.steps[this.stepIdx], at = this.piano.time - late;
    if (!s) return 'free';
    if (this.opt.tap !== null) {
      // une seule frappe pour toute l'étape ; deux touches enfoncées ensemble n'en font qu'une
      if (source === 'mic' ? midi !== this.opt.tap : at - this.heardAt < 0.06) return 'free';
      this.heardAt = this.struck = at; this.need.clear();
      for (const n of s.notes) this.state.set(n.id, 'hit');
      this.nextStep(s);
      return 'hit';
    }
    if (this.need.delete(midi)) {
      this.heardAt = at; this.struck ??= at;
      for (const n of s.notes) if (n.midi === midi) { this.state.set(n.id, 'hit'); this.got = n; }
      if (!this.need.size) this.nextStep(s);
      return 'hit';
    }
    if (s.notes.some((n) => n.midi === midi)) return 'hit';
    const nx = this.steps[this.stepIdx + 1], next = nx ? nx.notes.filter((n) => n.midi === midi) : [];
    if (source === 'mic') {
      // Le micro a pu manquer une note : la personne joue déjà la suite. Une seule note entendue ne suffit pas
      // pour avancer (écho, bruit) : il en faut deux de suite, et alors on la rejoint là où elle est.
      if (this.ahead && this.steps[this.stepIdx + 2]?.notes.some((n) => n.midi === midi)) {
        this.early = this.peek; this.soon = this.peekAt;
        for (const n of [...s.notes, ...nx.notes]) this.state.set(n.id, 'hit');
        this.nextStep(s); this.sure = -1;
        return this.learnNote(midi, source, late);
      }
      if (next.length) { this.peek.add(midi); this.heardAt = at; this.peekAt ??= at; this.ahead = nx.notes.every((n) => this.peek.has(n.midi)); }
      return 'free';
    }
    // jouée un peu en avance : elle compte, si cette main a fini ce qu'elle avait à faire ici
    if (next.length && !this.early.has(midi) && !s.notes.some((n) => this.need.has(n.midi) && n.hand === next[0].hand)) {
      this.early.add(midi); this.heardAt = this.piano.time; this.soon ??= at;
      for (const n of next) { this.state.set(n.id, 'hit'); this.got = n; }
      return 'hit';
    }
    this.stepWrong++;
    this.judged.wrong++;
    this.blame(s, midi);
    this.on.wrong?.(midi, s);
    if (this.opt.veil && this.stepWrong >= 2) this.help();
    return 'wrong';
  }

  // la touche ratée appartient à la main qui joue le plus près
  blame(s, midi) { let b = null; for (const n of s.notes) if (this.need.has(n.midi) && (!b || Math.abs(n.midi - midi) < Math.abs(b.midi - midi))) b = n; const h = (b || s.notes[0]).hand; this.tried.set(h, (this.tried.get(h) || 0) + 1); }
  // au micro : les notes de l'accord demandé déjà reconnues
  get done() { const s = this.steps?.[this.stepIdx]; return s && this.playing && this.opt.mode === 'learn' && this.opt.tap === null && this.need.size && this.need.size < s.notes.length ? s.notes.map((n) => n.midi).filter((m) => !this.need.has(m)) : []; }
  // au micro : l'accord vient d'être rejoué en entier. S'il n'en manque que la moitié ou moins, on n'insiste pas
  again() { const s = this.steps[this.stepIdx]; if (!this.done.length || this.need.size > s.notes.length / 2) return; for (const n of s.notes) this.state.set(n.id, 'hit'); this.nextStep(s); }
  // au micro : une autre note que celle attendue, sans certitude
  doubt(midi) { const s = this.steps[this.stepIdx]; if (!s || !this.playing || this.opt.mode !== 'learn' || this.stepDoubt >= 2) return; this.stepDoubt++; this.blame(s, midi); }

  // une attente est une hésitation si elle dépasse nettement le rythme habituel de la personne
  hesitates(wait) {
    const w = [...this.waits].sort((a, b) => a - b), mid = w[w.length >> 1];
    return wait > 6 || (w.length >= 3 && wait > Math.max(1.4, mid * 2.4));
  }

  nextStep(s) {
    const clean = !this.stepWrong && !this.aid, prev = this.steps[this.stepIdx - 1], want = prev ? (s.t - prev.t) / (this.opt.flow ? this.opt.rate : 1) : 0;
    const wait = Math.max(0, this.piano.time - this.stepAt - want); // une note longue se tient : ce n'est pas une attente
    const slow = !this.fresh && this.hesitates(wait);
    if (!this.fresh) this.waits.push(Math.min(wait, 6));
    this.fresh = false;
    if (slow) { this.judged.hes++; if (clean && this.opt.veil < 2) this.judged.halt++; } // de mémoire, chercher un instant est normal
    this.judged.log.push({ beat: s.notes[0].beat, wrong: Math.min(3, this.stepWrong), doubt: this.stepDoubt, slow, wait, want, hands: [...this.tried], notes: s.notes, at: this.struck, ...(this.aid ? { aid: true } : {}) });
    this.judged.steps++;
    if (clean) this.judged.clean++;
    this.tally(s.m, clean);
    this.stepIdx++; this.sure++;
    this.openStep();
    this.on.step?.(clean);
    const nx = this.steps[this.stepIdx];
    if (nx && !this.need.size) this.nextStep(nx);
  }

  playNote(midi, source, late = 0) {
    const r = this.opt.rate, p = this.pos - (LATENCY[source] + late) * r, w = WINDOW[source] * r;
    let best = null;
    if (!this.counting && !this.held) for (const n of this.mine) {
      if (n.t > p + w) break;
      if (n.midi !== midi || n.t < p - w || n.t < this.from - 0.02 || this.state.has(n.id)) continue;
      if (!best || Math.abs(n.t - p) < Math.abs(best.t - p)) best = n;
    }
    if (best) { this.got = best; this.lost = 0; this.mark(best, 'hit', (p - best.t) / r); return 'hit'; }
    // trop tôt, pendant le décompte, ou après une pause : la note compte, et le morceau reprend à cet endroit
    const next = this.upNext().find((n) => n.midi === midi);
    if (next) {
      const wait = this.counting || this.held;
      this.got = next; this.jump(next.t);
      this.mark(next, 'hit', wait ? 0 : Math.max(-0.25, (p - next.t) / r));
      return 'hit';
    }
    if (this.counting || this.held) return 'free';
    this.judged.wrong++;
    this.on.wrong?.(midi, null);
    return 'wrong';
  }

  lap() {
    const res = this.result();
    if (this.opt.loop && !this.opt.once) {
      this.on.end?.(res, true);
      if (!this.playing) return;
      this.state.clear();
      this.pos = this.startT;
      this.reset();
      if (this.opt.mode === 'listen') { this.from = this.startT; this.anchor(this.startT); } else this.begin();
    } else {
      this.playing = false;
      this.on.state?.();
      this.on.end?.(res, false);
    }
  }

  result() {
    const j = this.judged, learn = this.opt.mode === 'learn';
    const total = learn ? j.steps : j.hit + j.miss;
    const d = [...j.deltas].sort((a, b) => a - b);
    return { mode: this.opt.mode, hands: this.opt.hands, rate: this.opt.rate, total, ok: learn ? j.clean : j.hit, miss: j.miss, wrong: j.wrong, score: total ? Math.round(100 * (learn ? (j.clean - j.halt * 0.5) / total : j.hit / (total + Math.max(0, j.wrong - 1) * 0.5))) : 0, bias: d.length ? d[d.length >> 1] : 0, per: j.per, log: j.log, hes: j.hes, veil: this.opt.veil, aided: j.aided, takes: this.takes, pedals: this.pedals };
  }
}
